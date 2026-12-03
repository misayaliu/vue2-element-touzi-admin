[CmdletBinding()]
param(
    [ValidatePattern('^[A-Za-z0-9.-]+$')]
    [string]$Server = '134.175.104.101',

    [ValidatePattern('^[A-Za-z_][A-Za-z0-9_-]*$')]
    [string]$User = 'root',

    [string]$IdentityFile = '',

    [string]$PasswordFile = '',

    [switch]$SkipInstall,
    [switch]$BuildOnly
)
$ErrorActionPreference = 'Stop'
$projectDir = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($PasswordFile)) {
    $PasswordFile = Join-Path $projectDir 'deploy-password.txt'
} elseif (-not [System.IO.Path]::IsPathRooted($PasswordFile)) {
    $PasswordFile = Join-Path $projectDir $PasswordFile
}
$distDir = Join-Path $projectDir 'dist'
$remoteScript = Join-Path $projectDir 'deploy/nginx-release.sh'
$releaseId = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')
$archive = Join-Path ([System.IO.Path]::GetTempPath()) "aiunit-frontend-$releaseId.tar.gz"
$remoteArchive = "/tmp/aiunit-frontend-$releaseId.tar.gz"
$remoteDeployScript = "/tmp/aiunit-nginx-release-$releaseId.sh"
$target = "$User@$Server"
$askPassExe = Join-Path ([System.IO.Path]::GetTempPath()) "aiunit-ssh-askpass-$releaseId.exe"
$askPassSource = Join-Path ([System.IO.Path]::GetTempPath()) "aiunit-ssh-askpass-$releaseId.cs"
$previousAskPass = $env:SSH_ASKPASS
$previousAskPassRequire = $env:SSH_ASKPASS_REQUIRE
$previousDisplay = $env:DISPLAY
$previousDeployPassword = $env:AIUNIT_DEPLOY_SSH_PASSWORD

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program exited with code $LASTEXITCODE"
    }
}

function Enable-PasswordAuthentication {
    if (-not (Test-Path -LiteralPath $PasswordFile -PathType Leaf)) {
        throw "Missing password file: $PasswordFile"
    }
    $password = (Get-Content -LiteralPath $PasswordFile -Raw).TrimEnd("`r", "`n")
    if ([string]::IsNullOrWhiteSpace($password)) {
        throw "Password file is empty: $PasswordFile"
    }

    # OpenSSH intentionally has no command-line password option. A tiny temporary
    # askpass program keeps the password out of process arguments and answers all
    # scp/ssh password prompts from the ignored local file.
    $source = @'
using System;
public static class DeploySshAskPass {
    public static void Main() {
        Console.Write(Environment.GetEnvironmentVariable("AIUNIT_DEPLOY_SSH_PASSWORD"));
    }
}
'@
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
        throw "Missing C# compiler required for SSH_ASKPASS: $compiler"
    }
    Set-Content -LiteralPath $askPassSource -Value $source -Encoding Ascii
    & $compiler /nologo /target:exe "/out:$askPassExe" $askPassSource
    if ($LASTEXITCODE -ne 0) {
        throw "C# compiler exited with code $LASTEXITCODE"
    }
    $env:AIUNIT_DEPLOY_SSH_PASSWORD = $password
    $env:SSH_ASKPASS = $askPassExe
    $env:SSH_ASKPASS_REQUIRE = 'force'
    $env:DISPLAY = 'aiunit-deploy'
}

if (-not (Test-Path -LiteralPath $remoteScript -PathType Leaf)) {
    throw "Missing remote deployment script: $remoteScript"
}

Push-Location $projectDir
try {
    if (-not $SkipInstall) {
        Write-Host '[1/5] Installing locked dependencies...'
        # This is a Vue 2 / Vue CLI 3 project. npm 7+ enforces peer ranges that
        # these older packages did not declare consistently, so use npm's
        # compatibility resolver while still honoring package-lock.json exactly.
        Invoke-Checked 'npm.cmd' @('ci', '--legacy-peer-deps', '--no-audit', '--no-fund')
    }

    Write-Host '[2/5] Building production frontend...'
    Invoke-Checked 'npm.cmd' @('run', 'build:prod')
    if (-not (Test-Path -LiteralPath (Join-Path $distDir 'index.html') -PathType Leaf)) {
        throw 'Build completed without dist/index.html'
    }

    Write-Host '[3/5] Creating deployment archive...'
    if (Test-Path -LiteralPath $archive) {
        Remove-Item -LiteralPath $archive -Force
    }
    Invoke-Checked 'tar.exe' @('-czf', $archive, '-C', $distDir, '.')
    $sha256 = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Host "Release: $releaseId"
    Write-Host "SHA256:  $sha256"

    if ($BuildOnly) {
        Write-Host "Build-only complete: $archive"
        return
    }

    $apiBase = $env:VUE_APP_URL
    if ([string]::IsNullOrWhiteSpace($apiBase)) {
        $setting = Get-Content -LiteralPath (Join-Path $projectDir '.env.production') |
            Where-Object { $_ -match '^\s*VUE_APP_URL\s*=' } | Select-Object -First 1
        if ($setting) { $apiBase = ($setting -split '=', 2)[1].Trim().Trim('"').Trim("'") }
    }
    if ([string]::IsNullOrWhiteSpace($apiBase)) { throw 'Production API URL is missing.' }
    $readiness = Invoke-RestMethod -Uri ($apiBase.TrimEnd('/') + '/internal/readiness') -TimeoutSec 12
    if ($readiness.status -ne 'ready') { throw 'The production backend has not finished its tenant migration.' }

    $sshCommon = @()
    if ($IdentityFile) {
        $resolvedIdentity = (Resolve-Path -LiteralPath $IdentityFile).Path
        $sshCommon += @('-i', $resolvedIdentity)
    } else {
        Enable-PasswordAuthentication
        $sshCommon += @(
            '-o', 'BatchMode=no',
            '-o', 'NumberOfPasswordPrompts=1',
            '-o', 'PreferredAuthentications=password',
            '-o', 'PubkeyAuthentication=no',
            '-o', 'StrictHostKeyChecking=accept-new'
        )
    }

    Write-Host '[4/5] Uploading release...'
    Invoke-Checked 'scp.exe' ($sshCommon + @($archive, "${target}:$remoteArchive"))
    Invoke-Checked 'scp.exe' ($sshCommon + @($remoteScript, "${target}:$remoteDeployScript"))

    Write-Host '[5/5] Activating release on Nginx...'
    $remoteCommand = "chmod 700 '$remoteDeployScript' && '$remoteDeployScript' '$releaseId' '$sha256'"
    Invoke-Checked 'ssh.exe' ($sshCommon + @($target, $remoteCommand))

    Write-Host "Deployment succeeded: https://www.aiunit.cn/"
    Write-Host 'No Nginx or backend restart was required.'
}
finally {
    Pop-Location
    $env:SSH_ASKPASS = $previousAskPass
    $env:SSH_ASKPASS_REQUIRE = $previousAskPassRequire
    $env:DISPLAY = $previousDisplay
    $env:AIUNIT_DEPLOY_SSH_PASSWORD = $previousDeployPassword
    if (Test-Path -LiteralPath $askPassExe) {
        Remove-Item -LiteralPath $askPassExe -Force
    }
    if (Test-Path -LiteralPath $askPassSource) {
        Remove-Item -LiteralPath $askPassSource -Force
    }
    if ((-not $BuildOnly) -and (Test-Path -LiteralPath $archive)) {
        Remove-Item -LiteralPath $archive -Force
    }
}
