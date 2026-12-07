using Google.Cloud.Firestore;
using SurveyHub.Response.Models;

namespace SurveyHub.Response.Repositories;

public class ResponseRepository(FirestoreDb db)
{
    private CollectionReference Responses => db.Collection("responses");

    public async Task<ResponseDocument> CreateAsync(string surveyId, List<AnswerDocument> answers, CancellationToken ct)
    {
        var document = new ResponseDocument
        {
            Id = Guid.NewGuid().ToString(), SurveyId = surveyId,
            SubmittedAt = Timestamp.FromDateTime(DateTime.UtcNow), Answers = answers
        };
        // Store only the applicable answer field. All answers are written atomically in one document.
        var values = answers.Select(answer =>
        {
            var data = new Dictionary<string, object> { ["questionId"] = answer.QuestionId };
            if (answer.OptionId is not null) data["optionId"] = answer.OptionId;
            else data["answerText"] = answer.AnswerText!;
            return data;
        }).ToList();
        await Responses.Document(document.Id).CreateAsync(new Dictionary<string, object>
        {
            ["surveyId"] = document.SurveyId,
            ["submittedAt"] = document.SubmittedAt,
            ["answers"] = values
        }, ct);
        return document;
    }

    public async Task<List<ResponseDocument>> ListAsync(string surveyId, CancellationToken ct)
    {
        var snapshot = await Responses.WhereEqualTo("surveyId", surveyId).GetSnapshotAsync(ct);
        return snapshot.Documents.Select(d => d.ConvertTo<ResponseDocument>())
            .OrderBy(d => d.SubmittedAt.ToDateTime()).ThenBy(d => d.Id).ToList();
    }
}
