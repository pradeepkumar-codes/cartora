const fs = require('fs');

console.log('=== CARTORA PHASE 3.5 DOM & REFERENCE VERIFICATION ===\n');

const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('css/luxury-reference.css', 'utf8');
const vars = fs.readFileSync('css/variables.css', 'utf8');

const checks = [
  {
    name: 'Modern Sans-Serif Typography (Inter only, Playfair Display removed)',
    test: () => {
      const noPlayfairInHtml = !html.includes('Playfair+Display');
      const noPlayfairInCss = !css.includes('Playfair Display');
      const hasInter = html.includes('family=Inter') && css.includes('var(--font-family-sans)');
      return noPlayfairInHtml && noPlayfairInCss && hasInter;
    }
  },
  {
    name: 'Hero Heading "Shop smarter. Together."',
    test: () => {
      return html.includes('Shop smarter.') && html.includes('Together.');
    }
  },
  {
    name: 'Hero Button "Explore Collection"',
    test: () => {
      return html.includes('Explore Collection');
    }
  },
  {
    name: 'Realistic Black Headphones with Champagne Gold Lighting',
    test: () => {
      const hasImg = html.includes('hero-headphones-realistic.png');
      const fileExists = fs.existsSync('assets/images/hero-headphones-realistic.png');
      return hasImg && fileExists;
    }
  },
  {
    name: 'Restored Reference Product Cards (Headphones ₹2,499, Sneakers ₹3,999, Watches ₹6,499)',
    test: () => {
      const hasHeadphones = html.includes('Headphones') && html.includes('₹2,499') && fs.existsSync('assets/images/product-headphones.jpg');
      const hasSneakers = html.includes('Sneakers') && html.includes('₹3,999') && fs.existsSync('assets/images/product-sneakers.jpg');
      const hasWatches = html.includes('Watches') && html.includes('₹6,499') && fs.existsSync('assets/images/product-watches.jpg');
      return hasHeadphones && hasSneakers && hasWatches;
    }
  },
  {
    name: 'Floating Navigation (Home, Rooms, Cart, Orders, Profile)',
    test: () => {
      const hasHome = html.includes('title="Home"') && html.includes('<span>Home</span>');
      const hasRooms = html.includes('title="Rooms Dashboard"') && html.includes('<span>Rooms</span>');
      const hasCart = html.includes('title="Shared Cart"') && html.includes('<span>Cart</span>');
      const hasOrders = html.includes('<span>Orders</span>');
      const hasProfile = html.includes('title="User Profile"') && html.includes('<span>Profile</span>');
      return hasHome && hasRooms && hasCart && hasOrders && hasProfile;
    }
  },
  {
    name: 'Champagne Gold Palette & Illuminated Glass Borders',
    test: () => {
      const hasGoldVar = vars.includes('--gold-primary') && vars.includes('#C5A572');
      const hasIlluminated = css.includes('illuminated-border') && css.includes('rgba(197, 165, 114');
      const hasGlassPanel = css.includes('glass-panel-luxury');
      return hasGoldVar && hasIlluminated && hasGlassPanel;
    }
  },
  {
    name: 'Midnight Black Dark Mode & Ivory White Light Mode Tokens',
    test: () => {
      const hasMidnight = vars.includes('#080808');
      const hasIvory = vars.includes('#F8F6F0');
      return hasMidnight && hasIvory;
    }
  },
  {
    name: 'Preservation of Existing Modals & Supabase Scripts',
    test: () => {
      const hasCreateModal = html.includes('id="createRoomModal"') && html.includes('id="createRoomForm"');
      const hasJoinModal = html.includes('id="joinRoomModal"') && html.includes('id="joinRoomForm"');
      const hasSupabaseScript = html.includes('js/supabase.js');
      const hasAuthScript = html.includes('js/auth.js');
      const hasStorageScript = html.includes('js/storage.js');
      return hasCreateModal && hasJoinModal && hasSupabaseScript && hasAuthScript && hasStorageScript;
    }
  }
];

let passed = 0;
let failed = 0;

checks.forEach((chk, idx) => {
  try {
    const ok = chk.test();
    if (ok) {
      console.log(`  [PASS] ${idx + 1}. ${chk.name}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${idx + 1}. ${chk.name}`);
      failed++;
    }
  } catch (err) {
    console.error(`  [ERROR] ${idx + 1}. ${chk.name}:`, err.message);
    failed++;
  }
});

console.log('\n=========================================');
console.log(`SUMMARY: ${passed} PASSED | ${failed} FAILED`);
console.log('=========================================');

if (failed > 0) process.exit(1);
