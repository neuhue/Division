# Install the Division panel into Cavalry on Windows and point it at this
# clone's cache. The Windows twin of scripts/install-panel.sh.
#
#   scripts\install-panel.ps1                  install (safe to run again)
#   scripts\install-panel.ps1 -DryRun          show what would happen, change nothing
#   scripts\install-panel.ps1 -Cache DIR       use a different cache folder
#   scripts\install-panel.ps1 -ScriptsDir DIR  use a different Cavalry Scripts folder
#
# If Windows says running scripts is disabled, run it this way instead:
#   powershell -ExecutionPolicy Bypass -File scripts\install-panel.ps1
#
# What it does:
#   1. Copies cavalry-panel\Division.js into Cavalry's Scripts folder
#      (%APPDATA%\Cavalry\Scripts).
#   2. Writes Division_assets\settings.json next to it, saying where the cache is.
# It never touches your compositions or anything else in the Scripts folder.

param(
  [string]$Cache = "",
  [string]$ScriptsDir = "",
  [switch]$DryRun,
  [switch]$Help
)

$ErrorActionPreference = "Stop"

if ($Help) {
  Get-Content $PSCommandPath | Select-Object -Skip 2 -First 15 | ForEach-Object { $_ -replace '^# ?', '' }
  exit 0
}

$repo = Split-Path -Parent $PSScriptRoot

if (-not $Cache) {
  if ($env:DIVISION_CACHE) { $Cache = $env:DIVISION_CACHE } else { $Cache = Join-Path $repo "cache" }
}
if (-not $ScriptsDir) {
  if ($env:CAVALRY_SCRIPTS_DIR) {
    $ScriptsDir = $env:CAVALRY_SCRIPTS_DIR
  } else {
    if (-not $env:APPDATA) { Write-Error "APPDATA isn't set. Pass -ScriptsDir with Cavalry's Scripts folder."; exit 2 }
    $ScriptsDir = Join-Path $env:APPDATA "Cavalry\Scripts"
  }
}

$src = Join-Path $repo "cavalry-panel\Division.js"
if (-not (Test-Path -LiteralPath $src -PathType Leaf)) {
  Write-Error "Can't find $src. Run this from a Division clone."
  exit 1
}

# Make the cache path absolute, so the panel finds it from anywhere.
if (-not [System.IO.Path]::IsPathRooted($Cache)) { $Cache = Join-Path (Get-Location).Path $Cache }
$Cache = [System.IO.Path]::GetFullPath($Cache)

# ConvertTo-Json escapes backslashes and quotes in the path.
$settings = [ordered]@{ cache = $Cache } | ConvertTo-Json

$assets = Join-Path $ScriptsDir "Division_assets"

Write-Output "Division panel install"
Write-Output "  panel:    $src"
Write-Output "  into:     $(Join-Path $ScriptsDir 'Division.js')"
Write-Output "  settings: $(Join-Path $assets 'settings.json')"
Write-Output "  cache:    $Cache"

if (-not (Test-Path -LiteralPath (Split-Path -Parent $ScriptsDir))) {
  Write-Output "Note: $(Split-Path -Parent $ScriptsDir) doesn't exist yet. Is Cavalry installed? Creating it anyway."
}
if (-not (Test-Path -LiteralPath $Cache)) {
  Write-Output "Note: the cache folder doesn't exist yet. The bridge creates it on your first export."
}

if ($DryRun) {
  Write-Output "Dry run: nothing changed."
  exit 0
}

New-Item -ItemType Directory -Force -Path $assets | Out-Null
Copy-Item -LiteralPath $src -Destination (Join-Path $ScriptsDir "Division.js") -Force
# Write to a temporary file, then move it into place, so the panel never
# reads a half-written file. UTF-8 without a byte order mark.
$tmp = Join-Path $assets "settings.json.tmp"
[System.IO.File]::WriteAllText($tmp, $settings + "`n", (New-Object System.Text.UTF8Encoding $false))
Move-Item -LiteralPath $tmp -Destination (Join-Path $assets "settings.json") -Force

Write-Output "Done. In Cavalry: Scripts > Division (or click Refresh if it's already open)."
