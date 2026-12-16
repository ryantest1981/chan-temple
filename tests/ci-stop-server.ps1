if (Test-Path 'server.pid') {
  $serverPid = Get-Content -LiteralPath 'server.pid'
  Stop-Process -Id $serverPid -Force -ErrorAction SilentlyContinue
}
