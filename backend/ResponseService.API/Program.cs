using System.Text;
using Google.Cloud.Firestore;
using Grpc.Core;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.Tokens;
using SurveyHub.Response.Repositories;
using SurveyHub.Response.Commands;
using SurveyHub.Response.Queries;
using SurveyHub.Response.Services;

var builder = WebApplication.CreateBuilder(args);
var projectId = builder.Configuration["FIRESTORE_PROJECT_ID"];
var secret = builder.Configuration["JWT_SECRET"];
if (string.IsNullOrWhiteSpace(projectId) || projectId == "your-project-id")
    throw new InvalidOperationException("Configure FIRESTORE_PROJECT_ID.");
if (string.IsNullOrWhiteSpace(secret) || Encoding.UTF8.GetByteCount(secret) < 32 ||
    secret.StartsWith("replace", StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException("Configure a random JWT_SECRET of at least 32 bytes.");

builder.Services.AddControllers().ConfigureApiBehaviorOptions(options =>
{
    options.InvalidModelStateResponseFactory = _ => new BadRequestObjectResult(
        new { code = "VALIDATION_ERROR", message = "Invalid request body." });
});
builder.Services.AddSingleton(_ => FirestoreDb.Create(projectId));
builder.Services.AddSingleton<ResponseRepository>();
builder.Services.AddScoped<ResponseCommands>();
builder.Services.AddScoped<ResponseQueries>();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
{
    options.MapInboundClaims = false;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true, ValidIssuer = "SurveyHub.Auth",
        ValidateAudience = true, ValidAudience = "SurveyHub",
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)),
        ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 },
        ValidateLifetime = true, RequireExpirationTime = true, ClockSkew = TimeSpan.Zero
    };
    options.Events = new JwtBearerEvents
    {
        OnChallenge = async context =>
        {
            context.HandleResponse();
            context.Response.StatusCode = 401;
            context.Response.Headers["WWW-Authenticate"] = "Bearer";
            await context.Response.WriteAsJsonAsync(new { code = "UNAUTHORIZED", message = "Valid login token required." });
        },
        OnForbidden = async context =>
        {
            context.Response.StatusCode = 403;
            await context.Response.WriteAsJsonAsync(new { code = "FORBIDDEN", message = "Access denied." });
        }
    };
});
builder.Services.AddAuthorization();
var internalKey = builder.Configuration["INTERNAL_API_KEY"];
if (string.IsNullOrWhiteSpace(internalKey) || internalKey.Length < 32 ||
    internalKey.StartsWith("replace", StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException("Configure INTERNAL_API_KEY.");
var surveyUrl = builder.Configuration["SURVEY_SERVICE_URL"] ?? "http://localhost:7002";
if (!Uri.TryCreate(surveyUrl, UriKind.Absolute, out var surveyUri) ||
    (surveyUri.Scheme != "http" && surveyUri.Scheme != "https"))
    throw new InvalidOperationException("Configure SURVEY_SERVICE_URL.");
builder.Services.AddHttpClient<SurveyClient>(client =>
{
    client.BaseAddress = new Uri(surveyUrl.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(75);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
var app = builder.Build();
app.UseExceptionHandler(errorApp => errorApp.Run(async context =>
{
    var error = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>()?.Error;
    if (error is ResponseException responseError)
    {
        context.Response.StatusCode = responseError.Status;
        await context.Response.WriteAsJsonAsync(new { code = responseError.Code, message = responseError.Message });
        return;
    }
    bool unavailable = error is RpcException;
    context.Response.StatusCode = unavailable ? 503 : 500;
    await context.Response.WriteAsJsonAsync(new
    {
        code = unavailable ? "DEPENDENCY_UNAVAILABLE" : "INTERNAL_ERROR",
        message = unavailable ? "Database request failed. Try again later." : "An unexpected error occurred."
    });
}));
app.Use(async (context, next) =>
{
    try { await next(); }
    catch (ResponseException error) when (!context.Response.HasStarted)
    {
        context.Response.StatusCode = error.Status;
        await context.Response.WriteAsJsonAsync(new { code = error.Code, message = error.Message });
    }
});
app.UseAuthentication();
app.UseAuthorization();
app.MapGet("/health", () => Results.Ok(new { service = "ResponseService.API", status = "up", scope = "liveness" }));
app.MapControllers();
app.Run();
