const fs = require('fs');
const path = require('path');

const USER_AGENT = 'CartoraCatalogBot/1.0 (https://cartora.local; dev@cartora.local)';
const catalogDir = path.join(__dirname, '..', 'assets', 'images', 'catalog');

async function downloadPhoto(url, outPath) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1500) throw new Error(`File too small: ${buf.length} bytes`);
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function main() {
  console.log('Downloading verified photographs...');

  // 1. prod-groc-22 (MDH Chunky Chat Masala)
  const groc22Url = 'https://images.openfoodfacts.org/images/products/890/216/700/0065/front_fr.11.400.jpg';
  const groc22Path = path.join(catalogDir, 'prod-groc-22.jpg');
  const groc22Bytes = await downloadPhoto(groc22Url, groc22Path);
  console.log(`[DOWNLOADED] prod-groc-22.jpg: ${groc22Bytes} bytes`);

  // 2. prod-groc-25 (Epigamia Greek Yogurt)
  const groc25Url = 'https://images.openfoodfacts.org/images/products/890/605/963/5007/front_en.7.400.jpg';
  const groc25Path = path.join(catalogDir, 'prod-groc-25.jpg');
  const groc25Bytes = await downloadPhoto(groc25Url, groc25Path);
  console.log(`[DOWNLOADED] prod-groc-25.jpg: ${groc25Bytes} bytes`);

  // 3. prod-care-8 (L'Oréal Professionnel Absolut Repair)
  const care8Url = 'https://images.openbeautyfacts.org/images/products/347/463/697/4221/front_en.4.400.jpg';
  const care8Path = path.join(catalogDir, 'prod-care-8.jpg');
  const care8Bytes = await downloadPhoto(care8Url, care8Path);
  console.log(`[DOWNLOADED] prod-care-8.jpg: ${care8Bytes} bytes`);

  // 4. prod-stat-24 (Kokuyo Campus Notebook)
  const stat24Url = 'https://upload.wikimedia.org/wikipedia/commons/7/7c/Campus%28Notebook%29_Series_2026-05.jpg';
  const stat24Path = path.join(catalogDir, 'prod-stat-24.jpg');
  const stat24Bytes = await downloadPhoto(stat24Url, stat24Path);
  console.log(`[DOWNLOADED] prod-stat-24.jpg: ${stat24Bytes} bytes`);

  // Load CARTORA_PRODUCTS from js/products-data.js
  const productsDataPath = path.join(__dirname, '..', 'js', 'products-data.js');
  const code = fs.readFileSync(productsDataPath, 'utf8');
  const fn = new Function(code + '; return CARTORA_PRODUCTS;');
  const products = fn();

  // Update prod-groc-22
  const pGroc22 = products.find(p => p.id === 'prod-groc-22');
  if (pGroc22) {
    pGroc22.image = 'assets/images/catalog/prod-groc-22.jpg';
    pGroc22.imageSourceUrl = 'https://world.openfoodfacts.org/product/8902167000065';
    pGroc22.imageLicense = 'ODbL / Open Food Facts';
    pGroc22.photoStatus = 'verified';
  }

  // Update prod-groc-25
  const pGroc25 = products.find(p => p.id === 'prod-groc-25');
  if (pGroc25) {
    pGroc25.image = 'assets/images/catalog/prod-groc-25.jpg';
    pGroc25.imageSourceUrl = 'https://world.openfoodfacts.org/product/8906059635007';
    pGroc25.imageLicense = 'ODbL / Open Food Facts';
    pGroc25.photoStatus = 'verified';
  }

  // Update prod-care-8
  const pCare8 = products.find(p => p.id === 'prod-care-8');
  if (pCare8) {
    pCare8.image = 'assets/images/catalog/prod-care-8.jpg';
    pCare8.imageSourceUrl = 'https://world.openbeautyfacts.org/product/3474636974221';
    pCare8.imageLicense = 'ODbL / Open Beauty Facts';
    pCare8.photoStatus = 'verified';
  }

  // Update prod-stat-24
  const pStat24 = products.find(p => p.id === 'prod-stat-24');
  if (pStat24) {
    pStat24.image = 'assets/images/catalog/prod-stat-24.jpg';
    pStat24.imageSourceUrl = 'https://commons.wikimedia.org/wiki/File:Campus(Notebook)_Series_2026-05.jpg';
    pStat24.imageLicense = 'CC BY 4.0';
    pStat24.photoStatus = 'verified';
  }

  // Update prod-watches (Fossil Neutra Chronograph Amber Glass Watch)
  const pWatches = products.find(p => p.id === 'prod-watches');
  if (pWatches) {
    pWatches.image = 'assets/images/product-watches.jpg';
    pWatches.imageSourceUrl = 'https://commons.wikimedia.org/wiki/File:A_Fossil_watch_(47103208).jpeg';
    pWatches.imageLicense = 'CC BY 2.0';
    pWatches.photoStatus = 'verified';
  }

  // Update prod-headphones (Sony WH-1000XM3 vs XM4 alignment)
  const pHeadphones = products.find(p => p.id === 'prod-headphones');
  if (pHeadphones) {
    pHeadphones.name = 'Sony WH-1000XM3 Wireless Noise Cancelling Headphones';
    pHeadphones.image = 'assets/images/product-headphones.jpg';
    pHeadphones.imageSourceUrl = 'https://commons.wikimedia.org/wiki/File:Sony-WH-1000XM3-kabellose-Bluetooth-Noise-Cancelling-Kopfhoerer.4.jpg';
    pHeadphones.imageLicense = 'CC BY 4.0';
    pHeadphones.photoStatus = 'verified';
    if (pHeadphones.specifications) {
      pHeadphones.specifications.Model = 'WH-1000XM3';
    }
    pHeadphones.productUrl = 'https://www.amazon.in/dp/B07G4MNFS1';
    pHeadphones.keywords = [
      'sony', 'electronics', 'wh', '1000xm3', '1000xm4', 'wireless', 'noise',
      'cancelling', 'headphones', 'bluetooth', 'over-ear', 'audio'
    ];
  }

  // Write updated products-data.js
  const header = `/**\n * CARTORA — REAL-WORLD BRANDED PRODUCT CATALOG DATASET\n * Total: 208 authentic branded products across 8 major categories.\n *\n * Product images upgraded to genuine photographs with verified source URLs and licenses.\n */\n\n`;
  const exportSuffix = `\nif (typeof module !== 'undefined' && module.exports) {\n  module.exports = { CARTORA_PRODUCTS };\n}\nif (typeof window !== 'undefined') {\n  window.CARTORA_PRODUCTS = CARTORA_PRODUCTS;\n}\n`;
  const newContent = header + 'const CARTORA_PRODUCTS = ' + JSON.stringify(products, null, 2) + ';' + exportSuffix;
  fs.writeFileSync(productsDataPath, newContent, 'utf8');
  console.log('Updated js/products-data.js written.');

  // Write updated audit JSON
  const auditReport = products.map(p => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    image: p.image,
    status: p.photoStatus || 'pending',
    license: p.imageLicense || 'pending_genuine_photo',
    sourceUrl: p.imageSourceUrl || null
  }));

  const auditPath = path.join(__dirname, '..', 'docs', 'product_photos_audit.json');
  fs.writeFileSync(auditPath, JSON.stringify(auditReport, null, 2), 'utf8');
  console.log('Updated docs/product_photos_audit.json written.');

  const verifiedCount = products.filter(p => p.photoStatus === 'verified').length;
  const pendingCount = products.filter(p => p.photoStatus === 'pending').length;
  console.log(`\nNew Catalog Verification Totals:`);
  console.log(`Verified: ${verifiedCount} / 208 (${((verifiedCount / 208) * 100).toFixed(1)}%)`);
  console.log(`Pending:  ${pendingCount} / 208 (${((pendingCount / 208) * 100).toFixed(1)}%)`);
}

main().catch(console.error);
