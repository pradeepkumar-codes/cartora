const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const SCREENSHOTS_DIR = path.join(__dirname, 'docs', 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

// Identify browser path
const candidateBrowsers = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
];

let browserPath = candidateBrowsers.find(p => fs.existsSync(p));
if (!browserPath) {
  console.error('No suitable browser found for screenshot capture.');
  process.exit(1);
}

console.log(`Using browser: ${browserPath}`);

const tasks = [
  // Multi-viewport matrix for Dashboard UI
  { file: 'wide-desktop-dashboard-1920.png', page: 'dashboard.html', w: 1920, h: 1080 },
  { file: 'desktop-dashboard-1440.png', page: 'dashboard.html', w: 1440, h: 900 },
  { file: 'laptop-dashboard-1024.png', page: 'dashboard.html', w: 1024, h: 768 },
  { file: 'tablet-dashboard-768.png', page: 'dashboard.html', w: 768, h: 1024 },
  { file: 'mobile-dashboard-390.png', page: 'dashboard.html', w: 390, h: 844 },
  { file: 'small-mobile-dashboard-360.png', page: 'dashboard.html', w: 360, h: 780 },

  // Authentication UI (Split-screen on desktop, responsive card on mobile)
  { file: 'desktop-login-1440.png', page: 'login.html', w: 1440, h: 900 },
  { file: 'mobile-login-390.png', page: 'login.html', w: 390, h: 844 },
  { file: 'desktop-register-1440.png', page: 'register.html', w: 1440, h: 900 },
  { file: 'mobile-register-390.png', page: 'register.html', w: 390, h: 844 },
  { file: 'desktop-forgot-password-1440.png', page: 'forgot-password.html', w: 1440, h: 900 },
  { file: 'desktop-verify-email-1440.png', page: 'verify-email.html', w: 1440, h: 900 },

  // Profile & Settings UI
  { file: 'desktop-profile-1440.png', page: 'profile.html', w: 1440, h: 900 },
  { file: 'mobile-profile-390.png', page: 'profile.html', w: 390, h: 844 },

  // Room Workspace & Commerce
  { file: 'desktop-room-1440.png', page: 'room.html', w: 1440, h: 900 },
  { file: 'mobile-room-390.png', page: 'room.html', w: 390, h: 844 },
  { file: 'desktop-admin-1440.png', page: 'admin.html', w: 1440, h: 900 },
  { file: 'desktop-cart-1440.png', page: 'cart.html', w: 1440, h: 900 },

  // Finalized Landing Page
  { file: 'desktop-landing-1440.png', page: 'index.html', w: 1440, h: 900 },
  { file: 'mobile-landing-390.png', page: 'index.html', w: 390, h: 844 }
];

let successCount = 0;
tasks.forEach((t, i) => {
  const tempProfile = path.join(os.tmpdir(), `cartora_p361_${i}_${Date.now()}`);
  if (!fs.existsSync(tempProfile)) {
    fs.mkdirSync(tempProfile, { recursive: true });
  }
  const fileUrl = `file:///${path.join(__dirname, t.page).replace(/\\/g, '/')}`;
  const outPath = path.join(SCREENSHOTS_DIR, t.file);
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--user-data-dir=${tempProfile}`,
    `--window-size=${t.w},${t.h}`,
    `--screenshot=${outPath}`,
    fileUrl
  ];

  try {
    execFileSync(browserPath, args, { timeout: 15000, stdio: 'ignore' });
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1000) {
      console.log(`[OK] ${t.file} (${t.w}x${t.h}) - ${fs.statSync(outPath).size} bytes`);
      successCount++;
    } else {
      console.warn(`[WARN] ${t.file} failed or output was empty.`);
    }
  } catch (err) {
    console.error(`[ERROR] ${t.file}: ${err.message}`);
  }
});

console.log(`\nPhase 3.6.1 Screenshot capture complete: ${successCount}/${tasks.length} captured successfully.`);
