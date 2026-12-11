using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SurveyHub.Response.Commands;
using SurveyHub.Response.DTOs;
using SurveyHub.Response.Queries;
using SurveyHub.Response.Services;

namespace SurveyHub.Response.Controllers;

[ApiController]
[Authorize]
[Route("api/responses")]
public class ResponsesController(ResponseCommands commands, ResponseQueries queries) : ControllerBase
{
    private string Owner()
    {
        var id = User.FindFirst("sub")?.Value;
        if (!Guid.TryParseExact(id, "D", out _))
            throw new ResponseException(401, "UNAUTHORIZED", "Invalid user identity.");
        return id!;
    }

    [AllowAnonymous]
    [HttpPost("public/{code}")]
    public async Task<IActionResult> Submit(string code, ResponseInput input, CancellationToken ct) =>
        StatusCode(201, await commands.SubmitAsync(code, input, ct));

    [HttpGet("surveys/{id}/results")]
    public async Task<IActionResult> Results(string id, CancellationToken ct) =>
        Ok(await queries.ResultsAsync(id, Owner(), ct));

    [HttpGet("surveys/{id}/export")]
    public async Task<IActionResult> Export(string id, CancellationToken ct) =>
        File(await queries.ExportAsync(id, Owner(), ct), "text/csv; charset=utf-8", $"survey-{id}.csv");
}
