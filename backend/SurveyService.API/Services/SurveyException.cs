namespace SurveyHub.Survey.Services;

public class SurveyException(int status, string code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
    public static SurveyException Invalid(string message) => new(400, "VALIDATION_ERROR", message);
    public static SurveyException Missing() => new(404, "NOT_FOUND", "Survey not found.");
    public static SurveyException Forbidden() => new(403, "FORBIDDEN", "You do not own this survey.");
    public static SurveyException Conflict(string message) => new(409, "STATE_CONFLICT", message);
    public static SurveyException Closed() => new(409, "SURVEY_CLOSED", "This survey is closed.");
}
