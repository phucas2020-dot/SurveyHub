using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SurveyHub.Survey.Commands;
using SurveyHub.Survey.DTOs;
using SurveyHub.Survey.Queries;
using SurveyHub.Survey.Services;

namespace SurveyHub.Survey.Controllers;

[ApiController]
[Authorize]
[Route("api/surveys")]
public class SurveysController(SurveyCommands commands, SurveyQueries queries) : ControllerBase
{
    private string Owner()
    {
        var id = User.FindFirst("sub")?.Value;
        if (!Guid.TryParseExact(id, "D", out _))
            throw new SurveyException(401, "UNAUTHORIZED", "Invalid user identity.");
        return id!;
    }

    [HttpPost]
    public async Task<IActionResult> Create(SurveyInput input) => StatusCode(201, await commands.CreateAsync(Owner(), input));

    [HttpGet]
    public async Task<IActionResult> List() => Ok(await queries.ListAsync(Owner()));

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(string id) => Ok(await queries.GetOwnedAsync(id, Owner()));

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, SurveyInput input) => Ok(await commands.UpdateAsync(id, Owner(), input));

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id)
    {
        await commands.DeleteAsync(id, Owner());
        return NoContent();
    }

    [HttpPost("{id}/publish")]
    public async Task<IActionResult> Publish(string id) => Ok(await commands.PublishAsync(id, Owner()));

    [HttpPost("{id}/close")]
    public async Task<IActionResult> Close(string id) => Ok(await commands.CloseAsync(id, Owner()));

    [AllowAnonymous]
    [HttpGet("public/{code}")]
    public async Task<IActionResult> Public(string code) => Ok(await queries.GetPublicAsync(code));
}
