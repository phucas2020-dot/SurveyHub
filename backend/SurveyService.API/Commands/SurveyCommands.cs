using Google.Cloud.Firestore;
using SurveyHub.Survey.DTOs;
using SurveyHub.Survey.Models;
using SurveyHub.Survey.Repositories;
using SurveyHub.Survey.Services;

namespace SurveyHub.Survey.Commands;

// Command side of CQRS: state-changing operations only.
public class SurveyCommands(SurveyRepository repository)
{
    public async Task<SurveyDto> CreateAsync(string owner, SurveyInput input)
    {
        var now = Timestamp.FromDateTime(DateTime.UtcNow);
        var survey = new SurveyDocument { Id = Guid.NewGuid().ToString(), OwnerId = owner,
            Status = "draft", CreatedAt = now, UpdatedAt = now };
        SurveyValidation.Apply(input, survey);
        await repository.CreateAsync(survey);
        return SurveyDto.From(survey);
    }
    public async Task<SurveyDto> UpdateAsync(string id, string owner, SurveyInput input) =>
        SurveyDto.From(await repository.UpdateAsync(id, owner, survey => SurveyValidation.Apply(input, survey)));
    public Task DeleteAsync(string id, string owner) => repository.DeleteAsync(id, owner);
    public async Task<SurveyDto> PublishAsync(string id, string owner) => SurveyDto.From(await repository.PublishAsync(id, owner));
    public async Task<SurveyDto> CloseAsync(string id, string owner) => SurveyDto.From(await repository.CloseAsync(id, owner));
}
