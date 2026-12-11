using System.Globalization;
using System.Text;
using SurveyHub.Response.DTOs;
using SurveyHub.Response.Models;
using SurveyHub.Response.Repositories;
using SurveyHub.Response.Services;

namespace SurveyHub.Response.Queries;

// CQRS query side: owner-only analytics and export, without modifying stored responses.
public class ResponseQueries(SurveyClient surveys, ResponseRepository repository)
{
    private async Task<(SurveyInfo Survey, List<ResponseDocument> Responses)> ReadOwnedAsync(
        string id, string owner, CancellationToken ct)
    {
        var survey = await surveys.ByIdAsync(id, ct);
        if (survey.OwnerId != owner) throw ResponseException.Forbidden();
        return (survey, await repository.ListAsync(survey.Id, ct));
    }

    public async Task<ResultsDto> ResultsAsync(string id, string owner, CancellationToken ct)
    {
        var (survey, responses) = await ReadOwnedAsync(id, owner, ct);
        var questions = new List<QuestionResult>();
        foreach (var question in survey.Questions)
        {
            var answers = responses.SelectMany(r => r.Answers).Where(a => a.QuestionId == question.Id).ToList();
            var options = new List<OptionResult>();
            var texts = new List<string>();
            if (question.Type == "choice")
            {
                foreach (var option in question.Options)
                {
                    int count = answers.Count(a => a.OptionId == option.Id);
                    decimal percentage = answers.Count == 0 ? 0 : Math.Round(100m * count / answers.Count, 2);
                    options.Add(new OptionResult(option.Id, option.Text, count, percentage));
                }
            }
            else texts = answers.Where(a => a.AnswerText is not null).Select(a => a.AnswerText!).ToList();
            questions.Add(new QuestionResult(question.Id, question.Text, question.Type, answers.Count, options, texts));
        }
        return new ResultsDto(survey.Id, responses.Count, questions);
    }

    public async Task<byte[]> ExportAsync(string id, string owner, CancellationToken ct)
    {
        var (survey, responses) = await ReadOwnedAsync(id, owner, ct);
        var csv = new StringBuilder("responseId,submittedAt,questionId,question,answer\r\n");
        foreach (var response in responses)
        {
            foreach (var question in survey.Questions)
            {
                var answer = response.Answers.FirstOrDefault(a => a.QuestionId == question.Id);
                var value = answer?.AnswerText ?? question.Options.FirstOrDefault(o => o.Id == answer?.OptionId)?.Text ?? "";
                var fields = new[] { response.Id, response.SubmittedAt.ToDateTime().ToString("O", CultureInfo.InvariantCulture), question.Id, question.Text, value };
                csv.Append(string.Join(",", fields.Select(CsvCell))).Append("\r\n");
            }
        }
        // UTF-8 BOM supports Vietnamese text in spreadsheet applications.
        return Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv.ToString())).ToArray();
    }

    private static string CsvCell(string value)
    {
        // Quote every cell and neutralize spreadsheet formulas (including leading whitespace).
        var trimmed = value.TrimStart();
        if ((trimmed.Length > 0 && "=+-@＝＋－＠".Contains(trimmed[0])) ||
            (value.Length > 0 && "\t\r\n".Contains(value[0]))) value = "'" + value;
        return "\"" + value.Replace("\"", "\"\"") + "\"";
    }
}
