using System.Security.Cryptography;
using System.Text;
using Google.Cloud.Firestore;
using SurveyHub.Auth.Models;

namespace SurveyHub.Auth.Repositories;

public class UserRepository(FirestoreDb db)
{
    private DocumentReference EmailKey(string email)
    {
        string hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(email))).ToLowerInvariant();
        return db.Collection("emailKeys").Document(hash);
    }

    // A transaction prevents concurrent registrations using the same email.
    public Task<bool> CreateAsync(UserAccount user) => db.RunTransactionAsync(async transaction =>
    {
        var key = EmailKey(user.Email);
        if ((await transaction.GetSnapshotAsync(key)).Exists) return false;
        transaction.Create(db.Collection("users").Document(user.Id), user);
        transaction.Create(key, new Dictionary<string, object> { ["userId"] = user.Id });
        return true;
    });

    public async Task<UserAccount?> FindByEmailAsync(string email)
    {
        var snapshot = await EmailKey(email).GetSnapshotAsync();
        return snapshot.Exists ? await FindByIdAsync(snapshot.GetValue<string>("userId")) : null;
    }

    public async Task<UserAccount?> FindByIdAsync(string id)
    {
        var snapshot = await db.Collection("users").Document(id).GetSnapshotAsync();
        return snapshot.Exists ? snapshot.ConvertTo<UserAccount>() : null;
    }
}
