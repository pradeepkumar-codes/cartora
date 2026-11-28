$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$baseDir = "c:\Users\prade\Desktop\Cartora"
$outDir = "$baseDir\docs\screenshots"

# First, capture tablet dark
$prof1 = Join-Path $env:TEMP ("edge_prof_" + [System.Guid]::NewGuid().ToString("N"))
$url = "file:///$baseDir/index.html".Replace('\', '/')
$outTablet = Join-Path $outDir "luxury-dark-tablet-768.png"
$argsTablet = @(
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "--disable-extensions",
    "--user-data-dir=$prof1",
    "--window-size=768,1024",
    "--screenshot=$outTablet",
    "$url"
)
$p1 = Start-Process -FilePath $edge -ArgumentList $argsTablet -PassThru -NoNewWindow
$p1.WaitForExit(7000)
if (-not $p1.HasExited) { try { Stop-Process -Id $p1.Id -Force } catch {} }
Remove-Item -Path $prof1 -Recurse -Force -ErrorAction SilentlyContinue

# Second, temporarily switch index.html data-theme to light to capture Ivory White mode
$htmlPath = "$baseDir\index.html"
$htmlContent = Get-Content $htmlPath -Raw
$htmlLight = $htmlContent.Replace('data-theme="dark"', 'data-theme="light"')
Set-Content -Path $htmlPath -Value $htmlLight

# Capture Desktop Light (1440)
$prof2 = Join-Path $env:TEMP ("edge_prof_" + [System.Guid]::NewGuid().ToString("N"))
$outLightDesk = Join-Path $outDir "luxury-light-desktop-1440.png"
$argsLightDesk = @(
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "--disable-extensions",
    "--user-data-dir=$prof2",
    "--window-size=1440,900",
    "--screenshot=$outLightDesk",
    "$url"
)
$p2 = Start-Process -FilePath $edge -ArgumentList $argsLightDesk -PassThru -NoNewWindow
$p2.WaitForExit(7000)
if (-not $p2.HasExited) { try { Stop-Process -Id $p2.Id -Force } catch {} }
Remove-Item -Path $prof2 -Recurse -Force -ErrorAction SilentlyContinue

# Capture Mobile Light (390)
$prof3 = Join-Path $env:TEMP ("edge_prof_" + [System.Guid]::NewGuid().ToString("N"))
$outLightMob = Join-Path $outDir "luxury-light-mobile-390.png"
$argsLightMob = @(
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "--disable-extensions",
    "--user-data-dir=$prof3",
    "--window-size=390,844",
    "--screenshot=$outLightMob",
    "$url"
)
$p3 = Start-Process -FilePath $edge -ArgumentList $argsLightMob -PassThru -NoNewWindow
$p3.WaitForExit(7000)
if (-not $p3.HasExited) { try { Stop-Process -Id $p3.Id -Force } catch {} }
Remove-Item -Path $prof3 -Recurse -Force -ErrorAction SilentlyContinue

# Restore index.html to dark theme
Set-Content -Path $htmlPath -Value $htmlContent

Write-Host "Additional captures complete!"
