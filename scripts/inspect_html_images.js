const fs = require('fs');

function inspectHtml(file) {
  if (!fs.existsSync(file)) return;
  console.log(`\n=== INSPECTING ${file} ===`);
  const html = fs.readFileSync(file, 'utf8');
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  let m;
  let count = 0;
  while ((m = imgRegex.exec(html)) !== null) {
    count++;
    console.log(`[IMG ${count}] ${m[0]}`);
  }
  // Also check background images or other assets
  const bgRegex = /url\(["']?([^"')]+)["']?\)/gi;
  while ((m = bgRegex.exec(html)) !== null) {
    if (!m[1].startsWith('data:')) {
      console.log(`[BG] ${m[1]}`);
    }
  }
}

inspectHtml('index.html');
inspectHtml('dashboard.html');
inspectHtml('room.html');
inspectHtml('login.html');
