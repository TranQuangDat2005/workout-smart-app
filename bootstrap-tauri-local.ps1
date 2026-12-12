param(
    [switch]$Build
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Toolchains = Join-Path $Root '.toolchains'
$CargoHome = Join-Path $Toolchains 'cargo'
$RustupHome = Join-Path $Toolchains 'rustup'
$RustupInit = Join-Path $Toolchains 'rustup-init.exe'
$Cargo = Join-Path $CargoHome 'bin\cargo.exe'
$CargoTauri = Join-Path $CargoHome 'bin\cargo-tauri.exe'

New-Item -ItemType Directory -Force -Path $Toolchains | Out-Null
$env:CARGO_HOME = $CargoHome
$env:RUSTUP_HOME = $RustupHome

if (-not (Test-Path $Cargo)) {
    Write-Host 'Downloading the project-local Rust installer...'
    Invoke-WebRequest -Uri 'https://win.rustup.rs/x86_64' -OutFile $RustupInit
    & $RustupInit -y --profile minimal --default-toolchain stable --component rustfmt,clippy --no-modify-path
}

if (-not (Test-Path $CargoTauri)) {
    Write-Host 'Installing the project-local Tauri CLI...'
    & $Cargo install tauri-cli --version '^2' --locked
}

& $Cargo --version
& (Join-Path $CargoHome 'bin\rustc.exe') --version

if ($Build) {
    Push-Location (Join-Path $Root 'web')
    try {
        & $Cargo tauri build
    }
    finally {
        Pop-Location
    }
}

Write-Host 'Local Tauri toolchain is ready under .toolchains.'
