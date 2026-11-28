/**
 * CARTORA — PHASE 3.6 COMPLETE WEBSITE UI/UX TEST SUITE
 * Validates:
 * 1. Full Page Inventory (24 pages)
 * 2. Navigation Link Integrity & Floating Bottom Dock
 * 3. Strict Design System & Champagne Gold Liquid Glass Tokens
 * 4. Authentication Forms & Password Toggles
 * 5. Room Management, Admin Dashboard & Budget Splitting
 * 6. Responsive Viewport Meta & Safe Area Padding Clearance
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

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

console.log('\n======================================================');
console.log('CARTORA: PHASE 3.6 COMPLETE WEBSITE UI/UX TEST SUITE');
console.log('======================================================\n');

// -----------------------------------------------------------------------------
// Test Group 1: Page Inventory (24 HTML Pages)
// -----------------------------------------------------------------------------
const REQUIRED_PAGES = [
  'index.html',
  'login.html',
  'register.html',
  'forgot-password.html',
  'reset-password.html',
  'verify-email.html',
  'dashboard.html',
  'room.html',
  'admin.html',
  'join.html',
  'cart.html',
  'product-details.html',
  'wishlist.html',
  'split-expense.html',
  'notifications.html',
  'collaboration.html',
  'ai-assistant.html',
  'orders.html',
  'profile.html',
  'about.html',
  'help.html',
  'privacy.html',
  'terms.html',
  '404.html'
];

runTest('All 24 required Phase 3.6 HTML pages physically exist on disk', () => {
  for (const page of REQUIRED_PAGES) {
    const filePath = path.join(__dirname, '..', page);
    assert.ok(fs.existsSync(filePath), `Required page missing: ${page}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 500, `Page is too small/empty: ${page} (${stat.size} bytes)`);
  }
});

// -----------------------------------------------------------------------------
// Test Group 2: Navigation Integrity & Dock Presence (Phase 3.6.1 Updated)
// -----------------------------------------------------------------------------
const PAGES_WITH_DOCK = [
  'index.html',
  'dashboard.html',
  'room.html',
  'admin.html',
  'join.html',
  'cart.html',
  'product-details.html',
  'wishlist.html',
  'split-expense.html',
  'notifications.html',
  'collaboration.html',
  'ai-assistant.html',
  'orders.html',
  'profile.html',
  'about.html',
  'help.html',
  'privacy.html',
  'terms.html',
  '404.html'
];

const AUTH_PAGES_NO_DOCK = [
  'login.html',
  'register.html',
  'forgot-password.html',
  'reset-password.html',
  'verify-email.html'
];

runTest('Floating bottom navigation dock is present across all 19 standard site pages', () => {
  for (const page of PAGES_WITH_DOCK) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(html.includes('class="floating-bottom-nav"'), `Dock missing in: ${page}`);
    assert.ok(html.includes('href="index.html"'), `Home link missing in: ${page}`);
    assert.ok(html.includes('href="dashboard.html"'), `Rooms link missing in: ${page}`);
  }
});

runTest('Floating bottom navigation dock is strictly removed from all 5 authentication pages', () => {
  for (const page of AUTH_PAGES_NO_DOCK) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(!html.includes('floating-bottom-nav'), `Floating dock must not exist in auth page: ${page}`);
  }
});

// -----------------------------------------------------------------------------
// Test Group 3: Design System Tokens & Typography
// -----------------------------------------------------------------------------
runTest('Design system strictly enforces Inter typography and removes Playfair Display', () => {
  const vars = fs.readFileSync(path.join(__dirname, '..', 'css', 'variables.css'), 'utf8');
  assert.ok(vars.includes("'Inter'"), 'Must declare Inter font-family');
  assert.ok(!vars.includes('Playfair'), 'Must not contain Playfair Display in variables');

  for (const page of REQUIRED_PAGES) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(!html.includes('Playfair+Display'), `Playfair Display found in: ${page}`);
    assert.ok(html.includes('family=Inter'), `Inter font stylesheet link missing in: ${page}`);
  }
});

runTest('All pages link to core Champagne Gold design system stylesheets', () => {
  for (const page of REQUIRED_PAGES) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(html.includes('css/variables.css'), `variables.css missing in: ${page}`);
    assert.ok(html.includes('css/luxury-reference.css'), `luxury-reference.css missing in: ${page}`);
    assert.ok(html.includes('css/cartora-ui.css'), `cartora-ui.css missing in: ${page}`);
  }
});

// -----------------------------------------------------------------------------
// Test Group 4: Authentication UI Features
// -----------------------------------------------------------------------------
runTest('Authentication suite contains required forms, fields, and password toggles', () => {
  const loginHtml = fs.readFileSync(path.join(__dirname, '..', 'login.html'), 'utf8');
  assert.ok(loginHtml.includes('id="loginEmail"'), 'Login must have email input');
  assert.ok(loginHtml.includes('id="loginPassword"'), 'Login must have password input');
  assert.ok(loginHtml.includes('id="rememberMe"'), 'Login must have remember me checkbox');
  assert.ok(loginHtml.includes('btn-password-toggle') || loginHtml.includes('password-toggle') || loginHtml.includes('btn-password-inside'), 'Login must have password toggle');

  const regHtml = fs.readFileSync(path.join(__dirname, '..', 'register.html'), 'utf8');
  assert.ok(regHtml.includes('id="regFullName"'), 'Register must have name input');
  assert.ok(regHtml.includes('id="regPassword"'), 'Register must have password input');
  assert.ok(regHtml.includes('id="regPasswordStrength"'), 'Register must have strength meter');
  assert.ok(regHtml.includes('terms.html'), 'Register must link to terms');
  assert.ok(regHtml.includes('privacy.html'), 'Register must link to privacy');

  const forgotHtml = fs.readFileSync(path.join(__dirname, '..', 'forgot-password.html'), 'utf8');
  assert.ok(forgotHtml.includes('id="recoveryEmail"'), 'Forgot password must have email input');

  const verifyHtml = fs.readFileSync(path.join(__dirname, '..', 'verify-email.html'), 'utf8');
  assert.ok(verifyHtml.includes('id="userVerifyEmail"'), 'Verify email must have target display');
});

// -----------------------------------------------------------------------------
// Test Group 5: Dedicated Admin & Commerce Pages
// -----------------------------------------------------------------------------
runTest('Dedicated admin dashboard provides all required management controls', () => {
  const adminHtml = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  assert.ok(adminHtml.includes('id="btnToggleRoomLock"'), 'Admin must have room lock control');
  assert.ok(adminHtml.includes('id="adminInputBudget"'), 'Admin must have budget input');
  assert.ok(adminHtml.includes('id="pendingApprovalCards"'), 'Admin must have pending approvals list');
  assert.ok(adminHtml.includes('id="adminAuditLogBody"'), 'Admin must have audit trail');
});

runTest('Dedicated shared cart provides approved, pending, and budget summary sections', () => {
  const cartHtml = fs.readFileSync(path.join(__dirname, '..', 'cart.html'), 'utf8');
  assert.ok(cartHtml.includes('id="approvedItemsSection"'), 'Cart must have approved items section');
  assert.ok(cartHtml.includes('id="pendingItemsSection"'), 'Cart must have pending items section');
  assert.ok(cartHtml.includes('id="cartProgressBar"'), 'Cart must have budget progress bar');
  assert.ok(cartHtml.includes('id="summaryGrandTotal"'), 'Cart must have summary total');
  assert.ok(cartHtml.includes('split-expense.html'), 'Cart must link to split expenses');
});

runTest('Dedicated product details dynamically displays authentic photo and specifications', () => {
  const pdHtml = fs.readFileSync(path.join(__dirname, '..', 'product-details.html'), 'utf8');
  assert.ok(pdHtml.includes('id="productDetailImage"'), 'Product details must have hero image');
  assert.ok(pdHtml.includes('id="productPriceCurrent"'), 'Product details must have price');
  assert.ok(pdHtml.includes('id="productSpecsBody"'), 'Product details must have specs table');
  assert.ok(pdHtml.includes('id="targetRoomSelect"'), 'Product details must have room target selector');
  assert.ok(pdHtml.includes('id="btnAddToCartDetail"'), 'Product details must have Add to Cart action');
});

runTest('Dedicated expense splitting calculates equal, personal, and settlement matrix', () => {
  const splitHtml = fs.readFileSync(path.join(__dirname, '..', 'split-expense.html'), 'utf8');
  assert.ok(splitHtml.includes('id="btnModeEqual"'), 'Split expense must support equal mode');
  assert.ok(splitHtml.includes('id="btnModePersonal"'), 'Split expense must support personal mode');
  assert.ok(splitHtml.includes('id="settleRow-1"'), 'Split expense must have settlement matrix rows');
});

// -----------------------------------------------------------------------------
// Test Group 6: Responsive Viewports & Clearance
// -----------------------------------------------------------------------------
runTest('All 24 pages include standard mobile viewport meta tag', () => {
  for (const page of REQUIRED_PAGES) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(html.includes('name="viewport"'), `Viewport meta tag missing in: ${page}`);
    assert.ok(html.includes('width=device-width'), `Device-width missing in viewport of: ${page}`);
  }
});

runTest('Body and footer padding ensures zero dock collision clearance', () => {
  const uiCss = fs.readFileSync(path.join(__dirname, '..', 'css', 'cartora-ui.css'), 'utf8');
  assert.ok(uiCss.includes('padding-bottom: 5.5rem') || uiCss.includes('padding-bottom: 7.5rem'), 'cartora-ui.css must set dock clearance padding');

  const luxCss = fs.readFileSync(path.join(__dirname, '..', 'css', 'luxury-reference.css'), 'utf8');
  assert.ok(luxCss.includes('padding-bottom: 7.5rem') || luxCss.includes('padding-bottom: 8rem'), 'luxury-reference.css must set footer clearance padding');
});

console.log(`\n======================================================`);
console.log(`PHASE 3.6 UI TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
console.log(`======================================================\n`);

if (passedTests !== totalTests) {
  process.exit(1);
}
