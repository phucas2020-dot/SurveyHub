using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SurveyHub.Auth.DTOs;
using SurveyHub.Auth.Services;

namespace SurveyHub.Auth.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(AuthService service) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("register")]
    public async Task<IActionResult> Register(AuthRequest request)
    {
        var email = AuthService.NormalizeEmail(request.Email);
        if (email is null || !AuthService.ValidPassword(request.Password))
            return BadRequest(new { code = "VALIDATION_ERROR", message = "Enter a valid email and a password of 8–128 characters." });
        var user = await service.RegisterAsync(email, request.Password!);
        if (user is null)
            return Conflict(new { code = "DUPLICATE_EMAIL", message = "Email is already registered." });
        return StatusCode(201, user);
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<IActionResult> Login(AuthRequest request)
    {
        var email = AuthService.NormalizeEmail(request.Email);
        if (email is null || !AuthService.ValidPassword(request.Password))
            return Unauthorized(new { code = "INVALID_CREDENTIALS", message = "Invalid email or password." });
        var result = await service.LoginAsync(email, request.Password!);
        if (result is null)
            return Unauthorized(new { code = "INVALID_CREDENTIALS", message = "Invalid email or password." });
        return Ok(result);
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var id = User.FindFirst("sub")?.Value;
        if (!Guid.TryParse(id, out _))
            return Unauthorized(new { code = "UNAUTHORIZED", message = "Invalid user identity." });
        var user = await service.ProfileAsync(id!);
        if (user is null)
            return Unauthorized(new { code = "UNAUTHORIZED", message = "Account not found." });
        return Ok(user);
    }
}
