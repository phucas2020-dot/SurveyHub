using Google.Cloud.Firestore;
using SurveyHub.Survey.Models;
using SurveyHub.Survey.Services;

namespace SurveyHub.Survey.Repositories;

public class SurveyRepository(FirestoreDb db)
{
    private DocumentReference SurveyRef(string id) => db.Collection("surveys").Document(id);
    private DocumentReference CodeRef(string code) => db.Collection("shareCodes").Document(code);

    public Task CreateAsync(SurveyDocument survey) => SurveyRef(survey.Id).CreateAsync(survey);

    public async Task<SurveyDocument?> FindAsync(string id)
    {
        if (!Guid.TryParseExact(id, "D", out _)) return null;
        var snapshot = await SurveyRef(id).GetSnapshotAsync();
        return snapshot.Exists ? snapshot.ConvertTo<SurveyDocument>() : null;
    }

    public async Task<List<SurveyDocument>> ListAsync(string ownerId)
    {
        var snapshot = await db.Collection("surveys").WhereEqualTo("ownerId", ownerId).GetSnapshotAsync();
        return snapshot.Documents.Select(x => x.ConvertTo<SurveyDocument>())
            .OrderByDescending(x => x.UpdatedAt.ToDateTime()).ToList();
    }

    public async Task<SurveyDocument?> FindByCodeAsync(string code)
    {
        if (code.Length != 32 || !code.All(Uri.IsHexDigit)) return null;
        var key = await CodeRef(code).GetSnapshotAsync();
        return key.Exists ? await FindAsync(key.GetValue<string>("surveyId")) : null;
    }

    private async Task<SurveyDocument> ReadOwnedAsync(Transaction transaction, string id, string owner)
    {
        if (!Guid.TryParseExact(id, "D", out _)) throw SurveyException.Missing();
        var snapshot = await transaction.GetSnapshotAsync(SurveyRef(id));
        if (!snapshot.Exists) throw SurveyException.Missing();
        var survey = snapshot.ConvertTo<SurveyDocument>();
        if (survey.OwnerId != owner) throw SurveyException.Forbidden();
        return survey;
    }

    // Update/delete/publish/close use transactions so simultaneous state changes cannot overwrite each other.
    public Task<SurveyDocument> UpdateAsync(string id, string owner, Action<SurveyDocument> change) =>
        db.RunTransactionAsync(async transaction =>
        {
            var survey = await ReadOwnedAsync(transaction, id, owner);
            if (survey.Status != "draft") throw SurveyException.Conflict("Only drafts can be edited.");
            change(survey);
            survey.UpdatedAt = Timestamp.FromDateTime(DateTime.UtcNow);
            transaction.Set(SurveyRef(id), survey);
            return survey;
        });

    public Task DeleteAsync(string id, string owner) => db.RunTransactionAsync(async transaction =>
    {
        var survey = await ReadOwnedAsync(transaction, id, owner);
        if (survey.Status != "draft") throw SurveyException.Conflict("Only drafts can be deleted.");
        transaction.Delete(SurveyRef(id));
        return true;
    });

    public Task<SurveyDocument> PublishAsync(string id, string owner) => db.RunTransactionAsync(async transaction =>
    {
        var survey = await ReadOwnedAsync(transaction, id, owner);
        if (survey.Status == "published") return survey;
        if (survey.Status != "draft") throw SurveyException.Conflict("Closed surveys cannot be reopened.");
        var code = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        var codeRef = CodeRef(code);
        if ((await transaction.GetSnapshotAsync(codeRef)).Exists)
            throw SurveyException.Conflict("Share code collision. Retry publishing.");
        survey.ShareCode = code;
        survey.Status = "published";
        survey.UpdatedAt = Timestamp.FromDateTime(DateTime.UtcNow);
        transaction.Create(codeRef, new Dictionary<string, object> { ["surveyId"] = id });
        transaction.Set(SurveyRef(id), survey);
        return survey;
    });

    public Task<SurveyDocument> CloseAsync(string id, string owner) => db.RunTransactionAsync(async transaction =>
    {
        var survey = await ReadOwnedAsync(transaction, id, owner);
        if (survey.Status != "published") throw SurveyException.Conflict("Only published surveys can be closed.");
        survey.Status = "closed";
        survey.UpdatedAt = Timestamp.FromDateTime(DateTime.UtcNow);
        transaction.Set(SurveyRef(id), survey);
        return survey;
    });
}
