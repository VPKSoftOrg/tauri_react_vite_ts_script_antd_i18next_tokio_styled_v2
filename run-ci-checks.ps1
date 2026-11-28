<#
.SYNOPSIS
    Runs the checks from the GitHub workflows locally.

.DESCRIPTION
    Mirrors the jobs in .github/workflows:
      - biome-lint.yml            -> biome ci
      - main-lint-test-deploy.yml -> npm ci, npm run lint, npm run tauri build

    The Tauri build signs updater artifacts when TAURI_SIGNING_PRIVATE_KEY (and optionally
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD) is set. Without the key, the bundle step may fail at
    signing; use -SkipBuild or -NoBundle in that case.

.PARAMETER SkipInstall
    Skip "npm ci" (reuse the existing node_modules).

.PARAMETER SkipBuild
    Skip the Tauri build step.

.PARAMETER NoBundle
    Build the app but skip bundling/installers ("tauri build --no-bundle"), which needs no signing key.

.EXAMPLE
    ./run-ci-checks.ps1
.EXAMPLE
    ./run-ci-checks.ps1 -SkipInstall -NoBundle
#>
[CmdletBinding()]
param(
    [switch]$SkipInstall,
    [switch]$SkipBuild,
    [switch]$NoBundle
)

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

$results = [System.Collections.Generic.List[object]]::new()

function Invoke-CiStep {
    param(
        [Parameter(Mandatory)] [string]$Name,
        [Parameter(Mandatory)] [scriptblock]$Command
    )

    Write-Host ''
    Write-Host "==> $Name" -ForegroundColor Cyan
    $watch = [System.Diagnostics.Stopwatch]::StartNew()
    $global:LASTEXITCODE = 0
    $ok = $true
    try {
        # Native tools write warnings to stderr; judge success by exit code only.
        # Output goes to the console so it is not mixed into this function's return value.
        $ErrorActionPreference = 'Continue'
        & $Command 2>&1 | ForEach-Object {
            if ($_ -is [System.Management.Automation.ErrorRecord]) {
                # Windows PowerShell wraps empty stderr lines as a bare RemoteException.
                $_.Exception.Message -replace '^System\.Management\.Automation\.RemoteException$', ''
            }
            else { "$_" }
        } | Out-Host
        if ($LASTEXITCODE -ne 0) { $ok = $false }
    }
    catch {
        Write-Host $_ -ForegroundColor Red
        $ok = $false
    }
    $watch.Stop()

    $results.Add([pscustomobject]@{
        Step     = $Name
        Result   = if ($ok) { 'PASS' } else { 'FAIL' }
        Duration = '{0:mm\:ss}' -f $watch.Elapsed
    })

    if (-not $ok) {
        Write-Host "<== $Name failed (exit code $LASTEXITCODE)" -ForegroundColor Red
    }
    return $ok
}

function Test-Tool {
    param([string]$Name)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Required tool '$Name' was not found on PATH."
    }
}

Test-Tool node
Test-Tool npm
if (-not $SkipBuild) { Test-Tool cargo }

$nodeMajor = [int]((node --version).TrimStart('v').Split('.')[0])
if ($nodeMajor -ne 26) {
    Write-Warning "CI uses Node 26, but local Node is $(node --version)."
}

# Same git settings the CI uses, applied to this process only.
$env:GIT_CONFIG_COUNT = '2'
$env:GIT_CONFIG_KEY_0 = 'core.autocrlf'; $env:GIT_CONFIG_VALUE_0 = 'false'
$env:GIT_CONFIG_KEY_1 = 'core.eol';      $env:GIT_CONFIG_VALUE_1 = 'lf'

$failed = $false

# main-lint-test-deploy.yml: Install frontend dependencies
if (-not $SkipInstall) {
    if (-not (Invoke-CiStep 'Install frontend dependencies (npm ci)' { npm ci })) {
        $failed = $true
    }
}

if (-not $failed) {
    # biome-lint.yml: Run Biome
    if (-not (Invoke-CiStep 'Biome code quality (biome ci)' { npx --no-install biome ci })) { $failed = $true }

    # main-lint-test-deploy.yml: Lint
    if (-not (Invoke-CiStep 'Lint (npm run lint)' { npm run lint })) { $failed = $true }

    # main-lint-test-deploy.yml: Test deploy
    if (-not $SkipBuild) {
        if ($NoBundle) {
            if (-not (Invoke-CiStep 'Test build (tauri build --no-bundle)' { npm run tauri build -- --no-bundle })) { $failed = $true }
        }
        else {
            if (-not $env:TAURI_SIGNING_PRIVATE_KEY) {
                Write-Warning 'TAURI_SIGNING_PRIVATE_KEY is not set; updater artifact signing may fail. Use -NoBundle to skip bundling.'
            }
            if (-not (Invoke-CiStep 'Test deploy (tauri build)' { npm run tauri build })) { $failed = $true }
        }
    }
}

Write-Host ''
Write-Host 'Summary' -ForegroundColor Cyan
$results | Format-Table -AutoSize | Out-String | Write-Host

if ($failed) {
    Write-Host 'One or more CI checks failed.' -ForegroundColor Red
    exit 1
}
Write-Host 'All CI checks passed.' -ForegroundColor Green
exit 0
