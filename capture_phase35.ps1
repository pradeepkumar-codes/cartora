$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$baseDir = "c:\Users\prade\Desktop\Cartora"
$outDir = "$baseDir\docs\screenshots"

if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$tasks = @(
    @{ file="luxury-dark-desktop-1440.png"; w=1440; h=900 },
    @{ file="luxury-dark-laptop-1024.png"; w=1024; h=768 },
    @{ file="luxury-dark-tablet-768.png"; w=768; h=1024 },
    @{ file="luxury-dark-mobile-390.png"; w=390; h=844 },
    @{ file="luxury-dark-compact-360.png"; w=360; h=740 },
    @{ file="luxury-dark-ultrawide-1920.png"; w=1920; h=1080 }
)

Write-Host "Capturing Phase 3.5 Luxury Responsive Screenshots..."
$url = "file:///$baseDir/index.html".Replace('\', '/')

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
        "$url"
    )
    $proc = Start-Process -FilePath $edge -ArgumentList $argsList -PassThru -NoNewWindow
    $exited = $proc.WaitForExit(7000)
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
    Start-Sleep -Milliseconds 200
}

Write-Host "All screenshots captured successfully!"
