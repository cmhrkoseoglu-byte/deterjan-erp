# Derlenmiş APK'yı sunucuda yayınlar (docs/KURULUM.md §16). Önce build-apk.ps1 çalıştırılır.
#
#   pwsh -File mobile\scripts\publish-apk.ps1 `
#       -SshTarget root@sunucu -SshPort 22 -SshKey $HOME\.ssh\anahtar [-MinVersion 0.11.0]
#
# - Sürüm ve sürüm kodu mobile\app.json'dan okunur; APK mobile\dist\inncos-erp-<sürüm>.apk.
# - -MinVersion verilirse bunun altındaki uygulamalar yalnız "Güncelleme gerekli" ekranını
#   gösterir; verilmezse yayındaki en düşük sürüm korunur.
# - Sunucu adresi, SSH portu ve anahtarı depoya yazılmaz; parametreyle verilir.
param(
    [Parameter(Mandatory = $true)][string]$SshTarget,
    [int]$SshPort = 22,
    [string]$SshKey = "",
    [string]$ServerDir = "/srv/deterjan-erp",
    [string]$MinVersion = ""
)
$ErrorActionPreference = "Stop"

$mobile = Split-Path -Parent $PSScriptRoot
$expo = (Get-Content (Join-Path $mobile "app.json") -Raw | ConvertFrom-Json).expo
$version = $expo.version
$code = $expo.android.versionCode
$apk = Join-Path $mobile "dist\inncos-erp-$version.apk"
if (-not (Test-Path $apk)) { throw "APK yok: $apk (önce build-apk.ps1)" }
if ($MinVersion -and $MinVersion -notmatch '^\d+\.\d+\.\d+$') { throw "-MinVersion 1.2.3 biçiminde olmalı" }

$sshArgs = @("-p", "$SshPort", "-o", "BatchMode=yes")
$scpArgs = @("-P", "$SshPort", "-o", "BatchMode=yes")
if ($SshKey) {
    $sshArgs += @("-i", $SshKey, "-o", "IdentitiesOnly=yes")
    $scpArgs += @("-i", $SshKey, "-o", "IdentitiesOnly=yes")
}
$remote = "/tmp/inncos-erp-$version.apk"
$min = if ($MinVersion) { " --min-version $MinVersion" } else { "" }

Write-Host "Yükleniyor: $apk → $SshTarget"
scp @scpArgs $apk "${SshTarget}:$remote"
if ($LASTEXITCODE -ne 0) { throw "scp başarısız ($LASTEXITCODE)" }

$command = @(
    "set -e",
    "cd $ServerDir",
    "scripts/prod-compose.sh cp $remote backend:$remote",
    "scripts/prod-compose.sh exec -T backend python manage.py publish_mobile_app $remote --app-version $version --version-code $code$min",
    # docker cp dosyayı root'a ait kopyalar: uygulama kullanıcısı silemez.
    "scripts/prod-compose.sh exec -T -u root backend rm -f $remote",
    "rm -f $remote"
) -join " && "
ssh @sshArgs $SshTarget $command
if ($LASTEXITCODE -ne 0) { throw "Yayınlama başarısız ($LASTEXITCODE)" }
Write-Host "Yayınlandı: $version (kod $code)"
