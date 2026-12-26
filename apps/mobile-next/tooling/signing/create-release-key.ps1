<#
.SYNOPSIS
Creates Capuchoo's release signing key and points the Android build at it.

.DESCRIPTION
Asks for a password twice without showing it, creates the key outside the repository, and writes the
four CAPUCHOO_KEY* settings to android/local.properties, which git ignores. Every other line of that
file is kept. An existing key is never replaced: phones only accept updates signed with the key they
were installed with, so a lost or replaced key means reinstalling the app on every one of them.

.PARAMETER Keystore
Where the key is created. Back this file up together with its password.

.PARAMETER Settings
The properties file the Android build reads.

.PARAMETER Password
The key's password, for a caller that already holds one. Asked for when left out.

.EXAMPLE
powershell -ExecutionPolicy Bypass -File tooling/signing/create-release-key.ps1
#>
[CmdletBinding()]
param(
    [string]$Keystore = (Join-Path $HOME 'keystores\capuchoo-release.jks'),
    [string]$Settings = (Join-Path $PSScriptRoot '..\..\android\local.properties'),
    [securestring]$Password
)

$ErrorActionPreference = 'Stop'
$alias = 'capuchoo'
$minimumLength = 12

function ConvertTo-PlainText([securestring]$Secret) {
    return [System.Net.NetworkCredential]::new('', $Secret).Password
}

function Test-KeyPassword([string]$Plain) {
    if ($Plain.Length -lt $minimumLength) { return "Use at least $minimumLength characters." }
    if ($Plain -notmatch '^[\x21-\x7E]+$') { return 'Use only plain letters, digits and symbols, without spaces or accents.' }
    return $null
}

function Read-KeyPassword {
    while ($true) {
        $first = Read-Host "New password for the signing key ($minimumLength characters or more)" -AsSecureString
        $problem = Test-KeyPassword (ConvertTo-PlainText $first)
        if ($problem) { Write-Host $problem -ForegroundColor Yellow; continue }
        $second = Read-Host 'The same password again' -AsSecureString
        if ((ConvertTo-PlainText $first) -cne (ConvertTo-PlainText $second)) {
            Write-Host 'The two passwords differ. Try again.' -ForegroundColor Yellow
            continue
        }
        return $first
    }
}

function Find-Keytool {
    if ($env:JAVA_HOME) {
        $fromHome = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
        if (Test-Path -LiteralPath $fromHome) { return $fromHome }
    }
    $onPath = Get-Command keytool -ErrorAction SilentlyContinue
    if ($onPath) { return $onPath.Source }
    throw 'keytool was not found. Set JAVA_HOME to a JDK 21 and run this again.'
}

function Write-Settings([string]$Path, [System.Collections.Specialized.OrderedDictionary]$Values) {
    $kept = @()
    if (Test-Path -LiteralPath $Path) {
        $kept = @([System.IO.File]::ReadAllLines($Path) | Where-Object {
            $name = ($_ -split '=', 2)[0].Trim()
            -not $Values.Contains($name)
        })
    }
    $added = $Values.GetEnumerator() | ForEach-Object { '{0}={1}' -f $_.Key, $_.Value.Replace('\', '\\') }
    $text = (@($kept) + @($added)) -join "`n"
    [System.IO.File]::WriteAllText($Path, "$text`n", [System.Text.UTF8Encoding]::new($false))
}

$Keystore = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Keystore)
$Settings = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Settings)

if (Test-Path -LiteralPath $Keystore) { throw "A key already exists at $Keystore. It was left as it is." }
$keytool = Find-Keytool

if (-not $Password) { $Password = Read-KeyPassword }
$plain = ConvertTo-PlainText $Password
$problem = Test-KeyPassword $plain
if ($problem) { throw $problem }

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Keystore) | Out-Null

$env:CAPUCHOO_NEW_KEY_PASSWORD = $plain
try {
    $arguments = @(
        '-genkeypair', '-keystore', $Keystore, '-storetype', 'PKCS12', '-alias', $alias,
        '-keyalg', 'RSA', '-keysize', '4096', '-sigalg', 'SHA256withRSA', '-validity', '36500',
        '-dname', 'CN=Capuchoo', '-storepass:env', 'CAPUCHOO_NEW_KEY_PASSWORD'
    )
    $ErrorActionPreference = 'Continue'
    & $keytool $arguments 2>$null
    $created = $LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $Keystore)
    $ErrorActionPreference = 'Stop'
    if (-not $created) { throw "keytool could not create the key (exit code $LASTEXITCODE)." }

    $settingsToWrite = [ordered]@{
        CAPUCHOO_KEYSTORE_FILE     = $Keystore.Replace('\', '/')
        CAPUCHOO_KEYSTORE_PASSWORD = $plain
        CAPUCHOO_KEY_ALIAS         = $alias
        CAPUCHOO_KEY_PASSWORD      = $plain
    }
    Write-Settings $Settings $settingsToWrite
}
finally {
    Remove-Item Env:\CAPUCHOO_NEW_KEY_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host 'The signing key is ready.' -ForegroundColor Green
Write-Host "  Key       $Keystore"
Write-Host "  Settings  $Settings"
Write-Host ''
Write-Host 'Back up the key file and its password somewhere safe now. Without both, no phone can be updated again.' -ForegroundColor Yellow
