using System.Text.Json;
using Ocelot.DependencyInjection;
using Ocelot.Middleware;
var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile("ocelot.json", optional: false).AddEnvironmentVariables();
builder.Services.AddOcelot(builder.Configuration);
builder.Services.AddHttpClient("Readiness", client =>
{
    client.Timeout = TimeSpan.FromSeconds(75);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddCors(options => options.AddPolicy("Frontend", policy => policy
    .WithOrigins(builder.Configuration["FrontendOrigin"] ?? "http://localhost:5173")
    .AllowAnyHeader().AllowAnyMethod()));
var app = builder.Build();
app.UseCors("Frontend");
app.Map("/health", branch => branch.Run(async context => await context.Response.WriteAsJsonAsync(new { service = "ApiGateway", status = "up", scope = "starter" })));
// Probe only known downstream services using the same configuration as Ocelot.
// This endpoint does not expose credentials, internal routes or database contents.
app.Map("/ready", branch => branch.Run(HandleReadinessAsync));
await app.UseOcelot();
app.Run();

static async Task HandleReadinessAsync(HttpContext context)
{
    if (!HttpMethods.IsGet(context.Request.Method))
    {
        context.Response.StatusCode = 405;
        return;
    }
    var area = context.Request.Path.Value;
    (int Route, string Service)[] targets = area switch
    {
        "/auth" => [(0, "AuthService.API")],
        "/survey" => [(2, "SurveyService.API")],
        "/response" => [(2, "SurveyService.API"), (4, "ResponseService.API")],
        _ => []
    };
    if (targets.Length == 0)
    {
        context.Response.StatusCode = 404;
        return;
    }
    var client = context.RequestServices.GetRequiredService<IHttpClientFactory>().CreateClient("Readiness");
    var config = context.RequestServices.GetRequiredService<IConfiguration>();
    var probes = new Task<bool>[targets.Length];
    for (int i = 0; i < targets.Length; i++)
    {
        var target = targets[i];
        probes[i] = ProbeAsync(client, config, target.Route, target.Service, context.RequestAborted);
    }
    var checks = await Task.WhenAll(probes);
    var ready = checks.All(check => check);
    context.Response.Headers["Cache-Control"] = "no-store";
    context.Response.StatusCode = ready ? 200 : 503;
    await context.Response.WriteAsJsonAsync(new { status = ready ? "ready" : "starting" }, context.RequestAborted);
}

// A 200 HTML loading page is not proof that the downstream API is running.
static async Task<bool> ProbeAsync(HttpClient client, IConfiguration config, int route, string service, CancellationToken ct)
{
    var prefix = $"Routes:{route}";
    var scheme = config[$"{prefix}:DownstreamScheme"];
    var host = config[$"{prefix}:DownstreamHostAndPorts:0:Host"];
    if (scheme is not ("http" or "https") || string.IsNullOrWhiteSpace(host) ||
        !int.TryParse(config[$"{prefix}:DownstreamHostAndPorts:0:Port"], out var port) || port is < 1 or > 65535)
        return false;
//hehehe

    try
    {
        var uri = new UriBuilder(scheme, host, port, "/health").Uri;
        using var response = await client.GetAsync(uri, ct);
        if (!response.IsSuccessStatusCode || response.Content.Headers.ContentType?.MediaType != "application/json")
            return false;
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
        var root = json.RootElement;
        return root.ValueKind == JsonValueKind.Object &&
            root.TryGetProperty("service", out var name) && name.ValueKind == JsonValueKind.String && name.GetString() == service &&
            root.TryGetProperty("status", out var status) && status.ValueKind == JsonValueKind.String && status.GetString() == "up";
    }
    catch (HttpRequestException) { return false; }
    catch (JsonException) { return false; }
    catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return false; }
}
