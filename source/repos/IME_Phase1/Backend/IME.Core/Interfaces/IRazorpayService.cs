using IME.Core.DTOs;

namespace IME.Core.Interfaces;

public interface IRazorpayService
{
    RazorpayOrderResponse CreateOrder(
        int memberId,
        decimal amount);

    bool VerifySignature(
        RazorpayVerifyRequest request,
        string storedOrderId);

    RazorpayCapturedPaymentDTO FetchPayment(
        string paymentId);
}