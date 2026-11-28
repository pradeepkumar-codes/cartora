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
    # Core Commerce & Management (Desktop 1440x900)
    ("desktop-admin-1440.png", "http://localhost:8080/admin.html", 1440, 900),
    ("desktop-cart-1440.png", "http://localhost:8080/cart.html", 1440, 900),
    ("desktop-product-details-1440.png", "http://localhost:8080/product-details.html?id=prod-headphones", 1440, 900),
    ("desktop-wishlist-1440.png", "http://localhost:8080/wishlist.html", 1440, 900),
    ("desktop-split-expense-1440.png", "http://localhost:8080/split-expense.html", 1440, 900),
    ("desktop-notifications-1440.png", "http://localhost:8080/notifications.html", 1440, 900),
    ("desktop-collaboration-1440.png", "http://localhost:8080/collaboration.html", 1440, 900),
    ("desktop-ai-assistant-1440.png", "http://localhost:8080/ai-assistant.html", 1440, 900),
    ("desktop-orders-1440.png", "http://localhost:8080/orders.html", 1440, 900),
    ("desktop-profile-1440.png", "http://localhost:8080/profile.html", 1440, 900),
    ("desktop-about-1440.png", "http://localhost:8080/about.html", 1440, 900),
    ("desktop-help-1440.png", "http://localhost:8080/help.html", 1440, 900),
    ("desktop-404-1440.png", "http://localhost:8080/404.html", 1440, 900),
    ("desktop-forgot-password-1440.png", "http://localhost:8080/forgot-password.html", 1440, 900),
    ("desktop-verify-email-1440.png", "http://localhost:8080/verify-email.html", 1440, 900),

    # Core Commerce & Management (Mobile 390x844)
    ("mobile-admin-390.png", "http://localhost:8080/admin.html", 390, 844),
    ("mobile-cart-390.png", "http://localhost:8080/cart.html", 390, 844),
    ("mobile-product-details-390.png", "http://localhost:8080/product-details.html?id=prod-headphones", 390, 844),
    ("mobile-wishlist-390.png", "http://localhost:8080/wishlist.html", 390, 844),
    ("mobile-split-expense-390.png", "http://localhost:8080/split-expense.html", 390, 844),
    ("mobile-notifications-390.png", "http://localhost:8080/notifications.html", 390, 844),
    ("mobile-collaboration-390.png", "http://localhost:8080/collaboration.html", 390, 844),
    ("mobile-ai-assistant-390.png", "http://localhost:8080/ai-assistant.html", 390, 844),
    ("mobile-orders-390.png", "http://localhost:8080/orders.html", 390, 844),
    ("mobile-profile-390.png", "http://localhost:8080/profile.html", 390, 844),
]

success_count = 0
for idx, (filename, url, width, height) in enumerate(tasks):
    temp_profile = os.path.join(tempfile.gettempdir(), f"cartora_p36_{idx}_{int(time.time())}")
    os.makedirs(temp_profile, exist_ok=True)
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
        url
    ]
    try:
        res = subprocess.run(cmd, capture_output=True, timeout=15)
        time.sleep(0.2)
        if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
            print(f"[OK] {filename} ({width}x{height}) - {os.path.getsize(out_path)} bytes")
            success_count += 1
        else:
            print(f"[WARN] {filename} failed: {res.stderr.decode('utf-8', errors='ignore')}")
    except Exception as e:
        print(f"[ERROR] {filename}: {e}")

print(f"\nPhase 3.6 Screenshots completed: {success_count}/{len(tasks)} succeeded!")
