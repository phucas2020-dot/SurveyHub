# Firestore database design

The implementation uses Cloud Firestore Native mode. The configured project is passed to `FirestoreDb.Create(projectId)`; no client-side Firebase SDK is used. The same physical database holds collections with logical ownership. IDs are UUID strings except lookup document IDs. Firestore timestamps represent UTC; API DTOs serialize dates as ISO 8601.

## Collections and fields

| Collection / document ID | Owner | Stored fields |
|---|---|---|
| `users/{uuid}` | Auth | `email`, `passwordHash`, `createdAt` |
| `emailKeys/{sha256(normalizedEmail)}` | Auth | `userId` |
| `surveys/{uuid}` | Survey | `ownerId`, `type`, `title`, `description`, `status`, `shareCode`, `questions`, `createdAt`, `updatedAt` |
| `shareCodes/{32 lowercase hex chars}` | Survey | `surveyId` |
| `responses/{uuid}` | Response | `surveyId`, `submittedAt`, `answers` |

`id` is represented by Firestore document ID and mapped into DTOs, rather than duplicated as a normal field. Draft `shareCode` is nullable. Questions contain `id`, `text`, `type`, `required`, `options`; options contain `id`, `text`. Text questions have empty options. Answers store `questionId` and exactly one of `optionId` or `answerText`; unanswered optional items are omitted.

## Logical relationship diagram

```mermaid
flowchart LR
    E[emailKeys: SHA-256 email] -->|userId| U[users: UUID]
    S[surveys: UUID] -->|ownerId| U
    K[shareCodes: random hex] -->|surveyId| S
    R[responses: UUID] -->|surveyId| S
    S -->|embedded array| Q[Questions and options]
    R -->|embedded array| A[Answers]
    A -.->|questionId / optionId| Q
```

These are application-level references, not enforced relational foreign keys. There are no SQL tables, joins or EF Core migrations.

## Integrity and access patterns

| Operation | Implementation |
|---|---|
| Register | Transaction checks email lookup, creates account and lookup together; concurrent duplicates rejected |
| Login | Normalize email, hash for lookup, retrieve user document, verify password hash |
| List owned surveys | Equality query on `ownerId`; sort descending by `updatedAt` in application |
| Edit/delete/close | Transaction reads ownership and current state before write/delete |
| Publish | Transaction reserves 16 random bytes encoded as 32 lowercase hex characters and updates survey; collision produces conflict |
| Open public link | Resolve `shareCodes` then survey; filter by status and project public DTO |
| Submit | Read published survey through internal API twice, validate, create a single response document atomically |
| Results/export | Equality query on `surveyId`; sort by `submittedAt`, then ID; aggregate or export in memory |

Existing equality queries rely on Firestore indexing; no composite-index definition is shipped. If introducing combined filters or server-side sorts, review index requirements. Data is not duplicated across independent service databases. Published question IDs are immutable, preserving interpretation of historical responses.

## Operational and privacy considerations

- Use local ADC for development; hosted services use server credentials and IAM. Client security rules should deny direct browser access; deployed rules are not in this archive and must be checked separately.
- `passwordHash` is never returned in public/account DTOs. No respondent name, email or IP field is stored in response documents, though free-text answers can contain personal information and hosting logs may have request metadata.
- Smoke tests create synthetic accounts/surveys/responses; many records remain. Use a dedicated development database or an approved cleanup process, never bulk-delete real data.
- There is no backup/restore procedure, TTL, retention automation or verified recovery plan in this source. Cross-service close/submit race and in-memory aggregation remain limitations.

Source anchors: `UserRepository.cs`, `SurveyRepository.cs`, `ResponseRepository.cs`, the `Models/` directories, `ResponseCommands.cs`, `ResponseQueries.cs`.
