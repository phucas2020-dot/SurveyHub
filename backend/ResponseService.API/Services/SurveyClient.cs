using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using SurveyHub.Response.DTOs;

namespace SurveyHub.Response.Services;

public class SurveyClient(HttpClient client, IConfiguration configuration)
{
    public Task<SurveyInfo> ByCodeAsync(string code, CancellationToken ct) =>
        ReadAsync("internal/surveys/by-code/" + Uri.EscapeDataString(code), ct);

    public Task<SurveyInfo> ByIdAsync(string id, CancellationToken ct) =>
        ReadAsync("internal/surveys/" + Uri.EscapeDataString(id), ct);

    private async Task<SurveyInfo> ReadAsync(string path, CancellationToken ct)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, path);
            request.Headers.Add("X-Internal-Api-Key", configuration["INTERNAL_API_KEY"]!);
            using var response = await client.SendAsync(request, ct);
            if (response.StatusCode == HttpStatusCode.NotFound) throw ResponseException.Missing();
            if (!response.IsSuccessStatusCode) throw ResponseException.Unavailable();
            var survey = await response.Content.ReadFromJsonAsync<SurveyInfo>(cancellationToken: ct);
            if (survey is null || string.IsNullOrWhiteSpace(survey.Id) || survey.Questions is null)
                throw ResponseException.Unavailable();
            return survey;
        }
        catch (HttpRequestException) { throw ResponseException.Unavailable(); }
        catch (JsonException) { throw ResponseException.Unavailable(); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw ResponseException.Unavailable(); }
    }
}
