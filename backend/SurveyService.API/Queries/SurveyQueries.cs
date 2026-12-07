using SurveyHub.Survey.DTOs;
using SurveyHub.Survey.Repositories;
using SurveyHub.Survey.Services;

namespace SurveyHub.Survey.Queries;

// Query side of CQRS: read operations only; shared persistence for the MVP.
public class SurveyQueries(SurveyRepository repository)
{
    public async Task<List<SurveyDto>> ListAsync(string owner) =>
        (await repository.ListAsync(owner)).Select(SurveyDto.From).ToList();

    public async Task<SurveyDto> GetOwnedAsync(string id, string owner)
    {
        var survey = await repository.FindAsync(id) ?? throw SurveyException.Missing();
        if (survey.OwnerId != owner) throw SurveyException.Forbidden();
        return SurveyDto.From(survey);
    }

    public async Task<PublicSurveyDto> GetPublicAsync(string code)
    {
        var survey = await repository.FindByCodeAsync(code) ?? throw SurveyException.Missing();
        if (survey.Status == "closed") throw SurveyException.Closed();
        if (survey.Status != "published") throw SurveyException.Missing();
        return PublicSurveyDto.From(survey);
    }

    public async Task<SurveyDto> GetInternalAsync(string id) =>
        SurveyDto.From(await repository.FindAsync(id) ?? throw SurveyException.Missing());
    public async Task<SurveyDto> GetInternalByCodeAsync(string code) =>
        SurveyDto.From(await repository.FindByCodeAsync(code) ?? throw SurveyException.Missing());
}
