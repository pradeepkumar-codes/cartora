/**
 * CARTORA — ROOM BUDGET MANAGEMENT SUITE TEST RUNNER
 * Tests:
 * 1. Set Budget Toggle & Persistence (Flexible vs Strict Modes)
 * 2. Pending Items Exclusion from Approved Spending Tally
 * 3. Strict Budget Hard Enforcement (Total Room Budget Ceiling)
 * 4. Strict Budget Hard Enforcement (Per-Member Limit)
 * 5. Flexible Budget Soft Warning Generation
 * 6. Pending Approvals Revalidation Gate
 * 7. 80% and 100% Budget Alert Dispatching & Deduplication
 * 8. Search Add-to-Cart Budget Gate Integration
 * 9. DOM Structure Verification for index.html, dashboard.html, and room.html
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Mock Browser Environment for Unit Testing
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

// Load storage.js
const storageCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'storage.js'), 'utf8');
eval(storageCode);

let passedTests = 0;
let totalTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  [FAIL] ${testName}:`, err.message);
    console.error(err.stack);
  }
}

console.log('\n======================================================');
console.log('CARTORA: ROOM BUDGET MANAGEMENT TEST SUITE');
console.log('======================================================\n');

// -----------------------------------------------------------------------------
// Test 1: Room Creation with Budget Options
// -----------------------------------------------------------------------------
runTest('Create Room persists budgetEnabled, budgetMode, budget and perMemberBudget', () => {
  const strictRoom = window.StorageManager.createRoom({
    name: 'Strict Room Test',
    code: 'CART-TEST-1',
    mode: 'approval',
    budgetEnabled: true,
    budgetMode: 'strict',
    budget: 1000.00,
    perMemberBudget: 300.00,
    freeDeliveryThreshold: 500.00
  });

  assert.strictEqual(strictRoom.budgetEnabled, true);
  assert.strictEqual(strictRoom.budgetMode, 'strict');
  assert.strictEqual(strictRoom.budget, 1000.00);
  assert.strictEqual(strictRoom.perMemberBudget, 300.00);

  const flexibleRoom = window.StorageManager.createRoom({
    name: 'Flexible Room Test',
    code: 'CART-TEST-2',
    mode: 'open',
    budgetEnabled: true,
    budgetMode: 'flexible',
    budget: 800.00,
    perMemberBudget: 0.00
  });

  assert.strictEqual(flexibleRoom.budgetEnabled, true);
  assert.strictEqual(flexibleRoom.budgetMode, 'flexible');
  assert.strictEqual(flexibleRoom.budget, 800.00);
  assert.strictEqual(flexibleRoom.perMemberBudget, 0.00);

  const disabledRoom = window.StorageManager.createRoom({
    name: 'Disabled Budget Room',
    code: 'CART-TEST-3',
    budgetEnabled: false,
    budget: 0
  });

  assert.strictEqual(disabledRoom.budgetEnabled, false);
});

// -----------------------------------------------------------------------------
// Test 2: Pending Items Excluded from Approved Spending
// -----------------------------------------------------------------------------
runTest('Pending items do NOT count toward room spent tally', () => {
  const roomCode = 'CART-TEST-PENDING';
  window.StorageManager.createRoom({
    name: 'Pending Test Room',
    code: roomCode,
    budgetEnabled: true,
    budgetMode: 'strict',
    budget: 1000.00,
    perMemberBudget: 500.00
  });

  let room = window.StorageManager.getRoomByCode(roomCode);
  assert.strictEqual(room.spent, 0.00);

  // Add a pending item of 300.00
  window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Pending Wireless Mouse',
    price: 150.00,
    quantity: 2,
    status: 'pending',
    addedBy: 'Marcus Vance'
  });

  room = window.StorageManager.getRoomByCode(roomCode);
  // Spent must still be 0 because pending item is NOT approved!
  assert.strictEqual(room.spent, 0.00, 'Pending items must not increment spent total');

  const pendingItems = window.StorageManager.getItems(roomCode).filter(i => i.status === 'pending');
  const pendingValue = pendingItems.reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);
  assert.strictEqual(pendingValue, 300.00, 'Pending item value must be tracked accurately');
});

// -----------------------------------------------------------------------------
// Test 3: Strict Budget Hard Ceiling Enforcement (Total Budget)
// -----------------------------------------------------------------------------
runTest('Strict Budget blocks approved items exceeding total room budget', () => {
  const roomCode = 'CART-TEST-CEILING';
  window.StorageManager.createRoom({
    name: 'Ceiling Test Room',
    code: roomCode,
    mode: 'open',
    budgetEnabled: true,
    budgetMode: 'strict',
    budget: 1000.00,
    perMemberBudget: 0.00 // No per-member limit in this test
  });

  // Add approved item of 700.00 (within budget)
  const item1 = window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Mechanical Keyboard',
    price: 700.00,
    quantity: 1,
    status: 'approved',
    addedBy: 'Alex Rivera'
  });

  assert.ok(item1.id);
  let room = window.StorageManager.getRoomByCode(roomCode);
  assert.strictEqual(room.spent, 700.00);

  // Now attempt to add approved item of 400.00 (700 + 400 = 1100 > 1000)
  assert.throws(() => {
    window.StorageManager.addItem({
      roomCode: roomCode,
      name: 'Expensive Headset',
      price: 400.00,
      quantity: 1,
      status: 'approved',
      addedBy: 'Alex Rivera'
    });
  }, /Strict Budget Exceeded/);

  room = window.StorageManager.getRoomByCode(roomCode);
  assert.strictEqual(room.spent, 700.00, 'Spent must remain 700.00 after blocked item');
});

// -----------------------------------------------------------------------------
// Test 4: Strict Per-Member Spending Limit Enforcement
// -----------------------------------------------------------------------------
runTest('Strict Budget blocks items exceeding per-member limit', () => {
  const roomCode = 'CART-TEST-MEMBER';
  window.StorageManager.createRoom({
    name: 'Per Member Test Room',
    code: roomCode,
    mode: 'open',
    budgetEnabled: true,
    budgetMode: 'strict',
    budget: 5000.00,
    perMemberBudget: 300.00
  });

  // Marcus adds approved item for 250.00 (within 300 limit)
  const marcusItem = window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Desk Mat',
    price: 250.00,
    quantity: 1,
    status: 'approved',
    addedBy: 'Marcus Vance'
  });
  assert.ok(marcusItem.id);

  // Marcus attempts to add another approved item for 100.00 (250 + 100 = 350 > 300)
  assert.throws(() => {
    window.StorageManager.addItem({
      roomCode: roomCode,
      name: 'USB Cable Pack',
      price: 100.00,
      quantity: 1,
      status: 'approved',
      addedBy: 'Marcus Vance'
    });
  }, /Member Spending Limit Exceeded/);
});

// -----------------------------------------------------------------------------
// Test 5: Flexible Budget Soft Cap Warning
// -----------------------------------------------------------------------------
runTest('Flexible Budget permits exceeding budget with warning', () => {
  const roomCode = 'CART-TEST-FLEX';
  window.StorageManager.createRoom({
    name: 'Flex Test Room',
    code: roomCode,
    mode: 'open',
    budgetEnabled: true,
    budgetMode: 'flexible',
    budget: 800.00,
    perMemberBudget: 0.00
  });

  const validation = window.StorageManager.validateItemBudget(roomCode, {
    price: 900.00,
    quantity: 1,
    status: 'approved',
    addedBy: 'Elena Rostova'
  }, 'approved');

  assert.strictEqual(validation.valid, true);
  assert.strictEqual(validation.warning, 'budget_exceeded');
  assert.strictEqual(validation.roomBudgetMode, 'flexible');

  // Should succeed in adding
  const added = window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Espresso Maker',
    price: 900.00,
    quantity: 1,
    status: 'approved',
    addedBy: 'Elena Rostova'
  });
  assert.ok(added.id);

  const room = window.StorageManager.getRoomByCode(roomCode);
  assert.strictEqual(room.spent, 900.00);
});

// -----------------------------------------------------------------------------
// Test 6: Pending Approvals Revalidation Gate
// -----------------------------------------------------------------------------
runTest('Pending items are revalidated on approval and blocked if strict budget exceeded', () => {
  const roomCode = 'CART-TEST-APPROV';
  window.StorageManager.createRoom({
    name: 'Approval Gate Room',
    code: roomCode,
    mode: 'approval',
    budgetEnabled: true,
    budgetMode: 'strict',
    budget: 1000.00,
    perMemberBudget: 0.00
  });

  // Approved spend = 850
  window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Base Approved Item',
    price: 850.00,
    quantity: 1,
    status: 'approved',
    addedBy: 'Alex'
  });

  // Pending item = 250 (850 + 250 = 1100 > 1000)
  const pendingItem = window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Requested Heavy Item',
    price: 250.00,
    quantity: 1,
    status: 'pending',
    addedBy: 'Marcus'
  });

  // Validate approval: 850 + 250 = 1100 > 1000 -> must fail!
  const val = window.StorageManager.validateItemBudget(roomCode, pendingItem, 'approved', pendingItem.id);
  assert.strictEqual(val.valid, false);
  assert.strictEqual(val.reason, 'room_budget_exceeded');

  // Attempting to update item to approved status throws strict budget error
  assert.throws(() => {
    window.StorageManager.updateItem(pendingItem.id, { status: 'approved' });
  }, /Strict Budget Exceeded/);

  // If item price is adjusted to fit within remaining budget (150):
  const valSmall = window.StorageManager.validateItemBudget(roomCode, { ...pendingItem, price: 100.00 }, 'approved', pendingItem.id);
  assert.strictEqual(valSmall.valid, true);
});

// -----------------------------------------------------------------------------
// Test 7: 80% and 100% Budget Alerts & Deduplication
// -----------------------------------------------------------------------------
runTest('80% and 100% budget alerts are dispatched and deduplicated', () => {
  const roomCode = 'CART-ALERT-ROOM';
  const alertRoom = window.StorageManager.createRoom({
    name: 'Notification Test Room',
    code: roomCode,
    budgetEnabled: true,
    budgetMode: 'flexible',
    budget: 1000.00,
    notifications: { budgetExceeded: true }
  });

  // Clear notifications
  mockStorage['cartora_notifications_data'] = JSON.stringify([]);

  // 1. Spend 750 (75% - no alert)
  window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Item 75%',
    price: 750.00,
    quantity: 1,
    status: 'approved',
    addedBy: 'Alex'
  });

  let notifs = window.StorageManager.getNotifications();
  let budgetNotifs = notifs.filter(n => n.category === 'budget');
  assert.strictEqual(budgetNotifs.length, 0, 'No alert below 80%');

  // 2. Spend +100 = 850 (85% - 80% alert must fire)
  window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Item 10%',
    price: 100.00,
    quantity: 1,
    status: 'approved',
    addedBy: 'Alex'
  });

  notifs = window.StorageManager.getNotifications();
  budgetNotifs = notifs.filter(n => n.category === 'budget');
  assert.strictEqual(budgetNotifs.length, 1, '80% alert must fire');
  assert.ok(budgetNotifs[0].title.includes('80% Reached'));

  // 3. Recalculate room spent - deduplication must prevent double notification
  window.StorageManager.recalculateRoomSpent(roomCode);
  notifs = window.StorageManager.getNotifications();
  budgetNotifs = notifs.filter(n => n.category === 'budget');
  assert.strictEqual(budgetNotifs.length, 1, '80% alert must not duplicate');

  // 4. Spend +200 = 1050 (105% - 100% alert must fire)
  window.StorageManager.addItem({
    roomCode: roomCode,
    name: 'Item Over Budget',
    price: 200.00,
    quantity: 1,
    status: 'approved',
    addedBy: 'Alex'
  });

  notifs = window.StorageManager.getNotifications();
  budgetNotifs = notifs.filter(n => n.category === 'budget');
  assert.strictEqual(budgetNotifs.length, 2, '100% alert must fire');
  assert.ok(budgetNotifs[0].title.includes('100% Reached'));

  // 5. Recalculate - no duplicate 100% alert
  window.StorageManager.recalculateRoomSpent(roomCode);
  notifs = window.StorageManager.getNotifications();
  budgetNotifs = notifs.filter(n => n.category === 'budget');
  assert.strictEqual(budgetNotifs.length, 2, '100% alert must not duplicate');
});

// -----------------------------------------------------------------------------
// Test 8: Search Direct Add-To-Cart Budget Gate
// -----------------------------------------------------------------------------
runTest('Search addToRoomCart respects Strict Budget Mode', () => {
  // Load products data and search.js
  const productsCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'products-data.js'), 'utf8');
  eval(productsCode);
  const searchCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'search.js'), 'utf8');
  eval(searchCode);

  const roomCode = 'CART-SEARCH-TEST';
  window.StorageManager.createRoom({
    name: 'Search Gate Test Room',
    code: roomCode,
    mode: 'open',
    budgetEnabled: true,
    budgetMode: 'strict',
    budget: 5000.00,
    perMemberBudget: 5000.00
  });

  assert.ok(window.CartoraSearch, 'CartoraSearch must be defined on window');
  window.CartoraSearch.loadCatalog();

  // Try to add expensive watch (e.g. ₹64,999 or ₹12,999) that exceeds 5,000 budget
  const expensiveProduct = window.CARTORA_PRODUCTS.find(p => p.price > 5000);
  assert.ok(expensiveProduct, 'Must have product > 5000');

  const resultBlocked = window.CartoraSearch.addToRoomCart(expensiveProduct.id, 1, roomCode);
  assert.strictEqual(resultBlocked.success, false);
  assert.strictEqual(resultBlocked.blockedByBudget, true);

  // Try to add product that fits within 5,000 budget (e.g. ₹2,499 headphones)
  const affordableProduct = window.CARTORA_PRODUCTS.find(p => p.price <= 5000);
  assert.ok(affordableProduct, 'Must have product <= 5000');

  const resultAllowed = window.CartoraSearch.addToRoomCart(affordableProduct.id, 1, roomCode);
  assert.strictEqual(resultAllowed.success, true);
  assert.strictEqual(resultAllowed.status, 'approved');

  const room = window.StorageManager.getRoomByCode(roomCode);
  assert.strictEqual(room.spent, affordableProduct.price);
});

// -----------------------------------------------------------------------------
// Test 9: DOM Element Verification in HTML Files
// -----------------------------------------------------------------------------
runTest('index.html contains all required budget form fields and modes', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="budgetEnabled"'), 'Must have budget toggle');
  assert.ok(html.includes('id="roomBudgetAmount"'), 'Must have room budget input');
  assert.ok(html.includes('id="roomPerMemberBudget"'), 'Must have per member limit input');
  assert.ok(html.includes('id="freeDeliveryThreshold"'), 'Must have free delivery threshold');
  assert.ok(html.includes('name="roomBudgetMode"'), 'Must have budget mode radio group');
  assert.ok(html.includes('value="flexible"'), 'Must have flexible mode option');
  assert.ok(html.includes('value="strict"'), 'Must have strict mode option');
});

runTest('dashboard.html contains all required budget form fields and modes', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard.html'), 'utf8');
  assert.ok(html.includes('id="budgetEnabled"'), 'Must have budget toggle');
  assert.ok(html.includes('id="roomBudgetAmount"'), 'Must have room budget input');
  assert.ok(html.includes('id="roomPerMemberBudget"'), 'Must have per member limit input');
  assert.ok(html.includes('id="freeDeliveryThreshold"'), 'Must have free delivery threshold');
  assert.ok(html.includes('name="roomBudgetMode"'), 'Must have budget mode radio group');
  assert.ok(html.includes('value="flexible"'), 'Must have flexible mode option');
  assert.ok(html.includes('value="strict"'), 'Must have strict mode option');
});

runTest('room.html contains 5 core metrics and admin settings budget controls', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'room.html'), 'utf8');
  assert.ok(html.includes('id="metricTotalBudget"'), 'Must display total budget metric');
  assert.ok(html.includes('id="metricUsedBudget"'), 'Must display used budget metric');
  assert.ok(html.includes('id="metricRemainingBudget"'), 'Must display remaining budget metric');
  assert.ok(html.includes('id="metricPendingValue"'), 'Must display pending value metric');
  assert.ok(html.includes('id="budgetBarProgressBar"'), 'Must display progress bar');
  assert.ok(html.includes('id="budgetModeBadge"'), 'Must display budget mode badge');
  assert.ok(html.includes('id="adminSettingsBudgetEnabled"'), 'Must have admin settings budget toggle');
  assert.ok(html.includes('name="adminSettingsBudgetMode"'), 'Must have admin settings budget mode radios');
  assert.ok(html.includes('id="adminSettingsBudget"'), 'Must have admin settings budget input');
  assert.ok(html.includes('id="adminSettingsPermissionNotice"'), 'Must have admin permission notice');
});

console.log(`\n======================================================`);
console.log(`TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
console.log(`======================================================\n`);

if (passedTests !== totalTests) {
  process.exit(1);
}
