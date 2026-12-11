using IME.Core.DTOs;

namespace IME.Core.Interfaces;

public interface IPaymentRepository
{
    Task<MembershipFeeDTO?> GetCurrentFeeAsync(int roleId);

    Task<List<MembershipFeeDTO>> GetAllCurrentFeesAsync();

    Task<MembershipFeeDTO?> GetLatestFeeAsync();

    Task<(int feeId, string message)> SetFeeAsync(
        int roleId,
        decimal amount,
        DateTime effectiveFrom,
        int createdBy);

    Task<int> CreatePaymentAsync(
        int memberId,
        int feeId,
        decimal amount,
        string paymentMode,
        string transactionRef,
        string status);

    Task<bool> UpdateMemberStatusAsync(
        int memberId,
        string status);

    Task<List<PaymentHistoryDTO>> GetPaymentHistoryAsync(
        int memberId);

    Task<List<PaymentAllDTO>> GetAllPaymentsAsync(
        int pageNumber,
        int pageSize);

    Task<(bool success, string email, string fullName, string error)>
        CompleteRegistrationPaymentAsync(
            int memberId,
            int userId,
            int feeId,
            decimal amount,
            string paymentMode,
            string transactionRef);

    Task<List<PaymentReportRowDTO>> GetPaymentReportByClubAsync(
        int clubId,
        DateTime startDate,
        DateTime endDate);

    Task<List<MemberMembershipPaymentRowDTO>>
        GetMemberMembershipPaymentHistoryAsync(int memberId);

    Task<List<MemberFundraisePaymentRowDTO>>
        GetMemberFundraisePaymentHistoryAsync(int memberId);

    // Razorpay Integration

    Task<int> SaveRazorpayOrderAsync(
        RazorpayOrderDTO order);

    Task<RazorpayOrderDTO?> GetRazorpayOrderAsync(
        string razorpayOrderId,
        int userId);

    Task<RazorpayPaymentResultDTO> CompleteRazorpayPaymentAsync(
        string razorpayOrderId,
        string razorpayPaymentId,
        int userId,
        long verifiedAmountInPaise,
        RazorpayCapturedPaymentDTO? payment = null);
}