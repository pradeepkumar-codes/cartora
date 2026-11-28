$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$baseDir = "c:\Users\prade\Desktop\Cartora"
$outDir = "$baseDir\docs\screenshots"

$tasks = @(
    @{ file="desktop-landing-1440.png"; page="index.html"; w=1440; h=900 },
    @{ file="desktop-dashboard-1440.png"; page="dashboard.html"; w=1440; h=900 },
    @{ file="desktop-room-1440.png"; page="room.html"; w=1440; h=900 },
    @{ file="desktop-login-1440.png"; page="login.html"; w=1440; h=900 },
    @{ file="desktop-register-1440.png"; page="register.html"; w=1440; h=900 },
    @{ file="ultrawide-dashboard-1920.png"; page="dashboard.html"; w=1920; h=1080 },
    @{ file="laptop-dashboard-1024.png"; page="dashboard.html"; w=1024; h=768 },
    @{ file="tablet-dashboard-768.png"; page="dashboard.html"; w=768; h=1024 },
    @{ file="mobile-landing-390.png"; page="index.html"; w=390; h=844 },
    @{ file="mobile-dashboard-390.png"; page="dashboard.html"; w=390; h=844 },
    @{ file="mobile-room-390.png"; page="room.html"; w=390; h=844 },
    @{ file="compact-mobile-room-360.png"; page="room.html"; w=360; h=740 }
)

foreach ($t in $tasks) {
    $outPath = Join-Path $outDir $t.file
    $url = "file:///$baseDir/$($t.page)".Replace('\', '/')
    $prof = Join-Path $env:TEMP ("edge_prof_" + [System.Guid]::NewGuid().ToString("N"))
    $argsList = @(
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        "--user-data-dir=$prof",
        "--window-size=$($t.w),$($t.h)",
        "--screenshot=$outPath",
        "$url"
    )
    Start-Process -FilePath $edge -ArgumentList $argsList -Wait -NoNewWindow
    if (Test-Path $outPath) {
        $len = (Get-Item $outPath).Length
        Write-Host "[OK] $($t.file) ($($t.w)x$($t.h)) - $len bytes"
    } else {
        Write-Host "[FAIL] $($t.file)"
    }
    Start-Sleep -Milliseconds 200
    Remove-Item -Path $prof -Recurse -Force -ErrorAction SilentlyContinue
}
