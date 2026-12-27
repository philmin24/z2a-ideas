<#
.SYNOPSIS
  One-command installer for the z2a-ideas Antigravity Skill on any Windows PC (Home or Office).
  Downloads SKILL.md and scripts/z2a.ps1 from GitHub into %USERPROFILE%\.gemini\config\skills\z2a-ideas\
  and saves Z2A_ENDPOINT_URL and Z2A_SECRET_KEY as Windows User environment variables.
#>

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$skillDir   = Join-Path $env:USERPROFILE ".gemini\config\skills\z2a-ideas"
$scriptsDir = Join-Path $skillDir "scripts"
New-Item -ItemType Directory -Path $scriptsDir -Force | Out-Null

$baseRaw = "https://raw.githubusercontent.com/philmin24/z2a-ideas/main/antigravity-skill/z2a-ideas"

Write-Host "Downloading z2a-ideas Antigravity Skill..." -ForegroundColor Cyan
Invoke-WebRequest -Uri "$baseRaw/SKILL.md" -OutFile (Join-Path $skillDir "SKILL.md") -UseBasicParsing
Invoke-WebRequest -Uri "$baseRaw/scripts/z2a.ps1" -OutFile (Join-Path $scriptsDir "z2a.ps1") -UseBasicParsing

$url = Read-Host "Paste your Google Apps Script Web App URL (ends with /exec)"
$key = Read-Host "Enter your Z2A Secret Key"

if (-not [string]::IsNullOrWhiteSpace($url)) {
    [Environment]::SetEnvironmentVariable("Z2A_ENDPOINT_URL", $url.Trim(), "User")
}
if (-not [string]::IsNullOrWhiteSpace($key)) {
    [Environment]::SetEnvironmentVariable("Z2A_SECRET_KEY", $key.Trim(), "User")
}

Write-Host ""
Write-Host "Installed to: $skillDir" -ForegroundColor Green
Write-Host "Testing connection..." -ForegroundColor Cyan
& (Join-Path $scriptsDir "z2a.ps1") -Action list
