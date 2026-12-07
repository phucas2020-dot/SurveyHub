namespace SurveyHub.Auth.DTOs;

public record AuthRequest(string? Email, string? Password);
public record UserDto(string Id, string Email);
public record LoginResponse(string Token, DateTime ExpiresAt, UserDto User);
