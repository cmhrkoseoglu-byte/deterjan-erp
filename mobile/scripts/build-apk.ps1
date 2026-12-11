# İmzalı release APK'sı derler (Windows). Kullanım (depo kökünden ya da mobile/ içinden):
#
#   powershell -ExecutionPolicy Bypass -File mobile\scripts\build-apk.ps1
#
# - Yerel (C++) derleme Windows'un 260 karakter yol sınırına takıldığından kaynak, kısa bir derleme
#   klasörüne kopyalanıp orada derlenir (varsayılan %USERPROFILE%\.inncos-android\b).
# - İmza ayarları %USERPROFILE%\.gradle\gradle.properties içindedir (mobile/README.md); yoksa
#   derleme durur.
# - Anlık bildirim için %USERPROFILE%\.inncos-android\google-services.json (Firebase; depoya
#   girmez). Yoksa APK bildirimsiz derlenir.
# - Çıktı: mobile\dist\inncos-erp-<sürüm>.apk (depoya girmez).
param(
    [string]$BuildDir = (Join-Path $env:USERPROFILE ".inncos-android\b"),
    [string]$JavaHome = "C:\Program Files\Android\Android Studio\jbr",
    [string]$AndroidHome = (Join-Path $env:LOCALAPPDATA "Android\Sdk"),
    [string]$CMakeVersion = "3.31.6",
    # Boşluksuz klasördeki NDK kopyası (kullanıcı klasörünün adında boşluk varsa gerekli; boş
    # bırakılırsa SDK'daki NDK kullanılır).
    [string]$NdkPath = "C:\inncos-ndk\27.1.12297006"
)
$ErrorActionPreference = "Stop"

$mobile = Split-Path -Parent $PSScriptRoot
$version = (Get-Content (Join-Path $mobile "app.json") -Raw | ConvertFrom-Json).expo.version

# Kaynağı kopyala (android/ her derlemede prebuild ile yeniden üretilir).
New-Item -ItemType Directory -Force $BuildDir | Out-Null
# Boşluksuz kısa yol (8.3): yerel derleme araçları boşluklu yolları kısa ada çevirip bozuyor.
$fso = New-Object -ComObject Scripting.FileSystemObject
$BuildDir = $fso.GetFolder((Resolve-Path $BuildDir).Path).ShortPath
robocopy $mobile $BuildDir /MIR /NFL /NDL /NJH /NJS /NP /XD android .expo dist node_modules | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Kaynak kopyalanamadı (robocopy $LASTEXITCODE)" }

# JDK 21'in yerel soketi bu makinede varsayılan geçici klasörde açılamıyor ("Unable to establish
# loopback connection"): boşluksuz kısa bir klasör gösterilir.
$uds = New-Item -ItemType Directory -Force (Join-Path $env:USERPROFILE ".gradle\uds")
$udsShort = (New-Object -ComObject Scripting.FileSystemObject).GetFolder($uds.FullName).ShortPath
$env:JAVA_TOOL_OPTIONS = "-Djdk.net.unixdomain.tmpdir=$($udsShort -replace '\\', '/')"
$env:JAVA_HOME = $JavaHome
$env:ANDROID_HOME = $AndroidHome
$env:NODE_ENV = "production"
# Anlık bildirim (A8): Firebase'in google-services.json'u depo dışında durur; yoksa APK anlık
# bildirimsiz derlenir (app.config.js).
$googleServices = Join-Path $env:USERPROFILE ".inncos-android\google-services.json"
if (Test-Path $googleServices) {
    $env:INNCOS_GOOGLE_SERVICES = $googleServices
    Write-Host "Anlık bildirim: google-services.json kullanılıyor"
} else {
    Remove-Item Env:INNCOS_GOOGLE_SERVICES -ErrorAction SilentlyContinue
    Write-Warning "google-services.json yok ($googleServices): APK anlık bildirimsiz derlenir"
}

Push-Location $BuildDir
try {
    npm ci --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "npm ci başarısız" }
    npx expo prebuild -p android --clean --no-install
    if ($LASTEXITCODE -ne 0) { throw "expo prebuild başarısız" }

    # CMake 3.22.1'in ninja'sı 260 karakterden uzun yolları desteklemez: CMake 3.31.6 (ninja 1.12)
    # kullanılır. NDK yolu için ndk-path.gradle.
    $sdkShort = $fso.GetFolder($AndroidHome).ShortPath
    $cmakeDir = Join-Path $AndroidHome "cmake\$CMakeVersion"
    if (-not (Test-Path $cmakeDir)) {
        throw "CMake $CMakeVersion kurulu değil: sdkmanager `"cmake;$CMakeVersion`""
    }
    $cmakeShort = $fso.GetFolder($cmakeDir).ShortPath
    @(
        "sdk.dir=$($sdkShort -replace '\\', '/')",
        "cmake.dir=$($cmakeShort -replace '\\', '/')"
    ) | Set-Content -Encoding ascii (Join-Path $BuildDir "android\local.properties")
    $env:ANDROID_HOME = $sdkShort
    $initScript = Join-Path $PSScriptRoot "ndk-path.gradle"
    if ($NdkPath) {
        if (-not (Test-Path (Join-Path $NdkPath "source.properties"))) {
            throw "NDK bulunamadı: $NdkPath (mobile/README.md)"
        }
        $env:INNCOS_NDK_PATH = $NdkPath -replace '\\', '/'
    }
    Push-Location android
    try {
        .\gradlew.bat assembleRelease --console=plain --init-script $initScript
        if ($LASTEXITCODE -ne 0) { throw "Gradle derlemesi başarısız" }
    } finally { Pop-Location }
} finally { Pop-Location }

$dist = New-Item -ItemType Directory -Force (Join-Path $mobile "dist")
$apk = Join-Path $dist "inncos-erp-$version.apk"
Copy-Item (Join-Path $BuildDir "android\app\build\outputs\apk\release\app-release.apk") $apk -Force
Write-Host "APK: $apk"
