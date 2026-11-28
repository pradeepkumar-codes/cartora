const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const testSuites = [
  { name: 'Phase 6 Real-Time Collaboration', file: path.join(__dirname, 'test_phase6_realtime.js') },
  { name: 'Phase 5 Smart Shared Cart', file: path.join(__dirname, 'test_phase5_smart_cart.js') },
  { name: 'Phase 4 Admin & Approvals', file: path.join(__dirname, 'test_phase4_admin_approval.js') },
  { name: 'Phase 3.6.1 UI Correction', file: path.join(__dirname, 'test_phase361_ui.js') },
  { name: 'Phase 3.6 UI Implementation', file: path.join(__dirname, 'test_phase36_ui.js') },
  { name: 'Real-World Catalog', file: path.join(__dirname, 'test_real_catalog.js') },
  { name: 'Product Search & Permissions', file: path.join(__dirname, 'test_search_logic.js') },
  { name: 'Phase 3.5 DOM & Reference', file: path.join(__dirname, '..', 'verify_phase35_dom.js') },
  { name: 'Search DOM & Asset Integrity', file: path.join(__dirname, '..', 'verify_search_dom.js') },
  { name: 'Room Budget Management', file: path.join(__dirname, 'test_budget_management.js') },
  { name: 'Phase 3 Room Logic & Storage', file: path.join(__dirname, 'test_phase3_logic.js') }
];

let totalPassed = 0;
let totalFailed = 0;

console.log('====================================================');
console.log('CARTORA: RUNNING ALL 11 COMPREHENSIVE TEST SUITES');
console.log('====================================================\n');

for (const suite of testSuites) {
  try {
    const output = execSync(`node "${suite.file}"`, { encoding: 'utf8', stdio: 'pipe' });
    const passMatches = output.match(/(\[PASS\]|✓)/g);
    const count = passMatches ? passMatches.length : 0;
    totalPassed += count;
    console.log(`[PASS] ${suite.name.padEnd(32)}: ${count} tests passed`);
  } catch (err) {
    totalFailed++;
    console.error(`[FAIL] ${suite.name.padEnd(32)}:\n${err.stdout || err.message}`);
  }
}

console.log('\n====================================================');
console.log(`TOTAL SUITES EVALUATED : ${testSuites.length}`);
console.log(`TOTAL TESTS PASSED     : ${totalPassed}`);
console.log(`TOTAL SUITES FAILED    : ${totalFailed}`);
console.log('====================================================');

if (totalFailed > 0) process.exit(1);
