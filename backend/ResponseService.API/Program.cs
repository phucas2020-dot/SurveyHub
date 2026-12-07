var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllers();
// TODO: Register Firestore, JWT validation and business services.
var app = builder.Build();
app.MapGet("/health", () => Results.Ok(new { service = "ResponseService.API", status = "up", scope = "starter" }));
app.MapControllers();
app.Run();
