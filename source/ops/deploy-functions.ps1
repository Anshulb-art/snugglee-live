param([Parameter(Mandatory=$true)][ValidatePattern('^[a-z0-9]{20}$')][string]$ProjectRef)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
Write-Host 'Deploying release candidate functions to the specified project.'
Write-Host 'Apply all required incremental migrations in order; review START-LIVE-ROOM-3.9.2.md.'
& npm.cmd ci --prefix supabase/functions --ignore-scripts
if($LASTEXITCODE -ne 0){throw 'Server dependency installation failed.'}
$functions=@('apply-room-moderation','agora-token','room-mic-control','equip-style','send-room-gift','redeem-crystal-item','billing-status','billing-webhook','push-worker','moderation-worker','translate-message','assist-message','delete-account','presence-worker','event-reminders','game-hub','record-login','record-logout')
foreach($name in $functions){
 & npx.cmd supabase@2.117.0 functions deploy $name --project-ref $ProjectRef
 if($LASTEXITCODE -ne 0){throw "Deployment stopped at $name. Keep the release closed and resolve the error."}
}
Write-Host 'Functions deployed. Complete the device and provider acceptance tests before launch.'
