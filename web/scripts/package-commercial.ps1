param(
    [string]$Version = '2.5.3'
)

$ErrorActionPreference = 'Stop'
$ScriptDirectory = if ($PSScriptRoot) { $PSScriptRoot } else { (Resolve-Path (Join-Path (Get-Location) 'scripts')).Path }
$WebRoot = (Resolve-Path (Join-Path $ScriptDirectory '..')).Path
$ProjectRoot = (Resolve-Path (Join-Path $WebRoot '..')).Path
$ArtifactsRoot = (Resolve-Path (Join-Path $ProjectRoot 'artifacts')).Path
$env:CARGO_HOME = (Resolve-Path (Join-Path $ProjectRoot '.toolchains\cargo')).Path
$env:RUSTUP_HOME = (Resolve-Path (Join-Path $ProjectRoot '.toolchains\rustup')).Path
$CargoExecutable = (Resolve-Path (Join-Path $ProjectRoot '.toolchains\cargo\bin\cargo.exe')).Path
$InstallerName = "WorkoutSmartApp_${Version}_x64-setup.exe"
$BuiltInstaller = Join-Path $WebRoot "src-tauri\target\release\bundle\nsis\$InstallerName"
$Stage = Join-Path $ArtifactsRoot ".commercial-stage-$Version"
$VerifyStage = Join-Path $ArtifactsRoot ".commercial-verify-$Version"
$ZipPath = Join-Path $ArtifactsRoot "WorkoutSmartApp-$Version-commercial.zip"
$InventoryRoot = Join-Path $ProjectRoot "docs\releases\$Version"

function Write-Utf8NoBom([string]$Path, [string]$Content) {
    [System.IO.File]::WriteAllText($Path, $Content, [System.Text.UTF8Encoding]::new($false))
}

function Assert-SafeTemporaryPath([string]$Path, [string]$Prefix) {
    $full = [System.IO.Path]::GetFullPath($Path)
    $rootPrefix = $ArtifactsRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
    if (-not $full.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Temporary path is outside artifacts: $full"
    }
    if (-not [System.IO.Path]::GetFileName($full).StartsWith($Prefix, [System.StringComparison]::Ordinal)) {
        throw "Temporary path does not use the safe prefix: $full"
    }
}

function Remove-SafeTemporaryDirectory([string]$Path, [string]$Prefix) {
    Assert-SafeTemporaryPath $Path $Prefix
    if (Test-Path -LiteralPath $Path) {
        Remove-Item -LiteralPath $Path -Recurse -Force
    }
}

$package = Get-Content -LiteralPath (Join-Path $WebRoot 'package.json') -Raw -Encoding utf8 | ConvertFrom-Json
$tauriConfig = Get-Content -LiteralPath (Join-Path $WebRoot 'src-tauri\tauri.conf.json') -Raw -Encoding utf8 | ConvertFrom-Json
if ($package.version -ne $Version -or $tauriConfig.version -ne $Version) {
    throw 'npm and Tauri versions are inconsistent.'
}
$cargoToml = Get-Content -LiteralPath (Join-Path $WebRoot 'src-tauri\Cargo.toml') -Raw -Encoding utf8
$cargoLock = Get-Content -LiteralPath (Join-Path $WebRoot 'src-tauri\Cargo.lock') -Raw -Encoding utf8
if ($cargoToml -notmatch "(?m)^version = `"$([regex]::Escape($Version))`"$" -or $cargoLock -notmatch "(?ms)name = `"workoutsmart-desktop`"\r?\nversion = `"$([regex]::Escape($Version))`"") {
    throw 'Cargo.toml and Cargo.lock versions are inconsistent.'
}
if ($tauriConfig.bundle.publisher -ne $package.author -or -not $tauriConfig.bundle.licenseFile -or $tauriConfig.bundle.windows.allowDowngrades -ne $false) {
    throw 'Commercial metadata, EULA, or downgrade policy is invalid.'
}
if (-not (Test-Path -LiteralPath $BuiltInstaller -PathType Leaf)) {
    throw "Built installer was not found: $BuiltInstaller"
}
$installer = Get-Item -LiteralPath $BuiltInstaller
if ($installer.VersionInfo.ProductVersion -ne $Version -or $installer.VersionInfo.FileVersion -ne $Version) {
    throw 'PE ProductVersion/FileVersion does not match the release.'
}
$signatureStatus = (Get-AuthenticodeSignature -LiteralPath $BuiltInstaller).Status.ToString()
$installerHash = (Get-FileHash -LiteralPath $BuiltInstaller -Algorithm SHA256).Hash.ToUpperInvariant()

& node (Join-Path $ScriptDirectory 'commercial-release.mjs') inventory $WebRoot $InventoryRoot $Version $CargoExecutable
if ($LASTEXITCODE -ne 0) { throw 'Dependency inventory generation failed.' }

Remove-SafeTemporaryDirectory $Stage '.commercial-stage-'
Remove-SafeTemporaryDirectory $VerifyStage '.commercial-verify-'
New-Item -ItemType Directory -Path $Stage | Out-Null

try {
    Copy-Item -LiteralPath $BuiltInstaller -Destination (Join-Path $Stage $InstallerName)
    Copy-Item -LiteralPath (Join-Path $WebRoot 'src-tauri\legal\EULA.txt') -Destination (Join-Path $Stage 'EULA.txt')
    Copy-Item -LiteralPath (Join-Path $ProjectRoot 'docs\commercial\PRIVACY.md') -Destination (Join-Path $Stage 'PRIVACY.md')
    Copy-Item -LiteralPath (Join-Path $ProjectRoot 'docs\commercial\SAFETY-DISCLAIMER.md') -Destination (Join-Path $Stage 'SAFETY-DISCLAIMER.md')
    Copy-Item -LiteralPath (Join-Path $ProjectRoot 'docs\commercial\INSTALL-BACKUP-SUPPORT.md') -Destination (Join-Path $Stage 'INSTALL-BACKUP-SUPPORT.md')
    Copy-Item -LiteralPath (Join-Path $InventoryRoot 'DEPENDENCY-INVENTORY.json') -Destination (Join-Path $Stage 'DEPENDENCY-INVENTORY.json')
    Copy-Item -LiteralPath (Join-Path $InventoryRoot 'THIRD-PARTY-NOTICES.md') -Destination (Join-Path $Stage 'THIRD-PARTY-NOTICES.md')

    $releaseNotes = @"
# WorkoutSmartApp $Version - Commercial Windows x64

- Installer: ``$InstallerName``
- Size: $($installer.Length) bytes
- SHA-256: ``$installerHash``
- Authenticode: ``$signatureStatus``
- Publisher metadata: ``$($package.author)``
- License: commercial EULA shown by NSIS before installation

## Release contents

- Local-first workout, nutrition, pantry, statistics, and conversation threads.
- Premium desktop shell with grouped navigation, responsive drawer, accessible focus states, and mobile AI access.
- Clear Vietnamese “Kho thực phẩm” terminology throughout navigation, guidance, actions, and validation.
- Optional BYOK LLM providers and encrypted-record OneDrive sync.
- Exact-allowlist customer package, checksums, and lockfile-derived dependency inventory.
- Downgrade protection and Vietnamese/English installer UI.

## Distribution limitations

The Authenticode status is stated above. If it is ``NotSigned``, Windows SmartScreen may show an unknown-publisher warning. The publisher or legal counsel must review EULA/privacy/refund terms for each sales market. Live providers and OneDrive depend on accounts and services configured by the customer.
"@
    Write-Utf8NoBom (Join-Path $Stage 'RELEASE-NOTES.md') ($releaseNotes.TrimStart() + "`n")

    $manifestLines = Get-ChildItem -LiteralPath $Stage -File |
        Sort-Object Name |
        ForEach-Object { "{0}  {1}" -f (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToUpperInvariant(), $_.Name }
    Write-Utf8NoBom (Join-Path $Stage 'SHA256SUMS.txt') (($manifestLines -join "`n") + "`n")

    & node (Join-Path $ScriptDirectory 'commercial-release.mjs') verify $Stage $Version
    if ($LASTEXITCODE -ne 0) { throw 'Staged customer package verification failed.' }

    if (Test-Path -LiteralPath $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }
    Compress-Archive -Path (Join-Path $Stage '*') -DestinationPath $ZipPath -CompressionLevel Optimal

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
    try {
        $entryNames = @($archive.Entries | ForEach-Object { $_.FullName })
        if (($entryNames | Select-Object -Unique).Count -ne $entryNames.Count) { throw 'ZIP contains a duplicate entry.' }
        foreach ($entryName in $entryNames) {
            if ($entryName.Contains('/') -or $entryName.Contains('\') -or $entryName.Contains('..') -or $entryName.Contains(':')) {
                throw "ZIP entry is not canonical: $entryName"
            }
        }
    }
    finally {
        $archive.Dispose()
    }

    New-Item -ItemType Directory -Path $VerifyStage | Out-Null
    [System.IO.Compression.ZipFile]::ExtractToDirectory($ZipPath, $VerifyStage)
    & node (Join-Path $ScriptDirectory 'commercial-release.mjs') verify $VerifyStage $Version
    if ($LASTEXITCODE -ne 0) { throw 'Extracted ZIP verification failed.' }

    Copy-Item -LiteralPath $BuiltInstaller -Destination (Join-Path $ArtifactsRoot $InstallerName) -Force
    Write-Utf8NoBom (Join-Path $ArtifactsRoot "$InstallerName.sha256") "$installerHash  $InstallerName`n"
    $zipHash = (Get-FileHash -LiteralPath $ZipPath -Algorithm SHA256).Hash.ToUpperInvariant()
    Write-Utf8NoBom "$ZipPath.sha256" "$zipHash  $([System.IO.Path]::GetFileName($ZipPath))`n"
    Copy-Item -LiteralPath (Join-Path $Stage 'RELEASE-NOTES.md') -Destination (Join-Path $ProjectRoot "docs\releases\WorkoutSmartApp-$Version.md") -Force

    [pscustomobject]@{
        Version = $Version
        Installer = $InstallerName
        InstallerBytes = $installer.Length
        InstallerSHA256 = $installerHash
        Authenticode = $signatureStatus
        CustomerZip = [System.IO.Path]::GetFileName($ZipPath)
        CustomerZipBytes = (Get-Item -LiteralPath $ZipPath).Length
        CustomerZipSHA256 = $zipHash
    } | Format-List
}
finally {
    Remove-SafeTemporaryDirectory $Stage '.commercial-stage-'
    Remove-SafeTemporaryDirectory $VerifyStage '.commercial-verify-'
}
