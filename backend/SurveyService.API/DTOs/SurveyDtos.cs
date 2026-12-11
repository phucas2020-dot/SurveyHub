using SurveyHub.Survey.Models;

namespace SurveyHub.Survey.DTOs;

public record SurveyInput(string? Type, string? Title, string? Description, List<QuestionInput?>? Questions);
public record QuestionInput(string? Id, string? Text, string? Type, bool Required, List<OptionInput?>? Options);
public record OptionInput(string? Id, string? Text);

public record SurveyDto(string Id, string OwnerId, string Type, string Title, string Description,
    string Status, string? ShareCode, List<QuestionDocument> Questions, DateTime CreatedAt, DateTime UpdatedAt)
{
    public static SurveyDto From(SurveyDocument survey) => new(survey.Id, survey.OwnerId, survey.Type,
        survey.Title, survey.Description, survey.Status, survey.ShareCode, survey.Questions,
        survey.CreatedAt.ToDateTime(), survey.UpdatedAt.ToDateTime());
}

// Public responses deliberately exclude ownership and administrative metadata.
public record PublicSurveyDto(string Id, string Type, string Title, string Description, List<QuestionDocument> Questions)
{
    public static PublicSurveyDto From(SurveyDocument survey) => new(survey.Id, survey.Type,
        survey.Title, survey.Description, survey.Questions);
}
