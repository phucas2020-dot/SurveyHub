namespace SurveyHub.Response.Services;

public class ResponseException(int status, string code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
    public static ResponseException Invalid(string message) => new(400, "VALIDATION_ERROR", message);
    public static ResponseException Missing() => new(404, "NOT_FOUND", "Survey not found.");
    public static ResponseException Forbidden() => new(403, "FORBIDDEN", "You do not own this survey.");
    public static ResponseException Closed() => new(409, "SURVEY_CLOSED", "This survey is closed.");
    public static ResponseException Unavailable() => new(503, "DEPENDENCY_UNAVAILABLE", "Survey service unavailable. Try again later.");
}
