using Ocelot.DependencyInjection;
using Ocelot.Middleware;
var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile("ocelot.json", optional: false).AddEnvironmentVariables();
builder.Services.AddOcelot(builder.Configuration);
builder.Services.AddCors(options => options.AddPolicy("Frontend", policy => policy
    .WithOrigins(builder.Configuration["FrontendOrigin"] ?? "http://localhost:5173")
    .AllowAnyHeader().AllowAnyMethod()));
var app = builder.Build();
app.UseCors("Frontend");
app.Map("/health", branch => branch.Run(async context => await context.Response.WriteAsJsonAsync(new { service = "ApiGateway", status = "up", scope = "starter" })));
await app.UseOcelot();
app.Run();
