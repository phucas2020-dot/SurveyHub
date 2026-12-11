using SurveyHub.Response.DTOs;
using SurveyHub.Response.Models;

namespace SurveyHub.Response.Services;

public static class AnswerValidation
{
    public static List<AnswerDocument> Validate(SurveyInfo survey, ResponseInput input)
    {
        if (input.Answers is null || input.Answers.Count > survey.Questions.Count)
            throw ResponseException.Invalid("Provide a valid answers array.");
        var questions = survey.Questions.ToDictionary(q => q.Id);
        var seen = new HashSet<string>();
        var answers = new List<AnswerDocument>();
        foreach (var item in input.Answers)
        {
            if (item is null || item.QuestionId is null || !questions.TryGetValue(item.QuestionId, out var question))
                throw ResponseException.Invalid("Unknown question ID.");
            if (!seen.Add(question.Id)) throw ResponseException.Invalid("Duplicate question ID.");
            if (question.Type == "choice")
            {
                if (item.AnswerText is not null || item.OptionId is null || !question.Options.Any(o => o.Id == item.OptionId))
                    throw ResponseException.Invalid("Select a valid option for this question.");
                answers.Add(new AnswerDocument { QuestionId = question.Id, OptionId = item.OptionId });
            }
            else if (question.Type == "text")
            {
                if (item.OptionId is not null || string.IsNullOrWhiteSpace(item.AnswerText) || item.AnswerText.Length > 1000)
                    throw ResponseException.Invalid("Provide nonblank text of at most 1000 characters.");
                answers.Add(new AnswerDocument { QuestionId = question.Id, AnswerText = item.AnswerText.Trim() });
            }
            else throw ResponseException.Unavailable();
        }
        if (survey.Questions.Any(q => q.Required && !seen.Contains(q.Id)))
            throw ResponseException.Invalid("All required questions must be answered.");
        return answers;
    }
}
