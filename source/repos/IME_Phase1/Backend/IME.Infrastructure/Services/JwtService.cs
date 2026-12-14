
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace IME.Infrastructure.Services;

public class JwtService
{
    private readonly string _secretKey;
    private readonly string _issuer;
    private readonly string _audience;
    private readonly int _expiryMinutes;

    public JwtService(
        string secretKey,
        string issuer,
        string audience,
        int expiryMinutes = 1440)
    {
        _secretKey = secretKey;
        _issuer = issuer;
        _audience = audience;
        _expiryMinutes = expiryMinutes;
    }

    // =====================================================
    // EXISTING NORMAL LOGIN TOKEN
    // =====================================================

    public (string Token, DateTimeOffset ExpiresAt) GenerateToken(
        int userId,
        int roleId,
        string roleName,
        int? memberId,
        string email)
    {
        var tokenHandler = new JwtSecurityTokenHandler();
        var key = Encoding.ASCII.GetBytes(_secretKey);

        var claims = new List<Claim>
        {
            new Claim(
                ClaimTypes.NameIdentifier,
                userId.ToString()),

            new Claim(ClaimTypes.Email, email),

            new Claim(ClaimTypes.Role, roleName),

            new Claim("RoleId", roleId.ToString())
        };

        if (memberId.HasValue)
        {
            claims.Add(
                new Claim(
                    "MemberId",
                    memberId.Value.ToString()));
        }

        var expiresAtUtc =
            DateTime.UtcNow.AddMinutes(_expiryMinutes);

        var istOffset = TimeSpan.FromHours(5.5);

        var expiresAtIst = new DateTimeOffset(
            expiresAtUtc,
            TimeSpan.Zero
        ).ToOffset(istOffset);

        // Millisecond precision for React Native / Hermes
        expiresAtIst = new DateTimeOffset(
            expiresAtIst.Year,
            expiresAtIst.Month,
            expiresAtIst.Day,
            expiresAtIst.Hour,
            expiresAtIst.Minute,
            expiresAtIst.Second,
            expiresAtIst.Millisecond,
            expiresAtIst.Offset
        );

        var tokenDescriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),

            Expires = expiresAtUtc,

            Issuer = _issuer,

            Audience = _audience,

            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(key),
                SecurityAlgorithms.HmacSha256Signature)
        };

        var token = tokenHandler.CreateToken(tokenDescriptor);

        return (
            tokenHandler.WriteToken(token),
            expiresAtIst
        );
    }

    // =====================================================
    // NEW MEMBERSHIP PAYMENT TOKEN
    // =====================================================

    public (string Token, DateTimeOffset ExpiresAt)
        GeneratePaymentToken(
            int userId,
            int roleId,
            int memberId)
    {
        // Only membership roles require payment.
        // RoleId 1 (Admin) is excluded.

        /*if (roleId != 2 && roleId != 5 && roleId != 6 &&roleId!=7)
        {
            throw new InvalidOperationException(
                "Payment is not applicable for this role.");
        }*/
        if(roleId==1)
        {
            throw new InvalidOperationException(
                "Payment is not applicable for this role.");
        }

        if (userId <= 0 || memberId <= 0)
        {
            throw new ArgumentException(
                "Invalid UserId or MemberId.");
        }

        var tokenHandler = new JwtSecurityTokenHandler();
        var key = Encoding.ASCII.GetBytes(_secretKey);

        var claims = new List<Claim>
        {
            new Claim(
                ClaimTypes.NameIdentifier,
                userId.ToString()),

            new Claim(
                "RoleId",
                roleId.ToString()),

            new Claim(
                "MemberId",
                memberId.ToString()),

            new Claim(
                "TokenType",
                "MembershipPayment"),

            new Claim(
                JwtRegisteredClaimNames.Jti,
                Guid.NewGuid().ToString())
        };

        // Payment token validity: 30 minutes
        var expiresAtUtc =
            DateTime.UtcNow.AddMinutes(30);

        // Return millisecond precision for React Native
        var expiresAt = DateTimeOffset.FromUnixTimeMilliseconds(
            new DateTimeOffset(
                expiresAtUtc,
                TimeSpan.Zero
            ).ToUnixTimeMilliseconds()
        );

        var tokenDescriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),

            Expires = expiresAtUtc,

            Issuer = _issuer,

            // Separate audience for payment-only access
            Audience = _audience + ".payment",

            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(key),
                SecurityAlgorithms.HmacSha256Signature)
        };

        var token = tokenHandler.CreateToken(tokenDescriptor);

        return (
            tokenHandler.WriteToken(token),
            expiresAt
        );
    }

    // =====================================================
    // EXISTING NORMAL TOKEN VALIDATION
    // =====================================================

    public ClaimsPrincipal? ValidateToken(string token)
    {
        var tokenHandler = new JwtSecurityTokenHandler();
        var key = Encoding.ASCII.GetBytes(_secretKey);

        try
        {
            var validationParameters =
                new TokenValidationParameters
                {
                    ValidateIssuerSigningKey = true,

                    IssuerSigningKey =
                        new SymmetricSecurityKey(key),

                    ValidateIssuer = true,

                    ValidIssuer = _issuer,

                    ValidateAudience = true,

                    ValidAudience = _audience,

                    ValidateLifetime = true,

                    ClockSkew = TimeSpan.Zero
                };

            var principal = tokenHandler.ValidateToken(
                token,
                validationParameters,
                out _
            );

            return principal;
        }
        catch
        {
            return null;
        }
    }
}
