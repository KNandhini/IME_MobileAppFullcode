using Microsoft.AspNetCore.Mvc;
using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Core.Models;
using IME.Infrastructure.Services;
using System.Text.RegularExpressions;

namespace IME.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : BaseApiController
{
    private readonly IAuthRepository _authRepository;
    private readonly PasswordService _passwordService;
    private readonly JwtService _jwtService;

    public AuthController(
        IAuthRepository authRepository,
        PasswordService passwordService,
        JwtService jwtService)
    {
        _authRepository = authRepository;
        _passwordService = passwordService;
        _jwtService = jwtService;
    }


    [HttpPost("login")]
    public async Task<ActionResult<ApiResponse<LoginResponseDTO>>> Login(
        [FromBody] LoginRequestDTO request)
    {
        try
        {
            var user = await _authRepository
                .GetUserByEmailAsync(request.Email);

            if (user == null ||
                !_passwordService.VerifyPassword(
                    request.Password,
                    user.PasswordHash))
            {
                return Ok(new ApiResponse<LoginResponseDTO>
                {
                    Success = false,
                    Message = "Invalid email or password"
                });
            }

            if (!user.IsActive)
            {
                return Ok(new ApiResponse<LoginResponseDTO>
                {
                    Success = false,
                    Message = "Account is inactive"
                });
            }

            var fullUser = await _authRepository
                .ValidateUserCredentialsAsync(
                    request.Email,
                    user.PasswordHash);

            if (fullUser == null)
            {
                return Ok(new ApiResponse<LoginResponseDTO>
                {
                    Success = false,
                    Message = "Unable to validate account details"
                });
            }

            // =================================================
            // GRACE PERIOD EXPIRED - PAYMENT ONLY
            // =================================================

            if (fullUser.LoginStatus == "GRACE_EXPIRED")
            {
                bool isPaymentRole =
                    fullUser.RoleId == 2 ||
                    fullUser.RoleId == 5 ||
                    fullUser.RoleId == 6 ||
                    fullUser.RoleId == 7;

                if (!isPaymentRole ||
                    !fullUser.MemberId.HasValue ||
                    fullUser.MemberId.Value <= 0)
                {
                    return Ok(new ApiResponse<LoginResponseDTO>
                    {
                        Success = false,
                        Message = "Invalid membership details"
                    });
                }

                var (paymentToken, paymentTokenExpiresAt) =
                    _jwtService.GeneratePaymentToken(
                        fullUser.UserId,
                        fullUser.RoleId,
                        fullUser.MemberId.Value);

                return Ok(new ApiResponse<LoginResponseDTO>
                {
                    Success = false,

                    Message = "GRACE_EXPIRED",

                    Data = new LoginResponseDTO
                    {
                        UserId = fullUser.UserId,

                        MemberId = fullUser.MemberId,

                        Email = fullUser.Email,

                        FullName = fullUser.FullName,

                        RoleId = fullUser.RoleId,

                        RoleName = fullUser.RoleName,

                        ProfilePhotoPath =
                            fullUser.ProfilePhotoPath,

                        MembershipStatus =
                            fullUser.MembershipStatus,

                        GraceExpiryDate =
                            fullUser.GraceExpiryDate,

                        LoginStatus = "GRACE_EXPIRED",

                        ClubId = fullUser.ClubId,

                        Occupation = fullUser.Occupation,

                        // No normal login token
                        Token = string.Empty,

                        // Payment-only token
                        PaymentToken = paymentToken,

                        PaymentTokenExpiresAt =
                            paymentTokenExpiresAt
                    }
                });
            }

            // =================================================
            // NORMAL LOGIN - EXISTING FLOW
            // =================================================

            var (token, expiresAt) =
                _jwtService.GenerateToken(
                    fullUser.UserId,
                    fullUser.RoleId,
                    fullUser.RoleName,
                    fullUser.MemberId,
                    fullUser.Email);

            var response = new LoginResponseDTO
            {
                UserId = fullUser.UserId,

                Email = fullUser.Email,

                RoleId = fullUser.RoleId,

                RoleName = fullUser.RoleName,

                MemberId = fullUser.MemberId,

                FullName = fullUser.FullName,

                ProfilePhotoPath = fullUser.ProfilePhotoPath,

                Token = token,

                ExpiresAt = expiresAt,

                MembershipStatus = fullUser.MembershipStatus,

                GraceExpiryDate = fullUser.GraceExpiryDate,

                LoginStatus = fullUser.LoginStatus,

                ClubId = fullUser.ClubId,

                Occupation = fullUser.Occupation
            };

            return Ok(new ApiResponse<LoginResponseDTO>
            {
                Success = true,
                Message = "Login successful",
                Data = response
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(
                500,
                new ApiResponse<LoginResponseDTO>
                {
                    Success = false,
                    Message = "An error occurred during login."
                });
        }
    }

    // ── Read-only email lookup ───────────────────────────────────────────
    // Lets the client warn about a duplicate email BEFORE anything is
    // created (e.g. before choosing Pay Now / Pay Later on signup). Reuses
    // the same lookup Signup() already does, just without creating a user.
    // GET /api/Auth/check-email?email=someone@example.com
    [HttpGet("check-email")]
    public async Task<ActionResult<ApiResponse<object>>> CheckEmail([FromQuery] string email)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(email))
            {
                return Ok(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Email is required"
                });
            }

            var existingUser = await _authRepository.GetUserByEmailAsync(email);

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Data = new { Exists = existingUser != null }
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

    [HttpPost("signup")]
    public async Task<ActionResult<ApiResponse<object>>> Signup([FromBody] SignupRequestDTO request)
    {
        try
        {
            var panNumber = request.RoleId == 5
                ? request.PANNumber?.Trim().ToUpperInvariant()
                : null;
            if (request.RoleId == 5 &&
                (string.IsNullOrWhiteSpace(panNumber) ||
                 !Regex.IsMatch(panNumber, @"^[A-Z]{5}[0-9]{4}[A-Z]$")))
            {
                return BadRequest(new ApiResponse<object>
                {
                    Success = false,
                    Message = "A valid 10-character PAN Number is required for Organisations / Others."
                });
            }

            // Check if user already exists
            var existingUser = await _authRepository.GetUserByEmailAsync(request.Email);
            if (existingUser != null)
            {
                return Ok(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Email already registered"
                });
            }

            // Hash password
            var passwordHash = _passwordService.HashPassword(request.Password);

            // Create user and member
            var user = new User
            {
                Email = request.Email,
                PasswordHash = passwordHash,
                RoleId = request.RoleId, // 1 = Admin, 2 = Member (was hardcoded to 2 before)
                IsActive = true
            };

            var isAdmin = request.RoleId == 1;

            var member = new Member
            {
                FullName = request.FullName,
                Address = request.Address,
                ContactNumber = request.ContactNumber,
                Gender = request.Gender,
                Age = request.Age,
                DateOfBirth = request.DateOfBirth,
                Place = request.Place,
                DesignationId = MembershipDesignation.Resolve(request.RoleId),
                ProfilePhotoPath = request.ProfilePhotoPath,
                MembershipStatus = isAdmin ? "Active" : "Pending",
                CountryId = request.CountryId,
                StateId = request.StateId,
                DistrictId = request.DistrictId,
                ClubId = request.ClubId,
                RoleId = request.RoleId,
                // Admins can belong to several clubs ("3,7,12"); regular members
                // just mirror their single ClubId here for consistency.
                Occupation = request.Occupation,
                OccupationDetails = request.OccupationDetails,
                Qualification = request.Qualification,
                PANNumber = panNumber

            };

            // ? FIXED: 6-value tuple to match updated repository
            var (userId, memberId, message, countryName, stateName, clubName)
                = await _authRepository.CreateUserAsync(user, member);

            if (userId > 0)
            {
                // Admin registration - existing flow unchanged
                if (isAdmin)
                {
                    return Ok(new ApiResponse<object>
                    {
                        Success = true,
                        Message = "Admin registered successfully.",
                        Data = new
                        {
                            UserId = userId,
                            MemberId = memberId,
                            CountryName = countryName,
                            StateName = stateName,
                            ClubName = clubName
                        }
                    });
                }

                // Normal membership registration
                string? paymentToken = null;
                DateTimeOffset? paymentTokenExpiresAt = null;

                bool isPaymentRole =
                    request.RoleId == 2 ||
                    request.RoleId == 5 ||
                    request.RoleId == 6 ||
                    request.RoleId == 7;

                if (isPaymentRole &&
                    memberId is int validMemberId &&
                    validMemberId > 0)
                {
                    var paymentAuth =
                        _jwtService.GeneratePaymentToken(
                            userId,
                            request.RoleId,
                            validMemberId);

                    paymentToken = paymentAuth.Token;
                    paymentTokenExpiresAt = paymentAuth.ExpiresAt;
                }

                return Ok(new ApiResponse<object>
                {
                    Success = true,
                    Message = "Registration successful. Pending admin approval.",
                    Data = new
                    {
                        UserId = userId,
                        MemberId = memberId,
                        CountryName = countryName,
                        StateName = stateName,
                        ClubName = clubName,
                        RoleId = request.RoleId,
                        MembershipStatus = "Pending",
                        PaymentToken = paymentToken,
                        PaymentTokenExpiresAt = paymentTokenExpiresAt
                    }
                });
            }

            return Ok(new ApiResponse<object>
            {
                Success = false,
                Message = message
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
    [HttpPost("forgot-password")]
    public async Task<ActionResult<ApiResponse<object>>> ForgotPassword([FromBody] ForgotPasswordRequestDTO request)
    {
        try
        {
            // Check if email exists
            var emailUser = await _authRepository.GetUserByEmailAsync(request.Email);

            if (emailUser == null)
            {
                return Ok(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Email address not found."
                });
            }

            // Check if DOB matches
            var user = await _authRepository.ValidateUserForPasswordResetAsync(
                request.Email,
                request.DateOfBirth);

            if (user == null)
            {
                return Ok(new ApiResponse<object>
                {
                    Success = false,
                    Message = "The date of birth does not match our records."
                });
            }

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Message = "Validation successful",
                Data = new { UserId = user.UserId }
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

    [HttpPost("reset-password")]
    public async Task<ActionResult<ApiResponse<object>>> ResetPassword([FromBody] ResetPasswordRequestDTO request)
    {
        try
        {
            var passwordHash = _passwordService.HashPassword(request.NewPassword);
            var success = await _authRepository.ResetPasswordAsync(request.UserId, passwordHash);

            if (success)
            {
                return Ok(new ApiResponse<object>
                {
                    Success = true,
                    Message = "Password reset successful"
                });
            }

            return Ok(new ApiResponse<object>
            {
                Success = false,
                Message = "Failed to reset password"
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
}
