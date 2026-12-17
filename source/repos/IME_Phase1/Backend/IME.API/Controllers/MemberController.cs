using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Core.Models;
using IME.Infrastructure.Services;
using System.Data.SqlClient;

namespace IME.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class MemberController : BaseApiController
{
    private readonly IMemberRepository _memberRepository;
    private readonly EmailService _emailService;
    private readonly PasswordService _passwordService;
    private readonly IME.Infrastructure.Data.DatabaseContext _dbContext;

    public MemberController(IMemberRepository memberRepository, EmailService emailService,
        PasswordService passwordService, IME.Infrastructure.Data.DatabaseContext dbContext)
    {
        _memberRepository = memberRepository;
        _emailService = emailService;
        _passwordService = passwordService;
        _dbContext = dbContext;
    }

    [HttpGet("profile/{memberId}")]
    public async Task<ActionResult<ApiResponse<MemberProfileDTO>>> GetProfile(int memberId)
    {
        try
        {
            var member = await _memberRepository.GetMemberProfileAsync(memberId);

            if (member == null)
            {
                return NotFound(new ApiResponse<MemberProfileDTO>
                {
                    Success = false,
                    Message = "Member not found"
                });
            }

            var profileDTO = new MemberProfileDTO
            {
                MemberId = member.MemberId,
                UserId = member.UserId,
                Email = member.Email,
                FullName = member.FullName,
                Address = member.Address,
                ContactNumber = member.ContactNumber,
                Gender = member.Gender,
                Age = member.Age,
                DateOfBirth = member.DateOfBirth,
                Place = member.Place,
                DesignationId = member.DesignationId,

                ProfilePhotoPath = member.ProfilePhotoPath,

                // ? FIXED
                ProfilePhoto = member.ProfilePhoto,
                // ?? You missed this line also
                CountryId = member.CountryId,
                CountryName = member.CountryName,
                StateId = member.StateId,
                StateName = member.StateName,
                DistrictId = member.DistrictId,
                DistrictName = member.DistrictName,
                MembershipNumber = member.MembershipNumber,
                ClubId = member.ClubId,
                ClubName = member.ClubName,

                MembershipStatus = member.MembershipStatus,
                CreatedDate = member.CreatedDate,

                // ── Occupation / Education (NEW) ──
                Occupation = member.Occupation,
                OccupationDetails = member.OccupationDetails,
                Qualification = member.Qualification,
                PANNumber = member.PANNumber
            };

            return Ok(new ApiResponse<MemberProfileDTO>
            {
                Success = true,
                Data = profileDTO
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<MemberProfileDTO>
            {
                Success = false,
                Message = GenericErrorMessage
            });
        }
    }

    [HttpPut("profile/{memberId}")]
    public async Task<ActionResult<ApiResponse<object>>> UpdateProfile(int memberId, [FromBody] UpdateMemberProfileDTO request)
    {
        try
        {
            var isAdmin = User.IsInRole("Admin");
            if (request.ProfilePhoto != null && !isAdmin)
                return Forbid();

            if (request.DistrictId.HasValue && !isAdmin &&
                (!int.TryParse(User.FindFirst("MemberId")?.Value, out var tokenMemberId) || tokenMemberId != memberId))
                return Forbid();

            if (request.ProfilePhoto is byte[] photo &&
                (photo.Length > 2 * 1024 * 1024 || !IsSupportedProfilePhoto(photo)))
            {
                return BadRequest(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Select a JPG or PNG profile photo up to 2 MB."
                });
            }

            var member = new Member
            {
                MemberId = memberId,
                FullName = request.FullName,
                Email = request.Email,
                Address = request.Address,
                ContactNumber = request.ContactNumber,
                Gender = request.Gender,
                Age = request.Age,
                Place=request.Place,
                DateOfBirth = request.DateOfBirth,
                // The repository derives the designation from the target member.
                CountryId = request.CountryId,
                StateId = request.StateId,
                DistrictId = request.DistrictId,
                ClubId = request.ClubId,
                ProfilePhotoPath = request.ProfilePhotoPath,
                ProfilePhoto = request.ProfilePhoto,

                // ── Occupation / Education (NEW) ──
                Occupation = request.Occupation,
                OccupationDetails = request.OccupationDetails,
                Qualification = request.Qualification,
                PANNumber = request.PANNumber
            };

            var success = await _memberRepository.UpdateMemberProfileAsync(member);
            if (success)
                return Ok(new ApiResponse<object> { Success = true, Message = "Profile updated successfully" });

            return Ok(new ApiResponse<object> { Success = false, Message = "Failed to update profile" });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    private static bool IsSupportedProfilePhoto(ReadOnlySpan<byte> photo)
    {
        return photo.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF }) ||
            photo.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A });
    }

    [HttpGet("all")]
    [Authorize(Roles = "Admin,Member")]
    public async Task<ActionResult<ApiResponse<List<Member>>>> GetAllMembers([FromQuery] int pageNumber = 1, [FromQuery] int pageSize = 50)
    {
        try
        {
            var members = await _memberRepository.GetAllMembersAsync(pageNumber, pageSize);

            return Ok(new ApiResponse<List<Member>>
            {
                Success = true,
                Data = members
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<Member>>
            {
                Success = false,
                Message = GenericErrorMessage
            });
        }
    }

    [HttpGet("photos-by-ids")]
    [Authorize(Roles = "Admin,Member")]
    public async Task<ActionResult<ApiResponse<List<MemberPhoto>>>> GetMemberPhotosByIds(
    [FromQuery] string memberIds)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(memberIds))
                return BadRequest(new ApiResponse<List<MemberPhoto>>
                {
                    Success = false,
                    Message = "memberIds is required"
                });

            var photos = await _memberRepository.GetAllMemberPhotosAsync(memberIds);
            return Ok(new ApiResponse<List<MemberPhoto>> { Success = true, Data = photos });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<MemberPhoto>>
            {
                Success = false,
                Message = GenericErrorMessage
            });
        }
    }
    // NEW — club filtered, same ApiResponse<T> structure
    [HttpGet("by-club")]
    //  [Authorize]
    public async Task<ActionResult<ApiResponse<List<Member>>>> GetMembersByClub(
     [FromQuery] int clubId,
     [FromQuery] int pageNumber = 1,
     [FromQuery] int pageSize = 50)
    {
        try
        {
            if (clubId <= 0)
                return BadRequest(new ApiResponse<List<Member>>
                {
                    Success = false,
                    Message = "Invalid ClubId"
                });

            var members = await _memberRepository.GetMembersByClubAsync(pageNumber, pageSize, clubId);
            return Ok(new ApiResponse<List<Member>>
            {
                Success = true,
                Data = members
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<Member>>
            {
                Success = false,
                Message = GenericErrorMessage
            });
        }
    }

    [HttpPut("{memberId}/status")]
    //[Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> UpdateMemberStatus(
    int memberId,
    [FromBody] UpdateMemberStatusRequest request)
    {
        try
        {
            var success = await _memberRepository.UpdateMemberStatusAsync(
                memberId,
                request.Status,
                request.Reason   // ? pass reason
            );

            if (success)
            {
                // ? GET MEMBER EMAIL
                var member = await _memberRepository.GetMemberProfileAsync(memberId);

                if (member != null)
                {
                    string subject = "Membership Status Update";
                    string body = "";

                    if (request.Status == "Active")
                    {
                        body = $"Hello {member.FullName},\n\nYour membership has been APPROVED.";
                    }
                    else if (request.Status == "Rejected")
                    {
                        body = body = $@"Hi {member.FullName},Thank you for your interest in becoming a member. After careful review, we are sorry to inform you that your membership has been rejected. 
                        Reason:{request.Reason} You are welcome to reapply after addressing the above concern. If you have any questions, please reach out to us.
                        Best regards,  
                        Team IME";
                    }

                    await _emailService.SendEmailAsync(member.Email, subject, body);
                }

                return Ok(new ApiResponse<object>
                {
                    Success = true,
                    Message = "Status updated successfully"
                });
            }

            return Ok(new ApiResponse<object>
            {
                Success = false,
                Message = "Failed to update status"
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            {
                Success = false,
                Message = GenericErrorMessage
            });
        }
    }
    [HttpDelete("{memberId}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> DeleteMember(int memberId)
    {
        try
        {
            var success = await _memberRepository.DeleteMemberAsync(memberId);

            if (success)
            {
                return Ok(new ApiResponse<object>
                {
                    Success = true,
                    Message = "Member deleted successfully"
                });
            }

            return Ok(new ApiResponse<object>
            {
                Success = false,
                Message = "Failed to delete member"
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            {
                Success = false,
                Message = GenericErrorMessage
            });
        }
    }

    [HttpPost("{memberId}/change-password")]
    public async Task<ActionResult<ApiResponse<object>>> ChangePassword(
     int memberId,
     [FromBody] ChangePasswordRequest request)
    {
        try
        {
            // Get current hash from repository
            var hash = await _memberRepository
                .GetPasswordHashAsync(memberId);

            if (string.IsNullOrEmpty(hash) ||
                !_passwordService.VerifyPassword(
                    request.CurrentPassword,
                    hash))
            {
                return Ok(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Current password is incorrect."
                });
            }

            // Hash new password
            var newHash = _passwordService
                .HashPassword(request.NewPassword);

            // Update using repository
            var result = await _memberRepository
                .ChangePasswordAsync(memberId, newHash);

            if (!result)
            {
                return Ok(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Password change failed."
                });
            }

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Message = "Password changed successfully."
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500,
                new ApiResponse<object>
                {
                    Success = false,
                    Message = GenericErrorMessage
                });
        }
    }
}
