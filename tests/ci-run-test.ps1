param([Parameter(Mandatory = $true)][string]$Test)
$ErrorActionPreference = 'Stop'
pwsh -NoProfile -File tests/ci-start-server.ps1
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
try {
  node "tests/$Test"
  $code = $LASTEXITCODE
} finally {
  pwsh -NoProfile -File tests/ci-stop-server.ps1
}
exit $code
