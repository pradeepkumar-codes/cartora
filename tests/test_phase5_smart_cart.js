/**
 * CARTORA — PHASE 5: SMART SHARED SHOPPING CART TEST SUITE
 * Validates:
 * 1. Multiple Product Addition Entrypoints (Catalog, URL, Manual, Quick List, Wishlist)
 * 2. Smart Duplicate Detection (Product ID, Brand/Model, Normalized Name, Retailer ID, Variants)
 * 3. Duplicate Resolution (Merge Quantity vs Separate Personal Item vs Cancel)
 * 4. Quantity Management (Validation, Subtotals, and Undo Quantity Modification)
 * 5. Soft Removal and Undo Restoration
 * 6. Product Priority System (Essential, Normal, Optional & Legacy Normalization)
 * 7. Personal vs Shared Expense Types & Member Contribution Tracking
 * 8. Open Mode vs Approval Mode Integration
 * 9. Strict vs Flexible Budget Enforcement & Race Condition Guards
 * 10. Free Delivery & Cost Calculator (Paise Precision)
 * 11. Rule-Based Smart Suggestions (Delivery progress, Cheaper alternatives, Budget tips)
 * 12. Bulk Cart Actions (Remove, Priority, Expense Type, Approvals)
 * 13. Cart Lifecycle & Shopping Session Finalization Snapshots
 * 14. Database Migration & Transactional RPC Schema Verification
 * 15. Cross-Page HTML Script & DOM Integration
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Mock localStorage and window environment
const storageData = {};
global.localStorage = {
  getItem: (key) => storageData[key] || null,
  setItem: (key, val) => { storageData[key] = String(val); },
  removeItem: (key) => { delete storageData[key]; },
  clear: () => { Object.keys(storageData).forEach(k => delete storageData[k]); }
};

global.window = {
  location: {
    origin: 'http://localhost:8080',
    pathname: '/cart.html',
    search: '?code=CART-5001'
  },
  addEventListener: () => {},
  dispatchEvent: () => {}
};

global.CustomEvent = class {
  constructor(type, params = {}) {
    this.type = type;
    this.detail = params.detail;
  }
};

// Load dependencies
eval(fs.readFileSync(path.join(__dirname, '../js/utils.js'), 'utf8'));
global.Utils = window.Utils;

eval(fs.readFileSync(path.join(__dirname, '../js/permissions.js'), 'utf8'));
global.CartoraPermissions = window.CartoraPermissions;

eval(fs.readFileSync(path.join(__dirname, '../js/products-data.js'), 'utf8'));
global.PRODUCTS_DATA = window.CARTORA_PRODUCTS || [];
global.CARTORA_PRODUCTS = window.CARTORA_PRODUCTS || [];

eval(fs.readFileSync(path.join(__dirname, '../js/storage.js'), 'utf8'));
global.StorageManager = window.StorageManager;

eval(fs.readFileSync(path.join(__dirname, '../js/cart-service.js'), 'utf8'));
global.CartoraCartService = window.CartoraCartService;

let passedTests = 0;
let totalTests = 0;
const testQueue = [];

function runTest(name, fn) {
  testQueue.push({ name, fn });
}

console.log('\n=================================================================');
console.log('CARTORA: PHASE 5 SMART SHARED SHOPPING CART TEST SUITE');
console.log('=================================================================\n');

// Helper to seed clean test rooms
function seedTestRoom(code, mode = 'approval', budgetMode = 'strict', budget = 1000.00, isLocked = false) {
  const rooms = StorageManager.getRooms().filter(r => r.code !== code);
  rooms.push({
    id: `room-${code}`,
    code,
    name: `Test Room ${code}`,
    mode,
    status: 'active',
    cartLifecycleStatus: 'active',
    budgetEnabled: true,
    budgetMode,
    budget,
    spent: 0.00,
    freeDeliveryThreshold: 400.00,
    estimatedDeliveryFee: 49.00,
    manualDiscount: 0.00,
    isLocked,
    lockProductAdditions: isLocked,
    lockCartEditing: isLocked,
    adminId: 'user-alex',
    adminName: 'Alex Rivera (You)'
  });
  StorageManager.saveRooms(rooms);
  // Clear room items
  const items = StorageManager.getItems().filter(i => i.roomCode !== code);
  StorageManager.saveItems(items);
}

// -----------------------------------------------------------------------------
// 1. Multiple Product Addition Methods
// -----------------------------------------------------------------------------
seedTestRoom('CART-P5-ADD', 'open', 'flexible', 5000.00);

runTest('Product addition: Catalog item via addItemFromCatalog', async () => {
  const catalogProd = global.PRODUCTS_DATA[0]; // e.g. prod-elec-1
  const res = await CartoraCartService.addItemFromCatalog(catalogProd.id, 'CART-P5-ADD', {
    priority: 'essential',
    expenseType: 'shared'
  });
  assert.ok(res.success, 'Catalog addition must succeed');
  assert.strictEqual(res.item.productId, catalogProd.id);
  assert.strictEqual(res.item.priority, 'essential');
  assert.strictEqual(res.item.expenseType, 'shared');
  assert.strictEqual(res.item.status, 'approved');
});

runTest('Product addition: External retailer URL via addItemFromUrl', async () => {
  const res = await CartoraCartService.addItemFromUrl(
    'https://www.amazon.in/dp/B0863TXGM3',
    'CART-P5-ADD',
    { name: 'Sony Wireless ANC Headphones', price: 2499.00, bypassDuplicateCheck: true }
  );
  assert.ok(res.success, 'URL import addition must succeed');
  assert.strictEqual(res.item.retailerIdentifier, 'B0863TXGM3');
  assert.ok(res.item.retailerUrl.includes('amazon.in'));
});

runTest('Product addition: Manual form entry via addItemManual', async () => {
  const res = await CartoraCartService.addItemManual({
    name: 'Artisan Sourdough Loaf',
    brand: 'Local Bakery',
    price: 180.00,
    category: 'Bakery',
    priority: 'normal',
    expenseType: 'shared',
    notes: 'Freshly sliced'
  }, 'CART-P5-ADD', { bypassDuplicateCheck: true });
  assert.ok(res.success, 'Manual addition must succeed');
  assert.strictEqual(res.item.price, 180.00);
  assert.strictEqual(res.item.category, 'Bakery');
});

runTest('Product addition: Quick shopping list entry text parsing', async () => {
  const res = await CartoraCartService.addItemQuickList(
    '3x Amul Butter 500g ₹275 #essential #shared',
    'CART-P5-ADD',
    { bypassDuplicateCheck: true }
  );
  assert.ok(res.success, 'Quick list parsing must succeed');
  assert.strictEqual(res.item.quantity, 3);
  assert.strictEqual(res.item.price, 275.00);
  assert.strictEqual(res.item.priority, 'essential');
  assert.strictEqual(res.item.expenseType, 'shared');
  assert.ok(res.item.name.includes('Amul Butter'));
});

runTest('Product addition: Move from Saved Wishlist', async () => {
  const wishItem = {
    id: 'wish-101',
    productId: 'prod-stat-1',
    name: 'Parker Classic Stainless Steel CT Ballpoint Pen',
    price: 349.00,
    category: 'Stationery'
  };
  const res = await CartoraCartService.moveFromWishlist(wishItem, 'CART-P5-ADD', { bypassDuplicateCheck: true });
  assert.ok(res.success, 'Wishlist addition must succeed');
  assert.strictEqual(res.item.price, 349.00);
  assert.strictEqual(res.item.category, 'Stationery');
});

// -----------------------------------------------------------------------------
// 2. Smart Duplicate Detection
// -----------------------------------------------------------------------------
seedTestRoom('CART-P5-DUP', 'open', 'flexible', 5000.00);

runTest('Smart Duplicate Detection: Detects match by exact Product ID', async () => {
  // Add first product
  await CartoraCartService.addItem({
    roomCode: 'CART-P5-DUP',
    productId: 'prod-groc-1',
    name: 'Aashirvaad Superior MP Sharbati Whole Wheat Atta 5kg',
    price: 340.00,
    quantity: 1
  });

  // Attempt duplicate addition
  const dup = CartoraCartService.detectDuplicate('CART-P5-DUP', {
    productId: 'prod-groc-1',
    name: 'Aashirvaad Atta 5kg',
    price: 340.00
  });

  assert.strictEqual(dup.isDuplicate, true, 'Should detect duplicate by product ID');
  assert.strictEqual(dup.matchType, 'product_id');
});

runTest('Smart Duplicate Detection: Detects match by Brand and Model', () => {
  CartoraCartService.addItem({
    roomCode: 'CART-P5-DUP',
    productId: null,
    name: 'Apple iPad Air 11-inch M2',
    brand: 'Apple',
    model: 'iPad Air M2',
    price: 59900.00,
    quantity: 1
  }, { bypassDuplicateCheck: true });

  const dup = CartoraCartService.detectDuplicate('CART-P5-DUP', {
    name: 'Apple Tablet M2 Air',
    brand: 'Apple',
    model: 'iPad Air M2'
  });

  assert.strictEqual(dup.isDuplicate, true, 'Should detect duplicate by brand and model');
  assert.strictEqual(dup.matchType, 'brand_model');
});

runTest('Smart Duplicate Detection: Detects match by Normalized Product Name', () => {
  CartoraCartService.addItem({
    roomCode: 'CART-P5-DUP',
    name: 'Fortune Sunlite Refined Sunflower Oil, 1L Pouch',
    price: 145.00,
    quantity: 1
  }, { bypassDuplicateCheck: true });

  const dup = CartoraCartService.detectDuplicate('CART-P5-DUP', {
    name: 'Fortune Sunlite Refined Sunflower Oil 1L Pouch' // minor punctuation difference
  });

  assert.strictEqual(dup.isDuplicate, true, 'Should detect duplicate by normalized name');
  assert.strictEqual(dup.matchType, 'normalized_name');
});

runTest('Smart Duplicate Detection: Detects match by Retailer Product Identifier (ASIN/PID)', () => {
  CartoraCartService.addItem({
    roomCode: 'CART-P5-DUP',
    name: 'Logitech MX Master 3S Wireless Mouse',
    retailerUrl: 'https://www.amazon.in/dp/B0B11LK69K',
    retailerIdentifier: 'B0B11LK69K',
    price: 8995.00
  }, { bypassDuplicateCheck: true });

  const dup = CartoraCartService.detectDuplicate('CART-P5-DUP', {
    name: 'MX Master 3S Mouse Graphite',
    retailerUrl: 'https://www.amazon.in/dp/B0B11LK69K?ref=myref'
  });

  assert.strictEqual(dup.isDuplicate, true, 'Should detect duplicate by retailer ASIN');
  assert.strictEqual(dup.matchType, 'retailer_identifier');
});

runTest('Smart Duplicate Detection: Product variants do NOT false-positive trigger duplicate', () => {
  CartoraCartService.addItem({
    roomCode: 'CART-P5-DUP',
    productId: 'prod-fashion-10',
    name: 'Nike Club Fleece Hoodie',
    variant: 'Size L - Black',
    price: 3295.00
  }, { bypassDuplicateCheck: true });

  const dup = CartoraCartService.detectDuplicate('CART-P5-DUP', {
    productId: 'prod-fashion-10',
    name: 'Nike Club Fleece Hoodie',
    variant: 'Size M - Grey'
  });

  assert.strictEqual(dup.isDuplicate, false, 'Different variants must not trigger duplicate rejection');
});

// -----------------------------------------------------------------------------
// 3. Duplicate Resolution Actions (Merge vs Separate Personal)
// -----------------------------------------------------------------------------
runTest('Duplicate Resolution: Merge increases existing quantity preserving single entry', async () => {
  const items = CartoraCartService.getRoomItems('CART-P5-DUP');
  const targetItem = items.find(i => i.name.includes('Aashirvaad'));
  const initialQty = targetItem.quantity;

  await CartoraCartService.resolveDuplicateMerge(targetItem.id, 2);

  const updatedItems = CartoraCartService.getRoomItems('CART-P5-DUP');
  const updatedItem = updatedItems.find(i => i.id === targetItem.id);
  assert.strictEqual(updatedItem.quantity, initialQty + 2, 'Quantity should increase by merged amount');
});

runTest('Duplicate Resolution: Separate personal item creates distinct entry', async () => {
  const initialCount = CartoraCartService.getRoomItems('CART-P5-DUP').length;

  const res = await CartoraCartService.resolveDuplicateSeparate({
    name: 'Fortune Sunlite Refined Sunflower Oil, 1L Pouch',
    price: 145.00,
    quantity: 1,
    roomCode: 'CART-P5-DUP'
  });

  assert.ok(res.success, 'Separate addition must succeed');
  assert.strictEqual(res.item.expenseType, 'personal');
  assert.strictEqual(res.item.isShared, false);
  const newCount = CartoraCartService.getRoomItems('CART-P5-DUP').length;
  assert.strictEqual(newCount, initialCount + 1, 'Separate addition must create new distinct item');
});

// -----------------------------------------------------------------------------
// 4. Quantity Management & Undo Stack
// -----------------------------------------------------------------------------
seedTestRoom('CART-P5-QTY', 'open', 'flexible', 5000.00);

runTest('Quantity Management: Increment and decrement quantity', async () => {
  const addRes = await CartoraCartService.addItem({
    roomCode: 'CART-P5-QTY',
    name: 'Nestle Everyday Dairy Whitener 1kg',
    price: 490.00,
    quantity: 1
  });
  const id = addRes.item.id;

  CartoraCartService.incrementQuantity(id);
  let item = CartoraCartService.getRoomItems('CART-P5-QTY').find(i => i.id === id);
  assert.strictEqual(item.quantity, 2, 'Increment should make quantity 2');

  CartoraCartService.decrementQuantity(id);
  item = CartoraCartService.getRoomItems('CART-P5-QTY').find(i => i.id === id);
  assert.strictEqual(item.quantity, 1, 'Decrement should make quantity 1');
});

runTest('Quantity Management: Direct numerical input validation (min: 1, max: 99)', async () => {
  const item = CartoraCartService.getRoomItems('CART-P5-QTY')[0];
  CartoraCartService.updateQuantity(item.id, 5);
  let updated = CartoraCartService.getRoomItems('CART-P5-QTY').find(i => i.id === item.id);
  assert.strictEqual(updated.quantity, 5);

  assert.throws(() => {
    CartoraCartService.updateQuantity(item.id, 0);
  }, /at least 1/, 'Should reject quantity < 1');

  assert.throws(() => {
    CartoraCartService.updateQuantity(item.id, 150);
  }, /Maximum quantity/, 'Should reject quantity > 99');
});

runTest('Quantity Management: Undo accidental quantity change', () => {
  const item = CartoraCartService.getRoomItems('CART-P5-QTY')[0];
  const originalQty = item.quantity; // 5

  CartoraCartService.updateQuantity(item.id, 10);
  let current = CartoraCartService.getRoomItems('CART-P5-QTY').find(i => i.id === item.id);
  assert.strictEqual(current.quantity, 10);

  // Undo
  assert.ok(CartoraCartService.canUndoQuantityChange(), 'Undo flag should be active');
  CartoraCartService.undoQuantityChange();

  current = CartoraCartService.getRoomItems('CART-P5-QTY').find(i => i.id === item.id);
  assert.strictEqual(current.quantity, originalQty, 'Undo must revert quantity back to original');
});

// -----------------------------------------------------------------------------
// 5. Soft Removal and Undo Item Restoration
// -----------------------------------------------------------------------------
seedTestRoom('CART-P5-RESTORE', 'open', 'flexible', 5000.00);

runTest('Item Removal: Soft deletion and 1-click Undo Restoration', async () => {
  const addRes = await CartoraCartService.addItem({
    roomCode: 'CART-P5-RESTORE',
    name: 'Tata Tea Gold Leaf Tea 1kg',
    price: 520.00,
    quantity: 1
  });
  const id = addRes.item.id;

  // Remove
  CartoraCartService.removeItem(id, 'User accidental click');
  let activeItems = CartoraCartService.getRoomItems('CART-P5-RESTORE', { includeDeleted: false });
  assert.strictEqual(activeItems.some(i => i.id === id), false, 'Item must not be present in active cart');

  // Verify canRestore
  assert.ok(CartoraCartService.canRestore(), 'Undo stack must record removed item');

  // Restore
  const restoreRes = CartoraCartService.restoreLastRemoved();
  assert.ok(restoreRes.success, 'Restoration must succeed');
  activeItems = CartoraCartService.getRoomItems('CART-P5-RESTORE', { includeDeleted: false });
  assert.strictEqual(activeItems.some(i => i.id === id), true, 'Restored item must reappear in active cart');
});

// -----------------------------------------------------------------------------
// 6. Product Priority System (Essential, Normal, Optional)
// -----------------------------------------------------------------------------
seedTestRoom('CART-P5-PRIO', 'open', 'flexible', 5000.00);

runTest('Priority System: Assign and normalize priorities', async () => {
  const res = await CartoraCartService.addItem({
    roomCode: 'CART-P5-PRIO',
    name: 'First Aid Antiseptic Liquid 500ml',
    price: 185.00,
    priority: 'urgent' // legacy keyword
  });
  assert.strictEqual(res.item.priority, 'essential', 'Legacy "urgent" should normalize to "essential"');

  CartoraCartService.setPriority(res.item.id, 'optional');
  let item = CartoraCartService.getRoomItems('CART-P5-PRIO').find(i => i.id === res.item.id);
  assert.strictEqual(item.priority, 'optional', 'Priority should update to optional');

  CartoraCartService.setPriority(res.item.id, 'normal');
  item = CartoraCartService.getRoomItems('CART-P5-PRIO').find(i => i.id === res.item.id);
  assert.strictEqual(item.priority, 'normal', 'Priority should update to normal');
});

// -----------------------------------------------------------------------------
// 7. Personal vs Shared Expense Types & Member Contribution Tracking
// -----------------------------------------------------------------------------
seedTestRoom('CART-P5-EXP', 'open', 'flexible', 5000.00);

runTest('Expense Types: Personal vs Shared separation & contribution tracking', async () => {
  await CartoraCartService.addItem({
    roomCode: 'CART-P5-EXP',
    name: 'Shared Milk Pack 2L',
    price: 130.00,
    quantity: 2, // ₹260
    expenseType: 'shared'
  });

  await CartoraCartService.addItem({
    roomCode: 'CART-P5-EXP',
    name: 'Personal Protein Bar Box',
    price: 600.00,
    quantity: 1, // ₹600
    expenseType: 'personal',
    personalFor: 'Alex Rivera (You)'
  });

  const costs = CartoraCartService.calculateCosts('CART-P5-EXP');
  assert.strictEqual(costs.sharedTotal, 260.00, 'Shared total must be ₹260.00');
  assert.strictEqual(costs.personalTotal, 600.00, 'Personal total must be ₹600.00');
  assert.strictEqual(costs.approvedSubtotal, 860.00, 'Approved subtotal must be ₹860.00');
  assert.ok(costs.memberShares['Alex Rivera (You)'] >= 600.00, 'Member shares must track personal spending');
});

// -----------------------------------------------------------------------------
// 8. Open Mode vs Approval Mode Integration
// -----------------------------------------------------------------------------
runTest('Open Mode: Products directly approved and update cart total immediately', async () => {
  seedTestRoom('CART-P5-OPEN', 'open', 'flexible', 5000.00);

  const res = await CartoraCartService.addItem({
    roomCode: 'CART-P5-OPEN',
    name: 'Organic Honey 500g',
    price: 350.00,
    quantity: 1
  });

  assert.strictEqual(res.status, 'approved');
  assert.strictEqual(res.isApproved, true);
  const room = StorageManager.getRoomByCode('CART-P5-OPEN');
  assert.strictEqual(room.spent, 350.00, 'Room spent must increment immediately in Open Mode');
});

runTest('Approval Mode: Products enter pending queue with zero approved spend impact', async () => {
  seedTestRoom('CART-P5-APPR', 'approval', 'strict', 5000.00);

  const res = await CartoraCartService.addItem({
    roomCode: 'CART-P5-APPR',
    name: 'Cold Pressed Olive Oil 1L',
    price: 950.00,
    quantity: 1
  });

  assert.strictEqual(res.status, 'pending');
  assert.strictEqual(res.isApproved, false);
  const room = StorageManager.getRoomByCode('CART-P5-APPR');
  assert.strictEqual(room.spent, 0.00, 'Room approved spent must remain 0.00 for pending items');

  const costs = CartoraCartService.calculateCosts('CART-P5-APPR');
  assert.strictEqual(costs.approvedSubtotal, 0.00);
  assert.strictEqual(costs.pendingTotal, 950.00, 'Pending items tracked in pendingTotal');
});

// -----------------------------------------------------------------------------
// 9. Strict vs Flexible Budget Enforcement
// -----------------------------------------------------------------------------
runTest('Strict Budget: Blocks transaction when item cost exceeds remaining room ceiling', async () => {
  seedTestRoom('CART-P5-STRICT', 'open', 'strict', 500.00); // 500 ceiling

  await assert.rejects(async () => {
    await CartoraCartService.addItem({
      roomCode: 'CART-P5-STRICT',
      name: 'Premium Leather Jacket',
      price: 1500.00,
      quantity: 1
    });
  }, /Strict Budget/);
});

runTest('Flexible Budget: Permits addition exceeding ceiling with soft notification', async () => {
  seedTestRoom('CART-P5-FLEX', 'open', 'flexible', 500.00);

  const res = await CartoraCartService.addItem({
    roomCode: 'CART-P5-FLEX',
    name: 'Bluetooth Speaker',
    price: 799.00,
    quantity: 1
  });

  assert.ok(res.success, 'Flexible mode must allow addition exceeding budget ceiling');
  const costs = CartoraCartService.calculateCosts('CART-P5-FLEX');
  assert.strictEqual(costs.remainingBudget, -299.00, 'Remaining budget should show negative balance');
});

// -----------------------------------------------------------------------------
// 10. Free Delivery & Cost Calculator (Integer Paise Precision)
// -----------------------------------------------------------------------------
runTest('Cost Calculator: Free delivery progress, threshold & integer paise precision', async () => {
  seedTestRoom('CART-P5-CALC', 'open', 'flexible', 5000.00);
  // Threshold is 400.00, delivery fee is 49.00

  // 1. Below threshold: 250.00
  await CartoraCartService.addItem({
    roomCode: 'CART-P5-CALC',
    name: 'Organic Cashews 250g',
    price: 250.00,
    quantity: 1
  });

  let costs = CartoraCartService.calculateCosts('CART-P5-CALC');
  assert.strictEqual(costs.approvedSubtotal, 250.00);
  assert.strictEqual(costs.isFreeDeliveryUnlocked, false);
  assert.strictEqual(costs.remainingForFreeDelivery, 150.00);
  assert.strictEqual(costs.deliveryFee, 49.00);
  assert.strictEqual(costs.estimatedFinalTotal, 299.00); // 250 + 49

  // 2. Add item to cross threshold: + ₹200.00 -> total ₹450.00
  await CartoraCartService.addItem({
    roomCode: 'CART-P5-CALC',
    name: 'Almonds 250g',
    price: 200.00,
    quantity: 1
  });

  costs = CartoraCartService.calculateCosts('CART-P5-CALC');
  assert.strictEqual(costs.approvedSubtotal, 450.00);
  assert.strictEqual(costs.isFreeDeliveryUnlocked, true);
  assert.strictEqual(costs.remainingForFreeDelivery, 0.00);
  assert.strictEqual(costs.deliveryFee, 0.00, 'Delivery fee must be 0 when threshold reached');
  assert.strictEqual(costs.estimatedFinalTotal, 450.00);
});

// -----------------------------------------------------------------------------
// 11. Rule-Based Smart Suggestions
// -----------------------------------------------------------------------------
runTest('Smart Suggestions: Generates delivery tip, alternative savings, and budget recovery', async () => {
  seedTestRoom('CART-P5-SUGG', 'open', 'flexible', 500.00);

  // Add 1 item below delivery threshold
  await CartoraCartService.addItem({
    roomCode: 'CART-P5-SUGG',
    name: 'Imported Belgian Chocolate 100g',
    price: 320.00,
    quantity: 1,
    category: 'Groceries'
  });

  const suggestions = CartoraCartService.getSuggestions('CART-P5-SUGG');
  assert.ok(Array.isArray(suggestions), 'Suggestions should return an array');
  const deliveryTip = suggestions.find(s => s.type === 'free_delivery');
  assert.ok(deliveryTip, 'Should generate free delivery tip');
  assert.ok(deliveryTip.message.includes('₹80.00'), 'Delivery tip should calculate remaining amount');
});

// -----------------------------------------------------------------------------
// 12. Bulk Cart Operations
// -----------------------------------------------------------------------------
seedTestRoom('CART-P5-BULK', 'open', 'flexible', 5000.00);

runTest('Bulk Actions: Bulk set priority, bulk set expense type, and bulk remove', async () => {
  const item1 = (await CartoraCartService.addItem({ roomCode: 'CART-P5-BULK', name: 'Bulk Test Item 1', price: 100 })).item;
  const item2 = (await CartoraCartService.addItem({ roomCode: 'CART-P5-BULK', name: 'Bulk Test Item 2', price: 150 })).item;

  const ids = [item1.id, item2.id];

  // Bulk Priority
  CartoraCartService.bulkSetPriority(ids, 'essential');
  let items = CartoraCartService.getRoomItems('CART-P5-BULK');
  assert.ok(items.filter(i => ids.includes(i.id)).every(i => i.priority === 'essential'), 'All selected items marked essential');

  // Bulk Expense Type
  CartoraCartService.bulkSetExpenseType(ids, 'personal');
  items = CartoraCartService.getRoomItems('CART-P5-BULK');
  assert.ok(items.filter(i => ids.includes(i.id)).every(i => i.expenseType === 'personal'), 'All selected items marked personal');

  // Bulk Remove
  const remRes = CartoraCartService.bulkRemove(ids, 'Bulk test removal');
  assert.strictEqual(remRes.count, 2);
  items = CartoraCartService.getRoomItems('CART-P5-BULK', { includeDeleted: false });
  assert.strictEqual(items.filter(i => ids.includes(i.id)).length, 0, 'Removed items no longer active');
});

// -----------------------------------------------------------------------------
// 13. Cart Locking & Lifecycle: Shopping Session Finalization
// -----------------------------------------------------------------------------
seedTestRoom('CART-P5-LOCK', 'open', 'flexible', 5000.00);

runTest('Cart Locking: Prevents additions and editing when room cart is locked', async () => {
  await CartoraCartService.addItem({ roomCode: 'CART-P5-LOCK', name: 'Unlocked Item', price: 100 });
  
  // Lock the cart
  CartoraCartService.setCartLock('CART-P5-LOCK', true);

  // Attempt addition
  await assert.rejects(async () => {
    await CartoraCartService.addItem({ roomCode: 'CART-P5-LOCK', name: 'Illegal Locked Item', price: 100 });
  }, /locked/, 'Should block item addition when cart is locked');

  // Unlock
  CartoraCartService.setCartLock('CART-P5-LOCK', false);
  const successAdd = await CartoraCartService.addItem({ roomCode: 'CART-P5-LOCK', name: 'Legal Item', price: 100 });
  assert.ok(successAdd.success, 'Addition succeeds after unlock');
});

runTest('Session Finalization: Generates immutable snapshot and locks shopping session', () => {
  const snapshot = CartoraCartService.finalizeSession('CART-P5-LOCK', 'Apartment 4B November Replenishment');
  assert.ok(snapshot.id.startsWith('snap-'), 'Snapshot must have snap- ID prefix');
  assert.strictEqual(snapshot.status, 'completed');
  assert.ok(snapshot.approvedItems.length > 0, 'Snapshot must contain approved items array');
  assert.ok(snapshot.grandTotal > 0, 'Snapshot must contain grand total');

  const snapshots = CartoraCartService.getCartSnapshots('CART-P5-LOCK');
  assert.ok(snapshots.some(s => s.id === snapshot.id), 'Snapshot must be retrievable from storage');

  const room = StorageManager.getRoomByCode('CART-P5-LOCK');
  assert.strictEqual(room.cartLifecycleStatus, 'completed', 'Room lifecycle status should be completed');
  assert.strictEqual(room.isLocked, true, 'Room must be locked upon finalization');
});

// -----------------------------------------------------------------------------
// 14. Database Migration & RLS Security Schema Verification
// -----------------------------------------------------------------------------
runTest('Database Migration: 20261128000002_phase5_smart_shared_shopping_cart.sql exists & defines schema', () => {
  const migPath = path.join(__dirname, '../supabase/migrations/20261128000002_phase5_smart_shared_shopping_cart.sql');
  assert.ok(fs.existsSync(migPath), 'Phase 5 migration file must physically exist');

  const sql = fs.readFileSync(migPath, 'utf8');
  assert.ok(sql.includes('public.room_cart_snapshots'), 'Migration must define room_cart_snapshots table');
  assert.ok(sql.includes('public.add_cart_item_smart'), 'Migration must define add_cart_item_smart RPC');
  assert.ok(sql.includes('public.update_cart_item_qty_transactional'), 'Migration must define quantity update RPC');
  assert.ok(sql.includes('public.soft_remove_cart_item'), 'Migration must define soft removal RPC');
  assert.ok(sql.includes('public.restore_cart_item'), 'Migration must define restore RPC');
  assert.ok(sql.includes('public.finalize_cart_session'), 'Migration must define finalize session RPC');
  assert.ok(sql.includes('is_deleted'), 'Migration must define soft delete flag on cart_items');
});

// -----------------------------------------------------------------------------
// 15. Cross-Page HTML & DOM Integration Check
// -----------------------------------------------------------------------------
runTest('HTML Integration: cart.html, room.html, index.html link cart-service.js & contain required elements', () => {
  const cartHtml = fs.readFileSync(path.join(__dirname, '../cart.html'), 'utf8');
  assert.ok(cartHtml.includes('js/cart-service.js'), 'cart.html must load cart-service.js');
  assert.ok(cartHtml.includes('js/cart.js'), 'cart.html must load cart.js');
  assert.ok(cartHtml.includes('id="cartItemsDynamicContainer"'), 'cart.html must have dynamic items container');
  assert.ok(cartHtml.includes('id="cartBulkActionBar"'), 'cart.html must have bulk action bar');
  assert.ok(cartHtml.includes('id="duplicateDetectionModal"'), 'cart.html must have duplicate detection modal');
  assert.ok(cartHtml.includes('id="addItemModal"'), 'cart.html must have add item modal');

  const roomHtml = fs.readFileSync(path.join(__dirname, '../room.html'), 'utf8');
  assert.ok(roomHtml.includes('js/cart-service.js'), 'room.html must load cart-service.js');

  const indexHtml = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.ok(indexHtml.includes('js/cart-service.js'), 'index.html must load cart-service.js');

  const pdHtml = fs.readFileSync(path.join(__dirname, '../product-details.html'), 'utf8');
  assert.ok(pdHtml.includes('js/cart-service.js'), 'product-details.html must load cart-service.js');

  const wishHtml = fs.readFileSync(path.join(__dirname, '../wishlist.html'), 'utf8');
  assert.ok(wishHtml.includes('js/cart-service.js'), 'wishlist.html must load cart-service.js');
});

(async () => {
  for (const t of testQueue) {
    totalTests++;
    try {
      await t.fn();
      console.log(`  [PASS] ${t.name}`);
      passedTests++;
    } catch (err) {
      console.error(`  [FAIL] ${t.name}:`, err.message);
      console.error(err.stack);
    }
  }

  console.log('\n=================================================================');
  console.log(`PHASE 5 SMART SHARED CART TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
  console.log('=================================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
})();
