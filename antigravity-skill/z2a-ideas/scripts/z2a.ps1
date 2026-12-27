<#
.SYNOPSIS
  Zero-dependency PowerShell CLI for syncing Zero to Antigravity video ideas
  with Google Tasks via the personal Google Apps Script bridge.

.DESCRIPTION
  Reads Z2A_ENDPOINT_URL and Z2A_SECRET_KEY from Process / User / Machine
  environment variables and supports: list, add, update, delete.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("list", "add", "update", "delete")]
    [string]$Action,

    [string]$Id,
    [string]$Match,
    [string]$Title,
    [Nullable[int]]$Minutes = $null,
    [Nullable[int]]$Rating = $null,
    [string]$Notes,
    [string]$NotesFile,
    [switch]$Json
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Get-EnvAnyScope {
    param([string]$Name)
    foreach ($scope in @("Process", "User", "Machine")) {
        $val = [Environment]::GetEnvironmentVariable($Name, $scope)
        if (-not [string]::IsNullOrWhiteSpace($val)) {
            return $val.Trim()
        }
    }
    return $null
}

$endpoint = Get-EnvAnyScope -Name "Z2A_ENDPOINT_URL"
$secret   = Get-EnvAnyScope -Name "Z2A_SECRET_KEY"

if ([string]::IsNullOrWhiteSpace($endpoint) -or [string]::IsNullOrWhiteSpace($secret)) {
    Write-Error @"
Missing Z2A_ENDPOINT_URL or Z2A_SECRET_KEY environment variables.
Run these two commands once in PowerShell:
  [Environment]::SetEnvironmentVariable("Z2A_ENDPOINT_URL", "https://script.google.com/macros/s/.../exec", "User")
  [Environment]::SetEnvironmentVariable("Z2A_SECRET_KEY", "your-secret-key", "User")
"@
    exit 1
}

if ($NotesFile) {
    if (-not (Test-Path -LiteralPath $NotesFile)) {
        Write-Error "NotesFile not found: $NotesFile"
        exit 1
    }
    $Notes = Get-Content -LiteralPath $NotesFile -Raw -Encoding UTF8
}

# Build payload
$payload = [ordered]@{
    key    = $secret
    action = $Action
}

if ($Id)    { $payload.id = $Id }
if ($Match) { $payload.match = $Match }
if ($PSBoundParameters.ContainsKey("Title"))   { $payload.title = $Title }
if ($null -ne $Minutes)                        { $payload.minutes = $Minutes }
if ($null -ne $Rating)                         { $payload.rating = $Rating }
if ($PSBoundParameters.ContainsKey("Notes") -or $NotesFile) { $payload.notes = $Notes }

# Ensure TLS 1.2 on Windows PowerShell 5.1
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if ($Action -eq "list") {
    $sep = if ($endpoint -match "\?") { "&" } else { "?" }
    $url = "{0}{1}key={2}&_t={3}" -f $endpoint, $sep, [Uri]::EscapeDataString($secret), [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $rawResp = Invoke-WebRequest -Uri $url -Method Get -UseBasicParsing
    $respText = [System.Text.Encoding]::UTF8.GetString($rawResp.RawContentStream.ToArray())
    if ([string]::IsNullOrWhiteSpace($respText)) { $respText = $rawResp.Content }
    $data = $respText | ConvertFrom-Json
} else {
    $jsonBody = $payload | ConvertTo-Json -Depth 5 -Compress
    $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonBody)

    # Apps Script responds to POST with a 302 redirect to a GET result URL.
    # PowerShell's Invoke-WebRequest follows 302 cleanly while preserving UTF-8 bytes.
    $rawResp = Invoke-WebRequest `
        -Uri $endpoint `
        -Method Post `
        -Body $bodyBytes `
        -ContentType "text/plain; charset=utf-8" `
        -UseBasicParsing

    $respText = [System.Text.Encoding]::UTF8.GetString($rawResp.RawContentStream.ToArray())
    if ([string]::IsNullOrWhiteSpace($respText)) { $respText = $rawResp.Content }
    $data = $respText | ConvertFrom-Json
}

if (-not $data -or $data.ok -ne $true) {
    $errMsg = if ($data -and $data.error) { $data.error } else { "Unknown error from Apps Script" }
    if ($data -and $data.matches) {
        Write-Host "Multiple matches found:" -ForegroundColor Yellow
        $data.matches | ForEach-Object { Write-Host ("  - [{0}] {1}" -f $_.id, $_.rawTitle) }
    }
    Write-Error $errMsg
    exit 1
}

if ($Json) {
    $data | ConvertTo-Json -Depth 10
    exit 0
}

switch ($Action) {
    "list" {
        $items = @($data.items)
        Write-Host ("Zero to Antigravity Ideas ({0})" -f $items.Count) -ForegroundColor Cyan
        Write-Host ("-" * 60)
        $i = 1
        foreach ($item in $items) {
            $hasNotes = if (-not [string]::IsNullOrWhiteSpace($item.notes)) { " [has notes]" } else { "" }
            Write-Host ("{0,2}. {1}{2}" -f $i, $item.rawTitle, $hasNotes)
            Write-Host ("    id: {0}" -f $item.id) -ForegroundColor DarkGray
            if (-not [string]::IsNullOrWhiteSpace($item.notes)) {
                $preview = ($item.notes -replace "`r?`n", " / ")
                if ($preview.Length -gt 110) { $preview = $preview.Substring(0, 107) + "..." }
                Write-Host ("    notes: {0}" -f $preview) -ForegroundColor Gray
            }
            $i++
        }
    }
    "add" {
        Write-Host "Added:" -ForegroundColor Green
        Write-Host ("  {0}" -f $data.item.rawTitle)
        Write-Host ("  id: {0}" -f $data.item.id) -ForegroundColor DarkGray
    }
    "update" {
        Write-Host "Updated:" -ForegroundColor Green
        Write-Host ("  {0}" -f $data.item.rawTitle)
        Write-Host ("  id: {0}" -f $data.item.id) -ForegroundColor DarkGray
    }
    "delete" {
        Write-Host "Deleted:" -ForegroundColor Yellow
        Write-Host ("  {0}" -f $data.deleted.rawTitle)
    }
}
