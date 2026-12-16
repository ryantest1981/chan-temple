$ErrorActionPreference = 'Stop'
$out = 'server.out.log'
$err = 'server.err.log'
Remove-Item -LiteralPath $out, $err, 'server.pid' -Force -ErrorAction SilentlyContinue
$p = Start-Process node -ArgumentList 'server/index.mjs' -PassThru -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err
$p.Id | Out-File -FilePath 'server.pid' -Encoding ascii
$health = $env:TEST_URL + 'health'
for ($i = 0; $i -lt 60; $i++) {
  if ($p.HasExited) { break }
  try {
    if ((Invoke-WebRequest -UseBasicParsing -Uri $health -TimeoutSec 2).StatusCode -eq 200) {
      Write-Output 'gateway ready'
      exit 0
    }
  } catch { }
  Start-Sleep -Seconds 1
}
Write-Output '--- server stdout ---'
if (Test-Path $out) { Get-Content -LiteralPath $out -Encoding UTF8 }
Write-Output '--- server stderr ---'
if (Test-Path $err) { Get-Content -LiteralPath $err -Encoding UTF8 }
throw 'gateway not ready'
