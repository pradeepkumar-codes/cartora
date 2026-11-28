/**
 * CARTORA — PHASE 3.6.1 COMPLETE UI CORRECTION TEST SUITE
 * Validates:
 * 1. CSS Architecture & Specificity Resolution
 * 2. Dashboard UI Premium SaaS Layout (250px fixed desktop sidebar, mobile drawer)
 * 3. Authentication UI Split-screen & Dock Removal
 * 4. Profile & Settings Alignment & Overlap Prevention
 * 5. Universal Champagne Gold Branding & Asset Integrity
 * 6. Elimination of Development Phase Labels
 * 7. Light Theme High-Contrast Rules & Color Token Verification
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
console.log('CARTORA: PHASE 3.6.1 COMPLETE UI CORRECTION TEST SUITE');
console.log('======================================================\n');

const ALL_PAGES = [
  'index.html', 'login.html', 'register.html', 'forgot-password.html',
  'reset-password.html', 'verify-email.html', 'dashboard.html', 'room.html',
  'admin.html', 'join.html', 'cart.html', 'product-details.html',
  'wishlist.html', 'split-expense.html', 'notifications.html', 'collaboration.html',
  'ai-assistant.html', 'orders.html', 'profile.html', 'about.html',
  'help.html', 'privacy.html', 'terms.html', '404.html'
];

const AUTH_PAGES = [
  'login.html', 'register.html', 'forgot-password.html',
  'reset-password.html', 'verify-email.html'
];

const STANDARD_DOCK_PAGES = ALL_PAGES.filter(p => !AUTH_PAGES.includes(p));

// -----------------------------------------------------------------------------
// Test 1: CSS Architecture & Dashboard Layout
// -----------------------------------------------------------------------------
runTest('Dashboard CSS enforces fixed 250px desktop sidebar and mobile drawer', () => {
  const dashCss = fs.readFileSync(path.join(__dirname, '..', 'css', 'dashboard.css'), 'utf8');
  assert.ok(dashCss.includes('width: 250px'), 'Desktop sidebar must be 250px fixed width');
  assert.ok(dashCss.includes('margin-left: 250px'), 'Desktop main wrapper must offset by 250px');
  assert.ok(dashCss.includes('calc(100% - 250px)'), 'Desktop main wrapper must occupy remaining width');
  assert.ok(dashCss.includes('sidebar-backdrop'), 'Must define mobile sidebar backdrop');
  assert.ok(dashCss.includes('left: -280px') || dashCss.includes('-100%'), 'Mobile sidebar must hide off-canvas');
});

runTest('Dashboard HTML contains all required premium SaaS sections and no phase labels', () => {
  const dashHtml = fs.readFileSync(path.join(__dirname, '..', 'dashboard.html'), 'utf8');
  assert.ok(dashHtml.includes('class="dashboard-layout"'), 'Must use dashboard-layout');
  assert.ok(dashHtml.includes('class="dashboard-sidebar"'), 'Must use dashboard-sidebar');
  assert.ok(dashHtml.includes('class="dashboard-wrapper"'), 'Must use dashboard-wrapper');
  assert.ok(dashHtml.includes('class="dashboard-topbar"'), 'Must use dashboard-topbar');
  assert.ok(dashHtml.includes('stats-grid'), 'Must have 4 stats cards');
  assert.ok(dashHtml.includes('rooms-grid'), 'Must have shopping rooms grid');
  assert.ok(dashHtml.includes('id="dashboardBudgetCard"'), 'Must have dedicated Budget Overview card');
  assert.ok(dashHtml.includes('AI Shopping Assistant') || dashHtml.includes('AI Shopping Concierge'), 'Must have AI assistant section');
  assert.ok(dashHtml.includes('Receipts &amp; Reporting') || dashHtml.includes('Data Export') || dashHtml.includes('Print Receipt'), 'Must have Receipts & Export section');
  assert.ok(!dashHtml.includes('Phase 2 / Phase 3'), 'Must not contain dev phase labels');
});

// -----------------------------------------------------------------------------
// Test 2: Authentication UI & Dock Removal
// -----------------------------------------------------------------------------
runTest('Authentication pages feature split-screen layouts, inside toggles, and zero floating docks', () => {
  for (const page of AUTH_PAGES) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(!html.includes('class="floating-bottom-nav"'), `Auth page ${page} must NOT have floating bottom nav`);
    assert.ok(html.includes('CARTORA'), `Auth page ${page} must feature CARTORA Champagne Gold branding`);
  }

  const loginHtml = fs.readFileSync(path.join(__dirname, '..', 'login.html'), 'utf8');
  assert.ok(loginHtml.includes('auth-split-wrapper'), 'Login must use split-screen layout');
  assert.ok(loginHtml.includes('btn-password-inside'), 'Login must have inside password toggle icon');
  assert.ok(loginHtml.includes('value=""'), 'Login fields must be empty by default');
  assert.ok(loginHtml.includes('btnFillDemoCreds') || loginHtml.includes('Fill Demo Credentials'), 'Login must provide Fill Demo Credentials option');
  assert.ok(!loginHtml.includes('Dev Quick Fill'), 'Developer phase button must be removed');

  const regHtml = fs.readFileSync(path.join(__dirname, '..', 'register.html'), 'utf8');
  assert.ok(regHtml.includes('auth-split-wrapper'), 'Register must use split-screen layout');
  assert.ok(regHtml.includes('btn-password-inside'), 'Register must have inside password toggle icons');
  assert.ok(regHtml.includes('id="regPasswordStrength"'), 'Register must have strength meter');
});

runTest('All 19 standard application pages retain floating bottom navigation dock', () => {
  assert.strictEqual(STANDARD_DOCK_PAGES.length, 19, 'Must have exactly 19 standard dock pages');
  for (const page of STANDARD_DOCK_PAGES) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(html.includes('class="floating-bottom-nav"'), `Dock missing in standard page: ${page}`);
  }
});

// -----------------------------------------------------------------------------
// Test 3: Profile & Settings UI Overlap Prevention
// -----------------------------------------------------------------------------
runTest('Profile page has responsive settings navigation and properly sized form fields', () => {
  const profHtml = fs.readFileSync(path.join(__dirname, '..', 'profile.html'), 'utf8');
  assert.ok(profHtml.includes('settings-sidebar-nav'), 'Profile must use settings-sidebar-nav');
  assert.ok(profHtml.includes('col-md-6'), 'First and last name fields must be equal 50% width');
  assert.ok(profHtml.includes('profFirstName'), 'Must have first name input');
  assert.ok(profHtml.includes('profLastName'), 'Must have last name input');
  assert.ok(profHtml.includes('profEmail'), 'Must have email input');
  assert.ok(profHtml.includes('btn-primary-cartora') || profHtml.includes('btn-gold-luxury'), 'Save buttons must use champagne gold styling');
});

// -----------------------------------------------------------------------------
// Test 4: Universal Champagne Gold Branding & Asset Integrity
// -----------------------------------------------------------------------------
runTest('Logo SVG assets strictly adhere to Champagne Gold palette with zero blue colors', () => {
  const iconSvg = fs.readFileSync(path.join(__dirname, '..', 'assets', 'logo', 'cartora-icon.svg'), 'utf8');
  const logoSvg = fs.readFileSync(path.join(__dirname, '..', 'assets', 'logo', 'cartora-logo.svg'), 'utf8');

  assert.ok(iconSvg.includes('#C5A572') || iconSvg.includes('#E8D5B5'), 'Icon SVG must use Champagne Gold');
  assert.ok(!iconSvg.includes('#3B82F6') && !iconSvg.includes('#1D4ED8') && !iconSvg.includes('#2563eb'), 'Icon SVG must not contain blue');

  assert.ok(logoSvg.includes('#C5A572') || logoSvg.includes('#E8D5B5'), 'Logo SVG must use Champagne Gold');
  assert.ok(!logoSvg.includes('#3B82F6') && !logoSvg.includes('#1D4ED8') && !logoSvg.includes('#2563eb'), 'Logo SVG must not contain blue');
});

runTest('All 24 pages display CARTORA uppercase gold gradient branding', () => {
  for (const page of ALL_PAGES) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.ok(html.includes('CARTORA'), `CARTORA uppercase branding missing in: ${page}`);
    assert.ok(
      html.includes('text-gold-gradient') || html.includes('luxury-brand-title') || html.includes('auth-brand-logo'),
      `Gold gradient brand styling missing in: ${page}`
    );
  }
});

// -----------------------------------------------------------------------------
// Test 5: Elimination of Development Phase Labels
// -----------------------------------------------------------------------------
runTest('Customer-facing HTML files contain zero development phase labels', () => {
  for (const page of ALL_PAGES) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    const phaseMatches = html.match(/Phase\s*[0-9]/gi);
    assert.strictEqual(phaseMatches, null, `Found dev phase labels in ${page}: ${phaseMatches}`);
  }
});

// -----------------------------------------------------------------------------
// Test 6: Light Mode High-Contrast Rules & Specificity Overrides
// -----------------------------------------------------------------------------
runTest('cartora-ui.css provides high contrast overrides for light theme', () => {
  const uiCss = fs.readFileSync(path.join(__dirname, '..', 'css', 'cartora-ui.css'), 'utf8');
  assert.ok(uiCss.includes('[data-theme="light"] .text-white'), 'Must override .text-white in light mode');
  assert.ok(uiCss.includes('[data-theme="light"] .text-secondary'), 'Must override .text-secondary in light mode');
  assert.ok(uiCss.includes('.btn-primary'), 'Must override Bootstrap .btn-primary with gold gradient');
  assert.ok(!uiCss.includes('#3B82F6'), 'Must not contain hardcoded blue #3B82F6');
});

console.log(`\n======================================================`);
console.log(`PHASE 3.6.1 UI CORRECTION TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
console.log(`======================================================\n`);

if (passedTests !== totalTests) {
  process.exit(1);
}
