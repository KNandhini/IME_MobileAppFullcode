using System.Security.Claims;
using System.Globalization;
using ClosedXML.Excel;
using IME.Core.DTOs;
using IME.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.DependencyInjection;

namespace IME.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class PaymentController : BaseApiController
{
    private readonly IPaymentRepository _paymentRepository;
    private readonly IRazorpayService _razorpayService;
    private readonly IMemberRepository _memberRepository;
    private readonly ILogger<PaymentController> _logger;

    // Membership categories that can have a fee: 2 = Member, 5 = Others, 6 = Student, 7 = Private Engineers
    private static readonly int[] FeeRoleIds = { 2, 5, 6, 7 };

    public PaymentController(IPaymentRepository paymentRepository, IRazorpayService razorpayService, IMemberRepository memberRepository, ILogger<PaymentController> logger)
    {
        _paymentRepository = paymentRepository;
        _razorpayService = razorpayService;
        _memberRepository = memberRepository;
        _logger = logger;
    }

    private bool TryGetUserId(out int userId) =>
        int.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out userId)
        && userId > 0;

    private bool TryGetMembershipDetails(out int memberId, out int roleId)
    {
        bool validMember = int.TryParse(User.FindFirst("MemberId")?.Value, out memberId);
        bool validRole = int.TryParse(User.FindFirst("RoleId")?.Value, out roleId);
        return validMember && memberId > 0 && validRole && (roleId == 2 || roleId == 5 || roleId == 6 || roleId == 7);
    }
    private bool IsValidRazorpayPayment(
     RazorpayOrderDTO order,
     RazorpayCapturedPaymentDTO payment,
     RazorpayOrderDetailsDTO razorpayOrder)
    {
        // 1. Validate original membership amount
        if (order.AmountInPaise <= 0 ||
            order.Amount * 100 != order.AmountInPaise)
            return false;

        // 2. Validate order IDs
        if (payment.OrderId != order.RazorpayOrderId ||
            razorpayOrder.OrderId != order.RazorpayOrderId)
            return false;

        // 3. Validate captured payment
        if (!string.Equals(
                payment.Status,
                "captured",
                StringComparison.OrdinalIgnoreCase) ||
            payment.Captured != true ||
            payment.AmountRefunded != 0)
            return false;

        // 4. Validate currency
        if (!string.Equals(
                order.Currency,
                "INR",
                StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(
                payment.Currency,
                order.Currency,
                StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(
                razorpayOrder.Currency,
                order.Currency,
                StringComparison.OrdinalIgnoreCase))
            return false;

        // 5. Validate original Razorpay order amount
        if (razorpayOrder.Amount != order.AmountInPaise ||
            razorpayOrder.AmountPaid != order.AmountInPaise ||
            razorpayOrder.AmountDue != 0 ||
            !string.Equals(
                razorpayOrder.Status,
                "paid",
                StringComparison.OrdinalIgnoreCase))
            return false;

        // 6. Validate fee and GST
        if (payment.Fee < 0 || payment.Tax < 0)
            return false;

        // 7. Normal payment without additional customer charges
        if (payment.Amount == order.AmountInPaise)
            return true;

        // 8. Payment including customer-paid Razorpay charges
        if (payment.Amount > order.AmountInPaise &&
            payment.Fee.HasValue &&
            payment.Fee.Value > 0 &&
            payment.Amount - order.AmountInPaise == payment.Fee.Value)
            return true;

        return false;
    }
    [HttpPost("create-order")]
    [Authorize(Policy = "MembershipPaymentPolicy")]
    public async Task<ActionResult<ApiResponse<object>>> CreateOrder([FromBody] RazorpayOrderRequest request)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        if (!TryGetMembershipDetails(out var memberId, out var roleId)) return Forbid();
        if (request.MemberId != memberId || request.RoleId != roleId)
            return StatusCode(403, new ApiResponse<object> { Success = false, Message = "Invalid membership payment request." });
        var operation = "membership fee lookup";
        try
        {
            // GetCurrentFeeAsync refreshes fee status first, so a scheduled fee
            // that starts today is already the active fee here.
            var fee = await _paymentRepository.GetCurrentFeeAsync(roleId);
            if (fee == null || fee.Amount <= 0)
                return BadRequest(new ApiResponse<object> { Success = false, Message = "No valid membership fee." });

            operation = "Razorpay order creation";
            var order = _razorpayService.CreateOrder(memberId, fee.Amount);
            // The stored procedure validates member ownership, role and effective fee.
            operation = "SQL order persistence";
            var id = await _paymentRepository.SaveRazorpayOrderAsync(new RazorpayOrderDTO
            {
                MemberId = memberId,
                UserId = userId,
                RoleId = roleId,
                FeeId = fee.FeeId,
                RazorpayOrderId = order.OrderId,
                Amount = fee.Amount,
                AmountInPaise = order.Amount,
                Currency = order.Currency
            });
            if (id <= 0)
            {
                _logger.LogError("Create-order SQL persistence returned no saved order ID.");
                return StatusCode(500, new ApiResponse<object> { Success = false, Message = "Order could not be saved." });
            }
            order.FeeId = fee.FeeId;
            return Ok(new ApiResponse<object> { Success = true, Message = "Order created successfully", Data = order });
        }
        catch (Exception exception)
        {
            _logger.LogError(exception, "Create-order failed during {Operation}.", operation);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = "Unable to create payment order." });
        }
    }

    [HttpPost("resume-order")]
    [Authorize(Policy = "MembershipPaymentPolicy")]
    public async Task<ActionResult<ApiResponse<object>>> ResumePendingOrder([FromBody] RazorpayOrderRequest request)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        if (!TryGetMembershipDetails(out var memberId, out var roleId)) return Forbid();
        if (request.MemberId != memberId || request.RoleId != roleId) return Forbid();
        var orderId = request.ExistingOrderId;
        if (string.IsNullOrWhiteSpace(orderId) || orderId.Length > 100)
            return BadRequest(new ApiResponse<object> { Success = false, Message = "Invalid pending order." });

        try
        {
            var saved = await _paymentRepository.GetRazorpayOrderAsync(orderId, userId);
            if (saved is null || saved.UserId != userId || saved.MemberId != memberId ||
                saved.RoleId != roleId || !string.Equals(saved.RazorpayOrderId, orderId, StringComparison.Ordinal))
            {
                return NotFound(new ApiResponse<object> { Success = false, Message = "Pending order not found." });
            }

            var gateway = _razorpayService.FetchOrder(orderId);
            if (!string.Equals(gateway.OrderId, orderId, StringComparison.Ordinal) ||
                saved.AmountInPaise <= 0 || gateway.Amount != saved.AmountInPaise ||
                saved.Currency != "INR" || gateway.Currency != saved.Currency)
            {
                return Conflict(new ApiResponse<object> { Success = false, Message = "Order details could not be confirmed." });
            }

            var unpaid = !saved.PaymentDate.HasValue && string.IsNullOrEmpty(saved.RazorpayPaymentId) &&
                gateway.AmountPaid == 0 && gateway.AmountDue == saved.AmountInPaise;
            if (!(unpaid && gateway.Status == "created" && gateway.Attempts == 0))
            {
                var payments = _razorpayService.FetchOrderPayments(orderId);
                if (payments.Any(payment => payment.OrderId != orderId || payment.Currency != saved.Currency ||
                    string.IsNullOrWhiteSpace(payment.PaymentId)))
                {
                    return Conflict(new ApiResponse<object> { Success = false, Message = "Order payments could not be confirmed." });
                }

                var captured = payments.Where(payment => payment.Captured == true || payment.Status == "captured").ToArray();
                if (captured.Length == 1 && IsValidRazorpayPayment(saved, captured[0], gateway) &&
                    (string.IsNullOrEmpty(saved.RazorpayPaymentId) || saved.RazorpayPaymentId == captured[0].PaymentId))
                {
                    var completed = await CompleteVerifiedMembershipPayment(saved, captured[0]);
                    if (completed.Value is ApiResponse<MembershipPaymentReceiptDTO> { Success: true, Data: { } receipt })
                    {
                        return Ok(new ApiResponse<object>
                        {
                            Success = true,
                            Message = "Existing payment verified.",
                            Data = new { Receipt = receipt }
                        });
                    }
                    return completed;
                }

                // An incomplete list or any non-failed attempt can still become payable.
                if (!unpaid || gateway.Status != "attempted" || gateway.Attempts is not > 0 ||
                    payments.Count != gateway.Attempts ||
                    payments.Select(payment => payment.PaymentId).Distinct(StringComparer.Ordinal).Count() != payments.Count ||
                    payments.Any(payment => payment.Status != "failed" || payment.Captured != false))
                {
                    return Conflict(new ApiResponse<object>
                    {
                        Success = false,
                        Message = "Payment status is pending. Check again before paying."
                    });
                }
            }

            var keyId = HttpContext.RequestServices.GetRequiredService<IConfiguration>()["Razorpay:KeyId"];
            if (string.IsNullOrWhiteSpace(keyId))
                return StatusCode(500, new ApiResponse<object> { Success = false, Message = "Checkout is unavailable." });

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Message = "Pending order can be resumed.",
                Data = new RazorpayOrderResponse
                {
                    OrderId = saved.RazorpayOrderId,
                    KeyId = keyId,
                    Amount = saved.AmountInPaise,
                    FeeId = saved.FeeId,
                    Currency = "INR"
                }
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(502, new ApiResponse<object> { Success = false, Message = "Unable to confirm the pending order with Razorpay." });
        }
    }


    [HttpPost("verify-payment")]
    [Authorize(Policy = "MembershipPaymentPolicy")]
    public async Task<ActionResult<ApiResponse<MembershipPaymentReceiptDTO>>> VerifyPayment([FromBody] RazorpayVerifyRequest request)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        if (!TryGetMembershipDetails(out var memberId, out var roleId)) return Forbid();
        if (string.IsNullOrWhiteSpace(request.RazorpayOrderId) ||
            string.IsNullOrWhiteSpace(request.RazorpayPaymentId) ||
            string.IsNullOrWhiteSpace(request.RazorpaySignature))
            return BadRequest(new ApiResponse<object> { Success = false, Message = "Payment details are required." });
        try
        {
            var order = await _paymentRepository.GetRazorpayOrderAsync(request.RazorpayOrderId, userId);
            if (order == null) return NotFound(new ApiResponse<object> { Success = false, Message = "Order not found." });
            if (order.MemberId != memberId || order.UserId != userId || order.RoleId != roleId)
                return StatusCode(403, new ApiResponse<object> { Success = false, Message = "You cannot verify this payment." });
            if (!_razorpayService.VerifySignature(request, order.RazorpayOrderId))
                return BadRequest(new ApiResponse<object> { Success = false, Message = "Invalid payment signature." });
            var payment = _razorpayService.FetchPayment(
                request.RazorpayPaymentId);

            // A signed attempt can fail later. Reconciliation still checks the whole order.
            if (payment.PaymentId == request.RazorpayPaymentId &&
                payment.OrderId == order.RazorpayOrderId && payment.Currency == order.Currency &&
                payment.Status == "failed" && payment.Captured == false)
            {
                return UnprocessableEntity(new { Success = false, Code = "payment_attempt_failed" });
            }

            // Validate actual Razorpay order and captured payment

            var razorpayOrder = _razorpayService.FetchOrder(
                order.RazorpayOrderId);

            if (payment.PaymentId != request.RazorpayPaymentId ||
     !IsValidRazorpayPayment(order, payment, razorpayOrder))
            {
                return BadRequest(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Razorpay payment or order validation failed."
                });
            }
            return await CompleteVerifiedMembershipPayment(order, payment);
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = "Unable to verify payment. Retry verification, not payment." });
        }
    }

    private async Task<ObjectResult> CompleteVerifiedMembershipPayment(
        RazorpayOrderDTO order, RazorpayCapturedPaymentDTO payment)
    {
        var result = await _paymentRepository
            .CompleteRazorpayPaymentAsync(
                order.RazorpayOrderId,
                payment.PaymentId,
                order.UserId,
                order.AmountInPaise,
                payment);
        if (!result.Success)
            return Conflict(new ApiResponse<object> { Success = false, Message = "Payment could not be recorded. Contact support before retrying payment." });
        var recordedDate = order.PaymentDate;
        if (recordedDate is null)
        {
            var recordedOrder = await _paymentRepository.GetRazorpayOrderAsync(order.RazorpayOrderId, order.UserId);
            recordedDate = recordedOrder?.PaymentDate;
        }
        if (recordedDate is null && result.PaymentId is int paymentId)
        {
            var history = await _paymentRepository.GetPaymentHistoryAsync(order.MemberId);
            recordedDate = history.Find(entry => entry.PaymentId == paymentId)?.PaymentDate;
        }

        var member = await _memberRepository.GetMemberProfileAsync(order.MemberId);
        var membershipStatus = member?.MembershipStatus;
        return Ok(new ApiResponse<MembershipPaymentReceiptDTO>
        {
            Success = true,
            Message = "Payment verified successfully",
            Data = new MembershipPaymentReceiptDTO
            {
                PaymentId = result.PaymentId,
                MemberId = order.MemberId,
                AlreadyProcessed = result.AlreadyProcessed,
                FullName = member?.FullName ?? result.FullName,
                AmountInPaise = payment.Amount,
                RazorpayPaymentId = payment.PaymentId,
                PaymentDate = recordedDate is DateTime date
                    ? DateTime.SpecifyKind(date, DateTimeKind.Utc)
                    : payment.RazorpayCreatedDate,
                PaymentStatus = payment.Status,
                MembershipStatus = membershipStatus,
                MembershipNumber = string.Equals(membershipStatus, "Active", StringComparison.OrdinalIgnoreCase)
                    ? member?.MembershipNumber ?? result.MembershipNumber
                    : null
            }
        });
    }

    [HttpGet("check-razorpay-payment/{paymentId}")]
    [Authorize(Roles = "Admin")]

    public IActionResult CheckRazorpayPayment(string paymentId)
    {
        try
        {
            var payment = _razorpayService.FetchPayment(paymentId);

            return Ok(new
            {
                success = true,
                data = payment
            });
        }
        catch (Exception ex)
        {
            var logger = HttpContext.RequestServices
                .GetRequiredService<ILogger<PaymentController>>();

            logger.LogError(
                ex,
                "Unable to fetch Razorpay payment.");

            return StatusCode(500, new
            {
                success = false,
                message = "Unable to fetch Razorpay payment."
            });
        }
    }  // ==========================================
       // RECOVER EXISTING RAZORPAY PAYMENT
       // ADMIN ONLY
       // ==========================================

    [HttpPost("recover-payment")]
    [Authorize(Roles = "Admin")]
    // [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object>>> RecoverPayment(
     [FromBody] RazorpayRecoveryRequest request)
    {
        if (!TryGetUserId(out var adminUserId))
            return Unauthorized();

        var logger = HttpContext.RequestServices
            .GetRequiredService<ILogger<PaymentController>>();

        try
        {
            // 1. Retrieve existing database order

            var order = await _paymentRepository
                .GetRazorpayOrderAsync(
                    request.RazorpayOrderId,
                    request.UserId);

            if (order == null)
            {
                return NotFound(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Razorpay order not found."
                });
            }

            // 2. Validate member and user

            if (order.MemberId != request.MemberId ||
                order.UserId != request.UserId ||
                order.RazorpayOrderId != request.RazorpayOrderId ||
                !new[] { 2, 5, 6, 7 }.Contains(order.RoleId))
            {
                return BadRequest(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Invalid member or order details."
                });
            }

            // 3. Prevent conflicting payment references

            if (!string.IsNullOrWhiteSpace(order.RazorpayPaymentId) &&
                order.RazorpayPaymentId != request.RazorpayPaymentId)
            {
                return Conflict(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Order has a different payment reference."
                });
            }

            // 4. Fetch actual payment from Razorpay

            var payment = _razorpayService.FetchPayment(
                request.RazorpayPaymentId);

            // 5. Validate payment ID

            if (payment.PaymentId != request.RazorpayPaymentId)
            {
                return BadRequest(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Payment ID mismatch."
                });
            }

            // 6. Validate Razorpay order ID

            if (payment.OrderId != order.RazorpayOrderId)
            {
                return BadRequest(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Razorpay order ID mismatch."
                });
            }

            // 7. Fetch original Razorpay order details

            var razorpayOrder = _razorpayService.FetchOrder(
                order.RazorpayOrderId);

            // 8. Validate captured payment, order,
            // currency and customer-paid Razorpay charges

            if (!IsValidRazorpayPayment(
                    order,
                    payment,
                    razorpayOrder))
            {
                logger.LogWarning(
                    "Razorpay validation failed. " +
                    "OrderId: {OrderId}, " +
                    "ExpectedAmount: {ExpectedAmount}, " +
                    "PaidAmount: {PaidAmount}, " +
                    "Fee: {Fee}, Tax: {Tax}, " +
                    "OrderStatus: {OrderStatus}, " +
                    "PaymentStatus: {PaymentStatus}",
                    order.RazorpayOrderId,
                    order.AmountInPaise,
                    payment.Amount,
                    payment.Fee,
                    payment.Tax,
                    razorpayOrder.Status,
                    payment.Status);

                return BadRequest(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Razorpay payment or order validation failed."
                });
            }

            // 9. Complete verified payment in database

            var result = await _paymentRepository
                .CompleteRazorpayPaymentAsync(
                    order.RazorpayOrderId,
                    payment.PaymentId,
                    order.UserId,
                    order.AmountInPaise,
                    payment);

            if (!result.Success)
            {
                logger.LogWarning(
                    "Payment recovery failed. " +
                    "OrderId: {OrderId}, Reason: {Reason}",
                    order.RazorpayOrderId,
                    result.Message);

                return Conflict(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Payment could not be recorded. Check server logs."
                });
            }

            // 10. Log successful recovery

            logger.LogInformation(
                "Payment recovered. AdminUserId: {AdminUserId}, " +
                "MemberId: {MemberId}, OrderId: {OrderId}, " +
                "AlreadyProcessed: {AlreadyProcessed}",
                adminUserId,
                order.MemberId,
                order.RazorpayOrderId,
                result.AlreadyProcessed);

            // 11. Return success response

            return Ok(new ApiResponse<object>
            {
                Success = true,

                Message = result.AlreadyProcessed
                    ? "Payment already processed."
                    : "Payment recovered successfully.",

                Data = new
                {
                    result.PaymentId,
                    result.MemberId,
                    result.AlreadyProcessed,
                    result.MembershipNumber,

                    RazorpayOrderId = order.RazorpayOrderId,
                    RazorpayPaymentId = payment.PaymentId,

                    // Original membership fee
                    Amount = order.Amount,

                    // Actual amount paid by customer
                    PaidAmount = payment.PaidAmount,

                    RazorpayFee = payment.RazorpayFee,
                    GST = payment.GST,

                    PaymentMethod = payment.Method,
                    BankRRN = payment.BankRRN,

                    Currency = payment.Currency,
                    RazorpayStatus = payment.Status
                }
            });
        }
        catch (Exception ex)
        {
            logger.LogError(
                ex,
                "Payment recovery error. AdminUserId: {AdminUserId}, " +
                "MemberId: {MemberId}, OrderId: {OrderId}",
                adminUserId,
                request.MemberId,
                request.RazorpayOrderId);

            return StatusCode(500, new ApiResponse<object>
            {
                Success = false,
                Message = "Unable to recover payment. Check server logs."
            });
        }
    }
    // Legacy QR routes disabled until a verified QR workflow is implemented.
    [HttpPost("generate-qr")]
    public IActionResult GenerateQRCode([FromBody] QRPaymentDTO request) =>
        StatusCode(410, new ApiResponse<object> { Success = false, Message = "Use Razorpay checkout." });

    [HttpPost("confirm-qr-payment")]
    public IActionResult ConfirmQRPayment([FromBody] QRPaymentConfirmDTO request) =>
        StatusCode(410, new ApiResponse<object> { Success = false, Message = "Use Razorpay payment verification." });

    [HttpGet("history/{memberId}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<List<PaymentHistoryDTO>>>> GetPaymentHistory(int memberId)
    {
        try
        {
            var payments = await _paymentRepository.GetPaymentHistoryAsync(memberId);
            return Ok(new ApiResponse<List<PaymentHistoryDTO>> { Success = true, Data = payments });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<PaymentHistoryDTO>> { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpGet("all")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<List<PaymentAllDTO>>>> GetAllPayments(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 50)
    {
        try
        {
            var payments = await _paymentRepository.GetAllPaymentsAsync(pageNumber, pageSize);
            return Ok(new ApiResponse<List<PaymentAllDTO>> { Success = true, Data = payments });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<PaymentAllDTO>> { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpGet("latest-fee")]
    [Authorize(Roles = "Admin")]
    // [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<MembershipFeeDTO>>> GetLatestFee()
    {
        try
        {
            var fee = await _paymentRepository.GetLatestFeeAsync();
            if (fee != null)
                return Ok(new ApiResponse<MembershipFeeDTO> { Success = true, Data = fee });

            return Ok(new ApiResponse<MembershipFeeDTO> { Success = false, Message = "No fee currently set. Please contact admin." });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<MembershipFeeDTO> { Success = false, Message = GenericErrorMessage });
        }
    }

    // Returns the fee that is active today for the given category.
    // A fee scheduled for a future date becomes active on that date.
    [HttpGet("current-fee/{roleId}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<MembershipFeeDTO>>> GetCurrentFee(int roleId)
    {
        try
        {
            var fee = await _paymentRepository.GetCurrentFeeAsync(roleId);
            if (fee != null)
                return Ok(new ApiResponse<MembershipFeeDTO> { Success = true, Data = fee });

            return Ok(new ApiResponse<MembershipFeeDTO> { Success = false, Message = "No active fee found for this category" });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<MembershipFeeDTO> { Success = false, Message = GenericErrorMessage });
        }
    }

    // Returns the active fee for all categories in one call.
    // Used by MembershipBenefitsScreen to show live DB-driven prices.
    [HttpGet("current-fees")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<List<MembershipFeeDTO>>>> GetAllCurrentFees()
    {
        try
        {
            var fees = await _paymentRepository.GetAllCurrentFeesAsync();
            return Ok(new ApiResponse<List<MembershipFeeDTO>> { Success = true, Data = fees });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<MembershipFeeDTO>> { Success = false, Message = GenericErrorMessage });
        }
    }

    // CHANGED: validates the input, then sets or schedules the fee.
    // SetFeeDTO must include RoleId, Amount and EffectiveFrom.
    // EffectiveFrom = today  -> active immediately.
    // EffectiveFrom = future -> the current fee stays active until that date.
    [HttpPost("set-fee")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> SetMembershipFee([FromBody] SetFeeDTO request)
    {
        if (request == null || !FeeRoleIds.Contains(request.RoleId))
            return BadRequest(new ApiResponse<object> { Success = false, Message = "Invalid membership category." });

        if (request.Amount <= 0 || request.Amount > 1_000_000 ||
            decimal.Round(request.Amount, 2) != request.Amount)
            return BadRequest(new ApiResponse<object> { Success = false, Message = "Enter a valid amount (up to 2 decimal places)." });

        if (request.EffectiveFrom.Year < 2000)
            return BadRequest(new ApiResponse<object> { Success = false, Message = "Enter a valid effective date." });

        try
        {
            var userId = int.Parse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? "0");
            var (feeId, message) = await _paymentRepository.SetFeeAsync(request.RoleId, request.Amount, request.EffectiveFrom.Date, userId);

            return Ok(new ApiResponse<object>
            {
                Success = feeId > 0,
                Message = message,
                Data = new { FeeId = feeId }
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Set-fee failed for RoleId {RoleId}.", request.RoleId);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    // Never activate an account using a client-supplied transaction reference.
    [HttpPost("register-payment")]
    public IActionResult RegisterPayment([FromBody] RegistrationPaymentDTO request) =>
        StatusCode(410, new ApiResponse<object> { Success = false, Message = "Use verified Razorpay checkout." });

    // Existing JSON endpoint — keep this if you still want an in-app preview table.
    [HttpGet("report")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<List<PaymentReportRowDTO>>>> GetPaymentReport(
    [FromQuery] int startMonth,
    [FromQuery] int startYear,
    [FromQuery] int endMonth,
    [FromQuery] int endYear,
    [FromQuery] int? clubId = null)
    {
        try
        {
            var assignedClubId = await GetAdminClubIdAsync();
            if (assignedClubId is null)
                return BadRequest(new ApiResponse<List<PaymentReportRowDTO>> { Success = false, Message = "No club is assigned to this admin." });
            if (clubId is > 0 && clubId != assignedClubId)
                return Forbid();

            if (startMonth < 1 || startMonth > 12 || endMonth < 1 || endMonth > 12)
                return BadRequest(new ApiResponse<List<PaymentReportRowDTO>> { Success = false, Message = "Month must be between 1 and 12" });

            var startDate = new DateTime(startYear, startMonth, 1);
            var endDate = new DateTime(endYear, endMonth, 1).AddMonths(1).AddDays(-1);

            if (endDate < startDate)
                return BadRequest(new ApiResponse<List<PaymentReportRowDTO>> { Success = false, Message = "End date must be on or after start date" });

            var rows = await _paymentRepository.GetPaymentReportByClubAsync(assignedClubId.Value, startDate, endDate);
            return Ok(new ApiResponse<List<PaymentReportRowDTO>> { Success = true, Data = rows });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<PaymentReportRowDTO>> { Success = false, Message = GenericErrorMessage });
        }
    }

    // NEW — builds the .xlsx server-side and returns it as a downloadable file.
    [HttpGet("report/excel")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DownloadPaymentReportExcel(
     [FromQuery] int startMonth,
     [FromQuery] int startYear,
     [FromQuery] int endMonth,
     [FromQuery] int endYear,
     [FromQuery] int? clubId = null)
    {
        var assignedClubId = await GetAdminClubIdAsync();
        if (assignedClubId is null)
            return BadRequest("No club is assigned to this admin.");
        if (clubId is > 0 && clubId != assignedClubId)
            return Forbid();

        if (startMonth < 1 || startMonth > 12 || endMonth < 1 || endMonth > 12)
            return BadRequest("Month must be between 1 and 12");

        var startDate = new DateTime(startYear, startMonth, 1);
        var endDate = new DateTime(endYear, endMonth, 1).AddMonths(1).AddDays(-1); // last day of end month

        if (endDate < startDate)
            return BadRequest("End date must be on or after start date");

        try
        {
            var rows = await _paymentRepository.GetPaymentReportByClubAsync(assignedClubId.Value, startDate, endDate);
            var clubName = rows.FirstOrDefault()?.ClubName ?? "Unknown Club";

            using var workbook = new XLWorkbook();
            var sheet = workbook.Worksheets.Add("Payment Report");
            sheet.Range("A1:F1").Merge();
            sheet.Cell("A1").Value = "IME Membership Payment Report";
            sheet.Cell("A1").Style.Font.Bold = true;
            sheet.Cell("A1").Style.Font.FontSize = 14;
            sheet.Cell("A1").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            sheet.Row(1).Height = 24;
            sheet.Range("A2:F2").Merge();
            sheet.Cell("A2").Value = $"{clubName} ({startDate:MMM yyyy} – {endDate:MMM yyyy})";
            //sheet.Cell("A2").Style.Font.Italic = true;
            sheet.Cell("A2").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;

            var headers = new[] { "S.No", "Name", "Joining Date", "Payment ID", "Payment Date", "Payment Amount" };
            for (int i = 0; i < headers.Length; i++)
            {
                var cell = sheet.Cell(3, i + 1);
                cell.Value = headers[i];
                cell.Style.Font.Bold = true;
                cell.Style.Font.FontColor = XLColor.White;
                cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#1E3A5F");
                cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            }

            int row = 4;
            decimal total = 0;
            foreach (var r in rows)
            {
                sheet.Cell(row, 1).Value = r.SNo;
                sheet.Cell(row, 1).Style.NumberFormat.Format = "0";
                sheet.Cell(row, 2).Value = r.Name;
                sheet.Cell(row, 3).Value = r.JoiningDate?.ToString("dd-MMM-yyyy") ?? "";
                sheet.Cell(row, 4).Value = r.PaymentId;
                sheet.Cell(row, 5).Value = r.PaymentDate.ToString("dd-MMM-yyyy");
                sheet.Cell(row, 6).Value = r.PaymentAmount;
                sheet.Cell(row, 6).Style.NumberFormat.Format = "#,##0.00";
                for (int c = 1; c <= 6; c++)
                    sheet.Cell(row, c).Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
                total += r.PaymentAmount;
                row++;
            }

            sheet.Cell(row, 5).Value = "Total Amount";
            sheet.Cell(row, 5).Style.Font.Bold = true;
            sheet.Cell(row, 6).Value = total;
            sheet.Cell(row, 6).Style.Font.Bold = true;
            sheet.Cell(row, 6).Style.NumberFormat.Format = "#,##0.00";
            sheet.Cell(row, 6).Style.Border.TopBorder = XLBorderStyleValues.Thin;
            sheet.Cell(row, 5).Style.Border.TopBorder = XLBorderStyleValues.Thin;

            sheet.Columns().AdjustToContents();
            sheet.Column(1).Width = Math.Max(sheet.Column(1).Width, 8);
            sheet.SheetView.FreezeRows(3);

            using var stream = new MemoryStream();
            workbook.SaveAs(stream);
            var content = stream.ToArray();
            var fileName = $"IME_PaymentReport_{startDate:yyyyMM}_{endDate:yyyyMM}.xlsx";
            return File(
                content,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                fileName
            );
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    private async Task<int?> GetAdminClubIdAsync()
    {
        if (!TryGetUserId(out var userId))
            return null;

        var dbContext = HttpContext.RequestServices.GetRequiredService<IME.Infrastructure.Data.DatabaseContext>();
        using var connection = await dbContext.CreateOpenConnectionAsync();
        using var command = dbContext.CreateCommand(
            "SELECT ClubId FROM dbo.tbl_Members WHERE UserId = @UserId",
            connection);
        command.Parameters.AddWithValue("@UserId", userId);

        var result = await command.ExecuteScalarAsync();
        return result is null || result == DBNull.Value
            ? null
            : Convert.ToInt32(result, CultureInfo.InvariantCulture);
    }


    [HttpGet("member-history/{memberId}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> GetMemberPaymentHistory(int memberId)
    {
        try
        {
            var membership = await _paymentRepository.GetMemberMembershipPaymentHistoryAsync(memberId);
            var fundraise = await _paymentRepository.GetMemberFundraisePaymentHistoryAsync(memberId);
            var member = await _memberRepository.GetMemberProfileAsync(memberId);

            if (member != null)
            {
                foreach (var payment in membership)
                {
                    if (!string.IsNullOrWhiteSpace(member.MembershipNumber))
                        payment.MembershipNumber = member.MembershipNumber;

                    if (!string.IsNullOrWhiteSpace(member.MembershipStatus))
                        payment.MembershipStatus = member.MembershipStatus;
                }
            }

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Data = new
                {
                    MembershipPayments = membership,
                    FundraisePayments = fundraise
                }
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpGet("member-history/{memberId}/excel")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DownloadMemberPaymentHistoryExcel(int memberId)
    {
        try
        {
            var membership = await _paymentRepository.GetMemberMembershipPaymentHistoryAsync(memberId);
            var fundraise = await _paymentRepository.GetMemberFundraisePaymentHistoryAsync(memberId);

            using var workbook = new XLWorkbook();

            // ── Sheet 1: Membership Payments ──
            var sheet1 = workbook.Worksheets.Add("Membership Payments");
            sheet1.Range("A1:E1").Merge();
            sheet1.Cell("A1").Value = "IME Membership Payment History";
            sheet1.Cell("A1").Style.Font.Bold = true;
            sheet1.Cell("A1").Style.Font.FontSize = 14;
            sheet1.Cell("A1").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            sheet1.Row(1).Height = 24;

            var headers1 = new[] { "S.No", "Club Name", "Payment Date", "Payment ID", "Amount" };
            for (int i = 0; i < headers1.Length; i++)
            {
                var cell = sheet1.Cell(2, i + 1);
                cell.Value = headers1[i];
                cell.Style.Font.Bold = true;
                cell.Style.Font.FontColor = XLColor.White;
                cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#1E3A5F");
                cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            }

            int r1 = 3;
            decimal total1 = 0;
            foreach (var row in membership)
            {
                sheet1.Cell(r1, 1).Value = row.SNo;
                sheet1.Cell(r1, 1).Style.NumberFormat.Format = "0";

                sheet1.Cell(r1, 2).Value = row.ClubName;
                sheet1.Cell(r1, 3).Value = row.PaymentDate.ToString("dd-MMM-yyyy");
                sheet1.Cell(r1, 4).Value = row.PaymentId;
                sheet1.Cell(r1, 5).Value = row.Amount;
                sheet1.Cell(r1, 5).Style.NumberFormat.Format = "#,##0.00";
                for (int c = 1; c <= 5; c++)
                    sheet1.Cell(r1, c).Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
                total1 += row.Amount;
                r1++;
            }
            sheet1.Cell(r1, 4).Value = "Total Amount";
            sheet1.Cell(r1, 4).Style.Font.Bold = true;
            sheet1.Cell(r1, 5).Value = total1;
            sheet1.Cell(r1, 5).Style.Font.Bold = true;
            sheet1.Cell(r1, 5).Style.NumberFormat.Format = "#,##0.00";
            sheet1.Columns().AdjustToContents();
            sheet1.Column(1).Width = Math.Max(sheet1.Column(1).Width, 8);   // S.No column floor
            sheet1.SheetView.FreezeRows(2);

            // ── Sheet 2: Fundraise Payments ──
            var sheet2 = workbook.Worksheets.Add("Fundraise Payments");
            sheet2.Range("A1:E1").Merge();
            sheet2.Cell("A1").Value = "IME Fundraise Payment History";
            sheet2.Cell("A1").Style.Font.Bold = true;
            sheet2.Cell("A1").Style.Font.FontSize = 14;
            sheet2.Cell("A1").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            sheet2.Row(1).Height = 24;

            var headers2 = new[] { "S.No", "Fund Name", "Payment Date", "Payment ID", "Amount" };
            for (int i = 0; i < headers2.Length; i++)
            {
                var cell = sheet2.Cell(2, i + 1);
                cell.Value = headers2[i];
                cell.Style.Font.Bold = true;
                cell.Style.Font.FontColor = XLColor.White;
                cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#1E3A5F");
                cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            }

            int r2 = 3;
            decimal total2 = 0;
            foreach (var row in fundraise)
            {
                sheet2.Cell(r2, 1).Value = row.SNo;
                sheet2.Cell(r2, 1).Style.NumberFormat.Format = "0";
                sheet2.Cell(r2, 2).Value = row.FundName;
                sheet2.Cell(r2, 3).Value = row.PaymentDate.ToString("dd-MMM-yyyy");
                sheet2.Cell(r2, 4).Value = row.PaymentId;
                sheet2.Cell(r2, 5).Value = row.Amount;
                sheet2.Cell(r2, 5).Style.NumberFormat.Format = "#,##0.00";
                for (int c = 1; c <= 5; c++)
                    sheet2.Cell(r2, c).Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
                total2 += row.Amount;
                r2++;
            }
            sheet2.Cell(r2, 4).Value = "Total Amount";
            sheet2.Cell(r2, 4).Style.Font.Bold = true;
            sheet2.Cell(r2, 5).Value = total2;
            sheet2.Cell(r2, 5).Style.Font.Bold = true;
            sheet2.Cell(r2, 5).Style.NumberFormat.Format = "#,##0.00";
            sheet2.Columns().AdjustToContents();
            sheet2.Column(2).Width = Math.Max(sheet2.Column(2).Width, 8);
            sheet2.SheetView.FreezeRows(2);

            using var stream = new MemoryStream();
            workbook.SaveAs(stream);
            var content = stream.ToArray();
            var fileName = $"IME_PaymentHistory_Member{memberId}_{DateTime.Now:yyyyMMdd}.xlsx";
            return File(content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    // ==========================================
    // FETCH RAZORPAY ORDER DETAILS
    // ADMIN ONLY
    // ==========================================

    [HttpGet("check-razorpay-order/{orderId}")]
    [AllowAnonymous]
    public IActionResult CheckRazorpayOrder(string orderId)
    {
        try
        {
            var order = _razorpayService.FetchOrder(orderId);

            return Ok(new
            {
                success = true,
                data = order
            });
        }
        catch (Exception ex)
        {
            var logger = HttpContext.RequestServices
                .GetRequiredService<ILogger<PaymentController>>();

            logger.LogError(
                ex,
                "Unable to fetch Razorpay order.");

            return StatusCode(500, new
            {
                success = false,
                message = "Unable to fetch Razorpay order."
            });
        }

    }

}