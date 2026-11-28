const fs = require('fs');
const path = require('path');
const { CARTORA_PRODUCTS } = require('./js/products-data.js');

console.log('=== CARTORA PRODUCT SEARCH DOM & ASSET VERIFICATION ===\n');

const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('css/luxury-reference.css', 'utf8');
const searchJs = fs.readFileSync('js/search.js', 'utf8');

const checks = [
  {
    name: 'Header Search Bar with Keyboard Shortcut Pill "/"',
    test: () => {
      const hasBar = html.includes('luxury-search-bar');
      const hasInput = html.includes('id="luxurySearchInput"');
      const hasShortcut = html.includes('luxury-search-shortcut') && html.includes('>');
      return hasBar && hasInput && hasShortcut;
    }
  },
  {
    name: 'Mobile Search Trigger Icon Button in Header',
    test: () => {
      const hasMobileBtn = html.includes('id="mobileSearchTriggerBtn"');
      const hasDmdNone = html.includes('d-md-none') && hasMobileBtn;
      return hasMobileBtn && hasDmdNone;
    }
  },
  {
    name: 'Product Catalog Scripts Loaded in Proper Order',
    test: () => {
      const prodIdx = html.indexOf('js/products-data.js');
      const searchIdx = html.indexOf('js/search.js');
      const luxIdx = html.indexOf('js/luxury-interactions.js');
      return prodIdx !== -1 && searchIdx !== -1 && prodIdx < searchIdx && searchIdx < luxIdx;
    }
  },
  {
    name: 'All 24 Product Images Exist Physically on Disk',
    test: () => {
      for (const p of CARTORA_PRODUCTS) {
        if (!fs.existsSync(p.image)) {
          console.error(`Missing image file on disk: ${p.image}`);
          return false;
        }
      }
      return true;
    }
  },
  {
    name: 'Search Suggestions Floating Dropdown CSS & JS Architecture',
    test: () => {
      const hasDropdownCss = css.includes('.search-suggestions-dropdown');
      const hasRecentChipsCss = css.includes('.recent-search-chip');
      const hasBlur = css.includes('backdrop-filter: blur(');
      const hasJsRendering = searchJs.includes('renderSuggestions') && searchJs.includes('searchSuggestionsDropdown');
      return hasDropdownCss && hasRecentChipsCss && hasBlur && hasJsRendering;
    }
  },
  {
    name: 'Full Search Drawer with Category, Price, Availability & Sort Filters',
    test: () => {
      const hasDrawerCss = css.includes('.cartora-search-drawer');
      const hasCategoryPills = searchJs.includes('drawer-filter-pill') && searchJs.includes('All Curations');
      const hasPriceFilter = searchJs.includes('drawerPriceFilter') && searchJs.includes('under-3000');
      const hasAvailabilityFilter = searchJs.includes('drawerAvailabilityFilter') && searchJs.includes('in-stock');
      const hasSortFilter = searchJs.includes('drawerSortFilter') && searchJs.includes('price-asc');
      const hasResetBtn = searchJs.includes('btnResetDrawerFilters');
      return hasDrawerCss && hasCategoryPills && hasPriceFilter && hasAvailabilityFilter && hasSortFilter && hasResetBtn;
    }
  },
  {
    name: 'Target Room Mode Awareness & Switcher Modal',
    test: () => {
      const hasRoomSwitcher = searchJs.includes('searchRoomSwitcherModal') && searchJs.includes('showRoomSwitcherModal');
      const hasOpenModeCheck = searchJs.includes("room.mode === 'open'") || searchJs.includes("room.mode === 'approval'");
      const hasStatusAssignment = searchJs.includes("status: itemStatus") || searchJs.includes("status = 'approved'");
      return hasRoomSwitcher && hasOpenModeCheck && hasStatusAssignment;
    }
  },
  {
    name: 'No Results Found Empty State Rendering',
    test: () => {
      const hasEmptyStateCss = css.includes('.search-empty-state');
      const hasEmptyStateJs = searchJs.includes('search-empty-state') && searchJs.includes('No curations match your criteria');
      return hasEmptyStateCss && hasEmptyStateJs;
    }
  },
  {
    name: 'Champagne Gold Liquid Glass Dark & Light Theme Styling',
    test: () => {
      const hasDarkGlass = css.includes('[data-theme="dark"] .luxury-header') && css.includes('rgba(197, 165, 114');
      const hasLightGlass = css.includes('[data-theme="light"] .cartora-search-drawer') && css.includes('[data-theme="light"] .search-suggestions-dropdown');
      return hasDarkGlass && hasLightGlass;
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
    console.error(`  [ERROR] ${idx + 1}. ${chk.name}: ${err.message}`);
    failed++;
  }
});

console.log(`\nDOM VERIFICATION RESULTS: ${passed}/${checks.length} PASSED`);
if (failed > 0) process.exit(1);
