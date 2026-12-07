$ErrorActionPreference = 'Stop'
$base = 'http://localhost:7000'
$direct = 'http://localhost:7002'
$count = 0
# HttpClient reads JSON response bodies even for non-2xx status codes on Windows PowerShell 5.1.
Add-Type -AssemblyName System.Net.Http
$client = [System.Net.Http.HttpClient]::new()
$client.Timeout = [TimeSpan]::FromSeconds(60)
function Check($name, $method, $path, $expected, $payload = $null, $headers = @{}, $hostUrl = $base, $errorCode = '') {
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
    if ($status -lt 300 -and $content) { return ($content | ConvertFrom-Json) }
}
function New-TestUser($label) {
    $credentials = @{email="survey-$label-$([guid]::NewGuid().ToString('N'))@example.com";password=[guid]::NewGuid().ToString('N')}
    $null = Check "Register $label" POST '/api/auth/register' 201 $credentials
    return (Check "Login $label" POST '/api/auth/login' 200 $credentials)
}
$owner = New-TestUser 'owner'
$other = New-TestUser 'other'
$h = @{ Authorization = "Bearer $($owner.token)" }
$otherH = @{ Authorization = "Bearer $($other.token)" }
$keyLine = Get-Content (Join-Path (Split-Path $PSScriptRoot -Parent) '.env') | Where-Object { $_ -match '^INTERNAL_API_KEY=' } | Select-Object -Last 1
if (-not $keyLine) { throw 'Local INTERNAL_API_KEY not configured' }
$key = $keyLine.Substring('INTERNAL_API_KEY='.Length)
$internal = @{ 'X-Internal-Api-Key' = $key }
$pollInput = @{type='poll';title='Editor test';description='Smoke test data';questions=@(@{text='Choose';type='choice';required=$true;options=@(@{text='VS Code'},@{text='Visual Studio'})})}
$null = Check 'Unauthorized list' GET '/api/surveys' 401
$null = Check 'Invalid poll' POST '/api/surveys' 400 @{type='poll';title='Bad';questions=@(@{text='Bad';type='text';required=$true;options=@()})} $h
$null = Check 'Duplicate options' POST '/api/surveys' 400 @{type='poll';title='Bad';questions=@(@{text='Bad';type='choice';required=$true;options=@(@{text='same'},@{text=' Same '})})} $h
$draft = Check 'Create poll' POST '/api/surveys' 201 $pollInput $h
if ($draft.status -ne 'draft' -or $draft.shareCode -or $draft.ownerId -ne $owner.user.id -or -not $draft.questions[0].id -or -not $draft.questions[0].options[0].id) { throw 'Draft response contract failed' }
$id = $draft.id
$path = "/api/surveys/$id"
$list = @(Check 'List owned surveys' GET '/api/surveys' 200 $null $h)
if ($list.id -notcontains $id) { throw 'Owned survey missing' }
$null = Check 'Get owned survey' GET $path 200 $null $h
$null = Check 'Other user forbidden' GET $path 403 $null $otherH
$null = Check 'Other user cannot edit' PUT $path 403 $pollInput $otherH
$null = Check 'Other user cannot delete' DELETE $path 403 $null $otherH
$null = Check 'Draft cannot close' POST "$path/close" 409 $null $h
$update = @{type='poll';title='Updated editor test';description='';questions=@(@{id=$draft.questions[0].id;text='Choose an editor';type='choice';required=$true;options=@(@{id=$draft.questions[0].options[0].id;text='VS Code'},@{id=$draft.questions[0].options[1].id;text='Visual Studio'})})}
$edited = Check 'Update draft' PUT $path 200 $update $h
if ($edited.title -ne $update.title -or $edited.questions[0].id -ne $draft.questions[0].id -or $edited.questions[0].options[0].id -ne $draft.questions[0].options[0].id) { throw 'Update must preserve IDs' }
$null = Check 'Unknown public code' GET '/api/surveys/public/00000000000000000000000000000000' 404
$published = Check 'Publish poll' POST "$path/publish" 200 $null $h
if ($published.status -ne 'published' -or -not $published.shareCode) { throw 'Publish contract failed' }
$again = Check 'Publish idempotent' POST "$path/publish" 200 $null $h
if ($again.shareCode -ne $published.shareCode) { throw 'Share code changed' }
$public = Check 'Public survey' GET "/api/surveys/public/$($published.shareCode)" 200
if ($public.id -ne $id -or $public.PSObject.Properties.Name -contains 'ownerId' -or $public.PSObject.Properties.Name -contains 'status') { throw 'Public contract failed' }
$null = Check 'Published edit rejected' PUT $path 409 $update $h
$null = Check 'Published delete rejected' DELETE $path 409 $null $h
$null = Check 'Missing internal key' GET "/internal/surveys/$id" 401 $null @{} $direct
$null = Check 'Wrong internal key' GET "/internal/surveys/$id" 401 $null @{'X-Internal-Api-Key'='invalid'} $direct
$internalSurvey = Check 'Internal by ID' GET "/internal/surveys/$id" 200 $null $internal $direct
if ($internalSurvey.ownerId -ne $owner.user.id) { throw 'Internal contract failed' }
$null = Check 'Internal by code' GET "/internal/surveys/by-code/$($published.shareCode)" 200 $null $internal $direct
$null = Check 'Internal not routed by gateway' GET "/internal/surveys/$id" 404 $null $internal
$closed = Check 'Close survey' POST "$path/close" 200 $null $h
if ($closed.status -ne 'closed') { throw 'Close contract failed' }
$null = Check 'Closed public link' GET "/api/surveys/public/$($published.shareCode)" 409 $null @{} $base 'SURVEY_CLOSED'
$null = Check 'Cannot reopen' POST "$path/publish" 409 $null $h
$textSurvey = @{type='survey';title='Feedback test';description='';questions=@(@{text='Feedback';type='text';required=$false;options=@()},@{text='Rating';type='choice';required=$true;options=@(@{text='Good'},@{text='Bad'})})}
$deletable = Check 'Create mixed survey' POST '/api/surveys' 201 $textSurvey $h
$deletePath = "/api/surveys/$($deletable.id)"
$null = Check 'Delete draft' DELETE $deletePath 204 $null $h
$null = Check 'Deleted survey not found' GET $deletePath 404 $null $h
if ($count -ne 32) { throw "Expected 32 HTTP checks; executed $count" }
$client.Dispose()
Write-Host "$count/32 HTTP checks passed; response contract checks passed." -ForegroundColor Green
