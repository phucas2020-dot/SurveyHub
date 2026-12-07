$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$path = Join-Path $root '.env'
$adc = Join-Path $env:APPDATA 'gcloud/application_default_credentials.json'
if (!(Test-Path -LiteralPath $adc -PathType Leaf)) { throw 'ADC not found. Run gcloud auth application-default login first.' }
$values = @{}
$lines = if (Test-Path $path) { @(Get-Content $path) } else { @() }
foreach ($line in $lines) { if ($line -match '^([A-Z_][A-Z0-9_]*)=(.*)$') { $values[$Matches[1]] = $Matches[2] } }
function New-Secret {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes)
}
$updates = @{ FIRESTORE_PROJECT_ID='surveyhub-aabc4'; ADC_FILE=($adc.Replace([char]92,[char]47)) }
foreach ($name in @('JWT_SECRET','INTERNAL_API_KEY')) {
    if (-not $values[$name] -or $values[$name].Length -lt 32 -or $values[$name] -like 'replace*') { $updates[$name] = New-Secret }
}
$out = @($lines | Where-Object { !($_ -match '^([A-Z_][A-Z0-9_]*)=' -and $updates.ContainsKey($Matches[1])) })
foreach ($name in $updates.Keys) { $out += "$name=$($updates[$name])" }
Set-Content -LiteralPath $path -Value $out -Encoding ascii
Write-Host 'Local .env configured. Secrets were not printed. Do not commit .env or ADC.'
