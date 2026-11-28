import subprocess
import os
import sys
import tempfile
import time

DIRECTORY = os.path.dirname(os.path.abspath(__file__))
screenshots_dir = os.path.join(DIRECTORY, "docs", "screenshots")
os.makedirs(screenshots_dir, exist_ok=True)

browser_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if not os.path.exists(browser_path):
    browser_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

print(f"Using browser: {browser_path}")

tasks = [
    # Desktop 1440x900
    ("desktop-landing-1440.png", "index.html", 1440, 900),
    ("desktop-dashboard-1440.png", "dashboard.html", 1440, 900),
    ("desktop-room-1440.png", "room.html", 1440, 900),
    ("desktop-join-1440.png", "join.html", 1440, 900),
    ("desktop-login-1440.png", "login.html", 1440, 900),
    ("desktop-register-1440.png", "register.html", 1440, 900),
    ("desktop-reset-password-1440.png", "reset-password.html", 1440, 900),

    # Ultra-wide 1920x1080
    ("ultrawide-dashboard-1920.png", "dashboard.html", 1920, 1080),
    ("ultrawide-room-1920.png", "room.html", 1920, 1080),

    # Laptop 1024x768
    ("laptop-dashboard-1024.png", "dashboard.html", 1024, 768),

    # Tablet 768x1024
    ("tablet-dashboard-768.png", "dashboard.html", 768, 1024),
    ("tablet-room-768.png", "room.html", 768, 1024),

    # Standard Mobile 390x844
    ("mobile-landing-390.png", "index.html", 390, 844),
    ("mobile-dashboard-390.png", "dashboard.html", 390, 844),
    ("mobile-room-390.png", "room.html", 390, 844),
    ("mobile-join-390.png", "join.html", 390, 844),
    ("mobile-login-390.png", "login.html", 390, 844),
    ("mobile-register-390.png", "register.html", 390, 844),

    # Compact Mobile 360x740
    ("compact-mobile-room-360.png", "room.html", 360, 740),
]

success_count = 0
for idx, (filename, page, width, height) in enumerate(tasks):
    temp_profile = os.path.join(tempfile.gettempdir(), f"cartora_cap_{idx}_{int(time.time())}")
    os.makedirs(temp_profile, exist_ok=True)
    file_url = f"file:///{os.path.join(DIRECTORY, page).replace('\\', '/')}"
    out_path = os.path.join(screenshots_dir, filename)
    cmd = [
        browser_path,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        f"--user-data-dir={temp_profile}",
        f"--window-size={width},{height}",
        f"--screenshot={out_path}",
        file_url
    ]
    try:
        res = subprocess.run(cmd, capture_output=True, timeout=15)
        time.sleep(0.3)
        if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
            print(f"[OK] {filename} ({width}x{height}) - {os.path.getsize(out_path)} bytes")
            success_count += 1
        else:
            print(f"[WARN] {filename} failed: {res.stderr.decode('utf-8', errors='ignore')}")
    except Exception as e:
        print(f"[ERROR] {filename}: {e}")

print(f"\nAll screenshots processed: {success_count}/{len(tasks)} succeeded!")
