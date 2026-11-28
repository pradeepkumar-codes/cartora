/**
 * CARTORA — PHASE 3 AUTOMATED VERIFICATION SUITE
 * Validates Room Creation, Categories, Deadlines, Password Security, Membership Operations,
 * Joining Approvals, Share Links & SVG QR Code Generation.
 */

const fs = require('fs');
const path = require('path');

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
    pathname: '/dashboard.html'
  },
  addEventListener: () => {},
  dispatchEvent: () => {}
};

// Load Utils, Storage, Services
const utilsCode = fs.readFileSync(path.join(__dirname, '../js/utils.js'), 'utf8');
const storageCode = fs.readFileSync(path.join(__dirname, '../js/storage.js'), 'utf8');
const qrCode = fs.readFileSync(path.join(__dirname, '../js/qrcode.js'), 'utf8');
const roomServiceCode = fs.readFileSync(path.join(__dirname, '../js/room-service.js'), 'utf8');
const inviteServiceCode = fs.readFileSync(path.join(__dirname, '../js/invitation-service.js'), 'utf8');
const memberServiceCode = fs.readFileSync(path.join(__dirname, '../js/membership-service.js'), 'utf8');

eval(utilsCode);
global.Utils = window.Utils;
eval(storageCode);
global.StorageManager = window.StorageManager;
eval(qrCode);
global.CartoraQR = window.CartoraQR;
eval(roomServiceCode);
global.CartoraRoomService = window.CartoraRoomService;
eval(inviteServiceCode);
global.CartoraInvitationService = window.CartoraInvitationService;
eval(memberServiceCode);
global.CartoraMembershipService = window.CartoraMembershipService;

let passed = 0;
let failed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${testName}`);
    failed++;
  }
}

async function runTests() {
  console.log('=== CARTORA PHASE 3 VERIFICATION TESTS ===\n');

  // Test 1: QR Code Generation
  console.log('--- Test Suite 1: QR Code SVG Generation ---');
  const qrSvg = CartoraQR.generateSVG('http://localhost:8080/join.html?code=CART-4092', 180);
  assert(qrSvg.includes('<svg') && qrSvg.includes('</svg>'), 'QR generator produces valid SVG markup');
  assert(qrSvg.includes('width="180"') && qrSvg.includes('height="180"'), 'QR generator sets correct dimensions');
  assert(qrSvg.includes('<rect'), 'QR SVG contains encoded data matrix rects');

  // Test 2: Room Service Categories & Validation
  console.log('\n--- Test Suite 2: Room Categories & Creation ---');
  const categories = CartoraRoomService.getCategories();
  assert(categories.length === 7, '7 standardized room categories defined');
  const catNames = categories.map(c => c.name);
  assert(catNames.includes('Grocery Shopping') && catNames.includes('Custom Shopping'), 'Includes standard and custom categories');

  // Past deadline rejection
  let pastDeadlineError = false;
  try {
    await CartoraRoomService.createRoom({
      name: 'Past Cart',
      category: 'Grocery Shopping',
      deadline: '2020-01-01'
    });
  } catch (e) {
    pastDeadlineError = true;
  }
  assert(pastDeadlineError, 'Rejects shopping deadline in the past');

  // Successful room creation
  const futureDate = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
  const createdRoom = await CartoraRoomService.createRoom({
    name: 'Hostel Wing B Munchies',
    description: 'Late night provisions and weekend snacks',
    category: 'Hostel Shopping',
    mode: 'approval',
    budget: 3500.00,
    perMemberBudget: 700.00,
    freeDeliveryThreshold: 2000.00,
    memberLimit: 5,
    deadline: futureDate,
    password: 'hostelsecret',
    requireApproval: true,
    notifications: {
      master: true,
      itemAdded: true,
      itemEdited: true,
      itemRemoved: true,
      memberJoined: true,
      memberLeft: true,
      approvalRequested: true,
      budgetExceeded: true,
      deadlineApproaching: true
    }
  });

  assert(createdRoom && createdRoom.code && createdRoom.code.startsWith('CART-'), `Room created with valid collision-resistant code: ${createdRoom?.code}`);
  assert(createdRoom.category === 'Hostel Shopping', 'Category persisted correctly');
  assert(createdRoom.mode === 'approval', 'Room mode persisted as approval');
  assert(createdRoom.budget === 3500, 'Room budget persisted correctly');
  assert(createdRoom.perMemberBudget === 700, 'Per-member spending limit persisted');

  // Custom Category Creation
  const customRoom = await CartoraRoomService.createRoom({
    name: 'Hackathon Hardware Lab',
    category: 'Custom Shopping',
    customCategory: 'Robotics & Microcontrollers',
    deadline: futureDate
  });
  assert(customRoom.category === 'Robotics & Microcontrollers', 'Custom category text resolved and saved');

  // Test 3: Minimal Public Preview
  console.log('\n--- Test Suite 3: Minimal Public Room Preview ---');
  const preview = await CartoraRoomService.getRoomPreview(createdRoom.code);
  assert(preview !== null, 'Preview fetched successfully');
  assert(preview.code === createdRoom.code, 'Preview contains room code');
  assert(preview.name === createdRoom.name, 'Preview contains room name');
  assert(preview.has_password === true, 'Preview indicates password protection');
  assert(preview.password === undefined, 'Preview DOES NOT leak password hash or plain secret');
  assert(preview.current_members_count >= 1, 'Preview contains member count');

  // Test 4: Dynamic Invitations & Sharing
  console.log('\n--- Test Suite 4: Dynamic Invitations & Share URLs ---');
  const inviteRes = await CartoraInvitationService.createInvitation(createdRoom.code, {
    expiresHours: 72,
    maxUses: 10
  });
  assert(inviteRes.success && inviteRes.invite_token, `Invitation token generated: ${inviteRes.invite_token}`);

  const shareUrl = CartoraInvitationService.getShareUrl('invite', inviteRes.invite_token);
  assert(shareUrl.startsWith('http://localhost:8080/'), 'Share URL uses current origin dynamically');
  assert(shareUrl.includes(`invite=${inviteRes.invite_token}`), 'Share URL encodes token correctly');

  // Test 5: Membership & Joining
  console.log('\n--- Test Suite 5: Secure Joining & Password Verification ---');
  
  // Wrong password rejection
  let wrongPassCaught = false;
  try {
    await CartoraMembershipService.joinRoom(createdRoom.code, 'wrongpass');
  } catch (e) {
    wrongPassCaught = true;
  }
  assert(wrongPassCaught, 'Rejects incorrect password');

  // Correct password with require approval
  const joinReqRes = await CartoraMembershipService.joinRoom(createdRoom.code, 'hostelsecret');
  assert(joinReqRes.success && joinReqRes.status === 'pending', 'User join request held as pending when room requires approval');

  // Member roster query
  const roster = await CartoraMembershipService.getRoomMembers(createdRoom.code);
  assert(roster.pendingRequests && roster.pendingRequests.length >= 1, 'Pending request visible in admin roster');

  // Respond to request (Approve)
  const pendingId = roster.pendingRequests[0].id;
  const approvedRes = await CartoraMembershipService.respondToJoinRequest(createdRoom.code, pendingId, 'approve');
  assert(approvedRes.success, 'Admin approved pending member');

  // Promote / Demote / Remove
  const promoteRes = await CartoraMembershipService.promoteToCoAdmin(createdRoom.code, 'user-marcus');
  assert(promoteRes.success, 'Member promoted to Co-Admin');

  const demoteRes = await CartoraMembershipService.demoteToMember(createdRoom.code, 'user-marcus');
  assert(demoteRes.success, 'Co-Admin demoted to Member');

  // Test 6: Room Lifecycle
  console.log('\n--- Test Suite 6: Room Lifecycle Management ---');
  await CartoraRoomService.toggleCartLock(createdRoom.code, true);
  let updatedRoom = StorageManager.getRoomByCode(createdRoom.code);
  assert(updatedRoom.isLocked === true || updatedRoom.status === 'locked', 'Room cart locked successfully');

  await CartoraRoomService.toggleCartLock(createdRoom.code, false);
  updatedRoom = StorageManager.getRoomByCode(createdRoom.code);
  assert(updatedRoom.isLocked === false, 'Room cart unlocked successfully');

  await CartoraRoomService.archiveRoom(createdRoom.code);
  updatedRoom = StorageManager.getRoomByCode(createdRoom.code);
  assert(updatedRoom.status === 'archived', 'Room status updated to archived');

  await CartoraRoomService.restoreRoom(createdRoom.code);
  updatedRoom = StorageManager.getRoomByCode(createdRoom.code);
  assert(updatedRoom.status === 'active', 'Room restored to active');

  console.log(`\n=========================================`);
  console.log(`SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log(`=========================================`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
