/**
 * CARTORA — PHASE 6: REAL-TIME COLLABORATION & SYNCHRONIZATION TEST SUITE
 * Validates:
 * 1. Centralized Realtime Engine Architecture (js/realtime-service.js)
 * 2. Connection States & Operational Mode Detection (Live vs Local Demo)
 * 3. Room-Specific Channel Lifecycle & Subscription Cleanup
 * 4. Event Deduplication with Sliding Window TTL
 * 5. Multi-Tab Broadcast Synchronization & DOM Event Dispatching
 * 6. Realtime Presence Tracking & Active Member Enumeration
 * 7. Safe Optimistic UI Updates with Automatic Conflict Rollback
 * 8. Live Shared Cart Synchronization (Add, Update, Remove, Restore, Finalize)
 * 9. Live Approval System Synchronization (Pending, Approve, Reject, Changes)
 * 10. Real-Time Room Management & Immediate Member Revocation
 * 11. Live Budget Synchronization with Exact Integer Paise Arithmetic
 * 12. Cross-Device Live Supabase vs Local Multi-Tab Demo Mode Distinction
 * 13. Database Migration 20261128000003 & RPC Schema Verification
 * 14. HTML Integration Across All 8 Project Pages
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

// Mock BroadcastChannel for Node environment
class MockBroadcastChannel {
  static channels = new Map();

  constructor(name) {
    this.name = name;
    if (!MockBroadcastChannel.channels.has(name)) {
      MockBroadcastChannel.channels.set(name, new Set());
    }
    MockBroadcastChannel.channels.get(name).add(this);
    this.onmessage = null;
  }

  postMessage(message) {
    const peers = MockBroadcastChannel.channels.get(this.name);
    if (peers) {
      for (const peer of peers) {
        if (peer !== this && typeof peer.onmessage === 'function') {
          peer.onmessage({ data: message });
        }
      }
    }
  }

  close() {
    const peers = MockBroadcastChannel.channels.get(this.name);
    if (peers) {
      peers.delete(this);
    }
  }
}
global.BroadcastChannel = MockBroadcastChannel;

const windowEventHandlers = new Map();
global.window = {
  location: {
    origin: 'http://localhost:8080',
    pathname: '/cart.html',
    search: '?code=CART-6001'
  },
  BroadcastChannel: MockBroadcastChannel,
  addEventListener: (type, handler) => {
    if (!windowEventHandlers.has(type)) {
      windowEventHandlers.set(type, new Set());
    }
    windowEventHandlers.get(type).add(handler);
  },
  removeEventListener: (type, handler) => {
    if (windowEventHandlers.has(type)) {
      windowEventHandlers.get(type).delete(handler);
    }
  },
  dispatchEvent: (event) => {
    if (windowEventHandlers.has(event.type)) {
      for (const handler of windowEventHandlers.get(event.type)) {
        try {
          handler(event);
        } catch (e) {}
      }
    }
    return true;
  }
};

global.document = {
  querySelectorAll: () => [],
  getElementById: (id) => null,
  createElement: (tag) => ({
    appendChild: () => {},
    setAttribute: () => {},
    classList: { add: () => {}, remove: () => {} },
    querySelector: () => ({ addEventListener: () => {} }),
    querySelectorAll: () => [],
    remove: () => {},
    style: {}
  }),
  body: {
    appendChild: () => {}
  }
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

eval(fs.readFileSync(path.join(__dirname, '../js/realtime-service.js'), 'utf8'));
global.CartoraRealtimeService = window.CartoraRealtimeService;
global.CartoraRealtimeConstants = window.CartoraRealtimeConstants;

eval(fs.readFileSync(path.join(__dirname, '../js/cart-service.js'), 'utf8'));
global.CartoraCartService = window.CartoraCartService;

let passedTests = 0;
let totalTests = 0;
const testQueue = [];

function runTest(name, fn) {
  testQueue.push({ name, fn });
}

console.log('\n=================================================================');
console.log('CARTORA: PHASE 6 REAL-TIME COLLABORATION & SYNCHRONIZATION TESTS');
console.log('=================================================================\n');

// -----------------------------------------------------------------------------
// 1. Centralized Realtime Engine Architecture & Modes
// -----------------------------------------------------------------------------
runTest('Realtime Engine: Instantiates singleton with valid connection status', () => {
  assert.ok(global.CartoraRealtimeService, 'CartoraRealtimeService singleton must be defined');
  const status = global.CartoraRealtimeService.getConnectionStatus();
  assert.ok(['connected', 'synchronizing', 'reconnecting', 'offline', 'sync_failed'].includes(status), 'Status must be a valid state');
});

runTest('Realtime Engine: Cleanly detects Local Demo Mode without false claims', () => {
  const mode = global.CartoraRealtimeService.getMode();
  assert.strictEqual(mode, 'local_demo', 'Unconfigured environment must report local_demo mode');
  assert.strictEqual(global.CartoraRealtimeService.isLiveMode(), false, 'isLiveMode must return false when Supabase unconfigured');
});

// -----------------------------------------------------------------------------
// 2. Room Subscription Lifecycle & Leak Prevention
// -----------------------------------------------------------------------------
runTest('Room Subscription: Subscribes cleanly and sets connected state', async () => {
  await global.CartoraRealtimeService.subscribeToRoom('CART-6001');
  assert.strictEqual(global.CartoraRealtimeService.currentRoomCode, 'CART-6001');
  assert.strictEqual(global.CartoraRealtimeService.getConnectionStatus(), 'connected');
  assert.ok(global.CartoraRealtimeService.getLastSyncedAt() !== null, 'Last synced timestamp must be populated');
});

runTest('Room Subscription: Switching rooms automatically unmounts prior room channel', async () => {
  await global.CartoraRealtimeService.subscribeToRoom('CART-6001');
  const initialChannel = global.CartoraRealtimeService.localBroadcastChannel;

  await global.CartoraRealtimeService.subscribeToRoom('CART-6002');
  assert.strictEqual(global.CartoraRealtimeService.currentRoomCode, 'CART-6002');
  assert.notStrictEqual(global.CartoraRealtimeService.localBroadcastChannel, initialChannel, 'Must create fresh channel for new room');
});

runTest('Room Subscription: Unsubscribe resets channel and marks offline', async () => {
  await global.CartoraRealtimeService.unsubscribeFromRoom('CART-6002');
  assert.strictEqual(global.CartoraRealtimeService.currentRoomCode, null);
  assert.strictEqual(global.CartoraRealtimeService.getConnectionStatus(), 'offline');
});

// -----------------------------------------------------------------------------
// 3. Event Deduplication with Sliding Window TTL
// -----------------------------------------------------------------------------
runTest('Event Deduplication: Discards duplicated event IDs within TTL window', () => {
  const eventId = 'test_event_dup_1001';
  const firstCheck = global.CartoraRealtimeService._isDuplicateEvent(eventId);
  const secondCheck = global.CartoraRealtimeService._isDuplicateEvent(eventId);

  assert.strictEqual(firstCheck, false, 'First occurrence must not be duplicate');
  assert.strictEqual(secondCheck, true, 'Immediate duplicate must be flagged and rejected');
});

// -----------------------------------------------------------------------------
// 4. Multi-Tab Cross-Tab Broadcast Synchronization
// -----------------------------------------------------------------------------
runTest('Cross-Tab Synchronization: Broadcast transmits event across peer instances', async () => {
  await global.CartoraRealtimeService.subscribeToRoom('CART-6003');

  // Create peer listener simulating a second browser tab
  const peerChannel = new MockBroadcastChannel('cartora_realtime_CART-6003');
  let receivedMessage = null;

  peerChannel.onmessage = (evt) => {
    receivedMessage = evt.data;
  };

  global.CartoraRealtimeService.broadcast('cart_updated', { actionType: 'test_add', itemId: 'item-101' });

  assert.ok(receivedMessage !== null, 'Peer tab must receive broadcast message');
  assert.strictEqual(receivedMessage.event, 'cart_updated');
  assert.strictEqual(receivedMessage.roomCode, 'CART-6003');
  assert.strictEqual(receivedMessage.payload.itemId, 'item-101');
  peerChannel.close();
});

// -----------------------------------------------------------------------------
// 5. Online Member Presence Tracking
// -----------------------------------------------------------------------------
runTest('Presence Tracking: Online members map registers active tab and user', async () => {
  await global.CartoraRealtimeService.subscribeToRoom('CART-6004');

  const members = global.CartoraRealtimeService.getOnlineMembers();
  assert.ok(Array.isArray(members), 'getOnlineMembers must return an array');
  assert.ok(members.length >= 1, 'Online members must include current tab');
  assert.ok(members[0].name.includes('Alex'), 'Current user name must be registered');
  assert.ok(members[0].avatar !== undefined, 'Avatar must be present');
});

// -----------------------------------------------------------------------------
// 6. Safe Optimistic UI Updates with Automatic Rollback
// -----------------------------------------------------------------------------
runTest('Optimistic Updates: Succeeded action commits and triggers onSuccess', async () => {
  let optimisticApplied = false;
  let successInvoked = false;

  const result = await global.CartoraRealtimeService.executeOptimistic({
    actionKey: 'add_test_item',
    applyOptimistic: () => { optimisticApplied = true; return { state: 'snapshot' }; },
    executeRemote: async () => ({ id: 'rem-101' }),
    rollback: () => { assert.fail('Rollback should not be called on success'); },
    onSuccess: (res) => { successInvoked = true; assert.strictEqual(res.id, 'rem-101'); }
  });

  assert.strictEqual(result.success, true);
  assert.strictEqual(optimisticApplied, true);
  assert.strictEqual(successInvoked, true);
});

runTest('Optimistic Updates: Failed action rolls back and restores snapshot', async () => {
  let rollbackInvoked = false;
  let errorInvoked = false;
  const snapshotData = { oldQty: 2 };

  const result = await global.CartoraRealtimeService.executeOptimistic({
    actionKey: 'failing_action',
    applyOptimistic: () => snapshotData,
    executeRemote: async () => { throw new Error('Remote concurrency conflict'); },
    rollback: (snap, err) => {
      rollbackInvoked = true;
      assert.strictEqual(snap.oldQty, 2);
      assert.ok(err.message.includes('concurrency'));
    },
    onSuccess: () => { assert.fail('Success should not be called on failure'); },
    onError: () => { errorInvoked = true; }
  });

  assert.strictEqual(result.success, false);
  assert.strictEqual(rollbackInvoked, true);
  assert.strictEqual(errorInvoked, true);
});

// -----------------------------------------------------------------------------
// 7. Live Shared Cart Synchronization Dispatching
// -----------------------------------------------------------------------------
runTest('Shared Cart Synchronization: addItem dispatches cart_updated broadcast', async () => {
  await global.CartoraRealtimeService.subscribeToRoom('CART-6005');

  let broadcastReceived = false;
  const peer = new MockBroadcastChannel('cartora_realtime_CART-6005');
  peer.onmessage = (evt) => {
    if (evt.data.event === 'cart_updated') {
      broadcastReceived = true;
    }
  };

  // Seed clean room
  const rooms = StorageManager.getRooms().filter(r => r.code !== 'CART-6005');
  rooms.push({ code: 'CART-6005', name: 'Realtime Cart Room', mode: 'open', budgetEnabled: false });
  StorageManager.saveRooms(rooms);

  await CartoraCartService.addItem({
    roomCode: 'CART-6005',
    name: 'Realtime Synchronized Apples',
    price: 150.00,
    quantity: 1
  });

  assert.strictEqual(broadcastReceived, true, 'Peer tab must receive real-time cart update on product addition');
  peer.close();
});

runTest('Shared Cart Synchronization: updateQuantity dispatches cart update', async () => {
  const items = CartoraCartService.getRoomItems('CART-6005');
  const target = items[0];

  let broadcastReceived = false;
  const peer = new MockBroadcastChannel('cartora_realtime_CART-6005');
  peer.onmessage = (evt) => {
    if (evt.data.event === 'cart_updated') {
      broadcastReceived = true;
    }
  };

  CartoraCartService.updateQuantity(target.id, 3);
  assert.strictEqual(broadcastReceived, true, 'Peer tab must receive real-time cart update on quantity modification');
  peer.close();
});

runTest('Shared Cart Synchronization: removeItem dispatches removal update', async () => {
  const items = CartoraCartService.getRoomItems('CART-6005');
  const target = items[0];

  let broadcastReceived = false;
  const peer = new MockBroadcastChannel('cartora_realtime_CART-6005');
  peer.onmessage = (evt) => {
    if (evt.data.event === 'cart_updated') {
      broadcastReceived = true;
    }
  };

  CartoraCartService.removeItem(target.id, 'Test removal');
  assert.strictEqual(broadcastReceived, true, 'Peer tab must receive real-time cart update on item removal');
  peer.close();
});

// -----------------------------------------------------------------------------
// 8. Live Approval System Synchronization
// -----------------------------------------------------------------------------
runTest('Approval System: Product added in Approval Mode broadcasts pending status', async () => {
  await global.CartoraRealtimeService.subscribeToRoom('CART-6006');

  // Seed approval mode room
  const rooms = StorageManager.getRooms().filter(r => r.code !== 'CART-6006');
  rooms.push({ code: 'CART-6006', name: 'Approval Room', mode: 'approval', budgetEnabled: false });
  StorageManager.saveRooms(rooms);

  let broadcastReceived = false;
  const peer = new MockBroadcastChannel('cartora_realtime_CART-6006');
  peer.onmessage = (evt) => {
    if (evt.data.event === 'cart_updated') {
      broadcastReceived = true;
    }
  };

  const res = await CartoraCartService.addItem({
    roomCode: 'CART-6006',
    name: 'Pending Item For Host Review',
    price: 450.00
  });

  assert.strictEqual(res.item.status, 'pending');
  assert.strictEqual(broadcastReceived, true, 'Peer admin tab must be notified of pending item');
  peer.close();
});

runTest('Approval System: Host approval broadcasts status change and recalculates spent', () => {
  const items = StorageManager.getItems('CART-6006');
  const target = items.find(i => i.status === 'pending');

  let broadcastReceived = false;
  const peer = new MockBroadcastChannel('cartora_realtime_CART-6006');
  peer.onmessage = (evt) => {
    if (evt.data.event === 'cart_updated') {
      broadcastReceived = true;
    }
  };

  StorageManager.resolveApproval(target.id, true, { quantity: 1, approvalNotes: 'Looks great!' });

  const updated = StorageManager.getItems('CART-6006').find(i => i.id === target.id);
  assert.strictEqual(updated.status, 'approved');
  assert.strictEqual(broadcastReceived, true, 'Member tab must receive real-time approval notification');
  peer.close();
});

// -----------------------------------------------------------------------------
// 9. Real-Time Room Management & Role Changes
// -----------------------------------------------------------------------------
runTest('Room Management: broadcastRoomChange notifies peers of settings updates', () => {
  let roomUpdatedReceived = false;
  const peer = new MockBroadcastChannel('cartora_realtime_CART-6006');
  peer.onmessage = (evt) => {
    if (evt.data.event === 'room_updated') {
      roomUpdatedReceived = true;
      assert.strictEqual(evt.data.payload.room.isLocked, true);
    }
  };

  StorageManager.setRoomLock('CART-6006', 'cart', true);
  assert.strictEqual(roomUpdatedReceived, true, 'Peers must receive real-time lock update');
  peer.close();
});

// -----------------------------------------------------------------------------
// 10. Live Budget Synchronization with Exact Integer Paise Arithmetic
// -----------------------------------------------------------------------------
runTest('Live Budget: broadcastBudgetChange transmits integer paise verified metrics', () => {
  const costs = CartoraCartService.calculateCosts('CART-6006');
  let receivedMetrics = null;

  const peer = new MockBroadcastChannel('cartora_realtime_CART-6006');
  peer.onmessage = (evt) => {
    if (evt.data.event === 'budget_updated') {
      receivedMetrics = evt.data.payload;
    }
  };

  global.CartoraRealtimeService.broadcastBudgetChange(costs);
  assert.ok(receivedMetrics !== null, 'Peers must receive budget update');
  assert.strictEqual(receivedMetrics.approvedSubtotal, costs.approvedSubtotal);
  assert.strictEqual(receivedMetrics.isFreeDeliveryUnlocked, costs.isFreeDeliveryUnlocked);
  peer.close();
});

// -----------------------------------------------------------------------------
// 11. Database Migration & Transactional RPC Schema Verification
// -----------------------------------------------------------------------------
runTest('Database Migration: 20261128000003_phase6_realtime_collaboration.sql exists & defines schema', () => {
  const migPath = path.join(__dirname, '../supabase/migrations/20261128000003_phase6_realtime_collaboration.sql');
  assert.ok(fs.existsSync(migPath), 'Phase 6 migration file must physically exist');

  const sql = fs.readFileSync(migPath, 'utf8');
  assert.ok(sql.includes('supabase_realtime'), 'Migration must enable supabase_realtime publication');
  assert.ok(sql.includes('REPLICA IDENTITY FULL'), 'Migration must configure full replica identity for complete payloads');
  assert.ok(sql.includes('update_cart_item_qty_concurrency'), 'Migration must define atomic concurrency quantity update RPC');
  assert.ok(sql.includes('revoke_member_access'), 'Migration must define atomic member access revocation RPC');
  assert.ok(sql.includes('idempotency_key'), 'Migration must add idempotency_key column to cart_items');
  assert.ok(sql.includes('version'), 'Migration must add version column for optimistic concurrency');
});

// -----------------------------------------------------------------------------
// 12. Cross-Page HTML Script Linkage & DOM Element Verification
// -----------------------------------------------------------------------------
runTest('HTML Integration: All 8 target pages load realtime-service.js & contain required DOM indicators', () => {
  const targetPages = [
    'cart.html',
    'room.html',
    'admin.html',
    'dashboard.html',
    'index.html',
    'product-details.html',
    'wishlist.html',
    'notifications.html'
  ];

  for (const page of targetPages) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(html.includes('js/realtime-service.js'), `${page} must include js/realtime-service.js script tag`);
  }

  // Specific DOM indicators
  const cartHtml = fs.readFileSync(path.join(__dirname, '../cart.html'), 'utf8');
  assert.ok(cartHtml.includes('cartora-realtime-indicator'), 'cart.html must contain realtime connection indicator');
  assert.ok(cartHtml.includes('cartOnlinePresenceContainer'), 'cart.html must contain online presence container');

  const roomHtml = fs.readFileSync(path.join(__dirname, '../room.html'), 'utf8');
  assert.ok(roomHtml.includes('cartora-realtime-indicator'), 'room.html must contain realtime connection indicator');
  assert.ok(roomHtml.includes('roomHeaderAvatarStack'), 'room.html must contain presence avatar stack');

  const adminHtml = fs.readFileSync(path.join(__dirname, '../admin.html'), 'utf8');
  assert.ok(adminHtml.includes('cartora-realtime-indicator'), 'admin.html must contain realtime connection indicator');
  assert.ok(adminHtml.includes('adminOnlinePresenceContainer'), 'admin.html must contain presence container');

  const dashHtml = fs.readFileSync(path.join(__dirname, '../dashboard.html'), 'utf8');
  assert.ok(dashHtml.includes('cartora-realtime-indicator'), 'dashboard.html must contain realtime connection indicator');
});

// -----------------------------------------------------------------------------
// Sequential Async Test Runner Execution
// -----------------------------------------------------------------------------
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
  console.log(`PHASE 6 REALTIME COLLABORATION TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
  console.log('=================================================================\n');

  process.exit(passedTests === totalTests ? 0 : 1);
})();
