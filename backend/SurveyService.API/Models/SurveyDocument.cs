using Google.Cloud.Firestore;

namespace SurveyHub.Survey.Models;

[FirestoreData]
public class SurveyDocument
{
    [FirestoreDocumentId] public string Id { get; set; } = "";
    [FirestoreProperty("ownerId")] public string OwnerId { get; set; } = "";
    [FirestoreProperty("type")] public string Type { get; set; } = "";
    [FirestoreProperty("title")] public string Title { get; set; } = "";
    [FirestoreProperty("description")] public string Description { get; set; } = "";
    [FirestoreProperty("status")] public string Status { get; set; } = "draft";
    [FirestoreProperty("shareCode")] public string? ShareCode { get; set; }
    [FirestoreProperty("questions")] public List<QuestionDocument> Questions { get; set; } = new();
    [FirestoreProperty("createdAt")] public Timestamp CreatedAt { get; set; }
    [FirestoreProperty("updatedAt")] public Timestamp UpdatedAt { get; set; }
}

[FirestoreData]
public class QuestionDocument
{
    [FirestoreProperty("id")] public string Id { get; set; } = "";
    [FirestoreProperty("text")] public string Text { get; set; } = "";
    [FirestoreProperty("type")] public string Type { get; set; } = "";
    [FirestoreProperty("required")] public bool Required { get; set; }
    [FirestoreProperty("options")] public List<OptionDocument> Options { get; set; } = new();
}

[FirestoreData]
public class OptionDocument
{
    [FirestoreProperty("id")] public string Id { get; set; } = "";
    [FirestoreProperty("text")] public string Text { get; set; } = "";
}
