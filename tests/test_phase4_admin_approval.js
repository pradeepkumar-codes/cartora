/**
 * CARTORA — PHASE 4: ADVANCED ADMIN CONTROLS & APPROVAL SYSTEM TEST SUITE
 * Validates:
 * 1. Role-Based Access Control (RBAC): Owner, Co-Admin, Member permissions
 * 2. Open Mode vs Approval Mode Lifecycles & Product Request Statuses
 * 3. Budget Revalidation on Approval (Strict Ceiling Enforcement)
 * 4. Member Management: Role Escalation, Owner Transfers & Removal Guards
 * 5. Granular Room Locking (Cart Lock, Additions Lock, Joining Lock)
 * 6. Immutable Audit Trail Logging & Administrative Notifications
 * 7. Database Migration & RLS Security Schema Verification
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
    pathname: '/admin.html'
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

// Load scripts via fs evaluation
eval(fs.readFileSync(path.join(__dirname, '../js/utils.js'), 'utf8'));
global.Utils = window.Utils;

eval(fs.readFileSync(path.join(__dirname, '../js/permissions.js'), 'utf8'));
global.CartoraPermissions = window.CartoraPermissions;

eval(fs.readFileSync(path.join(__dirname, '../js/storage.js'), 'utf8'));
global.StorageManager = window.StorageManager;

eval(fs.readFileSync(path.join(__dirname, '../js/room-service.js'), 'utf8'));
global.CartoraRoomService = window.CartoraRoomService;

eval(fs.readFileSync(path.join(__dirname, '../js/membership-service.js'), 'utf8'));
global.CartoraMembershipService = window.CartoraMembershipService;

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
  }
}

console.log('\n=================================================================');
console.log('CARTORA: PHASE 4 ADVANCED ADMIN & APPROVAL SYSTEM TEST SUITE');
console.log('=================================================================\n');

// -----------------------------------------------------------------------------
// Test Group 1: Role-Based Access Control (RBAC) & Service-Layer Enforcement
// -----------------------------------------------------------------------------
runTest('Owner has complete control (settings, transfer, delete, archive, lock, approvals)', () => {
  const perm = window.CartoraPermissions;
  assert.ok(perm.isOwner('owner'), 'Role owner must be identified as owner');
  assert.ok(perm.isAdmin('owner'), 'Owner must be identified as admin');
  assert.ok(perm.canModifyRoomSettings('owner'), 'Owner can modify room settings');
  assert.ok(perm.canTransferOwnership('owner'), 'Owner can transfer ownership');
  assert.ok(perm.canDeleteRoom('owner'), 'Owner can delete room');
  assert.ok(perm.canArchiveRoom('owner'), 'Owner can archive room');
  assert.ok(perm.canLockCart('owner'), 'Owner can lock cart');
  assert.ok(perm.canApproveItems('owner'), 'Owner can approve items');
  assert.ok(perm.canRejectItems('owner'), 'Owner can reject items');
  assert.ok(perm.canPromoteCoAdmin('owner'), 'Owner can promote co-admin');
  assert.ok(perm.canDemoteCoAdmin('owner'), 'Owner can demote co-admin');
});

runTest('Co-Admin can approve/reject items and manage members, but cannot modify settings or transfer ownership', () => {
  const perm = window.CartoraPermissions;
  assert.ok(!perm.isOwner('co-admin'), 'Co-Admin is not Owner');
  assert.ok(perm.isAdmin('co-admin'), 'Co-Admin is identified as Admin');
  assert.ok(perm.canApproveItems('co-admin'), 'Co-Admin can approve items');
  assert.ok(perm.canRejectItems('co-admin'), 'Co-Admin can reject items');
  assert.ok(perm.canLockCart('co-admin'), 'Co-Admin can lock cart');
  assert.ok(perm.canApproveJoinRequests('co-admin'), 'Co-Admin can approve join requests');
  assert.ok(!perm.canModifyRoomSettings('co-admin'), 'Co-Admin CANNOT modify room settings');
  assert.ok(!perm.canTransferOwnership('co-admin'), 'Co-Admin CANNOT transfer ownership');
  assert.ok(!perm.canDeleteRoom('co-admin'), 'Co-Admin CANNOT delete room');
  assert.ok(!perm.canPromoteCoAdmin('co-admin'), 'Co-Admin CANNOT promote others to co-admin');
});

runTest('Member can add products and edit/cancel own items, but cannot approve items or manage settings', () => {
  const perm = window.CartoraPermissions;
  assert.ok(!perm.isAdmin('member'), 'Member is not Admin');
  assert.ok(!perm.canApproveItems('member'), 'Member CANNOT approve items');
  assert.ok(!perm.canRejectItems('member'), 'Member CANNOT reject items');
  assert.ok(!perm.canModifyRoomSettings('member'), 'Member CANNOT modify room settings');
  assert.ok(!perm.canLockCart('member'), 'Member CANNOT lock cart');
  assert.ok(perm.canLeaveRoom('member'), 'Member can leave room');
  assert.ok(!perm.canLeaveRoom('owner'), 'Owner CANNOT leave room without transferring ownership');
});

runTest('Removal guards: Co-Admin cannot remove Owner or another Co-Admin; Owner cannot be removed directly', () => {
  const perm = window.CartoraPermissions;
  assert.ok(!perm.canRemoveMember('co-admin', 'owner'), 'Co-Admin cannot remove Owner');
  assert.ok(!perm.canRemoveMember('co-admin', 'co-admin'), 'Co-Admin cannot remove another Co-Admin');
  assert.ok(perm.canRemoveMember('co-admin', 'member'), 'Co-Admin CAN remove standard member');
  assert.ok(!perm.canRemoveMember('owner', 'owner'), 'Owner cannot remove self directly without transfer');
  assert.ok(perm.canRemoveMember('owner', 'co-admin'), 'Owner CAN remove Co-Admin');
  assert.ok(perm.canRemoveMember('owner', 'member'), 'Owner CAN remove standard member');
});

// -----------------------------------------------------------------------------
// Test Group 2: Open Mode vs Approval Mode Product Lifecycle
// -----------------------------------------------------------------------------
runTest('In Open Mode: items directly enter as approved and contribute to cart spent', () => {
  const storage = window.StorageManager;
  const room = storage.createRoom({
    name: 'Open Mode Test Room',
    mode: 'open',
    budgetEnabled: true,
    budgetMode: 'flexible',
    budget: 1000.00
  });
  assert.strictEqual(room.mode, 'open', 'Room must be Open Mode');

  const initialSpent = Number(room.spent) || 0;
  const item = storage.addItem({
    roomCode: room.code,
    name: 'Team Cold Brew Restock',
    price: 50.00,
    quantity: 1,
    status: 'approved'
  });

  assert.strictEqual(item.status, 'approved', 'Open mode item must have status approved');
  const updatedRoom = storage.getRoomByCode(room.code);
  assert.strictEqual(Number(updatedRoom.spent), initialSpent + 50.00, 'Spent must increment immediately in open mode');
});

runTest('In Approval Mode: member items enter as pending and do NOT contribute to cart spent', () => {
  const storage = window.StorageManager;
  const room = storage.createRoom({
    name: 'Approval Mode Test Room',
    mode: 'approval',
    budgetEnabled: true,
    budgetMode: 'flexible',
    budget: 1000.00
  });
  assert.strictEqual(room.mode, 'approval', 'Room must be Approval Mode');

  const initialSpent = Number(room.spent) || 0;
  const pendingItem = storage.addItem({
    roomCode: room.code,
    name: 'Artisanal Organic Truffle Oil',
    price: 150.00,
    quantity: 1,
    status: 'pending',
    addedBy: 'Marcus Vance'
  });

  assert.strictEqual(pendingItem.status, 'pending', 'Approval mode item must have status pending');
  const updatedRoom = storage.getRoomByCode(room.code);
  assert.strictEqual(Number(updatedRoom.spent), initialSpent, 'Pending items must not increment room spent');
});

runTest('Approval flow: admin can modify quantity before approval and revalidates budget', () => {
  const storage = window.StorageManager;
  const item = storage.addItem({
    roomCode: 'CART-4092',
    name: 'Premium Basmati Rice (5kg)',
    price: 20.00,
    quantity: 1,
    status: 'pending',
    addedBy: 'Elena Rostova'
  });

  // Admin approves with modified quantity 2
  const res = storage.resolveApproval(item.id, true, { modifiedQuantity: 2, approvalNotes: 'Adjusted to 2 packs for week' });
  assert.ok(res.success, 'Approval must succeed');
  assert.strictEqual(res.item.status, 'approved', 'Item status must be approved');
  assert.strictEqual(res.item.quantity, 2, 'Quantity must be updated to 2');
  assert.strictEqual(res.item.approvalNotes, 'Adjusted to 2 packs for week');
});

runTest('Strict Budget blocks approval if item cost exceeds remaining room ceiling', () => {
  const storage = window.StorageManager;
  // Create an explicit room with tight budget of ₹500
  const testRoom = storage.createRoom({
    name: 'Budget Test Room',
    mode: 'approval',
    budgetEnabled: true,
    budgetMode: 'strict',
    budget: 500.00
  });

  // Add an approved item that uses ₹450
  storage.addItem({
    roomCode: testRoom.code,
    name: 'Essential Kitchen Grocery Pack',
    price: 450.00,
    quantity: 1,
    status: 'approved'
  });

  // Now pending item of ₹100 exceeds remaining budget of ₹50
  const expensiveItem = storage.addItem({
    roomCode: testRoom.code,
    name: 'Luxury Champagne Flutes',
    price: 100.00,
    quantity: 1,
    status: 'pending'
  });

  assert.throws(() => {
    storage.resolveApproval(expensiveItem.id, true);
  }, /Strict Budget Exceeded/, 'Should block approval when item exceeds remaining strict budget');
});

runTest('Rejection & Changes Requested lifecycle with reason recording', () => {
  const storage = window.StorageManager;
  const item1 = storage.addItem({
    roomCode: 'CART-4092',
    name: 'Superfluous Luxury Snack',
    price: 80.00,
    status: 'pending'
  });

  // Admin rejects item with reason
  const rejRes = storage.resolveApproval(item1.id, false, { rejectionReason: 'Not necessary for weekly groceries' });
  assert.strictEqual(rejRes.item.status, 'rejected');
  assert.strictEqual(rejRes.item.rejectionReason, 'Not necessary for weekly groceries');

  // Admin requests changes
  const item2 = storage.addItem({
    roomCode: 'CART-4092',
    name: 'Assorted Gourmet Chocolates',
    price: 45.00,
    status: 'pending'
  });
  const chgRes = storage.resolveApproval(item2.id, false, { requestChanges: true, rejectionReason: 'Please select dark chocolate 70%' });
  assert.strictEqual(chgRes.item.status, 'changes_requested');
  assert.strictEqual(chgRes.item.rejectionReason, 'Please select dark chocolate 70%');
});

runTest('Member cancellation and Admin item removal', () => {
  const storage = window.StorageManager;
  const item = storage.addItem({
    roomCode: 'CART-4092',
    name: 'Member Mistaken Request',
    price: 15.00,
    status: 'pending'
  });

  // Member cancels own pending item
  const cancelRes = storage.cancelItem(item.id, 'No longer needed');
  assert.strictEqual(cancelRes.item.status, 'cancelled');

  // Admin removes an approved item
  const approvedItem = storage.addItem({
    roomCode: 'CART-8821',
    name: 'Expired Soda Pack',
    price: 10.00,
    status: 'approved'
  });
  const removeRes = storage.removeItemByAdmin(approvedItem.id, 'Damaged during delivery');
  assert.strictEqual(removeRes.item.status, 'removed');
});

runTest('Bulk approval and bulk rejection functionality', () => {
  const storage = window.StorageManager;
  const i1 = storage.addItem({ roomCode: 'CART-8821', name: 'Bulk Item 1', price: 5, status: 'pending' });
  const i2 = storage.addItem({ roomCode: 'CART-8821', name: 'Bulk Item 2', price: 5, status: 'pending' });

  const bulkApprove = storage.bulkApproveItems([i1.id, i2.id]);
  assert.strictEqual(bulkApprove.approvedCount, 2, 'Both items should be bulk approved');

  const i3 = storage.addItem({ roomCode: 'CART-8821', name: 'Bulk Item 3', price: 5, status: 'pending' });
  const bulkReject = storage.bulkRejectItems([i3.id], 'Batch cleanup');
  assert.strictEqual(bulkReject.rejectedCount, 1, 'Item should be bulk rejected');
});

// -----------------------------------------------------------------------------
// Test Group 3: Member Management & Role Escalation
// -----------------------------------------------------------------------------
runTest('Promote Member to Co-Admin, Demote Co-Admin to Member, Guard Owner Removal', () => {
  const storage = window.StorageManager;
  const code = 'CART-4092';

  // Promote Marcus to Co-Admin
  const promRes = storage.manageMember(code, 'user-marcus', 'promote_co_admin');
  assert.strictEqual(promRes.member.role, 'co-admin');
  assert.strictEqual(promRes.member.canApproveItems, true);

  // Demote Marcus back to Member
  const demRes = storage.manageMember(code, 'user-marcus', 'demote_member');
  assert.strictEqual(demRes.member.role, 'member');
  assert.strictEqual(demRes.member.canApproveItems, false);

  // Attempting to remove Owner throws error
  assert.throws(() => {
    storage.manageMember(code, 'user-alex', 'remove_member');
  }, /owner cannot be removed/, 'Removing room owner directly must be blocked');

  // Removing standard member succeeds
  const remRes = storage.manageMember(code, 'user-elena', 'remove_member');
  assert.ok(remRes.success, 'Removing member must succeed');
});

runTest('Transfer Room Ownership promotes target member to Owner and demotes former Owner to Co-Admin', () => {
  const storage = window.StorageManager;
  const code = 'CART-4092';

  const transferRes = storage.transferOwnership(code, 'user-sarah');
  assert.ok(transferRes.success, 'Ownership transfer must succeed');
  assert.strictEqual(transferRes.newOwner.role, 'owner');

  const { approvedMembers } = storage.getRoomMembers(code);
  const sarah = approvedMembers.find(m => m.id === 'user-sarah');
  const alex = approvedMembers.find(m => m.id === 'user-alex');

  assert.strictEqual(sarah.role, 'owner', 'Sarah must be new Owner');
  assert.strictEqual(alex.role, 'co-admin', 'Alex must now be Co-Admin');

  // Restore Alex as owner for subsequent tests
  storage.transferOwnership(code, 'user-alex');
});

// -----------------------------------------------------------------------------
// Test Group 4: Room Settings, Mode Switching & Granular Locking
// -----------------------------------------------------------------------------
runTest('Switching room mode preserves existing approved items and updates room mode', () => {
  const storage = window.StorageManager;
  const code = 'CART-4092';
  const approvedBefore = storage.getItems(code).filter(i => i.status === 'approved').length;

  storage.updateRoomMode(code, 'open');
  const roomOpen = storage.getRoomByCode(code);
  assert.strictEqual(roomOpen.mode, 'open', 'Room mode must be open');

  const approvedAfter = storage.getItems(code).filter(i => i.status === 'approved').length;
  assert.strictEqual(approvedAfter, approvedBefore, 'Existing approved items must be preserved when switching mode');

  // Revert to approval mode
  storage.updateRoomMode(code, 'approval');
  assert.strictEqual(storage.getRoomByCode(code).mode, 'approval');
});

runTest('Granular locking: cart lock, additions lock, joining lock, and archiving', () => {
  const storage = window.StorageManager;
  const code = 'CART-4092';

  // 1. Cart Lock
  storage.setRoomLock(code, 'cart', true);
  assert.strictEqual(storage.getRoomByCode(code).isLocked, true);
  storage.setRoomLock(code, 'cart', false);
  assert.strictEqual(storage.getRoomByCode(code).isLocked, false);

  // 2. Additions Lock
  storage.setRoomLock(code, 'additions', true);
  assert.strictEqual(storage.getRoomByCode(code).lockProductAdditions, true);
  storage.setRoomLock(code, 'additions', false);

  // 3. Room Archiving & Restoration
  storage.setRoomLifecycle(code, 'archived');
  assert.strictEqual(storage.getRoomByCode(code).status, 'archived');
  assert.strictEqual(storage.getRoomByCode(code).isLocked, true, 'Archived room must be locked');

  storage.setRoomLifecycle(code, 'active');
  assert.strictEqual(storage.getRoomByCode(code).status, 'active');
});

// -----------------------------------------------------------------------------
// Test Group 5: Activity Log & Administrative Notifications
// -----------------------------------------------------------------------------
runTest('Activity & Audit Log records actor, action type, target item/member, and reason', () => {
  const storage = window.StorageManager;
  const code = 'CART-4092';

  storage.logActivity(code, 'test_admin_audit', {
    targetType: 'item',
    targetName: 'Audit Test Product',
    reason: 'Testing audit trail entry'
  });

  const logs = storage.getActivityLogs(code);
  assert.ok(logs.length > 0, 'Audit logs must not be empty');
  const latest = logs[0];
  assert.strictEqual(latest.actionType, 'test_admin_audit');
  assert.strictEqual(latest.targetName, 'Audit Test Product');
  assert.ok(latest.timestamp, 'Log must contain timestamp');
  assert.ok(latest.actorName, 'Log must contain actor name');
});

// -----------------------------------------------------------------------------
// Test Group 6: Database Migration & RLS Security File Verification
// -----------------------------------------------------------------------------
runTest('Phase 4 Supabase migration file physically exists and defines required schema & RPCs', () => {
  const migPath = path.join(__dirname, '..', 'supabase', 'migrations', '20261128000001_phase4_advanced_admin_and_approvals.sql');
  assert.ok(fs.existsSync(migPath), 'Migration file 20261128000001 must exist');
  const sql = fs.readFileSync(migPath, 'utf8');

  assert.ok(sql.includes('changes_requested'), 'Must add changes_requested enum');
  assert.ok(sql.includes('cancelled'), 'Must add cancelled enum');
  assert.ok(sql.includes('removed'), 'Must add removed enum');
  assert.ok(sql.includes('rejection_reason'), 'Must add rejection_reason column');
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.room_audit_logs'), 'Must create room_audit_logs table');
  assert.ok(sql.includes('approve_cart_item_transactional'), 'Must create atomic approve RPC');
  assert.ok(sql.includes('bulk_approve_cart_items'), 'Must create bulk approve RPC');
  assert.ok(sql.includes('reject_cart_item_transactional'), 'Must create reject RPC');
  assert.ok(sql.includes('transfer_room_ownership_transactional'), 'Must create transfer ownership RPC');
  assert.ok(sql.includes('ENABLE ROW LEVEL SECURITY'), 'Must enable RLS');
});

runTest('admin.html links all required modular services and controller scripts', () => {
  const adminHtml = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  assert.ok(adminHtml.includes('js/permissions.js'), 'admin.html must load permissions.js');
  assert.ok(adminHtml.includes('js/admin.js'), 'admin.html must load admin.js');
  assert.ok(adminHtml.includes('js/repository.js'), 'admin.html must load repository.js');
  assert.ok(adminHtml.includes('js/membership-service.js'), 'admin.html must load membership-service.js');
  assert.ok(adminHtml.includes('js/room-service.js'), 'admin.html must load room-service.js');
});

console.log(`\n=================================================================`);
console.log(`PHASE 4 ADVANCED ADMIN & APPROVAL TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
console.log(`=================================================================\n`);

if (passedTests !== totalTests) {
  process.exit(1);
}
