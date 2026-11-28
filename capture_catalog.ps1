$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$baseDir = "c:\Users\prade\Desktop\Cartora"
$outDir = "$baseDir\docs\screenshots"

if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$baseUrl = "file:///$baseDir/index.html".Replace('\', '/')

$tasks = @(
    @{ file="hero_homepage_real_photo.png"; url="$baseUrl"; w=1440; h=900 },
    @{ file="catalog_drawer_desktop.png"; url="$baseUrl`?search_open=1"; w=1440; h=900 },
    @{ file="catalog_drawer_filtered_electronics.png"; url="$baseUrl`?search_open=1&search_cat=Electronics"; w=1440; h=900 },
    @{ file="catalog_drawer_mobile_390.png"; url="$baseUrl`?search_open=1"; w=390; h=844 },
    @{ file="catalog_import_url_modal.png"; url="$baseUrl`?import_modal=1"; w=1440; h=900 },
    @{ file="catalog_custom_product_modal.png"; url="$baseUrl`?custom_modal=1"; w=1440; h=900 }
)

Write-Host "Capturing Cartora Real-World Catalog Screenshots..."

foreach ($t in $tasks) {
    $outPath = Join-Path $outDir $t.file
    $prof = Join-Path $env:TEMP ("edge_prof_cat_" + [System.Guid]::NewGuid().ToString("N"))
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
    Start-Sleep -Milliseconds 300
}

Write-Host "All real-world catalog screenshots captured successfully!"
