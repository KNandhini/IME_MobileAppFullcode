
using IME.Core.DTOs;

namespace IME.Core.Interfaces;

public interface IRazorpayService
{
    // Create Razorpay order
    RazorpayOrderResponse CreateOrder(
        int memberId,
        decimal amount);

    // Verify Razorpay payment signature
    bool VerifySignature(
        RazorpayVerifyRequest request,
        string storedOrderId);

    // Fetch captured payment details
    RazorpayCapturedPaymentDTO FetchPayment(
        string paymentId);

    // Fetch original Razorpay order details
    IReadOnlyList<RazorpayCapturedPaymentDTO> FetchOrderPayments(string orderId);

    RazorpayOrderDetailsDTO FetchOrder(
      string orderId);
}
