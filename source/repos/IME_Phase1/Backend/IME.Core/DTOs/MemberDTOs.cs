namespace IME.Core.DTOs;
public class MemberProfileDTO
{
    public int MemberId { get; set; }
    public int UserId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? Address { get; set; }
    public string? ContactNumber { get; set; }
    public string? Gender { get; set; }
    public int? Age { get; set; }
    public DateTime? DateOfBirth { get; set; }
    public string? Place { get; set; }
    public int? DesignationId { get; set; }
    public string? DesignationName { get; set; }
    public string? ProfilePhotoPath { get; set; }
    public string MembershipStatus { get; set; } = string.Empty;
    public string? Reason { get; set; }   // optional (only for Reject)
    public DateTime? CreatedDate { get; set; }
    public byte[]? ProfilePhoto { get; set; }
    public int? CountryId { get; set; }
    public string? CountryName { get; set; }
    public int? StateId { get; set; }
    public string? StateName { get; set; }
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public int? DistrictId { get; set; }
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public string? DistrictName { get; set; }
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public string? MembershipNumber { get; set; }
    public string? ClubId { get; set; }
    public string? ClubName { get; set; }
    public DateTime? GraceExpiryDate { get; set; }  // NEW

    // ── Occupation / Education (NEW) ──
    public string? Occupation { get; set; }           // Employed / Self Employed / Unemployed
    public string? OccupationDetails { get; set; }    // free-text, only relevant when Employed/Self Employed
    public string? Qualification { get; set; }

    public string? PANNumber { get; set; }
    // free-text educational qualification
}
public class UpdateMemberProfileDTO
{
    public byte[]? ProfilePhoto { get; set; }
    public string? FullName { get; set; }
    public string? Email { get; set; }  // ?
    public string? Address { get; set; }
    public string? ContactNumber { get; set; }
    public string? Gender { get; set; }
    public int? Age { get; set; }
    public DateTime? DateOfBirth { get; set; }  // ?
    public int? DesignationId { get; set; }
    public int? CountryId { get; set; }  // ?
    public int? DistrictId { get; set; }
    public int? StateId { get; set; }  // ?
    public string? ClubId { get; set; }  // ?
    public string? Place { get; set; }
    public string? ProfilePhotoPath { get; set; }

    // ── Occupation / Education (NEW) ──
    public string? Occupation { get; set; }
    public string? OccupationDetails { get; set; }
    public string? Qualification { get; set; }

    public string? PANNumber { get; set; }
}
public class PaymentHistoryDTO
{
    public int PaymentId { get; set; }
    public decimal Amount { get; set; }
    public DateTime PaymentDate { get; set; }
    public string? PaymentMode { get; set; }
    public string? TransactionReference { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTime? EffectiveFrom { get; set; }
    public DateTime? EffectiveTo { get; set; }
}
