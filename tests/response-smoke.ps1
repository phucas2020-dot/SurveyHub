$ErrorActionPreference = 'Stop'
$base = 'http://localhost:7000'
$count = 0
# HttpClient reads JSON response bodies even for non-2xx status codes on Windows PowerShell 5.1.
Add-Type -AssemblyName System.Net.Http
$client = [System.Net.Http.HttpClient]::new()
$client.Timeout = [TimeSpan]::FromSeconds(60)
function Check($name, $method, $path, $expected, $payload = $null, $headers = @{}, $hostUrl = $base, $errorCode = '', $raw = $false) {
    $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new([string]$method), [string]"$hostUrl$path")
    $response = $null
    try {
        foreach ($header in $headers.GetEnumerator()) {
            if (-not $request.Headers.TryAddWithoutValidation([string]$header.Key, [string]$header.Value)) {
                throw "$name could not add request header"
            }
        }
        if ($null -ne $payload) {
            $json = $payload | ConvertTo-Json -Depth 20 -Compress
            $request.Content = [System.Net.Http.StringContent]::new($json, [System.Text.Encoding]::UTF8, 'application/json')
        }
        $response = $client.SendAsync($request).GetAwaiter().GetResult()
        $status = [int]$response.StatusCode
        $content = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    }
    finally {
        if ($null -ne $response) { $response.Dispose() }
        $request.Dispose()
    }
    if ($status -ne $expected) { throw "$name expected HTTP $expected, received HTTP $status" }
    if ($errorCode) {
        $actualCode = '<empty or non-JSON body>'
        if ($content) {
            try {
                $parsed = $content | ConvertFrom-Json -ErrorAction Stop
                if ($parsed.code) { $actualCode = [string]$parsed.code }
                else { $actualCode = '<missing code field>' }
            }
            catch { $actualCode = '<non-JSON body>' }
        }
        if ($actualCode -cne $errorCode) {
            throw "$name HTTP $status expected error code $errorCode, received $actualCode"
        }
    }
    $script:count++
    Write-Host "PASS $name ($status)" -ForegroundColor Green
    if ($status -lt 300 -and $content) { if ($raw) { return $content }; return ($content | ConvertFrom-Json) }
}
function New-TestUser($label) {
    $credentials = @{email="response-$label-$([guid]::NewGuid().ToString('N'))@example.com";password=[guid]::NewGuid().ToString('N')}
    $null = Check "Register $label" POST '/api/auth/register' 201 $credentials
    return (Check "Login $label" POST '/api/auth/login' 200 $credentials)
}

$owner = New-TestUser 'owner'
$other = New-TestUser 'other'
$h = @{ Authorization = "Bearer $($owner.token)" }
$otherH = @{ Authorization = "Bearer $($other.token)" }
$input = @{type='survey';title='Response smoke test';description='Synthetic test';questions=@(
    @{text='Required choice';type='choice';required=$true;options=@(@{text='A'},@{text='B'},@{text='C'})},
    @{text='Optional choice';type='choice';required=$false;options=@(@{text='Yes'},@{text='No'})},
    @{text='Optional feedback';type='text';required=$false;options=@()}
)}
$draft = Check 'Create survey' POST '/api/surveys' 201 $input $h
$id = $draft.id
$resultsPath = "/api/responses/surveys/$id/results"
$exportPath = "/api/responses/surveys/$id/export"
$null = Check 'Unknown share code' POST '/api/responses/public/00000000000000000000000000000000' 404 @{answers=@()} @{} $base 'NOT_FOUND'
$published = Check 'Publish survey' POST "/api/surveys/$id/publish" 200 $null $h
$path = "/api/responses/public/$($published.shareCode)"
$q1 = $published.questions[0]; $q2 = $published.questions[1]; $q3 = $published.questions[2]
$a = @{questionId=$q1.id;optionId=$q1.options[0].id}
$b = @{questionId=$q1.id;optionId=$q1.options[1].id}
$yes = @{questionId=$q2.id;optionId=$q2.options[0].id}
$no = @{questionId=$q2.id;optionId=$q2.options[1].id}
$text = @{questionId=$q3.id;answerText='=1+1'}
$null = Check 'Results missing token' GET $resultsPath 401 $null @{} $base 'UNAUTHORIZED'
$null = Check 'Results nonowner' GET $resultsPath 403 $null $otherH $base 'FORBIDDEN'
$null = Check 'Unknown results' GET '/api/responses/surveys/00000000-0000-0000-0000-000000000000/results' 404 $null $h
$empty = Check 'Zero responses' GET $resultsPath 200 $null $h
if ($empty.totalResponses -ne 0 -or $empty.questions[0].options.Count -ne 3 -or @($empty.questions[0].options | Where-Object { $_.count -ne 0 -or $_.percentage -ne 0 }).Count -ne 0) { throw 'Empty results contract failed' }
$null = Check 'Missing answers array' POST $path 400 @{} @{} $base 'VALIDATION_ERROR'
$null = Check 'Missing required answer' POST $path 400 @{answers=@($yes)} @{} $base 'VALIDATION_ERROR'
$null = Check 'Unknown question' POST $path 400 @{answers=@($a,@{questionId=[guid]::NewGuid().ToString();optionId=$q1.options[0].id})} @{} $base 'VALIDATION_ERROR'
$null = Check 'Duplicate question' POST $path 400 @{answers=@($a,$b)} @{} $base 'VALIDATION_ERROR'
$null = Check 'Wrong option' POST $path 400 @{answers=@(@{questionId=$q1.id;optionId=$q2.options[0].id})} @{} $base 'VALIDATION_ERROR'
$null = Check 'Choice with text' POST $path 400 @{answers=@(@{questionId=$q1.id;answerText='wrong'})} @{} $base 'VALIDATION_ERROR'
$null = Check 'Both answer types' POST $path 400 @{answers=@(@{questionId=$q1.id;optionId=$q1.options[0].id;answerText='wrong'})} @{} $base 'VALIDATION_ERROR'
$null = Check 'Text with option' POST $path 400 @{answers=@($a,@{questionId=$q3.id;optionId=$q1.options[0].id})} @{} $base 'VALIDATION_ERROR'
$null = Check 'Blank text' POST $path 400 @{answers=@($a,@{questionId=$q3.id;answerText='  '})} @{} $base 'VALIDATION_ERROR'
$null = Check 'Long text' POST $path 400 @{answers=@($a,@{questionId=$q3.id;answerText=('x'*1001)})} @{} $base 'VALIDATION_ERROR'
$stillEmpty = Check 'Invalid requests did not write' GET $resultsPath 200 $null $h
if ($stillEmpty.totalResponses -ne 0) { throw 'Invalid response persisted' }
$r1 = Check 'Submit anonymous response 1' POST $path 201 @{answers=@($a,$yes,$text)}
$r2 = Check 'Submit anonymous response 2' POST $path 201 @{answers=@($a,$no)}
$r3 = Check 'Submit anonymous response 3' POST $path 201 @{answers=@($b)}
if (-not $r1.id -or -not $r1.submittedAt -or $r1.surveyId -ne $id -or $r1.id -eq $r2.id -or $r2.id -eq $r3.id) { throw 'Submit contract failed' }
$result = Check 'Analytics' GET $resultsPath 200 $null $h
if ($result.surveyId -ne $id -or $result.totalResponses -ne 3 -or $result.questions.Count -ne 3) { throw 'Total response count failed' }
$c = $result.questions[0]; $optional = $result.questions[1]; $feedback = $result.questions[2]
if ($c.answeredCount -ne 3 -or $c.options.Count -ne 3 -or $c.options[0].count -ne 2 -or $c.options[0].percentage -ne 66.67 -or $c.options[1].count -ne 1 -or $c.options[1].percentage -ne 33.33 -or $c.options[2].count -ne 0 -or $c.options[2].percentage -ne 0) { throw 'Choice counts or percentages incorrect' }
if ($optional.answeredCount -ne 2 -or $optional.options[0].count -ne 1 -or $optional.options[0].percentage -ne 50 -or $optional.options[1].percentage -ne 50) { throw 'Optional denominator incorrect' }
if ($feedback.answeredCount -ne 1 -or $feedback.textAnswers.Count -ne 1 -or $feedback.textAnswers[0] -ne '=1+1' -or $feedback.options.Count -ne 0) { throw 'Text analytics incorrect' }
$null = Check 'Close survey' POST "/api/surveys/$id/close" 200 $null $h
$null = Check 'Closed survey rejects submissions' POST $path 409 @{answers=@($a)} @{} $base 'SURVEY_CLOSED'
$after = Check 'Closed survey retains results' GET $resultsPath 200 $null $h
if ($after.totalResponses -ne 3) { throw 'Closed survey results incorrect' }
$null = Check 'Export missing token' GET $exportPath 401
$null = Check 'Export nonowner' GET $exportPath 403 $null $otherH $base 'FORBIDDEN'
$csv = Check 'Export owner' GET $exportPath 200 $null $h $base '' $true
if (-not $csv.TrimStart([char]0xFEFF).StartsWith('responseId,submittedAt,questionId,question,answer') -or -not $csv.Contains("'=1+1")) { throw 'CSV header or formula protection failed' }
if ($count -ne 32) { throw "Expected 32 HTTP checks; executed $count" }
$client.Dispose()
Write-Host "$count/32 HTTP checks passed; response contract and analytics checks passed." -ForegroundColor Green
