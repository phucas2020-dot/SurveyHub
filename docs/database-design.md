# Firestore schema v1.0
All IDs UUID strings, dates UTC Firestore Timestamp (ISO 8601 on API). Use document ID as `id`. Project ID is configured, not hard-coded.

| Collection | Owner | Document fields |
|---|---|---|
| users/{id} | Auth | email, passwordHash, createdAt |
| emailKeys/{sha256(normalizedEmail)} | Auth | userId; atomic create with user in transaction |
| surveys/{id} | Survey | ownerId, type (poll/survey), title, description, status (draft/published/closed), shareCode (nullable), questions[], createdAt, updatedAt |
| shareCodes/{code} | Survey | surveyId; reserve random code atomically with publish |
| responses/{id} | Response | surveyId, submittedAt, answers[] |

Question: id, text, type (choice/text), required boolean, options[]; option: id, text. Text question options []. Answer: questionId, optionId or answerText, never both. Optional unanswered question omitted. Store response and all answers in one document. Query surveys by ownerId; responses by surveyId. Sort in application for MVP or create Firestore indexes as needed. Keep all metadata server-side. Never expose passwordHash. Do not modify published question schema. Use transactions for state transitions and uniqueness; cross-service close/submit race remains as documented in spec. Production rules deny direct client access; server uses IAM, not Firestore client rules.

Local authentication: use Application Default Credentials (ADC) through authorized personal Google Cloud identity or approved service identity; never commit credential files. Docker/Render require secure credential injection configured by DevOps; environment example alone does not connect Firestore. Use separate test data and no real respondent personal data.
