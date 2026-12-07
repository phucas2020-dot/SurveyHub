using System.Net.Mail;
using Google.Cloud.Firestore;
using Microsoft.AspNetCore.Identity;
using SurveyHub.Auth.DTOs;
using SurveyHub.Auth.Models;
using SurveyHub.Auth.Repositories;

namespace SurveyHub.Auth.Services;

public class AuthService
{
    private readonly UserRepository repository;
    private readonly IPasswordHasher<UserAccount> hasher;
    private readonly TokenService tokens;
    private readonly UserAccount dummy = new();

    public AuthService(UserRepository repository, IPasswordHasher<UserAccount> hasher, TokenService tokens)
    {
        this.repository = repository;
        this.hasher = hasher;
        this.tokens = tokens;
        dummy.PasswordHash = hasher.HashPassword(dummy, Guid.NewGuid().ToString());
    }

    public static string? NormalizeEmail(string? value)
    {
        string email = (value ?? "").Trim().ToLowerInvariant();
        if (email.Length > 254 || !MailAddress.TryCreate(email, out var address) || address.Address != email)
            return null;
        return email;
    }

    public static bool ValidPassword(string? password) => password is { Length: >= 8 and <= 128 };

    public async Task<UserDto?> RegisterAsync(string email, string password)
    {
        var user = new UserAccount
        {
            Id = Guid.NewGuid().ToString(), Email = email, CreatedAt = Timestamp.FromDateTime(DateTime.UtcNow)
        };
        user.PasswordHash = hasher.HashPassword(user, password);
        return await repository.CreateAsync(user) ? new UserDto(user.Id, user.Email) : null;
    }

    public async Task<LoginResponse?> LoginAsync(string email, string password)
    {
        var user = await repository.FindByEmailAsync(email);
        var candidate = user ?? dummy;
        var verified = hasher.VerifyHashedPassword(candidate, candidate.PasswordHash, password);
        if (user is null || verified == PasswordVerificationResult.Failed) return null;
        return tokens.Issue(user);
    }

    public async Task<UserDto?> ProfileAsync(string id)
    {
        var user = await repository.FindByIdAsync(id);
        return user is null ? null : new UserDto(user.Id, user.Email);
    }
}
