using SurveyHub.Response.DTOs;
using SurveyHub.Response.Repositories;
using SurveyHub.Response.Services;

namespace SurveyHub.Response.Commands;

// CQRS command side: validates and writes one complete response.
public class ResponseCommands(SurveyClient surveys, ResponseRepository repository)
{
    public async Task<SubmitResult> SubmitAsync(string code, ResponseInput input, CancellationToken ct)
    {
        var survey = await surveys.ByCodeAsync(code, ct);
        CheckPublished(survey);
        var answers = AnswerValidation.Validate(survey, input);
        // Check again immediately before writing. Published question definitions are immutable.
        var latest = await surveys.ByCodeAsync(code, ct);
        CheckPublished(latest);
        if (latest.Id != survey.Id) throw ResponseException.Unavailable();
        var saved = await repository.CreateAsync(survey.Id, answers, ct);
        return new SubmitResult(saved.Id, saved.SurveyId, saved.SubmittedAt.ToDateTime());
    }

    private static void CheckPublished(SurveyInfo survey)
    {
        if (survey.Status == "closed") throw ResponseException.Closed();
        if (survey.Status != "published") throw ResponseException.Missing();
    }
}
