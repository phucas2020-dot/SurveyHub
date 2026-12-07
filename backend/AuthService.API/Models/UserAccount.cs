using Google.Cloud.Firestore;

namespace SurveyHub.Auth.Models;

[FirestoreData]
public class UserAccount
{
    [FirestoreDocumentId]
    public string Id { get; set; } = "";
    [FirestoreProperty("email")]
    public string Email { get; set; } = "";
    [FirestoreProperty("passwordHash")]
    public string PasswordHash { get; set; } = "";
    [FirestoreProperty("createdAt")]
    public Timestamp CreatedAt { get; set; }
}
