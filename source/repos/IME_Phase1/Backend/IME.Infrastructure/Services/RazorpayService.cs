using IME.Core.DTOs;
using IME.Core.Interfaces;
using Microsoft.Extensions.Configuration;
using Razorpay.Api;
using System.Security.Cryptography;
using System.Text;

namespace IME.Infrastructure.Services;

public class RazorpayService : IRazorpayService
{
    private readonly string _keyId;
    private readonly string _keySecret;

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
    }

    // Create actual Razorpay order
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

    // Verify Razorpay signature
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

    // Fetch actual payment details from Razorpay
    public RazorpayCapturedPaymentDTO FetchPayment(
        string paymentId)
    {
        if (string.IsNullOrWhiteSpace(paymentId))
        {
            throw new ArgumentException(
                "Payment ID is required.");
        }

        var client = new RazorpayClient(
            _keyId,
            _keySecret);

        Payment payment = client.Payment.Fetch(paymentId);

        return new RazorpayCapturedPaymentDTO
        {
            PaymentId =
                Convert.ToString(payment["id"]) ?? string.Empty,

            OrderId =
                Convert.ToString(payment["order_id"]) ?? string.Empty,

            Amount =
                Convert.ToInt64(payment["amount"]),

            Currency =
                Convert.ToString(payment["currency"]) ?? string.Empty,

            Status =
                Convert.ToString(payment["status"]) ?? string.Empty
        };
    }
}