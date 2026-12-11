using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using SurveyHub.Survey.Queries;
using SurveyHub.Survey.Services;

namespace SurveyHub.Survey.Controllers;

[ApiController]
[Route("internal/surveys")]
public class InternalSurveysController(SurveyQueries queries, IConfiguration config) : ControllerBase
{
    private void CheckKey()
    {
        var supplied = Request.Headers["X-Internal-Api-Key"].ToString();
        var expected = config["INTERNAL_API_KEY"]!;
        // Compare hashes of equal size to avoid disclosing secret content through timing.
        if (!CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(supplied)),
            SHA256.HashData(Encoding.UTF8.GetBytes(expected))))
            throw new SurveyException(401, "UNAUTHORIZED", "Invalid internal API key.");
    }
    [HttpGet("by-code/{code}")]
    public async Task<IActionResult> ByCode(string code)
    {
        CheckKey();
        return Ok(await queries.GetInternalByCodeAsync(code));
    }
    [HttpGet("{id}")]
    public async Task<IActionResult> ById(string id)
    {
        CheckKey();
        return Ok(await queries.GetInternalAsync(id));
    }
}
