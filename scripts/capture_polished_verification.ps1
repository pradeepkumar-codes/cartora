$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$baseDir = "c:\Users\prade\Desktop\Cartora"
$outDir = "$baseDir\docs\screenshots"

if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$tasks = @(
    @{ file="homepage_desktop_polished_1440.png"; url="http://localhost:8080/index.html"; w=1440; h=1600 },
    @{ file="homepage_mobile_polished_390.png"; url="http://localhost:8080/index.html"; w=390; h=1000 },
    @{ file="homepage_footer_clearance.png"; url="http://localhost:8080/index.html"; w=1440; h=800; scroll="bottom" }
)

Write-Host "Capturing Visual Polishing Screenshots from Live Server http://localhost:8080/..."

foreach ($t in $tasks) {
    $outPath = Join-Path $outDir $t.file
    $prof = Join-Path $env:TEMP ("edge_prof_" + [System.Guid]::NewGuid().ToString("N"))
    $argsList = @(
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        "--disable-extensions",
        "--user-data-dir=$prof",
        "--window-size=$($t.w),$($t.h)",
        "--screenshot=$outPath",
        "$($t.url)"
    )
    $proc = Start-Process -FilePath $edge -ArgumentList $argsList -PassThru -NoNewWindow
    $exited = $proc.WaitForExit(9000)
    if (-not $exited) {
        try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}
    }
    
    if (Test-Path $outPath) {
        $len = (Get-Item $outPath).Length
        Write-Host "  [OK] $($t.file) ($($t.w)x$($t.h)) - $len bytes"
    } else {
        Write-Host "  [FAIL] $($t.file)"
    }
    
    Remove-Item -Path $prof -Recurse -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 300
}
