$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
Write-Host 'Snugglee sign-in setup - project fzpokiuqrnqqlrgryfat'
Write-Host '1. Google only (can be activated before SMS is ready)'
Write-Host '2. Phone only - replace Twilio with Vonage'
Write-Host '3. Both'
$choice = Read-Host 'Choose 1, 2 or 3'
$mode = switch ($choice) { '1' {'google'} '2' {'phone'} '3' {'both'} default {throw 'Choose 1, 2 or 3.'} }
function Read-Secret([string]$Prompt) {
 $secure = Read-Host $Prompt -AsSecureString
 $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
 try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
 finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
$data = @{ mode=$mode; accessToken=(Read-Secret 'Supabase personal access token with auth configuration access') }
try {
 if ($mode -ne 'phone') {
  $data.googleClientId = Read-Host 'Google OAuth Web client ID'
  $data.googleSecret = Read-Secret 'Google OAuth client secret'
 }
 if ($mode -ne 'google') {
  $data.vonageKey = Read-Secret 'Vonage API key'
  $data.vonageSecret = Read-Secret 'Vonage API secret'
  $data.vonageFrom = Read-Host 'Vonage approved sender ID or number'
 }
 $data | ConvertTo-Json -Compress | node ops/configure-auth.cjs
 if ($LASTEXITCODE -ne 0) { throw 'Configuration did not verify. Check the settings in the provider dashboards.' }
} finally { $data.Clear(); Remove-Variable data -ErrorAction SilentlyContinue }
