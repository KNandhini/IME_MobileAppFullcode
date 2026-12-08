namespace IME.Core.DTOs;

public class RazorpayOrderRequest
{
    public int MemberId { get; set; }
    public int RoleId { get; set; }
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
}

public class RazorpayCapturedPaymentDTO
{
    public string PaymentId { get; set; } = string.Empty;
    public string OrderId { get; set; } = string.Empty;
    public long Amount { get; set; }
    public string Currency { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
}