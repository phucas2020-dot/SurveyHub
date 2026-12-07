using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using SurveyHub.Auth.DTOs;
using SurveyHub.Auth.Models;

namespace SurveyHub.Auth.Services;

public class TokenService(IConfiguration configuration)
{
    public const string Issuer = "SurveyHub.Auth";
    public const string Audience = "SurveyHub";

    public LoginResponse Issue(UserAccount user)
    {
        var now = DateTime.UtcNow;
        var expiresAt = now.AddHours(1);
        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(configuration["JWT_SECRET"]!));
        var token = new JwtSecurityToken(Issuer, Audience, claims, now, expiresAt,
            new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return new LoginResponse(new JwtSecurityTokenHandler().WriteToken(token), expiresAt,
            new UserDto(user.Id, user.Email));
    }
}
