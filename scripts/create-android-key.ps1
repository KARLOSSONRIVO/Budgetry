$ErrorActionPreference = 'Stop'
$projectPath = Split-Path -Parent $PSScriptRoot
$signingPath = Join-Path $projectPath '.signing'
$keystorePath = Join-Path $signingPath 'budgetry-release.p12'
if (Test-Path -LiteralPath $signingPath) {
    throw 'The .signing directory already exists. Reuse its key and password for Budgetry updates.'
}

$keytool = Get-Command keytool -ErrorAction SilentlyContinue
if (-not $keytool -and $env:JAVA_HOME) {
    $candidate = Join-Path $env:JAVA_HOME 'bin/keytool.exe'
    if (Test-Path -LiteralPath $candidate) { $keytool = Get-Item -LiteralPath $candidate }
}
if (-not $keytool) {
    throw 'Install JDK 17 and add its bin directory to PATH, or set JAVA_HOME, then run this script again.'
}
$keytoolPath = $keytool.Source
if (-not $keytoolPath) { $keytoolPath = $keytool.FullName }

$random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$passwordBytes = New-Object byte[] 32
$random.GetBytes($passwordBytes)
$random.Dispose()
$password = [Convert]::ToBase64String($passwordBytes)
$env:BUDGETRY_GENERATED_KEY_PASSWORD = $password
try {
    New-Item -ItemType Directory -Path $signingPath | Out-Null
    & $keytoolPath -genkeypair -noprompt -storetype PKCS12 -keystore $keystorePath `
        -alias budgetry -keyalg RSA -keysize 4096 -validity 10000 `
        -dname 'CN=Budgetry' -storepass:env BUDGETRY_GENERATED_KEY_PASSWORD
    if ($LASTEXITCODE -ne 0) { throw 'Key generation failed. Inspect .signing before trying again.' }
    [System.IO.File]::WriteAllText((Join-Path $signingPath 'ANDROID_KEYSTORE_PASSWORD.txt'), $password)
    $encodedKey = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($keystorePath))
    [System.IO.File]::WriteAllText((Join-Path $signingPath 'ANDROID_KEYSTORE_BASE64.txt'), $encodedKey)
} finally {
    Remove-Item Env:BUDGETRY_GENERATED_KEY_PASSWORD -ErrorAction SilentlyContinue
    [Array]::Clear($passwordBytes, 0, $passwordBytes.Length)
}

Write-Output 'Created Budgetry signing files in .signing.'
Write-Output 'Add the two text file values as same-named GitHub Actions secrets, then keep an offline backup of .signing.'
