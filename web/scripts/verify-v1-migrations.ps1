$ErrorActionPreference = 'Stop'

$repositoryRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$migrationRoot = Join-Path $repositoryRoot 'backend\src\main\resources\db\migration'
$baselinePath = Join-Path $repositoryRoot 'specs\029-v1-import\v1-migration-sha256.txt'
$expected = @{}

foreach ($line in Get-Content -LiteralPath $baselinePath -Encoding UTF8) {
    if ([string]::IsNullOrWhiteSpace($line) -or $line.StartsWith('#')) { continue }
    if ($line -notmatch '^([a-f0-9]{64})  (V\d+__.+\.sql)$') {
        throw "Baseline line is invalid: $line"
    }
    $expected[$Matches[2]] = $Matches[1]
}

$migrations = Get-ChildItem -LiteralPath $migrationRoot -File -Filter 'V*__*.sql'
if ($migrations.Count -ne 19 -or $expected.Count -ne 19) {
    throw "Expected exactly 19 V1 migrations and 19 baseline records."
}

foreach ($migration in $migrations) {
    if (-not $expected.ContainsKey($migration.Name)) {
        throw "Migration is not in baseline: $($migration.Name)"
    }
    $actual = (Get-FileHash -LiteralPath $migration.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $expected[$migration.Name]) {
        throw "Migration checksum changed: $($migration.Name)"
    }
}

Write-Output 'PASS: 19 immutable V1 Flyway migrations match the SHA-256 baseline.'
