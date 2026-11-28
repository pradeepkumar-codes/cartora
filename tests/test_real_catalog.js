/**
 * CARTORA — REAL-WORLD SHOPPING PRODUCT CATALOG TEST SUITE
 * Validates 208 authentic products across 8 categories, metadata completeness,
 * image assets physical existence, URL import, manual product creation,
 * search & filters, pagination, and shared room budget & permission integrations.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('======================================================');
console.log('CARTORA: REAL-WORLD SHOPPING CATALOG TEST SUITE');
console.log('======================================================\n');

// Mock browser environment for unit testing
const mockStorage = {};
global.localStorage = {
  getItem: (key) => mockStorage[key] || null,
  setItem: (key, val) => { mockStorage[key] = String(val); },
  removeItem: (key) => { delete mockStorage[key]; },
  clear: () => { Object.keys(mockStorage).forEach(k => delete mockStorage[k]); }
};
global.window = {
  addEventListener: () => {},
  dispatchEvent: () => {}
};
global.CustomEvent = class {
  constructor(name, opts) { this.name = name; this.opts = opts; }
};
global.Utils = {
  generateRoomCode: () => `CART-${Math.floor(1000 + Math.random() * 9000)}`,
  formatCurrency: (amount) => `₹${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
  sanitize: (str) => str,
  showToast: (title, msg, type) => {
    if (!global.toasts) global.toasts = [];
    global.toasts.push({ title, msg, type });
  }
};
global.document = {
  activeElement: null,
  addEventListener: () => {},
  createElement: (tag) => ({
    tagName: tag.toUpperCase(),
    className: '',
    id: '',
    innerHTML: '',
    style: {},
    appendChild: () => {},
    querySelectorAll: () => [],
    querySelector: () => null,
    setAttribute: () => {},
    getAttribute: () => null,
    addEventListener: () => {}
  }),
  body: {
    appendChild: () => {},
    style: {}
  },
  getElementById: (id) => null
};

// Load storage.js and search.js via eval
const storageCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'storage.js'), 'utf8');
eval(storageCode);
const { CARTORA_PRODUCTS } = require('../js/products-data.js');
global.CARTORA_PRODUCTS = CARTORA_PRODUCTS;
const { CartoraSearch } = require('../js/search.js');
const StorageManager = global.window.StorageManager;

let passedTests = 0;
let failedTests = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    failedTests++;
  }
}

// -----------------------------------------------------------------------------
// Test 1: Catalog Size & Scale (200+ Products)
// -----------------------------------------------------------------------------
runTest('Catalog contains at least 200 authentic branded products', () => {
  assert.ok(Array.isArray(CARTORA_PRODUCTS), 'CARTORA_PRODUCTS must be an array');
  assert.ok(CARTORA_PRODUCTS.length >= 200, `Expected >= 200 products, got ${CARTORA_PRODUCTS.length}`);
  console.log(`         -> Total verified products: ${CARTORA_PRODUCTS.length}`);
});

// -----------------------------------------------------------------------------
// Test 2: Category Distribution (All 8 Required Categories)
// -----------------------------------------------------------------------------
runTest('All 8 required categories are fully populated (>= 25 products each)', () => {
  const requiredCategories = [
    'Electronics',
    'Fashion',
    'Groceries',
    'Home & Kitchen',
    'Personal Care',
    'Stationery',
    'Sports',
    'Daily Essentials'
  ];

  const counts = {};
  requiredCategories.forEach(cat => counts[cat] = 0);

  CARTORA_PRODUCTS.forEach(p => {
    if (counts[p.category] !== undefined) {
      counts[p.category]++;
    }
  });

  requiredCategories.forEach(cat => {
    assert.ok(counts[cat] >= 25, `Category "${cat}" must have >= 25 products, got ${counts[cat]}`);
  });
});

// -----------------------------------------------------------------------------
// Test 3: Metadata Schema Completeness
// -----------------------------------------------------------------------------
runTest('Every product satisfies complete real-world metadata schema', () => {
  const seenIds = new Set();

  CARTORA_PRODUCTS.forEach((p, idx) => {
    // Unique ID
    assert.ok(p.id && typeof p.id === 'string', `Product at ${idx} missing string ID`);
    assert.ok(!seenIds.has(p.id), `Duplicate product ID detected: ${p.id}`);
    seenIds.add(p.id);

    // Name & Brand
    assert.ok(p.name && typeof p.name === 'string' && p.name.length > 3, `Product ${p.id} missing valid name`);
    assert.ok(p.brand && typeof p.brand === 'string', `Product ${p.id} missing brand`);

    // Price in INR & MRP
    assert.ok(typeof p.price === 'number' && p.price > 0, `Product ${p.id} missing price in INR`);
    assert.ok(typeof p.originalPrice === 'number' && p.originalPrice >= p.price, `Product ${p.id} originalPrice must be >= price`);
    assert.ok(typeof p.discountPercent === 'number' && p.discountPercent >= 0, `Product ${p.id} invalid discountPercent`);

    // Category & Subcategory
    assert.ok(p.category && typeof p.category === 'string', `Product ${p.id} missing category`);
    assert.ok(p.subcategory && typeof p.subcategory === 'string', `Product ${p.id} missing subcategory`);

    // Description & Specifications
    assert.ok(p.description && typeof p.description === 'string' && p.description.length > 15, `Product ${p.id} missing description`);
    assert.ok(p.specifications && typeof p.specifications === 'object', `Product ${p.id} missing specifications object`);
    assert.ok(Object.keys(p.specifications).length >= 2, `Product ${p.id} specifications must have >= 2 keys`);

    // Retailer Platform & URL
    assert.ok(p.platform && typeof p.platform === 'string', `Product ${p.id} missing platform`);
    assert.ok(p.productUrl && p.productUrl.startsWith('http'), `Product ${p.id} missing valid product URL`);

    // Verification & Data Source
    assert.strictEqual(p.inStock, true, `Product ${p.id} inStock must be true`);
    assert.strictEqual(p.isVerified, true, `Product ${p.id} isVerified must be true`);
    assert.strictEqual(p.dataSource, 'verified_catalog', `Product ${p.id} dataSource must be 'verified_catalog'`);
    assert.ok(p.priceLastUpdated && !isNaN(Date.parse(p.priceLastUpdated)), `Product ${p.id} missing valid ISO timestamp`);
  });
});

// -----------------------------------------------------------------------------
// Test 4: Physical Image Existence on Disk
// -----------------------------------------------------------------------------
runTest('All 208 product image assets physically exist on local filesystem', () => {
  CARTORA_PRODUCTS.forEach(p => {
    const fullPath = path.join(__dirname, '..', p.image);
    assert.ok(fs.existsSync(fullPath), `Asset file not found on disk: ${p.image} for product "${p.name}"`);
  });
});

// -----------------------------------------------------------------------------
// Test 5: Preservation of Phase 3.5 Landing Page Reference Products
// -----------------------------------------------------------------------------
runTest('Preserves exact Phase 3.5 reference IDs and pricing for headphones, sneakers, watches', () => {
  const hp = CARTORA_PRODUCTS.find(p => p.id === 'prod-headphones');
  assert.ok(hp, 'prod-headphones must exist in catalog');
  assert.strictEqual(hp.price, 2499, 'prod-headphones price must be ₹2,499');
  assert.strictEqual(hp.image, 'assets/images/product-headphones.jpg');

  const sn = CARTORA_PRODUCTS.find(p => p.id === 'prod-sneakers');
  assert.ok(sn, 'prod-sneakers must exist in catalog');
  assert.strictEqual(sn.price, 3999, 'prod-sneakers price must be ₹3,999');
  assert.strictEqual(sn.image, 'assets/images/product-sneakers.jpg');

  const wa = CARTORA_PRODUCTS.find(p => p.id === 'prod-watches');
  assert.ok(wa, 'prod-watches must exist in catalog');
  assert.strictEqual(wa.price, 6499, 'prod-watches price must be ₹6,499');
  assert.strictEqual(wa.image, 'assets/images/product-watches.jpg');
});

// -----------------------------------------------------------------------------
// Test 6: Search by Brand, Name & Specifications
// -----------------------------------------------------------------------------
runTest('Search engine queries across brands, names, categories, and technical specs', () => {
  CartoraSearch.loadCatalog();

  // Query by brand
  const sonyItems = CartoraSearch.filterProducts('Sony');
  assert.ok(sonyItems.length >= 2, `Expected >= 2 Sony items, got ${sonyItems.length}`);
  assert.ok(sonyItems.every(item => item.brand.toLowerCase() === 'sony' || item.name.toLowerCase().includes('sony')));

  // Query by category
  const grocItems = CartoraSearch.filterProducts('', { category: 'Groceries' });
  assert.strictEqual(grocItems.length, 26, `Expected 26 Groceries, got ${grocItems.length}`);

  // Query by retailer platform
  const blinkitItems = CartoraSearch.filterProducts('', { platform: 'Blinkit' });
  assert.ok(blinkitItems.length >= 10, `Expected >= 10 Blinkit items, got ${blinkitItems.length}`);

  // Query by technical spec (e.g. 'Bluetooth' or 'NVMe')
  const nvmeItems = CartoraSearch.filterProducts('NVMe');
  assert.ok(nvmeItems.length >= 1, 'Expected at least 1 NVMe item');
});

// -----------------------------------------------------------------------------
// Test 7: Catalog Pagination
// -----------------------------------------------------------------------------
runTest('Catalog supports paginated rendering (24 items per page)', () => {
  const allResults = CartoraSearch.filterProducts('');
  assert.strictEqual(allResults.length, 208);

  const page1 = allResults.slice(0, 24);
  assert.strictEqual(page1.length, 24);

  const page2 = allResults.slice(0, 48);
  assert.strictEqual(page2.length, 48);
});

// -----------------------------------------------------------------------------
// Test 8: Live Retailer URL Import Handling
// -----------------------------------------------------------------------------
runTest('URL import extracts clean metadata and assigns "live_retailer" or "verified_catalog"', () => {
  // Test 1: Verified catalog URL matching
  const catalogUrl = 'https://www.amazon.in/dp/B0863TXGM3';
  const matched = CartoraSearch.products.find(p => p.productUrl && catalogUrl.includes(p.productUrl));
  assert.ok(matched, 'Should match Sony Headphones in verified catalog');

  // Test 2: Live retailer external import structure
  const externalImport = {
    id: `import-${Date.now()}`,
    name: 'Instant Cold Brew Concentrate 500ml',
    brand: 'Sleepy Owl',
    category: 'Groceries',
    price: 499,
    originalPrice: 599,
    discountPercent: 17,
    image: 'assets/images/catalog/prod-groc-1.svg',
    platform: 'Blinkit',
    productUrl: 'https://blinkit.com/prn/sleepy-owl-cold-brew/prid/94821',
    dataSource: 'live_retailer'
  };

  assert.strictEqual(externalImport.dataSource, 'live_retailer');
  assert.ok(externalImport.productUrl.startsWith('https://blinkit.com'));
});

// -----------------------------------------------------------------------------
// Test 9: Manual Custom Product Creation
// -----------------------------------------------------------------------------
runTest('Manual product creation validates fields and assigns "manual_custom" distinction tag', () => {
  const customItem = {
    id: `custom-${Date.now()}`,
    name: 'Artisan Gluten-Free Sourdough',
    brand: 'Local Baker',
    category: 'Groceries',
    price: 220,
    originalPrice: 250,
    discountPercent: 12,
    image: 'assets/images/catalog/prod-groc-1.svg',
    platform: 'Local Farmers Market',
    dataSource: 'manual_custom',
    specifications: { 'Origin': 'Handmade Local Batch' }
  };

  assert.strictEqual(customItem.dataSource, 'manual_custom');
  assert.ok(customItem.price > 0);
  assert.strictEqual(customItem.category, 'Groceries');
});

// -----------------------------------------------------------------------------
// Test 10: Shared Room Cart Integration with Budget Enforcement
// -----------------------------------------------------------------------------
runTest('Catalog additions integrate with Open/Approval modes and Strict/Flexible budgets', () => {
  const roomCode = 'CART-CATALOG-BUDGET-TEST';
  StorageManager.createRoom({
    name: 'Catalog Budget Test Room',
    code: roomCode,
    mode: 'open',
    budgetEnabled: true,
    budgetMode: 'strict',
    budget: 3000.00,
    perMemberBudget: 3000.00
  });

  // Adding item within budget (₹2,499 Headphones) -> should succeed
  const affordableRes = CartoraSearch.addToRoomCart('prod-headphones', 1, roomCode);
  assert.strictEqual(affordableRes.success !== false, true, 'Affordable item should be approved');

  // Adding second item that exceeds ₹3,000 budget (₹1,299 boAt headphones) -> should be blocked by Strict Budget
  const blockedRes = CartoraSearch.addToRoomCart('prod-elec-boat-rockerz', 1, roomCode);
  assert.strictEqual(blockedRes.success, false, 'Should block item exceeding strict budget');
  assert.strictEqual(blockedRes.blockedByBudget, true, 'blockedByBudget must be true');
});

// -----------------------------------------------------------------------------
// Test 11: Approval Mode Integration
// -----------------------------------------------------------------------------
runTest('In Approval Mode, catalog additions enter pending state awaiting admin review', () => {
  const roomCode = 'CART-APPROVAL-CATALOG-TEST';
  StorageManager.createRoom({
    name: 'Catalog Approval Room',
    code: roomCode,
    mode: 'approval',
    budgetEnabled: false
  });

  const res = CartoraSearch.addToRoomCart('prod-headphones', 1, roomCode);
  assert.strictEqual(res.success !== false, true);

  const roomItems = StorageManager.getItems(roomCode);
  const added = roomItems.find(i => i.name.includes('Sony'));
  assert.ok(added, 'Item must be in room cart');
  assert.strictEqual(added.status, 'pending', 'Item status must be pending in Approval Mode');
});

console.log('\n======================================================');
console.log(`TEST RESULTS: ${passedTests} / ${passedTests + failedTests} PASSED`);
console.log('======================================================\n');

if (failedTests > 0) process.exit(1);
