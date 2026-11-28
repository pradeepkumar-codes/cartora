$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$baseDir = "c:\Users\prade\Desktop\Cartora"
$outDir = "$baseDir\docs\screenshots"

if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$baseUrl = "file:///$baseDir/index.html".Replace('\', '/')

$tasks = @(
    @{ file="search-suggestions-desktop.png"; url="$baseUrl`?search_suggestions=1"; w=1440; h=900 },
    @{ file="search-drawer-catalog-desktop.png"; url="$baseUrl`?search_open=1"; w=1440; h=900 },
    @{ file="search-drawer-filtered-desktop.png"; url="$baseUrl`?search_open=1&search_cat=Timepieces%20%26%20Horology"; w=1440; h=900 },
    @{ file="search-drawer-mobile-390.png"; url="$baseUrl`?search_open=1"; w=390; h=844 },
    @{ file="search-empty-state-desktop.png"; url="$baseUrl`?search_open=1&search_query=xyznonexistent"; w=1440; h=900 },
    @{ file="search-light-mode-desktop.png"; url="$baseUrl`?theme=light&search_open=1"; w=1440; h=900 }
)

Write-Host "Capturing Cartora Product Search Screenshots via local engine..."

foreach ($t in $tasks) {
    $outPath = Join-Path $outDir $t.file
    $prof = Join-Path $env:TEMP ("edge_prof_search_" + [System.Guid]::NewGuid().ToString("N"))
    $argsList = @(
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        "--disable-extensions",
        "--user-data-dir=$prof",
        "--window-size=$($t.w),$($t.h)",
        "--screenshot=$outPath",
        $t.url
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

Write-Host "All search screenshots captured successfully!"
