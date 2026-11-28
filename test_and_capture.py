import os
import sys
import time
import subprocess
import threading
from http.server import HTTPServer, SimpleHTTPRequestHandler

PORT = 8080
DOCS_DIR = os.path.join(os.getcwd(), 'docs', 'screenshots')
os.makedirs(DOCS_DIR, exist_ok=True)

CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
if not os.path.exists(CHROME_PATH):
    CHROME_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

print(f"Using browser executable: {CHROME_PATH}")

def run_server():
    server_address = ('127.0.0.1', PORT)
    httpd = HTTPServer(server_address, SimpleHTTPRequestHandler)
    print(f"Server started at http://127.0.0.1:{PORT}")
    httpd.serve_forever()

server_thread = threading.Thread(target=run_server, daemon=True)
server_thread.start()
time.sleep(1)

# List of targets and viewports to test and capture
pages_to_capture = [
    ("index.html", "landing_desktop_1440.png", 1440, 900),
    ("index.html", "landing_mobile_390.png", 390, 844),
    ("dashboard.html", "dashboard_desktop_1440.png", 1440, 900),
    ("dashboard.html", "dashboard_mobile_390.png", 390, 844),
    ("room.html", "room_desktop_1440.png", 1440, 900),
    ("room.html", "room_mobile_390.png", 390, 844),
    ("login.html", "login_desktop_1440.png", 1440, 900),
    ("register.html", "register_desktop_1440.png", 1440, 900),
    # Additional responsive verification checkpoints requested
    ("index.html", "landing_mobile_360.png", 360, 740),
    ("dashboard.html", "dashboard_tablet_768.png", 768, 1024),
    ("dashboard.html", "dashboard_laptop_1024.png", 1024, 768),
    ("room.html", "room_ultrawide_1920.png", 1920, 1080),
]

results = []

for page, filename, width, height in pages_to_capture:
    out_path = os.path.join(DOCS_DIR, filename)
    url = f"http://127.0.0.1:{PORT}/{page}"
    print(f"Capturing {page} at {width}x{height} -> {filename}...")
    
    cmd = [
        CHROME_PATH,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        f"--window-size={width},{height}",
        f"--screenshot={out_path}",
        "--hide-scrollbars",
        url
    ]
    
    try:
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=20)
        if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
            print(f"  [OK] Saved {filename} ({os.path.getsize(out_path)} bytes)")
            results.append((page, width, height, "SUCCESS", filename))
        else:
            print(f"  [FAIL] Could not capture {filename}")
            results.append((page, width, height, "FAILED", filename))
    except Exception as e:
        print(f"  [ERROR] {e}")
        results.append((page, width, height, f"ERROR: {e}", filename))

print("\n--- CAPTURE SUMMARY ---")
for r in results:
    print(r)
