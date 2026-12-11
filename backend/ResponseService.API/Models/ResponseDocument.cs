using Google.Cloud.Firestore;

namespace SurveyHub.Response.Models;

[FirestoreData]
public class ResponseDocument
{
    [FirestoreDocumentId] public string Id { get; set; } = "";
    [FirestoreProperty("surveyId")] public string SurveyId { get; set; } = "";
    [FirestoreProperty("submittedAt")] public Timestamp SubmittedAt { get; set; }
    [FirestoreProperty("answers")] public List<AnswerDocument> Answers { get; set; } = new();
}

[FirestoreData]
public class AnswerDocument
{
    [FirestoreProperty("questionId")] public string QuestionId { get; set; } = "";
    [FirestoreProperty("optionId")] public string? OptionId { get; set; }
    [FirestoreProperty("answerText")] public string? AnswerText { get; set; }
}
