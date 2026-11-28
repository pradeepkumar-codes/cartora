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
  { file: 'desktop-admin-phase4-1440.png', page: 'admin.html', w: 1440, h: 900 },
  { file: 'mobile-admin-phase4-390.png', page: 'admin.html', w: 390, h: 844 },
  { file: 'tablet-admin-phase4-768.png', page: 'admin.html', w: 768, h: 1024 },
  { file: 'desktop-admin-wide-1920.png', page: 'admin.html', w: 1920, h: 1080 },
  { file: 'desktop-room-phase4-1440.png', page: 'room.html', w: 1440, h: 900 }
];

let successCount = 0;
tasks.forEach((t, i) => {
  const tempProfile = path.join(os.tmpdir(), `cartora_p4_shot_${i}_${Date.now()}`);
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
    execFileSync(browserPath, args, { timeout: 20000, stdio: 'ignore' });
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

console.log(`\nPhase 4 Screenshot capture complete: ${successCount}/${tasks.length} captured successfully.`);
