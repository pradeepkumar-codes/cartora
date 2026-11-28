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
  // Core Commerce & Administration (Desktop 1440x900)
  { file: 'desktop-admin-1440.png', page: 'admin.html', w: 1440, h: 900 },
  { file: 'desktop-cart-1440.png', page: 'cart.html', w: 1440, h: 900 },
  { file: 'desktop-product-details-1440.png', page: 'product-details.html', w: 1440, h: 900 },
  { file: 'desktop-wishlist-1440.png', page: 'wishlist.html', w: 1440, h: 900 },
  { file: 'desktop-split-expense-1440.png', page: 'split-expense.html', w: 1440, h: 900 },
  { file: 'desktop-notifications-1440.png', page: 'notifications.html', w: 1440, h: 900 },
  { file: 'desktop-collaboration-1440.png', page: 'collaboration.html', w: 1440, h: 900 },
  { file: 'desktop-ai-assistant-1440.png', page: 'ai-assistant.html', w: 1440, h: 900 },
  { file: 'desktop-orders-1440.png', page: 'orders.html', w: 1440, h: 900 },
  { file: 'desktop-profile-1440.png', page: 'profile.html', w: 1440, h: 900 },
  { file: 'desktop-about-1440.png', page: 'about.html', w: 1440, h: 900 },
  { file: 'desktop-help-1440.png', page: 'help.html', w: 1440, h: 900 },
  { file: 'desktop-404-1440.png', page: '404.html', w: 1440, h: 900 },
  { file: 'desktop-forgot-password-1440.png', page: 'forgot-password.html', w: 1440, h: 900 },
  { file: 'desktop-verify-email-1440.png', page: 'verify-email.html', w: 1440, h: 900 },
  { file: 'desktop-landing-1440.png', page: 'index.html', w: 1440, h: 900 },
  { file: 'desktop-dashboard-1440.png', page: 'dashboard.html', w: 1440, h: 900 },
  { file: 'desktop-room-1440.png', page: 'room.html', w: 1440, h: 900 },

  // Mobile (390x844)
  { file: 'mobile-admin-390.png', page: 'admin.html', w: 390, h: 844 },
  { file: 'mobile-cart-390.png', page: 'cart.html', w: 390, h: 844 },
  { file: 'mobile-product-details-390.png', page: 'product-details.html', w: 390, h: 844 },
  { file: 'mobile-wishlist-390.png', page: 'wishlist.html', w: 390, h: 844 },
  { file: 'mobile-split-expense-390.png', page: 'split-expense.html', w: 390, h: 844 },
  { file: 'mobile-notifications-390.png', page: 'notifications.html', w: 390, h: 844 },
  { file: 'mobile-collaboration-390.png', page: 'collaboration.html', w: 390, h: 844 },
  { file: 'mobile-ai-assistant-390.png', page: 'ai-assistant.html', w: 390, h: 844 },
  { file: 'mobile-orders-390.png', page: 'orders.html', w: 390, h: 844 },
  { file: 'mobile-profile-390.png', page: 'profile.html', w: 390, h: 844 },
  { file: 'mobile-landing-390.png', page: 'index.html', w: 390, h: 844 }
];

let successCount = 0;
tasks.forEach((t, i) => {
  const tempProfile = path.join(os.tmpdir(), `cartora_cap_${i}_${Date.now()}`);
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

console.log(`\nPhase 3.6 Screenshot capture finished: ${successCount}/${tasks.length} succeeded!`);
