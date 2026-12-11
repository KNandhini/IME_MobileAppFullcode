
using IME.Core.DTOs;
using IME.Core.Interfaces;
using Microsoft.Extensions.Configuration;
using Razorpay.Api;
using System.Security.Cryptography;
using System.Text;
using Newtonsoft.Json.Linq;

namespace IME.Infrastructure.Services;

public class RazorpayService : IRazorpayService
{
    private readonly string _keyId;
    private readonly string _keySecret;

    // ==========================================
    // CONSTRUCTOR
    // ==========================================

    public RazorpayService(IConfiguration configuration)
    {
        _keyId = configuration["Razorpay:KeyId"]
            ?? throw new InvalidOperationException(
                "Razorpay KeyId is missing.");

        _keySecret = configuration["Razorpay:KeySecret"]
            ?? throw new InvalidOperationException(
                "Razorpay KeySecret is missing.");

        if (string.IsNullOrWhiteSpace(_keyId) ||
            string.IsNullOrWhiteSpace(_keySecret))
        {
            throw new InvalidOperationException(
                "Razorpay credentials are not configured.");
        }

        // Log mode only. Never log the secret.
        Console.WriteLine(
            $"Razorpay Mode: {(_keyId.StartsWith("rzp_live_")
                ? "LIVE"
                : "TEST/UNKNOWN")}");
    }

    // ==========================================
    // 1. CREATE RAZORPAY ORDER
    // ==========================================

    public RazorpayOrderResponse CreateOrder(
        int memberId,
        decimal amount)
    {
        if (amount <= 0)
        {
            throw new ArgumentException(
                "Invalid payment amount.");
        }

        if (amount * 100 != decimal.Truncate(amount * 100))
        {
            throw new ArgumentException(
                "Amount cannot have more than two decimal places.");
        }

        long amountInPaise = checked((long)(amount * 100));

        var client = new RazorpayClient(
            _keyId,
            _keySecret);

        string receipt =
            $"M{memberId}_{Guid.NewGuid():N}";

        if (receipt.Length > 40)
        {
            receipt = receipt.Substring(0, 40);
        }

        var options = new Dictionary<string, object>
        {
            { "amount", amountInPaise },
            { "currency", "INR" },
            { "receipt", receipt },
            { "partial_payment", false }
        };

        Order order = client.Order.Create(options);

        return new RazorpayOrderResponse
        {
            OrderId = Convert.ToString(order["id"])
                ?? throw new InvalidOperationException(
                    "Razorpay order ID is missing."),

            KeyId = _keyId,

            Amount = amountInPaise,

            Currency = "INR"
        };
    }

    // ==========================================
    // 2. VERIFY RAZORPAY PAYMENT SIGNATURE
    // ==========================================

    public bool VerifySignature(
        RazorpayVerifyRequest request,
        string storedOrderId)
    {
        if (string.IsNullOrWhiteSpace(storedOrderId) ||
            string.IsNullOrWhiteSpace(request.RazorpayOrderId) ||
            string.IsNullOrWhiteSpace(request.RazorpayPaymentId) ||
            string.IsNullOrWhiteSpace(request.RazorpaySignature))
        {
            return false;
        }

        if (!string.Equals(
                storedOrderId,
                request.RazorpayOrderId,
                StringComparison.Ordinal))
        {
            return false;
        }

        string payload =
            $"{storedOrderId}|{request.RazorpayPaymentId}";

        using var hmac = new HMACSHA256(
            Encoding.UTF8.GetBytes(_keySecret));

        byte[] expectedHash = hmac.ComputeHash(
            Encoding.UTF8.GetBytes(payload));

        try
        {
            byte[] receivedHash = Convert.FromHexString(
                request.RazorpaySignature);

            return CryptographicOperations.FixedTimeEquals(
                expectedHash,
                receivedHash);
        }
        catch (FormatException)
        {
            return false;
        }
    }

    // ==========================================
    // 3. FETCH RAZORPAY PAYMENT DETAILS
    // ==========================================

    public RazorpayCapturedPaymentDTO FetchPayment(
        string paymentId)
    {
        if (string.IsNullOrWhiteSpace(paymentId))
        {
            throw new ArgumentException(
                "Payment ID is required.");
        }

        paymentId = paymentId.Trim();

        var client = new RazorpayClient(
            _keyId,
            _keySecret);

        return MapPayment(client.Payment.Fetch(paymentId));
    }

    public IReadOnlyList<RazorpayCapturedPaymentDTO> FetchOrderPayments(string orderId)
    {
        var client = new RazorpayClient(_keyId, _keySecret);
        return client.Order.Fetch(orderId).Payments().Select(MapPayment).ToArray();
    }

    private static RazorpayCapturedPaymentDTO MapPayment(Payment payment)
    {
        JObject data = JObject.FromObject(payment.Attributes);

        return new RazorpayCapturedPaymentDTO
        {
            PaymentId =
                data.Value<string>("id") ?? string.Empty,

            OrderId =
                data.Value<string>("order_id") ?? string.Empty,

            Amount =
                data.Value<long>("amount"),

            Currency =
                data.Value<string>("currency") ?? string.Empty,

            Status =
                data.Value<string>("status") ?? string.Empty,

            Fee =
                data.Value<long?>("fee"),

            Tax =
                data.Value<long?>("tax"),

            Method =
                data.Value<string>("method"),

            BankRRN =
                data.SelectToken("acquirer_data.rrn")
                    ?.ToString(),

            FeeBearer =
                data.Value<string>("fee_bearer"),

            CreatedAt =
                data.Value<long?>("created_at"),

            AmountRefunded =
                data.Value<long?>("amount_refunded"),

            Captured =
                data.Value<bool?>("captured")
        };
    }

    // ==========================================
    // 4. FETCH ORIGINAL RAZORPAY ORDER
    // NEW METHOD
    // ==========================================

    public RazorpayOrderDetailsDTO FetchOrder(string orderId)
    {
        if (string.IsNullOrWhiteSpace(orderId))
        {
            throw new ArgumentException("Order ID is required.");
        }

        var client = new RazorpayClient(_keyId, _keySecret);

        Order order = client.Order.Fetch(orderId.Trim());

        JObject data = JObject.FromObject(order.Attributes);

        return new RazorpayOrderDetailsDTO
        {
            OrderId = data.Value<string>("id") ?? string.Empty,

            Amount = data.Value<long?>("amount"),

            AmountPaid = data.Value<long?>("amount_paid"),

            AmountDue = data.Value<long?>("amount_due"),

            Currency = data.Value<string>("currency") ?? string.Empty,

            Status = data.Value<string>("status") ?? string.Empty,

            Attempts = data.Value<int?>("attempts"),

            Receipt = data.Value<string>("receipt"),

            CreatedAt = data.Value<long?>("created_at")
        };
    }
}