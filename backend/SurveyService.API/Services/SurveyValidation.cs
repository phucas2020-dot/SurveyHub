using SurveyHub.Survey.DTOs;
using SurveyHub.Survey.Models;

namespace SurveyHub.Survey.Services;

public static class SurveyValidation
{
    private static string Text(string? value, int limit, string field, bool optional = false)
    {
        var text = value?.Trim() ?? "";
        if ((!optional && text.Length == 0) || text.Length > limit)
            throw SurveyException.Invalid($"{field} must contain {(optional ? 0 : 1)}–{limit} characters.");
        return text;
    }

    private static string ResolveId(string? supplied, IEnumerable<string> allowed, HashSet<string> used)
    {
        string id;
        if (supplied is null || supplied.Length == 0) id = Guid.NewGuid().ToString();
        else if (!allowed.Contains(supplied, StringComparer.Ordinal))
            throw SurveyException.Invalid("Unknown question or option ID. Omit IDs for new items.");
        else id = supplied;
        if (!used.Add(id)) throw SurveyException.Invalid("Duplicate question or option ID.");
        return id;
    }

    public static void Apply(SurveyInput input, SurveyDocument survey)
    {
        if (input.Type is not ("poll" or "survey"))
            throw SurveyException.Invalid("Type must be poll or survey.");
        var title = Text(input.Title, 100, "Title");
        var description = Text(input.Description, 500, "Description", true);
        if (input.Questions is null || input.Questions.Count is < 1 or > 20)
            throw SurveyException.Invalid("A survey requires 1–20 questions.");
        if (input.Type == "poll" && input.Questions.Count != 1)
            throw SurveyException.Invalid("A poll requires exactly one question.");

        var questions = new List<QuestionDocument>();
        var usedQuestions = new HashSet<string>(StringComparer.Ordinal);
        foreach (var q in input.Questions)
        {
            if (q is null || q.Type is not ("choice" or "text"))
                throw SurveyException.Invalid("Question type must be choice or text.");
            if (input.Type == "poll" && (q.Type != "choice" || !q.Required))
                throw SurveyException.Invalid("A poll requires one required choice question.");
            var id = ResolveId(q.Id, survey.Questions.Select(x => x.Id), usedQuestions);
            var oldQuestion = survey.Questions.FirstOrDefault(x => x.Id == id);
            var question = new QuestionDocument { Id = id, Text = Text(q.Text, 200, "Question"), Type = q.Type, Required = q.Required };
            if (q.Type == "choice")
            {
                if (q.Options is null || q.Options.Count is < 2 or > 10)
                    throw SurveyException.Invalid("A choice question requires 2–10 options.");
                var usedIds = new HashSet<string>(StringComparer.Ordinal);
                var usedTexts = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var option in q.Options)
                {
                    if (option is null) throw SurveyException.Invalid("Option cannot be null.");
                    var text = Text(option.Text, 100, "Option");
                    if (!usedTexts.Add(text)) throw SurveyException.Invalid("Options must be unique.");
                    var optionId = ResolveId(option.Id, oldQuestion?.Options.Select(x => x.Id) ?? Enumerable.Empty<string>(), usedIds);
                    question.Options.Add(new OptionDocument { Id = optionId, Text = text });
                }
            }
            else if (q.Options is { Count: > 0 })
                throw SurveyException.Invalid("Text questions cannot have options.");
            questions.Add(question);
        }
        survey.Type = input.Type;
        survey.Title = title;
        survey.Description = description;
        survey.Questions = questions;
    }
}
