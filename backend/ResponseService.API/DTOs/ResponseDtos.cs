namespace SurveyHub.Response.DTOs;

public record ResponseInput(List<AnswerInput?>? Answers);
public record AnswerInput(string? QuestionId, string? OptionId, string? AnswerText);
public record SubmitResult(string Id, string SurveyId, DateTime SubmittedAt);
public record ResultsDto(string SurveyId, int TotalResponses, List<QuestionResult> Questions);
public record QuestionResult(string QuestionId, string Text, string Type, int AnsweredCount,
    List<OptionResult> Options, List<string> TextAnswers);
public record OptionResult(string OptionId, string Text, int Count, decimal Percentage);

// Read-only representation of the internal SurveyService API contract.
public record SurveyInfo(string Id, string OwnerId, string Status, List<QuestionInfo> Questions);
public record QuestionInfo(string Id, string Text, string Type, bool Required, List<OptionInfo> Options);
public record OptionInfo(string Id, string Text);
