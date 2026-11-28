/**
 * CARTORA — PRODUCT SEARCH SYSTEM TEST SUITE
 * Tests product catalog integrity, search token matching, category/price/availability filters,
 * sorting, recent search history persistence, and room mode permissions (Open vs Approval mode).
 */

const assert = require('assert');
const { CARTORA_PRODUCTS } = require('../js/products-data.js');
const { CartoraSearch } = require('../js/search.js');

// Mock localStorage for headless Node environment
const mockStorage = {};
global.localStorage = {
  getItem: (key) => mockStorage[key] || null,
  setItem: (key, val) => { mockStorage[key] = String(val); },
  removeItem: (key) => { delete mockStorage[key]; },
  clear: () => { Object.keys(mockStorage).forEach(k => delete mockStorage[k]); }
};

// Mock StorageManager
global.StorageManager = {
  rooms: [
    {
      code: 'CART-4092',
      name: 'Apartment 4B Weekly Groceries',
      mode: 'approval',
      status: 'active',
      isLocked: false,
      spent: 342.60,
      budget: 500.00
    },
    {
      code: 'CART-8821',
      name: 'Tech Office Snacks & Gear',
      mode: 'open',
      status: 'active',
      isLocked: false,
      spent: 840.00,
      budget: 1200.00
    },
    {
      code: 'CART-9999',
      name: 'Locked Archive Room',
      mode: 'open',
      status: 'locked',
      isLocked: true,
      spent: 100.00,
      budget: 200.00
    }
  ],
  items: [],
  notifications: [],

  getRooms() {
    return this.rooms;
  },
  getRoomByCode(code) {
    return this.rooms.find(r => r.code.toUpperCase() === (code || '').toUpperCase()) || null;
  },
  getItems() {
    return this.items;
  },
  addItem(item) {
    const newItem = { id: `item-${Date.now()}-${Math.random()}`, ...item };
    this.items.push(newItem);
    if (newItem.status === 'approved') {
      const room = this.getRoomByCode(newItem.roomCode);
      if (room) room.spent += (newItem.price * newItem.quantity);
    }
    return newItem;
  },
  getNotifications() {
    return this.notifications;
  }
};

let passed = 0;
let failed = 0;

function it(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    Error: ${err.message}`);
    failed++;
  }
}

console.log('=================================================================');
console.log('CARTORA PRODUCT SEARCH & PERMISSION TESTS');
console.log('=================================================================\n');

// Group 1: Catalog Integrity
console.log('Group 1: Catalog Integrity & Reference Products');
it('should load at least 200 authentic catalog products', () => {
  assert.ok(CARTORA_PRODUCTS.length >= 200, `Catalog must contain >= 200 products, found ${CARTORA_PRODUCTS.length}`);
});

it('should contain all three reference landing page products', () => {
  const headphones = CARTORA_PRODUCTS.find(p => p.id === 'prod-headphones');
  const sneakers = CARTORA_PRODUCTS.find(p => p.id === 'prod-sneakers');
  const watches = CARTORA_PRODUCTS.find(p => p.id === 'prod-watches');

  assert.ok(headphones, 'Headphones product must exist');
  assert.strictEqual(headphones.price, 2499, 'Headphones must be priced at ₹2,499');

  assert.ok(sneakers, 'Sneakers product must exist');
  assert.strictEqual(sneakers.price, 3999, 'Sneakers must be priced at ₹3,999');

  assert.ok(watches, 'Watches product must exist');
  assert.strictEqual(watches.price, 6499, 'Watches must be priced at ₹6,499');
});

it('should validate that all products have required metadata fields', () => {
  CARTORA_PRODUCTS.forEach(p => {
    assert.ok(p.id && p.id.startsWith('prod-'), `Product must have valid ID: ${p.id}`);
    assert.ok(p.name, `Product ${p.id} must have a name`);
    assert.ok(p.category, `Product ${p.id} must have a category`);
    assert.ok(typeof p.price === 'number' && p.price > 0, `Product ${p.id} must have a positive numerical price`);
    assert.ok(typeof p.originalPrice === 'number' && p.originalPrice >= p.price, `Product ${p.id} must have originalPrice >= price`);
    assert.ok(typeof p.rating === 'number' && p.rating >= 4.0, `Product ${p.id} must have a valid rating`);
    assert.ok(typeof p.reviews === 'number' && p.reviews > 0, `Product ${p.id} must have review count`);
    assert.ok(typeof p.inStock === 'boolean', `Product ${p.id} must specify inStock boolean`);
    assert.ok(Array.isArray(p.keywords) && p.keywords.length >= 2, `Product ${p.id} must have keywords array`);
    assert.ok(p.image && p.image.startsWith('assets/images/'), `Product ${p.id} must reference local image asset`);
  });
});

// Group 2: Search Query Matching
console.log('\nGroup 2: Real-time Search Query Matching');
it('should search products by exact and partial name', () => {
  const res1 = CartoraSearch.filterProducts('headphones');
  assert.ok(res1.length >= 1, 'Search for "headphones" should find at least 1 match');
  assert.strictEqual(res1[0].id, 'prod-headphones');

  const res2 = CartoraSearch.filterProducts('sneaker');
  assert.ok(res2.length >= 1, 'Search for "sneaker" should find sneakers');
  assert.strictEqual(res2[0].id, 'prod-sneakers');

  const res3 = CartoraSearch.filterProducts('watch');
  assert.ok(res3.some(p => p.id === 'prod-watches'), 'Search for "watch" should match Watches');
});

it('should search products across category and keywords', () => {
  const audioMatches = CartoraSearch.filterProducts('audio');
  assert.ok(audioMatches.length >= 1, 'Should find audio products');

  const wirelessMatches = CartoraSearch.filterProducts('wireless');
  assert.ok(wirelessMatches.some(p => p.id === 'prod-headphones'), 'Should find wireless headphones via keyword');

  const leatherMatches = CartoraSearch.filterProducts('leather');
  assert.ok(leatherMatches.length >= 3, 'Should find multiple leather goods');
});

it('should support multi-token search queries', () => {
  const goldWatch = CartoraSearch.filterProducts('fossil watch');
  assert.ok(goldWatch.length >= 1, 'Multi-token search for "fossil watch" should return matches');

  const appleAirpods = CartoraSearch.filterProducts('airpods pro');
  assert.strictEqual(appleAirpods[0].id, 'prod-elec-airpods-pro');
});

it('should return empty results for queries with no match', () => {
  const noMatches = CartoraSearch.filterProducts('xyznonexistentquery999');
  assert.strictEqual(noMatches.length, 0, 'Non-existent term should yield 0 results');
});

// Group 3: Multi-attribute Filtering
console.log('\nGroup 3: Multi-Attribute Filtering (Category, Price, Availability)');
it('should filter by specific product category', () => {
  const electronics = CartoraSearch.filterProducts('', { category: 'Electronics' });
  assert.ok(electronics.length >= 25, 'Should find electronics');
  assert.ok(electronics.every(p => p.category === 'Electronics'), 'All returned products must be Electronics');

  const groceries = CartoraSearch.filterProducts('', { category: 'Groceries' });
  assert.ok(groceries.length >= 25, 'Should find groceries');
  assert.ok(groceries.every(p => p.category === 'Groceries'), 'All returned products must be Groceries');
});

it('should filter by price bracket: under-3000', () => {
  const under3k = CartoraSearch.filterProducts('', { priceBracket: 'under-3000' });
  assert.ok(under3k.length >= 1, 'Should find items under ₹3,000');
  assert.ok(under3k.every(p => p.price < 3000), 'All items must be strictly under ₹3,000');
  assert.ok(under3k.some(p => p.id === 'prod-headphones'), 'Headphones ₹2,499 must be included');
});

it('should filter by price bracket: 3000-10000', () => {
  const midRange = CartoraSearch.filterProducts('', { priceBracket: '3000-10000' });
  assert.ok(midRange.length >= 3, 'Should find items in ₹3,000 - ₹10,000 range');
  assert.ok(midRange.every(p => p.price >= 3000 && p.price <= 10000));
  assert.ok(midRange.some(p => p.id === 'prod-sneakers'), 'Sneakers ₹3,999 must be included');
  assert.ok(midRange.some(p => p.id === 'prod-watches'), 'Watches ₹6,499 must be included');
});

it('should filter by price bracket: above-30000', () => {
  const highEnd = CartoraSearch.filterProducts('', { priceBracket: 'above-30000' });
  assert.ok(highEnd.length >= 1, 'Should find premium products above ₹30,000');
  assert.ok(highEnd.every(p => p.price > 30000));
  assert.ok(highEnd.some(p => p.id === 'prod-care-4'), 'Dyson Supersonic must be included');
});

it('should filter by availability (in-stock only)', () => {
  const inStock = CartoraSearch.filterProducts('', { availability: 'in-stock' });
  assert.ok(inStock.every(p => p.inStock === true), 'All products must be in stock');
});

it('should support simultaneous combination of search query + category + price bracket', () => {
  const filtered = CartoraSearch.filterProducts('shoes', {
    category: 'Fashion',
    priceBracket: '3000-10000'
  });
  assert.ok(filtered.length >= 1, 'Should find shoes in 3k-10k bracket');
  assert.ok(filtered.every(p => p.category === 'Fashion' && p.price >= 3000 && p.price <= 10000));
});

// Group 4: Sorting
console.log('\nGroup 4: Sorting Capabilities');
it('should sort products by Price: Low to High', () => {
  const sorted = CartoraSearch.filterProducts('', { sortBy: 'price-asc' });
  for (let i = 0; i < sorted.length - 1; i++) {
    assert.ok(sorted[i].price <= sorted[i + 1].price, `Price ascending sort failed at index ${i}`);
  }
  assert.ok(sorted[0].price <= 50, 'Lowest price item must be under ₹50');
});

it('should sort products by Price: High to Low', () => {
  const sorted = CartoraSearch.filterProducts('', { sortBy: 'price-desc' });
  for (let i = 0; i < sorted.length - 1; i++) {
    assert.ok(sorted[i].price >= sorted[i + 1].price, `Price descending sort failed at index ${i}`);
  }
  assert.strictEqual(sorted[0].id, 'prod-care-4', 'Highest price item (Dyson ₹34,900) must be first');
});

it('should sort products by Highest Customer Rating', () => {
  const sorted = CartoraSearch.filterProducts('', { sortBy: 'rating-desc' });
  for (let i = 0; i < sorted.length - 1; i++) {
    assert.ok(sorted[i].rating >= sorted[i + 1].rating, `Rating descending sort failed at index ${i}`);
  }
});

// Group 5: Recent Searches Management
console.log('\nGroup 5: Recent Search History Persistence');
it('should add, deduplicate, and limit recent searches', () => {
  global.localStorage.clear();
  CartoraSearch.clearRecentSearches();

  CartoraSearch.addRecentSearch('Headphones');
  CartoraSearch.addRecentSearch('Sneakers');
  CartoraSearch.addRecentSearch('Onyx Watch');
  CartoraSearch.addRecentSearch('Headphones'); // duplicate

  const recent = CartoraSearch.getRecentSearches();
  assert.strictEqual(recent[0], 'Headphones', 'Most recent duplicate should move to top');
  assert.strictEqual(recent[1], 'Onyx Watch');
  assert.strictEqual(recent[2], 'Sneakers');
  assert.strictEqual(recent.length, 3, 'Deduplication should keep exactly 3 entries');
});

it('should remove a single recent search term', () => {
  CartoraSearch.removeRecentSearch('Sneakers');
  const recent = CartoraSearch.getRecentSearches();
  assert.ok(!recent.includes('Sneakers'), 'Sneakers must be removed from history');
});

it('should clear all recent searches', () => {
  CartoraSearch.clearRecentSearches();
  const recent = CartoraSearch.getRecentSearches();
  assert.strictEqual(recent.length, 0, 'Recent searches list should be completely empty');
});

// Group 6: Room Mode Permissions (Open Mode vs Approval Mode)
console.log('\nGroup 6: Room Mode Permissions (Open Mode vs Approval Mode)');
it('should add item with status "approved" directly in OPEN MODE (CART-8821)', () => {
  CartoraSearch.setActiveRoom('CART-8821');
  const room = CartoraSearch.getActiveRoom();
  assert.strictEqual(room.mode, 'open', 'CART-8821 must be Open Mode');

  const initialSpent = room.spent;
  const res = CartoraSearch.addToRoomCart('prod-headphones', 1, 'CART-8821');

  assert.ok(res.success, 'Addition should succeed');
  assert.strictEqual(res.status, 'approved', 'In Open Mode, item status must be "approved"');
  assert.ok(res.item.name.includes('Headphones'));
  assert.strictEqual(res.item.price, 2499);

  // Verify room spent recalculated
  assert.strictEqual(room.spent, initialSpent + 2499, 'Room spent must increment by item price in Open Mode');
});

it('should add item with status "pending" and generate host notification in APPROVAL MODE (CART-4092)', () => {
  CartoraSearch.setActiveRoom('CART-4092');
  const room = CartoraSearch.getActiveRoom();
  assert.strictEqual(room.mode, 'approval', 'CART-4092 must be Approval Mode');

  const initialSpent = room.spent;
  const notifCountBefore = global.StorageManager.getNotifications().length;

  const res = CartoraSearch.addToRoomCart('prod-sneakers', 1, 'CART-4092');

  assert.ok(res.success, 'Addition should succeed');
  assert.strictEqual(res.status, 'pending', 'In Approval Mode, item status must be "pending"');
  assert.ok(res.item.name.includes('Sneakers'));

  // Verify room spent is NOT incremented until approved
  assert.strictEqual(room.spent, initialSpent, 'Room spent must NOT increase for pending items');

  // Verify host notification generated
  const notifs = global.StorageManager.getNotifications();
  assert.strictEqual(notifs.length, notifCountBefore + 1, 'Host notification must be created');
  assert.strictEqual(notifs[0].category, 'approvals');
  assert.ok(notifs[0].message.includes('Sneakers') || notifs[0].message.includes('Nike'), 'Notification must mention requested item');
});

it('should block item addition when room cart is locked', () => {
  CartoraSearch.setActiveRoom('CART-9999');
  const res = CartoraSearch.addToRoomCart('prod-watches', 1, 'CART-9999');

  assert.strictEqual(res.success, false, 'Addition must fail when room is locked');
  assert.strictEqual(res.locked, true, 'Result must indicate locked status');
});

it('should block item addition when room cart is locked', () => {
  CartoraSearch.setActiveRoom('CART-9999');
  const res = CartoraSearch.addToRoomCart('prod-watches', 1, 'CART-9999');

  assert.strictEqual(res.success, false, 'Addition must fail when room is locked');
  assert.strictEqual(res.locked, true, 'Result must indicate locked status');
});

console.log('\n=================================================================');
console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('=================================================================');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
