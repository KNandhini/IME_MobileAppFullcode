namespace IME.Core.DTOs;
using System.ComponentModel.DataAnnotations;


public class RazorpayOrderRequest
{
    public int MemberId { get; set; }
    public int RoleId { get; set; }
    public string? ExistingOrderId { get; set; }
}

public class RazorpayOrderResponse
{
    public string OrderId { get; set; } = string.Empty;
    public string KeyId { get; set; } = string.Empty;
    public long Amount { get; set; }
    public int FeeId { get; set; }
    public string Currency { get; set; } = "INR";
}

public class RazorpayVerifyRequest
{
    public string RazorpayOrderId { get; set; } = string.Empty;
    public string RazorpayPaymentId { get; set; } = string.Empty;
    public string RazorpaySignature { get; set; } = string.Empty;
}

public class RazorpayOrderDTO
{
    public int Id { get; set; }
    public int MemberId { get; set; }
    public int UserId { get; set; }
    public int RoleId { get; set; }
    public int FeeId { get; set; }

    public string RazorpayOrderId { get; set; } = string.Empty;
    public string? RazorpayPaymentId { get; set; }

    public decimal Amount { get; set; }
    public long AmountInPaise { get; set; }
    public string Currency { get; set; } = "INR";
    public string Status { get; set; } = string.Empty;

    public DateTime? PaymentDate { get; set; }
    public DateTime CreatedDate { get; set; }
    public DateTime? UpdatedDate { get; set; }
}

public class RazorpayPaymentResultDTO
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;

    public int? PaymentId { get; set; }
    public int? MemberId { get; set; }
    public int? UserId { get; set; }

    public string? Email { get; set; }
    public string? FullName { get; set; }
    public decimal? Amount { get; set; }

    public string? RazorpayOrderId { get; set; }
    public string? RazorpayPaymentId { get; set; }

    public bool AlreadyProcessed { get; set; }
    public string? MembershipNumber { get; set; }
}

public class MembershipPaymentReceiptDTO
{
    public int? PaymentId { get; set; }
    public int MemberId { get; set; }
    public bool AlreadyProcessed { get; set; }
    public string? FullName { get; set; }
    public long AmountInPaise { get; set; }
    public string RazorpayPaymentId { get; set; } = string.Empty;
    public DateTime? PaymentDate { get; set; }
    public string PaymentStatus { get; set; } = string.Empty;
    public string? MembershipStatus { get; set; }
    public string? MembershipNumber { get; set; }
}

public class RazorpayCapturedPaymentDTO
{
    public string PaymentId { get; set; } = string.Empty;

    public string OrderId { get; set; } = string.Empty;

    public long Amount { get; set; }

    public string Currency { get; set; } = string.Empty;

    public string Status { get; set; } = string.Empty;

    // Additional Razorpay payment details

    public long? Fee { get; set; }

    public long? Tax { get; set; }

    public string? Method { get; set; }

    public string? BankRRN { get; set; }

    public string? FeeBearer { get; set; }

    public long? CreatedAt { get; set; }

    public long? AmountRefunded { get; set; }

    public bool? Captured { get; set; }

    // Amount conversion from paise to rupees

    public decimal PaidAmount => Amount / 100m;

    public decimal? RazorpayFee => Fee / 100m;

    public decimal? GST => Tax / 100m;

    public DateTime? RazorpayCreatedDate =>
        CreatedAt.HasValue
            ? DateTimeOffset
                .FromUnixTimeSeconds(CreatedAt.Value)
                .UtcDateTime
            : null;
}
public class RazorpayOrderDetailsDTO
{
    public string OrderId { get; set; } = string.Empty;
    public long? Amount { get; set; }
    public long? AmountPaid { get; set; }
    public long? AmountDue { get; set; }
    public string Currency { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public int? Attempts { get; set; }
    public string? Receipt { get; set; }
    public long? CreatedAt { get; set; }
}
public class RazorpayRecoveryRequest
{
    [Range(1, int.MaxValue)]
    public int UserId { get; set; }

    [Range(1, int.MaxValue)]
    public int MemberId { get; set; }

    [Required]
    [MaxLength(100)]
    public string RazorpayOrderId { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string RazorpayPaymentId { get; set; } = string.Empty;
}