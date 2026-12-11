namespace IME.Core.DTOs;

public class LoginRequestDTO
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public class LoginResponseDTO
{
    public int UserId { get; set; }
    public string Email { get; set; } = string.Empty;
    public int RoleId { get; set; }
    public string RoleName { get; set; } = string.Empty;
    public int? MemberId { get; set; }
    public string? FullName { get; set; }
    public string? ProfilePhotoPath { get; set; }
    public string Token { get; set; } = string.Empty;
    public DateTimeOffset ExpiresAt { get; set; }
    public string? MembershipStatus { get; set; }
    public DateTime? GraceExpiryDate { get; set; }
    public string? LoginStatus { get; set; }   // OK | PENDING_PAYMENT | GRACE_EXPIRED
    public string? ClubId { get; set; }
    public string? Occupation { get; set; }

    // Razorpay membership payment token
    public string? PaymentToken { get; set; }

    public DateTimeOffset? PaymentTokenExpiresAt { get; set; }


}

public class SignupRequestDTO
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? Address { get; set; }
    public string ContactNumber { get; set; } = string.Empty;
    public string Gender { get; set; } = string.Empty;
    public int Age { get; set; }
    public DateTime DateOfBirth { get; set; }
    public string Place { get; set; } = string.Empty;
    public int DesignationId { get; set; }
    public string? ProfilePhotoPath { get; set; }
    public int? CountryId { get; set; }
  
    public int? StateId { get; set; }
    public int? DistrictId { get; set; }
  
    public string? ClubId { get; set; }

    public string? Occupation { get; set; }
    public string? OccupationDetails { get; set; }
    public string? Qualification { get; set; }
    public string? PANNumber { get; set; }
    // NEW � comma-separated club ids, used when RoleId = 1 (Admin) and the
    // admin manages more than one club, e.g. "3,7,12".


    // NEW � 1 = Admin, 2 = Member. Defaults to 2 so the existing member
    // signup flow keeps working without sending this field at all.
    public int RoleId { get; set; } = 2;

}

public class ForgotPasswordRequestDTO
{
    public string Email { get; set; } = string.Empty;
    public DateTime DateOfBirth { get; set; }
}

public class ResetPasswordRequestDTO
{
    public int UserId { get; set; }
    public string NewPassword { get; set; } = string.Empty;
}
