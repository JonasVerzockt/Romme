# Builds the Microsoft Store package for Romme with a locally running PWABuilder
# packaging service (https://github.com/pwa-builder/PWABuilder, MIT,
# apps/pwabuilder-microsoft-store). Use it while the hosted service fails.
# Start the service first (see docs/msstore/README.md), then run in a second window:
#   powershell -ExecutionPolicy Bypass -File make-package.ps1
param(
  [string]$Service = 'https://localhost:5001',
  [string]$Out = "$HOME\Downloads\romme-msstore.zip"
)
$ErrorActionPreference = 'Stop'

# JSON with \u escapes so the file stays ASCII (Windows PowerShell 5.1 reads scripts as ANSI).
# Name: "Rommé – 8 Runden" (must match the name reserved in Partner Center).
$body = @'
{
  "url": "https://romme.jonasverzocktserver.de:7843/",
  "name": "Rommé – 8 Runden",
  "packageId": "JonasVerzockt.Romm8Runden",
  "version": "1.0.1",
  "allowSigning": true,
  "publisher": {
    "displayName": "JonasVerzockt",
    "commonName": "CN=F1B4FCA7-7175-468C-91CB-9CA29D0AB7EC"
  },
  "classicPackage": { "generate": true, "version": "1.0.0" },
  "resourceLanguage": "de",
  "targetDeviceFamilies": ["Desktop"],
  "images": {
    "baseImage": "https://raw.githubusercontent.com/JonasVerzockt/Romme/main/apps/web/public/icons/icon-512.png",
    "padding": 0.0
  }
}
'@

$bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
Write-Host "Requesting package from $Service ... (this can take a few minutes)"
Invoke-WebRequest -Uri "$Service/msix/generatezip" -Method Post `
  -ContentType 'application/json; charset=utf-8' -Body $bytes `
  -OutFile $Out -UseBasicParsing -TimeoutSec 900
Write-Host "Saved: $Out"
