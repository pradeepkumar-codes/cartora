$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$outDir = "c:\Users\prade\Desktop\Cartora\docs\screenshots"
$outPath = Join-Path $outDir "homepage_desktop_light_1440.png"
$prof = Join-Path $env:TEMP ("edge_prof_" + [System.Guid]::NewGuid().ToString("N"))

$argsList = @(
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "--user-data-dir=$prof",
    "--window-size=1440,1600",
    "--screenshot=$outPath",
    "http://localhost:8080/index.html?theme=light"
)

$proc = Start-Process -FilePath $edge -ArgumentList $argsList -PassThru -NoNewWindow
$exited = $proc.WaitForExit(9000)
if (-not $exited) {
    try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}
}

Remove-Item -Path $prof -Recurse -Force -ErrorAction SilentlyContinue

if (Test-Path $outPath) {
    Write-Host "  [OK] homepage_desktop_light_1440.png ($((Get-Item $outPath).Length) bytes)"
}
