# Run from repository root after local Compose starts.
$ErrorActionPreference = 'Stop'
$base = 'http://localhost:7000/api/auth'
$email = "auth-test-$([guid]::NewGuid().ToString('N'))@example.com"
$password = [guid]::NewGuid().ToString('N')
function Check($name, $method, $path, $expected, $payload = $null, $headers = @{}) {
    $params = @{ Uri = "$base$path"; Method = $method; Headers = $headers; UseBasicParsing = $true; ErrorAction = 'Stop' }
    if ($null -ne $payload) { $params.ContentType = 'application/json'; $params.Body = ($payload | ConvertTo-Json -Compress) }
    $content = $null
    try { $r = Invoke-WebRequest @params; $status = [int]$r.StatusCode; $content = $r.Content }
    catch { if ($null -eq $_.Exception.Response) { throw }; $status = [int]$_.Exception.Response.StatusCode }
    if ($status -ne $expected) { throw "$name expected $expected, received $status" }
    Write-Host "PASS $name ($status)" -ForegroundColor Green
    if ($content) { return ($content | ConvertFrom-Json) }
}
$user = Check 'Register' 'POST' '/register' 201 @{ email=$email; password=$password }
if (-not $user.id -or $user.email -ne $email -or $user.PSObject.Properties.Name -contains 'passwordHash') { throw 'Register response contract failed' }
$null = Check 'Duplicate email' 'POST' '/register' 409 @{email=$email.ToUpperInvariant();password=$password}
$null = Check 'Short password' 'POST' '/register' 400 @{email=$email;password='short'}
$login = Check 'Login' 'POST' '/login' 200 @{email=$email;password=$password}
if (-not $login.token -or $login.user.id -ne $user.id -or -not $login.expiresAt) { throw 'Login response contract failed' }
$null = Check 'Wrong password' 'POST' '/login' 401 @{email=$email;password='incorrect-password'}
$null = Check 'Missing token' 'GET' '/me' 401
$profile = Check 'Profile' 'GET' '/me' 200 $null @{Authorization="Bearer $($login.token)"}
if ($profile.id -ne $user.id -or $profile.email -ne $email -or $profile.PSObject.Properties.Name -contains 'passwordHash') { throw 'Profile response contract failed' }
$null = Check 'Invalid token' 'GET' '/me' 401 $null @{Authorization='Bearer invalid'}
Write-Host '8/8 HTTP checks passed; response checks passed.' -ForegroundColor Green
