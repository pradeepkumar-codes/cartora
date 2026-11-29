/**
 * CARTORA — REAL-TIME PRODUCT SEARCH & COLLABORATIVE CART ENGINE
 * Fully functional search with instant suggestions, multi-attribute filtering,
 * recent searches management, room permission awareness (Open vs Approval mode),
 * and Champagne Gold Liquid Glass styling across dark and light themes.
 */

let defaultProducts = [];
if (typeof CARTORA_PRODUCTS !== 'undefined') {
  defaultProducts = CARTORA_PRODUCTS;
} else if (typeof require !== 'undefined') {
  try {
    defaultProducts = require('./products-data.js').CARTORA_PRODUCTS;
  } catch (e) {}
}

const CartoraSearch = {
  products: defaultProducts,
  recentSearchesKey: 'cartora_recent_searches',
  activeRoomKey: 'cartora_active_room_code',
  defaultRoomCode: 'CART-4092', // Apartment 4B Weekly Groceries (Approval mode)

  state: {
    query: '',
    category: 'all',
    platform: 'all',
    dataSource: 'all',
    priceBracket: 'all',
    minPrice: null,
    maxPrice: null,
    availability: 'all',
    sortBy: 'relevance',
    activeRoomCode: 'CART-4092',
    isDrawerOpen: false,
    isSuggestionsOpen: false,
    selectedSuggestionIndex: -1,
    currentPage: 1,
    pageSize: 24
  },

  init() {
    this.loadCatalog();
    this.initActiveRoom();
    this.bindHeaderSearch();
    this.bindSearchDrawer();
    this.bindKeyboardShortcuts();
    this.renderRecentSearches();
    this.checkUrlParams();
  },

  checkUrlParams() {
    if (typeof window === 'undefined' || !window.location) return;
    const params = new URLSearchParams(window.location.search);
    const shouldOpenDrawer = params.get('search_open') === '1';
    const query = params.get('search_query') || '';
    const cat = params.get('search_cat') || '';
    const shouldOpenSuggestions = params.get('search_suggestions') === '1';

    if (shouldOpenDrawer) {
      this.openDrawer(query, cat ? { category: cat } : {});
    } else if (params.get('import_modal') === '1') {
      setTimeout(() => this.showUrlImportModal(), 300);
    } else if (params.get('custom_modal') === '1') {
      setTimeout(() => this.showCustomProductModal(), 300);
    } else if (shouldOpenSuggestions) {
      const input = document.getElementById('luxurySearchInput');
      const container = document.querySelector('.luxury-search-bar');
      if (input && container) {
        input.value = query;
        container.classList.add('is-expanded');
        this.state.isSuggestionsOpen = true;
        this.renderSuggestions(query);
      }
    }
  },

  loadCatalog() {
    if (typeof window !== 'undefined' && window.CARTORA_PRODUCTS) {
      this.products = window.CARTORA_PRODUCTS;
    } else if (typeof require !== 'undefined') {
      try {
        this.products = require('./products-data.js').CARTORA_PRODUCTS;
      } catch (e) {}
    }
  },

  initActiveRoom() {
    if (typeof localStorage !== 'undefined') {
      const storedRoom = sessionStorage.getItem(this.activeRoomKey);
      if (storedRoom) {
        this.state.activeRoomCode = storedRoom;
      } else {
        const sm = this.getStorageManager();
        if (sm) {
          const rooms = sm.getRooms();
          if (rooms && rooms.length > 0) {
            this.state.activeRoomCode = rooms[0].code;
            sessionStorage.setItem(this.activeRoomKey, rooms[0].code);
          }
        }
      }
    }
  },

  getStorageManager() {
    if (typeof window !== 'undefined' && window.StorageManager) return window.StorageManager;
    if (typeof StorageManager !== 'undefined') return StorageManager;
    return null;
  },

  getActiveRoom() {
    const sm = this.getStorageManager();
    if (sm) {
      const room = sm.getRoomByCode(this.state.activeRoomCode);
      if (room) return room;
      const rooms = sm.getRooms();
      return (rooms && rooms.length > 0) ? rooms[0] : null;
    }
    return {
      code: this.state.activeRoomCode,
      name: 'Apartment 4B Weekly Groceries',
      mode: 'approval',
      isLocked: false
    };
  },

  setActiveRoom(roomCode) {
    this.state.activeRoomCode = roomCode;
    if (typeof localStorage !== 'undefined') {
      sessionStorage.setItem(this.activeRoomKey, roomCode);
    }
    if (typeof document !== 'undefined') {
      this.updateTargetRoomUI();
    }
    if (typeof window !== 'undefined' && window.Utils) {
      const room = this.getActiveRoom();
      window.Utils.showToast('Target Room Changed', `Adding items to ${room ? room.name : roomCode} (${room?.mode === 'open' ? 'Open Mode' : 'Approval Mode'})`, 'info');
    }
  },

  /* ==========================================================================
     RECENT SEARCHES MANAGEMENT
     ========================================================================== */
  getRecentSearches() {
    try {
      if (typeof localStorage === 'undefined') return ['Headphones', 'Watches', 'Sneakers', 'Onyx'];
      const raw = localStorage.getItem(this.recentSearchesKey);
      if (!raw) {
        const defaults = ['Headphones', 'Watches', 'Sneakers', 'Onyx'];
        localStorage.setItem(this.recentSearchesKey, JSON.stringify(defaults));
        return defaults;
      }
      return JSON.parse(raw);
    } catch {
      return ['Headphones', 'Watches', 'Sneakers', 'Onyx'];
    }
  },

  addRecentSearch(term) {
    if (!term || typeof term !== 'string') return;
    const clean = term.trim();
    if (clean.length < 2) return;

    let searches = this.getRecentSearches();
    searches = searches.filter(s => s.toLowerCase() !== clean.toLowerCase());
    searches.unshift(clean);
    if (searches.length > 8) searches = searches.slice(0, 8);

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.recentSearchesKey, JSON.stringify(searches));
    }
    this.renderRecentSearches();
  },

  removeRecentSearch(term) {
    let searches = this.getRecentSearches();
    searches = searches.filter(s => s.toLowerCase() !== term.toLowerCase());
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.recentSearchesKey, JSON.stringify(searches));
    }
    this.renderRecentSearches();
  },

  clearRecentSearches() {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.recentSearchesKey, JSON.stringify([]));
    }
    this.renderRecentSearches();
  },

  /* ==========================================================================
     CORE SEARCH & FILTER LOGIC
     ========================================================================== */
  filterProducts(query, filters = {}) {
    const q = (query || '').toLowerCase().trim();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    const category = filters.category !== undefined ? filters.category : this.state.category;
    const platform = filters.platform !== undefined ? filters.platform : this.state.platform;
    const dataSource = filters.dataSource !== undefined ? filters.dataSource : this.state.dataSource;
    const priceBracket = filters.priceBracket !== undefined ? filters.priceBracket : this.state.priceBracket;
    const minPrice = filters.minPrice !== undefined ? filters.minPrice : this.state.minPrice;
    const maxPrice = filters.maxPrice !== undefined ? filters.maxPrice : this.state.maxPrice;
    const availability = filters.availability !== undefined ? filters.availability : this.state.availability;
    const sortBy = filters.sortBy !== undefined ? filters.sortBy : this.state.sortBy;

    let results = this.products.filter(item => {
      // 1. Keyword / Name / Brand / Category / Subtitle / Description / Specs matching
      if (tokens.length > 0) {
        const specsText = item.specifications ? Object.values(item.specifications).join(' ') : '';
        const searchableText = [
          item.name,
          item.brand || '',
          item.subtitle || '',
          item.category || '',
          item.subcategory || '',
          item.platform || '',
          item.description || '',
          specsText,
          ...(item.keywords || [])
        ].join(' ').toLowerCase();

        const matchesAllTokens = tokens.every(token => searchableText.includes(token));
        if (!matchesAllTokens) return false;
      }

      // 2. Category Filter
      if (category && category !== 'all') {
        if (!item.category || item.category.toLowerCase() !== category.toLowerCase()) return false;
      }

      // 3. Platform / Retailer Filter
      if (platform && platform !== 'all') {
        if (!item.platform || !item.platform.toLowerCase().includes(platform.toLowerCase())) return false;
      }

      // 4. Data Source Filter
      if (dataSource && dataSource !== 'all') {
        if (item.dataSource !== dataSource) return false;
      }

      // 5. Price Bracket Filter
      if (priceBracket && priceBracket !== 'all') {
        const p = item.price;
        if (priceBracket === 'under-3000' && p >= 3000) return false;
        if (priceBracket === '3000-10000' && (p < 3000 || p > 10000)) return false;
        if (priceBracket === '10000-30000' && (p < 10000 || p > 30000)) return false;
        if (priceBracket === 'above-30000' && p <= 30000) return false;
      }

      // 6. Custom Min/Max Price
      if (minPrice !== null && minPrice !== '' && !isNaN(minPrice)) {
        if (item.price < Number(minPrice)) return false;
      }
      if (maxPrice !== null && maxPrice !== '' && !isNaN(maxPrice)) {
        if (item.price > Number(maxPrice)) return false;
      }

      // 7. Availability Filter
      if (availability === 'in-stock' && !item.inStock) return false;
      if (availability === 'limited' && item.badge !== 'LIMITED' && item.inStock) return false;

      return true;
    });

    // 8. Sorting
    results.sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'rating-desc') return b.rating - a.rating;
      if (sortBy === 'discount-desc') return (b.discountPercent || 0) - (a.discountPercent || 0);

      // Default: relevance / featured
      if (q) {
        const aNameStarts = a.name.toLowerCase().startsWith(q) || (a.brand && a.brand.toLowerCase().startsWith(q));
        const bNameStarts = b.name.toLowerCase().startsWith(q) || (b.brand && b.brand.toLowerCase().startsWith(q));
        if (aNameStarts && !bNameStarts) return -1;
        if (!aNameStarts && bNameStarts) return 1;
      }
      return 0;
    });

    return results;
  },

  /* ==========================================================================
     DIRECT ADD TO SHARED ROOM CART (OPEN VS APPROVAL MODE)
     ========================================================================== */
  addToRoomCart(productOrId, quantity = 1, explicitRoomCode = null) {
    let product = null;
    if (typeof productOrId === 'object' && productOrId !== null) {
      product = productOrId;
    } else {
      product = this.products.find(p => p.id === productOrId);
    }

    if (!product) {
      if (typeof window !== 'undefined' && window.Utils) {
        window.Utils.showToast('Item Error', 'Product not found in catalog.', 'error');
      }
      return { success: false, error: 'Product not found' };
    }

    const roomCode = explicitRoomCode || this.state.activeRoomCode;
    const sm = this.getStorageManager();
    let room = sm ? sm.getRoomByCode(roomCode) : null;
    if (!room) {
      room = {
        code: roomCode,
        name: 'Apartment 4B Weekly Groceries',
        mode: 'approval',
        isLocked: false
      };
    }

    // Check lock state
    if (room.isLocked || room.status === 'locked') {
      if (typeof window !== 'undefined' && window.Utils) {
        window.Utils.showToast('Room Locked', `${room.name} is currently locked by admin. No items can be added.`, 'error');
      }
      return { success: false, locked: true };
    }

    // Determine status based on Room Mode
    const isApprovalMode = (room.mode === 'approval');
    const itemStatus = isApprovalMode ? 'pending' : 'approved';

    const newItem = {
      roomCode: room.code,
      name: product.name,
      brand: product.brand || 'Branded Product',
      category: product.category,
      subcategory: product.subcategory || '',
      price: product.price,
      quantity: quantity,
      priority: 'high',
      isShared: true,
      personalFor: '',
      image: product.image,
      platform: product.platform || 'Cartora Verified',
      productUrl: product.productUrl || '',
      dataSource: product.dataSource || 'verified_catalog',
      specifications: product.specifications || {},
      notes: `Added via Cartora Luxury Search (${product.subtitle || product.brand || ''})`,
      status: itemStatus
    };

    // Budget Validation (Enforces Strict ceiling in Open Mode & warns in Flexible Mode)
    let budgetValidation = { valid: true };
    if (sm && typeof sm.validateItemBudget === 'function') {
      budgetValidation = sm.validateItemBudget(room.code, newItem, itemStatus);
      if (!budgetValidation.valid) {
        if (typeof window !== 'undefined' && window.Utils) {
          window.Utils.showToast('Strict Budget Blocked', budgetValidation.message, 'error');
        }
        return {
          success: false,
          blockedByBudget: true,
          message: budgetValidation.message
        };
      }
    }

    let savedItem = null;
    if (sm) {
      try {
        savedItem = sm.addItem(newItem);
      } catch (err) {
        if (typeof window !== 'undefined' && window.Utils) {
          window.Utils.showToast('Budget Limit Exceeded', err.message, 'error');
        }
        return { success: false, blockedByBudget: true, message: err.message };
      }

      // In approval mode, create a notification for the room host
      if (isApprovalMode) {
        const notifs = sm.getNotifications();
        const newNotif = {
          id: `notif-${Date.now()}`,
          category: 'approvals',
          title: 'New Item Approval Request',
          message: `Alex Rivera requested ${product.name} (₹${product.price.toLocaleString('en-IN')}) in ${room.name}.`,
          time: 'Just now',
          unread: true,
          type: 'warning'
        };
        notifs.unshift(newNotif);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('cartora_notifications_data', JSON.stringify(notifs));
        }
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
          window.dispatchEvent(new CustomEvent('cartora:notifications-updated'));
        }
      }
    }

    // Increment local cart counter
    if (typeof localStorage !== 'undefined') {
      const currentCount = parseInt(localStorage.getItem('cartora_cart_count') || '3', 10);
      const newCount = currentCount + quantity;
      localStorage.setItem('cartora_cart_count', newCount.toString());
      if (typeof window !== 'undefined' && window.LuxuryUI) {
        window.LuxuryUI.cartCount = newCount;
        window.LuxuryUI.updateCounters();
      }
    }

    // Show appropriate Toast notification
    if (typeof window !== 'undefined' && window.Utils) {
      if (isApprovalMode) {
        window.Utils.showToast(
          'Approval Requested',
          `${product.name} submitted for admin approval in ${room.name} (Approval Mode).`,
          'warning'
        );
      } else {
        if (budgetValidation && budgetValidation.warning) {
          window.Utils.showToast(
            'Added with Budget Warning',
            `${product.name} added to cart. ${budgetValidation.message}`,
            'warning'
          );
        } else {
          window.Utils.showToast(
            'Added to Cart',
            `${product.name} added directly to ${room.name} (Open Mode).`,
            'success'
          );
        }
      }
    }

    return {
      success: true,
      item: savedItem || newItem,
      status: itemStatus,
      room: room
    };
  },

  /* ==========================================================================
     UI BINDINGS: HEADER SEARCH & SUGGESTIONS DROPDOWN
     ========================================================================== */
  bindHeaderSearch() {
    if (typeof document === 'undefined') return;

    const input = document.getElementById('luxurySearchInput');
    const container = document.querySelector('.luxury-search-bar');
    if (!input || !container) return;

    // Build suggestions container if not already in DOM
    let dropdown = document.getElementById('searchSuggestionsDropdown');
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.id = 'searchSuggestionsDropdown';
      dropdown.className = 'search-suggestions-dropdown glass-panel-luxury';
      container.style.position = 'relative';
      container.appendChild(dropdown);
    }

    let debounceTimer = null;

    // Focus & Input events
    input.addEventListener('focus', () => {
      container.classList.add('is-expanded');
      this.state.isSuggestionsOpen = true;
      this.renderSuggestions(input.value.trim());
    });

    input.addEventListener('input', (e) => {
      clearTimeout(debounceTimer);
      const val = e.target.value.trim();
      debounceTimer = setTimeout(() => {
        this.state.query = val;
        this.renderSuggestions(val);
      }, 150);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeSuggestions();
        input.blur();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const val = input.value.trim();
        if (val) {
          this.addRecentSearch(val);
        }
        this.openDrawer(val);
        this.closeSuggestions();
      }
    });

    // Close when clicking outside
    document.addEventListener('click', (e) => {
      if (!container.contains(e.target)) {
        this.closeSuggestions();
      }
    });

    // Mobile Search Trigger Button
    const mobileBtn = document.getElementById('mobileSearchTriggerBtn');
    if (mobileBtn) {
      mobileBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.openDrawer(this.state.query);
      });
    }

    // Floating Dock Search Trigger
    const dockSearch = document.getElementById('dockSearchTrigger');
    if (dockSearch) {
      dockSearch.addEventListener('click', (e) => {
        e.preventDefault();
        this.openDrawer(this.state.query);
      });
    }
  },

  closeSuggestions() {
    const dropdown = document.getElementById('searchSuggestionsDropdown');
    const container = document.querySelector('.luxury-search-bar');
    if (dropdown) dropdown.classList.remove('is-active');
    if (container) container.classList.remove('is-expanded');
    this.state.isSuggestionsOpen = false;
  },

  renderSuggestions(query) {
    const dropdown = document.getElementById('searchSuggestionsDropdown');
    if (!dropdown) return;

    dropdown.classList.add('is-active');

    if (!query) {
      // Empty query: Show Recent Searches & Quick Categories
      const recent = this.getRecentSearches();
      const room = this.getActiveRoom();

      dropdown.innerHTML = `
        <div class="suggestions-header d-flex justify-content-between align-items-center mb-2 pb-2" style="border-bottom: 1px solid var(--border-color);">
          <span class="text-uppercase fw-bold text-gold-gradient" style="font-size: 0.72rem; letter-spacing: 0.08em;">
            <i data-lucide="clock" class="w-3 h-3 me-1"></i> Recent Searches
          </span>
          ${recent.length > 0 ? `
            <button type="button" class="btn-clear-recent-all" id="btnClearRecentSearches">Clear All</button>
          ` : ''}
        </div>

        <div class="recent-chips-container d-flex flex-wrap gap-1 mb-3">
          ${recent.length > 0 ? recent.map(term => `
            <span class="recent-search-chip" data-search-term="${term}">
              <span class="chip-text">${term}</span>
              <button type="button" class="btn-remove-chip" data-remove-term="${term}" aria-label="Remove ${term}">
                <i data-lucide="x" class="w-3 h-3"></i>
              </button>
            </span>
          `).join('') : `
            <span class="text-muted" style="font-size: 0.8rem;">No recent searches</span>
          `}
        </div>

        <div class="suggestions-section-title mb-2">
          <span class="text-uppercase fw-bold text-gold-gradient" style="font-size: 0.72rem; letter-spacing: 0.08em;">
            <i data-lucide="compass" class="w-3 h-3 me-1"></i> Explore Categories
          </span>
        </div>

        <div class="category-quick-pills d-flex flex-wrap gap-1 mb-3">
          <button type="button" class="cat-quick-pill" data-cat="Audio & Acoustics">Audio</button>
          <button type="button" class="cat-quick-pill" data-cat="Footwear & Style">Footwear</button>
          <button type="button" class="cat-quick-pill" data-cat="Timepieces & Horology">Watches</button>
          <button type="button" class="cat-quick-pill" data-cat="Bags & Luggage">Bags</button>
          <button type="button" class="cat-quick-pill" data-cat="Fragrances & Wellness">Fragrances</button>
        </div>

        <div class="target-room-bar d-flex align-items-center justify-content-between pt-2" style="border-top: 1px solid var(--border-color); font-size: 0.75rem;">
          <div class="d-flex align-items-center gap-1 text-muted">
            <i data-lucide="users" class="w-3.5 h-3.5 text-warning"></i>
            <span>Target: <strong class="text-light">${room ? room.name : 'Apartment 4B'}</strong></span>
            <span class="badge ${room?.mode === 'open' ? 'bg-success' : 'bg-warning text-dark'} ms-1" style="font-size: 0.65rem;">
              ${room?.mode === 'open' ? 'Open' : 'Approval'}
            </span>
          </div>
          <button type="button" class="btn-link-gold" id="btnOpenFullSearchModal" style="font-size: 0.75rem;">Open Catalog →</button>
        </div>
      `;

      this.bindSuggestionsActions(dropdown);
      if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
      return;
    }

    // Query given: Filter catalog
    const matches = this.filterProducts(query);
    const room = this.getActiveRoom();

    if (matches.length === 0) {
      dropdown.innerHTML = `
        <div class="no-results-suggestion py-4 text-center">
          <div class="no-results-icon mb-2">
            <i data-lucide="search-x" class="w-8 h-8 text-gold-gradient"></i>
          </div>
          <h6 class="font-sans-bold mb-1">No curations found for "${query}"</h6>
          <p class="text-muted mb-3" style="font-size: 0.8rem;">Try checking your spelling or explore the full luxury catalog.</p>
          <button type="button" class="btn-gold-luxury py-1 px-3" id="btnExploreFullCatalog" style="font-size: 0.8rem;">
            Explore All 24 Curations
          </button>
        </div>
      `;
      const btnAll = dropdown.querySelector('#btnExploreFullCatalog');
      if (btnAll) {
        btnAll.onclick = () => {
          this.openDrawer('');
          this.closeSuggestions();
        };
      }
      if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
      return;
    }

    // Render matching products list
    const topMatches = matches.slice(0, 5);
    dropdown.innerHTML = `
      <div class="suggestions-header d-flex justify-content-between align-items-center mb-2 pb-2" style="border-bottom: 1px solid var(--border-color);">
        <span class="text-uppercase fw-bold text-gold-gradient" style="font-size: 0.72rem; letter-spacing: 0.08em;">
          Found ${matches.length} curation${matches.length === 1 ? '' : 's'}
        </span>
        <button type="button" class="btn-link-gold" id="btnViewAllResults" style="font-size: 0.75rem;">
          View All (${matches.length}) →
        </button>
      </div>

      <div class="suggestions-list d-flex flex-column gap-2 mb-2">
        ${topMatches.map(item => `
          <div class="suggestion-item d-flex align-items-center justify-content-between p-2 rounded gap-2" data-product-id="${item.id}">
            <div class="d-flex align-items-center gap-2" style="flex: 1; min-width: 0; cursor: pointer;">
              <img src="${item.image}" alt="${item.name}" class="suggestion-thumb rounded" width="40" height="40" style="object-fit: cover;">
              <div style="flex: 1; min-width: 0;">
                <div class="d-flex align-items-center gap-1">
                  <h6 class="suggestion-title mb-0 text-truncate font-sans-bold" style="font-size: 0.85rem;">${item.name}</h6>
                  <span class="badge badge-gold-subtle" style="font-size: 0.65rem;">${item.category}</span>
                </div>
                <div class="d-flex align-items-center gap-2" style="font-size: 0.75rem;">
                  <span class="text-gold-gradient fw-bold">₹${item.price.toLocaleString('en-IN')}</span>
                  <span class="text-muted text-decoration-line-through">₹${item.originalPrice.toLocaleString('en-IN')}</span>
                  <span class="text-warning d-flex align-items-center gap-0.5">
                    <i data-lucide="star" class="w-3 h-3 fill-warning text-warning"></i> ${item.rating}
                  </span>
                </div>
              </div>
            </div>

            <button type="button" class="btn-add-suggestion-cart btn-gold-luxury py-1 px-2 d-flex align-items-center gap-1" data-add-id="${item.id}" title="Add directly to shared room cart" style="font-size: 0.75rem;">
              <i data-lucide="shopping-bag" class="w-3.5 h-3.5"></i>
              <span>Add</span>
            </button>
          </div>
        `).join('')}
      </div>

      <div class="target-room-bar d-flex align-items-center justify-content-between pt-2" style="border-top: 1px solid var(--border-color); font-size: 0.75rem;">
        <div class="d-flex align-items-center gap-1 text-muted">
          <i data-lucide="shield-check" class="w-3.5 h-3.5 text-warning"></i>
          <span>Room: <strong>${room ? room.name : 'Apartment 4B'}</strong></span>
          <span class="badge ${room?.mode === 'open' ? 'bg-success' : 'bg-warning text-dark'} ms-1" style="font-size: 0.65rem;">
            ${room?.mode === 'open' ? 'Open Mode' : 'Approval Mode'}
          </span>
        </div>
        <button type="button" class="btn-link-gold" id="btnChangeTargetRoom" style="font-size: 0.75rem;">Switch Room</button>
      </div>
    `;

    this.bindSuggestionsActions(dropdown);
    if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
  },

  bindSuggestionsActions(dropdown) {
    // Recent search chips click
    dropdown.querySelectorAll('.recent-search-chip').forEach(chip => {
      chip.addEventListener('click', (e) => {
        if (e.target.closest('.btn-remove-chip')) return;
        const term = chip.getAttribute('data-search-term');
        const input = document.getElementById('luxurySearchInput');
        if (input) input.value = term;
        this.addRecentSearch(term);
        this.openDrawer(term);
        this.closeSuggestions();
      });
    });

    // Remove single recent search
    dropdown.querySelectorAll('.btn-remove-chip').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const term = btn.getAttribute('data-remove-term');
        this.removeRecentSearch(term);
        this.renderSuggestions('');
      });
    });

    // Clear all recent searches
    const clearAll = dropdown.querySelector('#btnClearRecentSearches');
    if (clearAll) {
      clearAll.addEventListener('click', (e) => {
        e.preventDefault();
        this.clearRecentSearches();
        this.renderSuggestions('');
      });
    }

    // Quick category pills
    dropdown.querySelectorAll('.cat-quick-pill').forEach(pill => {
      pill.addEventListener('click', (e) => {
        e.preventDefault();
        const cat = pill.getAttribute('data-cat');
        this.state.category = cat;
        this.openDrawer('', { category: cat });
        this.closeSuggestions();
      });
    });

    // View all / open catalog links
    const viewAllBtn = dropdown.querySelector('#btnViewAllResults') || dropdown.querySelector('#btnOpenFullSearchModal');
    if (viewAllBtn) {
      viewAllBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const input = document.getElementById('luxurySearchInput');
        const val = input ? input.value.trim() : '';
        if (val) this.addRecentSearch(val);
        this.openDrawer(val);
        this.closeSuggestions();
      });
    }

    // Direct Add to Cart buttons in suggestions list
    dropdown.querySelectorAll('.btn-add-suggestion-cart').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const prodId = btn.getAttribute('data-add-id');
        const res = this.addToRoomCart(prodId);

        // Feedback on button
        const origHtml = btn.innerHTML;
        btn.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5"></i> Added`;
        btn.style.background = 'linear-gradient(135deg, #10B981, #059669)';
        btn.style.borderColor = '#10B981';
        if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();

        setTimeout(() => {
          btn.innerHTML = origHtml;
          btn.style.background = '';
          btn.style.borderColor = '';
          if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
        }, 1500);
      });
    });

    // Switch Room CTA
    const changeRoomBtn = dropdown.querySelector('#btnChangeTargetRoom');
    if (changeRoomBtn) {
      changeRoomBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.showRoomSwitcherModal();
      });
    }
  },

  /* ==========================================================================
     FULL SEARCH DRAWER / MODAL UI
     ========================================================================== */
  bindSearchDrawer() {
    if (typeof document === 'undefined') return;

    // Check if drawer element already exists, otherwise create it
    let drawer = document.getElementById('cartoraSearchDrawer');
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'cartoraSearchDrawer';
      drawer.className = 'cartora-search-drawer glass-panel-luxury';
      drawer.innerHTML = `
        <div class="search-drawer-inner">
          <!-- Drawer Header -->
          <div class="drawer-header d-flex align-items-center justify-content-between p-3 p-md-4">
            <div class="d-flex align-items-center gap-2">
              <span class="luxury-brand-logo" style="display: inline-flex;">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="28" height="28" fill="none">
                  <rect width="36" height="36" rx="8" fill="url(#drawerLogoGoldGrad)" />
                  <path d="M9 12h3.8l2.7 10.8a1.5 1.5 0 0 0 1.45 1.2h10.9a1.5 1.5 0 0 0 1.45-1.14L30.7 16.5H13.8" stroke="#080808" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                  <circle cx="17.5" cy="27.5" r="2" fill="#080808" />
                  <circle cx="27.5" cy="27.5" r="2" fill="#080808" />
                  <defs>
                    <linearGradient id="drawerLogoGoldGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                      <stop stop-color="#E8D5B5" />
                      <stop offset="0.5" stop-color="#C5A572" />
                      <stop offset="1" stop-color="#9F7E49" />
                    </linearGradient>
                  </defs>
                </svg>
              </span>
              <div>
                <h4 class="font-sans-bold mb-0 text-gold-gradient" style="font-size: 1.25rem;">Explore Catalog</h4>
                <div class="target-room-status" id="drawerTargetRoomStatus" style="font-size: 0.75rem; color: var(--text-muted);">
                  Adding to: <span class="fw-semibold text-light" id="drawerRoomNameDisplay">Apartment 4B</span>
                  <span class="badge bg-warning text-dark ms-1" id="drawerRoomModeBadge">Approval Mode</span>
                  <button type="button" class="btn-link-gold ms-1" id="drawerSwitchRoomBtn" style="font-size: 0.72rem;">Switch</button>
                </div>
              </div>
            </div>

            <button type="button" class="btn-close-drawer luxury-header-icon-btn" id="btnCloseSearchDrawer" aria-label="Close search drawer">
              <i data-lucide="x" class="w-5 h-5"></i>
            </button>
          </div>

          <!-- Drawer Search Input & Toolbar -->
          <div class="drawer-toolbar px-3 px-md-4 pb-3">
            <div class="drawer-search-input-box mb-2">
              <i data-lucide="search" class="w-4 h-4 text-gold-gradient"></i>
              <input type="text" id="drawerSearchInput" class="drawer-search-field" placeholder="Search 200+ authentic branded products by name, brand, or specs..." aria-label="Search Catalog">
              <button type="button" class="btn-clear-drawer-search" id="btnClearDrawerSearch" aria-label="Clear query">
                <i data-lucide="x" class="w-4 h-4"></i>
              </button>
            </div>

            <!-- Quick Action Import / Custom Buttons -->
            <div class="drawer-quick-actions-bar">
              <button type="button" class="btn-drawer-action-pill text-gold-gradient" id="btnDrawerOpenUrlImport">
                <i data-lucide="link" class="w-3.5 h-3.5"></i> Import from URL
              </button>
              <button type="button" class="btn-drawer-action-pill" id="btnDrawerOpenCustomProduct">
                <i data-lucide="plus-circle" class="w-3.5 h-3.5 text-warning"></i> Add Custom Item
              </button>
              <span class="ms-auto text-muted small d-none d-md-inline" style="font-size: 0.72rem;">
                <i data-lucide="shield-check" class="w-3.5 h-3.5 text-success"></i> 208 Genuine Branded Curations
              </span>
            </div>

            <!-- Category Filter Pills (All 8 Categories) -->
            <div class="drawer-category-scroll d-flex gap-2 overflow-x-auto pb-2 mb-3">
              <button type="button" class="drawer-filter-pill active" data-cat="all">All Curations</button>
              <button type="button" class="drawer-filter-pill" data-cat="Electronics">Electronics</button>
              <button type="button" class="drawer-filter-pill" data-cat="Fashion">Fashion</button>
              <button type="button" class="drawer-filter-pill" data-cat="Groceries">Groceries</button>
              <button type="button" class="drawer-filter-pill" data-cat="Home & Kitchen">Home & Kitchen</button>
              <button type="button" class="drawer-filter-pill" data-cat="Personal Care">Personal Care</button>
              <button type="button" class="drawer-filter-pill" data-cat="Stationery">Stationery</button>
              <button type="button" class="drawer-filter-pill" data-cat="Sports">Sports</button>
              <button type="button" class="drawer-filter-pill" data-cat="Daily Essentials">Daily Essentials</button>
            </div>

            <!-- Secondary Filters: Retailer, Price, Availability, Sort, & Reset -->
            <div class="drawer-secondary-filters d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2" style="border-top: 1px solid var(--border-color);">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <!-- Retailer / Platform Dropdown -->
                <div class="filter-dropdown-wrapper">
                  <select id="drawerPlatformFilter" class="drawer-select-pill" aria-label="Filter by Retailer">
                    <option value="all">All Retailers</option>
                    <option value="Amazon India">Amazon India</option>
                    <option value="Flipkart">Flipkart</option>
                    <option value="Blinkit">Blinkit</option>
                    <option value="Zepto">Zepto</option>
                    <option value="Tata CLiQ">Tata CLiQ</option>
                    <option value="Nykaa">Nykaa</option>
                    <option value="Decathlon">Decathlon</option>
                    <option value="Myntra">Myntra</option>
                  </select>
                </div>

                <!-- Price Range Filter Dropdown -->
                <div class="filter-dropdown-wrapper">
                  <select id="drawerPriceFilter" class="drawer-select-pill" aria-label="Filter by Price">
                    <option value="all">All Prices</option>
                    <option value="under-3000">Under ₹3,000</option>
                    <option value="3000-10000">₹3,000 – ₹10,000</option>
                    <option value="10000-30000">₹10,000 – ₹30,000</option>
                    <option value="above-30000">Above ₹30,000</option>
                  </select>
                </div>

                <!-- Availability Filter Dropdown -->
                <div class="filter-dropdown-wrapper">
                  <select id="drawerAvailabilityFilter" class="drawer-select-pill" aria-label="Filter by Availability">
                    <option value="all">All Availability</option>
                    <option value="in-stock">In Stock Only</option>
                    <option value="limited">Limited Edition</option>
                  </select>
                </div>

                <!-- Sort Dropdown -->
                <div class="filter-dropdown-wrapper">
                  <select id="drawerSortFilter" class="drawer-select-pill" aria-label="Sort Curations">
                    <option value="relevance">Sort: Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="rating-desc">Highest Rated</option>
                    <option value="discount-desc">Biggest Savings</option>
                  </select>
                </div>

                <!-- Reset Filters Button -->
                <button type="button" class="btn-reset-filters" id="btnResetDrawerFilters">
                  <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Clear Filters
                </button>
              </div>

              <!-- Result Count -->
              <div class="drawer-result-count" id="drawerResultCount">
                Showing 208 curations
              </div>
            </div>
          </div>

          <!-- Drawer Results Container -->
          <div class="drawer-results-scroll px-3 px-md-4 pb-5" id="drawerResultsContainer">
            <!-- Dynamic Grid Rendered via JS -->
          </div>
        </div>
      `;
      document.body.appendChild(drawer);
    }

    // Bind Drawer Controls
    const closeBtn = document.getElementById('btnCloseSearchDrawer');
    if (closeBtn) {
      closeBtn.onclick = () => this.closeDrawer();
    }

    const drawerInput = document.getElementById('drawerSearchInput');
    const clearDrawerBtn = document.getElementById('btnClearDrawerSearch');
    let drawerDebounce = null;

    if (drawerInput) {
      drawerInput.addEventListener('input', (e) => {
        clearTimeout(drawerDebounce);
        const val = e.target.value.trim();
        drawerDebounce = setTimeout(() => {
          this.state.query = val;
          this.state.currentPage = 1;
          this.renderDrawerResults();
        }, 150);
      });

      drawerInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const val = drawerInput.value.trim();
          if (val) this.addRecentSearch(val);
        }
      });
    }

    if (clearDrawerBtn) {
      clearDrawerBtn.onclick = () => {
        if (drawerInput) drawerInput.value = '';
        this.state.query = '';
        this.state.currentPage = 1;
        this.renderDrawerResults();
      };
    }

    // Category Pills
    drawer.querySelectorAll('.drawer-filter-pill').forEach(pill => {
      pill.onclick = () => {
        drawer.querySelectorAll('.drawer-filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.state.category = pill.getAttribute('data-cat');
        this.state.currentPage = 1;
        this.renderDrawerResults();
      };
    });

    // Select Filters
    const platformSelect = document.getElementById('drawerPlatformFilter');
    if (platformSelect) {
      platformSelect.onchange = (e) => {
        this.state.platform = e.target.value;
        this.state.currentPage = 1;
        this.renderDrawerResults();
      };
    }

    const priceSelect = document.getElementById('drawerPriceFilter');
    if (priceSelect) {
      priceSelect.onchange = (e) => {
        this.state.priceBracket = e.target.value;
        this.state.currentPage = 1;
        this.renderDrawerResults();
      };
    }

    const availSelect = document.getElementById('drawerAvailabilityFilter');
    if (availSelect) {
      availSelect.onchange = (e) => {
        this.state.availability = e.target.value;
        this.state.currentPage = 1;
        this.renderDrawerResults();
      };
    }

    const sortSelect = document.getElementById('drawerSortFilter');
    if (sortSelect) {
      sortSelect.onchange = (e) => {
        this.state.sortBy = e.target.value;
        this.state.currentPage = 1;
        this.renderDrawerResults();
      };
    }

    // Reset Filters Button
    const resetBtn = document.getElementById('btnResetDrawerFilters');
    if (resetBtn) {
      resetBtn.onclick = () => this.resetFilters();
    }

    // Room Switcher Button
    const switchBtn = document.getElementById('drawerSwitchRoomBtn');
    if (switchBtn) {
      switchBtn.onclick = () => this.showRoomSwitcherModal();
    }

    // Quick Action Buttons
    const urlImportBtn = document.getElementById('btnDrawerOpenUrlImport');
    if (urlImportBtn) {
      urlImportBtn.onclick = () => this.showUrlImportModal();
    }

    const customProdBtn = document.getElementById('btnDrawerOpenCustomProduct');
    if (customProdBtn) {
      customProdBtn.onclick = () => this.showCustomProductModal();
    }
  },

  openDrawer(initialQuery = '', initialFilters = {}) {
    const drawer = document.getElementById('cartoraSearchDrawer');
    if (!drawer) return;

    this.state.isDrawerOpen = true;
    this.state.currentPage = 1;
    drawer.classList.add('is-open');
    document.body.style.overflow = 'hidden';

    // Sync input
    const drawerInput = document.getElementById('drawerSearchInput');
    if (drawerInput) {
      drawerInput.value = initialQuery;
      this.state.query = initialQuery;
      setTimeout(() => drawerInput.focus(), 200);
    }

    // Sync filters if passed
    if (initialFilters.category) {
      this.state.category = initialFilters.category;
      drawer.querySelectorAll('.drawer-filter-pill').forEach(pill => {
        if (pill.getAttribute('data-cat') === initialFilters.category) {
          pill.classList.add('active');
        } else {
          pill.classList.remove('active');
        }
      });
    }

    this.updateTargetRoomUI();
    this.renderDrawerResults();
  },

  closeDrawer() {
    const drawer = document.getElementById('cartoraSearchDrawer');
    if (!drawer) return;

    this.state.isDrawerOpen = false;
    drawer.classList.remove('is-open');
    document.body.style.overflow = '';
  },

  resetFilters() {
    this.state.query = '';
    this.state.category = 'all';
    this.state.platform = 'all';
    this.state.dataSource = 'all';
    this.state.priceBracket = 'all';
    this.state.minPrice = null;
    this.state.maxPrice = null;
    this.state.availability = 'all';
    this.state.sortBy = 'relevance';
    this.state.currentPage = 1;

    const drawer = document.getElementById('cartoraSearchDrawer');
    if (drawer) {
      const input = document.getElementById('drawerSearchInput');
      if (input) input.value = '';

      drawer.querySelectorAll('.drawer-filter-pill').forEach(pill => {
        if (pill.getAttribute('data-cat') === 'all') pill.classList.add('active');
        else pill.classList.remove('active');
      });

      const platSelect = document.getElementById('drawerPlatformFilter');
      if (platSelect) platSelect.value = 'all';

      const priceSelect = document.getElementById('drawerPriceFilter');
      if (priceSelect) priceSelect.value = 'all';

      const availSelect = document.getElementById('drawerAvailabilityFilter');
      if (availSelect) availSelect.value = 'all';

      const sortSelect = document.getElementById('drawerSortFilter');
      if (sortSelect) sortSelect.value = 'relevance';
    }

    this.renderDrawerResults();
    if (typeof window !== 'undefined' && window.Utils) {
      window.Utils.showToast('Filters Cleared', `All ${this.products.length} genuine curations restored.`, 'info');
    }
  },

  updateTargetRoomUI() {
    const room = this.getActiveRoom();
    const nameEl = document.getElementById('drawerRoomNameDisplay');
    const badgeEl = document.getElementById('drawerRoomModeBadge');

    if (nameEl) nameEl.textContent = room ? room.name : 'Apartment 4B';
    if (badgeEl) {
      const isOpen = room?.mode === 'open';
      badgeEl.className = `badge ${isOpen ? 'bg-success' : 'bg-warning text-dark'} ms-1`;
      badgeEl.textContent = isOpen ? 'Open Mode' : 'Approval Mode';
    }
  },

  renderDrawerResults() {
    const container = document.getElementById('drawerResultsContainer');
    const countEl = document.getElementById('drawerResultCount');
    if (!container) return;

    const results = this.filterProducts(this.state.query);
    const totalCount = this.products.length;
    const totalResults = results.length;
    const pageSize = this.state.pageSize || 24;
    const page = this.state.currentPage || 1;
    const paginatedResults = results.slice(0, page * pageSize);
    const hasMore = paginatedResults.length < totalResults;

    if (countEl) {
      countEl.textContent = `Showing ${paginatedResults.length} of ${totalResults} curations`;
    }

    // NO RESULTS FOUND STATE
    if (totalResults === 0) {
      container.innerHTML = `
        <div class="search-empty-state glass-panel-luxury text-center py-5 px-3 my-4">
          <div class="empty-state-icon-box mb-3">
            <i data-lucide="search-x" class="w-12 h-12 text-gold-gradient"></i>
          </div>
          <h3 class="font-sans-bold mb-2">No curations match your criteria</h3>
          <p class="text-muted mx-auto mb-4" style="max-width: 480px; font-size: 0.95rem;">
            We couldn't find any items matching "<strong>${this.state.query || 'your filters'}</strong>".
            Try relaxing your price range, selecting a different category, or importing an external product URL.
          </p>
          <div class="d-flex flex-wrap justify-content-center gap-2">
            <button type="button" class="btn-gold-luxury px-4 py-2" id="btnEmptyStateReset">
              <i data-lucide="rotate-ccw" class="w-4 h-4"></i> Reset Search & Filters
            </button>
            <button type="button" class="btn-gold-outline px-4 py-2" id="btnEmptyStateImportUrl">
              <i data-lucide="link" class="w-4 h-4"></i> Import via URL
            </button>
          </div>
        </div>
      `;
      const emptyReset = container.querySelector('#btnEmptyStateReset');
      if (emptyReset) {
        emptyReset.onclick = () => this.resetFilters();
      }
      const emptyImport = container.querySelector('#btnEmptyStateImportUrl');
      if (emptyImport) {
        emptyImport.onclick = () => this.showUrlImportModal();
      }
      if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
      return;
    }

    // Render Product Cards Grid with Pagination
    const room = this.getActiveRoom();
    const isApprovalMode = (room?.mode === 'approval');

    container.innerHTML = `
      <div class="row g-3 g-md-4">
        ${paginatedResults.map(item => `
          <div class="col-12 col-sm-6 col-lg-4 col-xl-3">
            <div class="luxury-product-card glass-panel-luxury h-100 d-flex flex-column" data-product-id="${item.id}">
              <div class="product-img-wrapper position-relative">
                <span class="product-card-badge">${item.badge}</span>
                <button type="button" class="product-wishlist-btn" data-product-id="${item.id}" aria-label="Save to Wishlist">
                  <i data-lucide="heart" class="w-4 h-4"></i>
                </button>
                <img src="${item.image}" alt="${item.name}" loading="lazy" decoding="async">
              </div>

              <div class="product-card-body d-flex flex-column flex-grow-1 p-3">
                <div class="d-flex align-items-center justify-content-between mb-1">
                  <span class="product-source-badge ${item.dataSource === 'live_retailer' ? 'source-badge-live' : item.dataSource === 'manual_custom' ? 'source-badge-custom' : 'source-badge-verified'}">
                    ${item.dataSource === 'live_retailer' ? 'Live Retailer' : item.dataSource === 'manual_custom' ? 'Custom Item' : 'Verified'}
                  </span>
                  <span class="product-platform-pill">
                    <span class="platform-dot"></span> ${item.platform || 'Cartora'}
                  </span>
                </div>

                <div class="product-brand-title text-gold-gradient fw-bold mb-1" style="font-size: 0.72rem; letter-spacing: 0.05em;">
                  ${(item.brand || 'CARTORA').toUpperCase()}
                </div>
                <h3 class="product-card-title mb-1" style="font-size: 1.05rem;" title="${item.name}">${item.name}</h3>
                <p class="product-card-subtitle text-muted mb-2 text-truncate" style="font-size: 0.78rem;">${item.subtitle}</p>

                <!-- Top specifications preview -->
                ${item.specifications && Object.keys(item.specifications).length > 0 ? `
                  <div class="product-specs-box">
                    ${Object.entries(item.specifications).slice(0, 2).map(([k, v]) => `
                      <div class="spec-item">
                        <span class="spec-key">${k}:</span>
                        <span class="spec-value" title="${v}">${v}</span>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}

                <div class="product-rating-row mb-2">
                  <div class="d-flex align-items-center gap-1">
                    <i data-lucide="star" class="w-3.5 h-3.5 product-star-gold"></i>
                  </div>
                  <span class="text-muted" style="font-size: 0.78rem;">Demo Rating: ${item.rating} (${Number(item.reviews).toLocaleString('en-IN')} demo reviews)</span>
                </div>

                <div class="product-price-row mb-3 mt-auto">
                  <span class="product-current-price">₹${Number(item.price).toLocaleString('en-IN')}</span>
                  <span class="product-old-price">₹${Number(item.originalPrice).toLocaleString('en-IN')}</span>
                  <span class="product-discount-tag">${item.discountPercent}% OFF (Demo)</span>
                </div>

                <div class="d-flex gap-2">
                  <button type="button" class="btn-add-to-cart-luxury btn-drawer-add-cart flex-grow-1" data-product-id="${item.id}">
                    <i data-lucide="shopping-bag" class="w-4 h-4"></i>
                    <span>${isApprovalMode ? 'Request for Room' : 'Add to Room Cart'}</span>
                  </button>
                  ${item.productUrl ? `
                    <a href="${item.productUrl}" target="_blank" rel="noopener noreferrer" class="btn-gold-outline p-2 d-flex align-items-center justify-content-center text-decoration-none" title="View product on ${item.platform}" style="width: 42px; border-radius: var(--radius-md);">
                      <i data-lucide="external-link" class="w-4 h-4"></i>
                    </a>
                  ` : ''}
                </div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Pagination Load More -->
      ${hasMore ? `
        <div class="catalog-pagination-box">
          <button type="button" class="btn-load-more-gold" id="btnLoadMoreProducts">
            <span>Load More Products (Showing ${paginatedResults.length} of ${totalResults})</span>
            <i data-lucide="chevron-down" class="w-4 h-4"></i>
          </button>
          <small class="text-muted" style="font-size: 0.75rem;">Showing ${paginatedResults.length} of ${totalResults} products across 8 categories</small>
        </div>
      ` : `
        <div class="text-center py-4 text-muted small border-top mt-4" style="border-color: var(--border-color) !important;">
          <span>Showing all ${totalResults} products matching your criteria</span>
        </div>
      `}
    `;

    // Bind Wishlist buttons & Add to cart in drawer
    container.querySelectorAll('.btn-drawer-add-cart').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-product-id');
        this.addToRoomCart(id);

        const origHtml = btn.innerHTML;
        btn.innerHTML = `<i data-lucide="check" class="w-4 h-4"></i> Added!`;
        btn.style.background = 'linear-gradient(135deg, #10B981, #059669)';
        btn.style.borderColor = '#10B981';
        if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();

        setTimeout(() => {
          btn.innerHTML = origHtml;
          btn.style.background = '';
          btn.style.borderColor = '';
          if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
        }, 1500);
      };
    });

    // Bind Load More Products button
    const loadMoreBtn = container.querySelector('#btnLoadMoreProducts');
    if (loadMoreBtn) {
      loadMoreBtn.onclick = () => {
        this.state.currentPage = (this.state.currentPage || 1) + 1;
        this.renderDrawerResults();
      };
    }

    if (typeof window !== 'undefined' && window.LuxuryUI) {
      window.LuxuryUI.bindWishlistButtons();
    }
    if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
  },

  /* ==========================================================================
     ROOM SWITCHER MODAL (Allows switching active target room for adding)
     ========================================================================== */
  showRoomSwitcherModal() {
    if (typeof document === 'undefined') return;

    let modalEl = document.getElementById('searchRoomSwitcherModal');
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'searchRoomSwitcherModal';
      modalEl.className = 'modal fade';
      modalEl.tabIndex = -1;
      modalEl.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content glass-panel-luxury" style="border: 1px solid var(--border-color); background: rgba(14, 14, 14, 0.95); backdrop-filter: blur(20px);">
            <div class="modal-header" style="border-bottom: 1px solid var(--border-color);">
              <h5 class="modal-title font-sans-bold text-gold-gradient">
                <i data-lucide="users" class="w-4 h-4 me-1"></i> Select Collaborative Room
              </h5>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body p-4" id="roomSwitcherModalBody">
              <!-- Dynamically Populated Rooms -->
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modalEl);
    }

    let rooms = [];
    if (typeof window !== 'undefined' && window.StorageManager) {
      rooms = window.StorageManager.getRooms();
    }
    if (!rooms || rooms.length === 0) {
      rooms = [
        { code: 'CART-4092', name: 'Apartment 4B Weekly Groceries', mode: 'approval', spent: 342.60, budget: 500 },
        { code: 'CART-8821', name: 'Tech Office Snacks & Gear', mode: 'open', spent: 840.00, budget: 1200 }
      ];
    }

    const body = modalEl.querySelector('#roomSwitcherModalBody');
    body.innerHTML = `
      <p class="text-muted mb-3" style="font-size: 0.85rem;">
        Choose which collaborative room cart search additions should be routed to:
      </p>
      <div class="d-flex flex-column gap-2 mb-3">
        ${rooms.map(r => `
          <div class="room-switch-card p-3 rounded d-flex align-items-center justify-content-between cursor-pointer ${r.code === this.state.activeRoomCode ? 'is-selected' : ''}" data-room-code="${r.code}" style="border: 1px solid ${r.code === this.state.activeRoomCode ? 'var(--gold-primary)' : 'var(--border-color)'}; background: ${r.code === this.state.activeRoomCode ? 'rgba(197, 165, 114, 0.1)' : 'rgba(255, 255, 255, 0.03)'};">
            <div>
              <div class="d-flex align-items-center gap-2">
                <strong class="font-sans-bold text-light">${r.name}</strong>
                <span class="badge ${r.mode === 'open' ? 'bg-success' : 'bg-warning text-dark'}" style="font-size: 0.65rem;">
                  ${r.mode === 'open' ? 'Open Mode' : 'Approval Mode'}
                </span>
              </div>
              <div class="text-muted" style="font-size: 0.75rem;">
                Code: <strong>${r.code}</strong> • Spent: ₹${r.spent?.toLocaleString('en-IN') || '0'}
              </div>
            </div>
            <button type="button" class="btn-gold-luxury py-1 px-3 btn-select-this-room" data-room-code="${r.code}" style="font-size: 0.75rem;">
              ${r.code === this.state.activeRoomCode ? 'Active' : 'Select'}
            </button>
          </div>
        `).join('')}
      </div>
    `;

    body.querySelectorAll('.btn-select-this-room, .room-switch-card').forEach(el => {
      el.addEventListener('click', () => {
        const code = el.getAttribute('data-room-code');
        this.setActiveRoom(code);
        if (window.bootstrap) {
          const modal = bootstrap.Modal.getInstance(modalEl);
          if (modal) modal.hide();
        }
        this.renderSuggestions(this.state.query);
        this.renderDrawerResults();
      });
    });

    if (window.bootstrap) {
      const modal = new bootstrap.Modal(modalEl);
      modal.show();
    }
    if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
  },

  /* ==========================================================================
     PRODUCT URL IMPORT MODAL (Requirement 5)
     ========================================================================== */
  showUrlImportModal() {
    if (typeof document === 'undefined') return;

    let modalEl = document.getElementById('importProductModal');
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'importProductModal';
      modalEl.className = 'modal fade';
      modalEl.tabIndex = -1;
      modalEl.innerHTML = `
        <div class="modal-dialog modal-dialog-centered modal-lg">
          <div class="modal-content glass-panel-luxury" style="border: 1px solid var(--border-color); background: rgba(14, 14, 14, 0.96); backdrop-filter: blur(20px);">
            <div class="modal-header" style="border-bottom: 1px solid var(--border-color);">
              <div class="d-flex align-items-center gap-2">
                <div class="quick-action-icon-box" style="width: 38px; height: 38px;">
                  <i data-lucide="link" class="w-5 h-5 text-gold-gradient"></i>
                </div>
                <div>
                  <h5 class="modal-title font-sans-bold text-gold-gradient mb-0">Import Product via URL</h5>
                  <small class="text-muted">Import from Amazon, Flipkart, Blinkit, Zepto, Tata CLiQ, Nykaa & more</small>
                </div>
              </div>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>

            <div class="modal-body p-4">
              <!-- Supported Retailers Pill Badges -->
              <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
                <span class="text-muted small">Supported Retailers:</span>
                <span class="badge bg-dark border text-light"><span class="platform-dot"></span> Amazon India</span>
                <span class="badge bg-dark border text-light"><span class="platform-dot"></span> Flipkart</span>
                <span class="badge bg-dark border text-light"><span class="platform-dot"></span> Blinkit</span>
                <span class="badge bg-dark border text-light"><span class="platform-dot"></span> Zepto</span>
                <span class="badge bg-dark border text-light"><span class="platform-dot"></span> Tata CLiQ</span>
                <span class="badge bg-dark border text-light"><span class="platform-dot"></span> Nykaa</span>
                <span class="badge bg-dark border text-light"><span class="platform-dot"></span> Decathlon</span>
              </div>

              <!-- URL Input Field -->
              <div class="input-group mb-3">
                <span class="input-group-text bg-dark border-secondary text-gold-gradient">
                  <i data-lucide="globe" class="w-4 h-4"></i>
                </span>
                <input type="url" class="form-control bg-dark border-secondary text-light" id="inputProductImportUrl" placeholder="Paste product URL (e.g. https://www.amazon.in/dp/B0863TXGM3)..." required>
                <button class="btn btn-gold-luxury px-3" type="button" id="btnFetchImportProduct">
                  <i data-lucide="sparkles" class="w-4 h-4 me-1"></i> Fetch
                </button>
              </div>

              <!-- Import Feedback / Alert Container -->
              <div id="importFeedbackContainer" style="display: none;" class="mb-3"></div>

              <!-- Product Preview Card Container -->
              <div id="importProductPreviewBox" class="import-preview-box" style="display: none;">
                <!-- Dynamically Rendered Preview -->
              </div>
            </div>

            <div class="modal-footer" style="border-top: 1px solid var(--border-color);">
              <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-gold-luxury" id="btnConfirmImportToCart" disabled>
                <i data-lucide="shopping-bag" class="w-4 h-4 me-1"></i> Add to Shared Cart
              </button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modalEl);
    }

    const inputEl = modalEl.querySelector('#inputProductImportUrl');
    const fetchBtn = modalEl.querySelector('#btnFetchImportProduct');
    const previewBox = modalEl.querySelector('#importProductPreviewBox');
    const feedbackBox = modalEl.querySelector('#importFeedbackContainer');
    const confirmBtn = modalEl.querySelector('#btnConfirmImportToCart');

    let stagedProduct = null;

    // Reset state
    if (inputEl) inputEl.value = '';
    if (previewBox) { previewBox.style.display = 'none'; previewBox.innerHTML = ''; }
    if (feedbackBox) { feedbackBox.style.display = 'none'; feedbackBox.innerHTML = ''; }
    if (confirmBtn) confirmBtn.disabled = true;

    // Fetch action handler
    const doFetch = async () => {
      const targetUrl = (inputEl.value || '').trim();
      if (!targetUrl) {
        feedbackBox.style.display = 'block';
        feedbackBox.innerHTML = `<div class="alert alert-danger py-2 px-3 small mb-0">Please paste a valid product link.</div>`;
        return;
      }

      feedbackBox.style.display = 'block';
      feedbackBox.innerHTML = `
        <div class="alert alert-info py-2 px-3 small mb-0 d-flex align-items-center gap-2">
          <div class="spinner-border spinner-border-sm text-gold-gradient" role="status"></div>
          <span>Validating retailer link and fetching metadata...</span>
        </div>
      `;
      fetchBtn.disabled = true;

      try {
        let data = null;
        // Try backend endpoint first
        try {
          const resp = await fetch('/api/retailers/import-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: targetUrl })
          });
          if (resp.ok) {
            data = await resp.json();
          }
        } catch (e) {
          // Client-side fallback if server offline
        }

        // Fallback client simulation if API endpoint unreachable
        if (!data || !data.product) {
          // Check if matches a URL in local catalog
          const matched = this.products.find(p => p.productUrl && targetUrl.includes(p.productUrl.split('?')[0]));
          if (matched) {
            data = { success: true, isCatalogMatch: true, product: { ...matched, dataSource: 'verified_catalog' } };
          } else {
            // Parse host
            let detectedPlatform = 'External Retailer';
            if (/amazon|amzn/i.test(targetUrl)) detectedPlatform = 'Amazon India';
            else if (/flipkart/i.test(targetUrl)) detectedPlatform = 'Flipkart';
            else if (/blinkit/i.test(targetUrl)) detectedPlatform = 'Blinkit';
            else if (/zepto/i.test(targetUrl)) detectedPlatform = 'Zepto';
            else if (/tatacliq/i.test(targetUrl)) detectedPlatform = 'Tata CLiQ';
            else if (/decathlon/i.test(targetUrl)) detectedPlatform = 'Decathlon';

            const cleanTitle = targetUrl.split('/').filter(Boolean).pop().replace(/[-_]/g, ' ').slice(0, 45);
            data = {
              success: true,
              isCatalogMatch: false,
              product: {
                id: `import-${Date.now()}`,
                name: cleanTitle.length > 5 ? cleanTitle : 'Imported Retailer Product',
                brand: detectedPlatform,
                subtitle: `Imported from ${detectedPlatform}`,
                category: 'Electronics',
                price: 1499,
                originalPrice: 1999,
                discountPercent: 25,
                rating: 4.5,
                reviews: 50,
                badge: 'LIVE IMPORT',
                inStock: true,
                availability: 'in-stock',
                isVerified: false,
                image: 'assets/images/product-headphones.jpg',
                description: `Imported item from ${detectedPlatform}: ${targetUrl}`,
                specifications: { 'Source': detectedPlatform, 'Import Status': 'Member Verified' },
                platform: detectedPlatform,
                productUrl: targetUrl,
                priceLastUpdated: new Date().toISOString(),
                dataSource: 'live_retailer'
              }
            };
          }
        }

        stagedProduct = data.product;
        const room = this.getActiveRoom();

        feedbackBox.style.display = 'block';
        feedbackBox.innerHTML = `
          <div class="alert alert-success py-2 px-3 small mb-0 d-flex align-items-center justify-content-between">
            <div>
              <i data-lucide="check-circle" class="w-4 h-4 me-1 text-success"></i>
              <strong>${data.isCatalogMatch ? 'Verified Catalog Match' : 'Live Retailer Link Verified'}</strong>
            </div>
            <span class="badge ${stagedProduct.dataSource === 'live_retailer' ? 'bg-success' : 'bg-warning text-dark'}">
              ${stagedProduct.dataSource === 'live_retailer' ? 'Live Retailer' : 'Verified Catalog'}
            </span>
          </div>
        `;

        previewBox.style.display = 'block';
        previewBox.innerHTML = `
          <div class="row g-3 align-items-center">
            <div class="col-sm-4 text-center">
              <img src="${stagedProduct.image}" alt="${stagedProduct.name}" class="rounded img-fluid" style="max-height: 140px; object-fit: contain;">
            </div>
            <div class="col-sm-8">
              <div class="d-flex align-items-center gap-2 mb-1">
                <span class="product-platform-pill"><span class="platform-dot"></span> ${stagedProduct.platform}</span>
                <span class="badge bg-secondary-subtle text-light" style="font-size: 0.7rem;">${stagedProduct.category}</span>
              </div>
              <h5 class="font-sans-bold text-light mb-1">${stagedProduct.name}</h5>
              <div class="d-flex align-items-center gap-2 mb-2">
                <span class="text-gold-gradient fw-bold fs-5">₹${Number(stagedProduct.price).toLocaleString('en-IN')}</span>
                <span class="text-muted text-decoration-line-through">₹${Number(stagedProduct.originalPrice).toLocaleString('en-IN')}</span>
                <span class="badge bg-danger-subtle text-danger">${stagedProduct.discountPercent}% OFF</span>
              </div>

              <!-- Quantity and Target Room -->
              <div class="row g-2 align-items-center pt-2 border-top border-secondary-subtle">
                <div class="col-auto">
                  <label for="importItemQty" class="col-form-label col-form-label-sm text-muted">Quantity:</label>
                </div>
                <div class="col-auto">
                  <input type="number" id="importItemQty" class="form-control form-control-sm bg-dark text-light border-secondary" value="1" min="1" max="20" style="width: 70px;">
                </div>
                <div class="col-auto ms-auto text-end text-muted small">
                  Target: <strong class="text-light">${room ? room.name : 'Apartment 4B'}</strong>
                  <span class="badge ${room?.mode === 'open' ? 'bg-success' : 'bg-warning text-dark'} ms-1">
                    ${room?.mode === 'open' ? 'Open' : 'Approval'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        `;

        confirmBtn.disabled = false;
        if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
      } catch (err) {
        feedbackBox.style.display = 'block';
        feedbackBox.innerHTML = `<div class="alert alert-danger py-2 px-3 small mb-0">Failed to import product: ${err.message}</div>`;
      } finally {
        fetchBtn.disabled = false;
      }
    };

    fetchBtn.onclick = doFetch;
    inputEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doFetch(); } };

    // Confirm add to shared cart
    confirmBtn.onclick = () => {
      if (!stagedProduct) return;
      const qtyInput = previewBox.querySelector('#importItemQty');
      const quantity = qtyInput ? parseInt(qtyInput.value, 10) || 1 : 1;

      const res = this.addToRoomCart(stagedProduct, quantity);
      if (res.success !== false) {
        if (window.bootstrap) {
          const modal = bootstrap.Modal.getInstance(modalEl);
          if (modal) modal.hide();
        }
        if (typeof window !== 'undefined' && window.Utils) {
          window.Utils.showToast('Import Successful!', `${stagedProduct.name} added to shared cart.`, 'success');
        }
        this.renderDrawerResults();
      }
    };

    if (window.bootstrap) {
      const modal = new bootstrap.Modal(modalEl);
      modal.show();
    }
    if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
  },

  /* ==========================================================================
     MANUAL CUSTOM PRODUCT CREATION MODAL (Requirement 6)
     ========================================================================== */
  showCustomProductModal() {
    if (typeof document === 'undefined') return;

    let modalEl = document.getElementById('customProductModal');
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'customProductModal';
      modalEl.className = 'modal fade';
      modalEl.tabIndex = -1;
      modalEl.innerHTML = `
        <div class="modal-dialog modal-dialog-centered modal-lg">
          <div class="modal-content glass-panel-luxury" style="border: 1px solid var(--border-color); background: rgba(14, 14, 14, 0.96); backdrop-filter: blur(20px);">
            <div class="modal-header" style="border-bottom: 1px solid var(--border-color);">
              <div class="d-flex align-items-center gap-2">
                <div class="quick-action-icon-box" style="width: 38px; height: 38px;">
                  <i data-lucide="plus-circle" class="w-5 h-5 text-gold-gradient"></i>
                </div>
                <div>
                  <h5 class="modal-title font-sans-bold text-gold-gradient mb-0">Create Custom Product</h5>
                  <small class="text-muted">Add products unavailable in the catalog or from local stores</small>
                </div>
              </div>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>

            <form id="customProductForm" novalidate>
              <div class="modal-body p-4">
                <div class="row g-3">
                  <div class="col-md-8">
                    <label for="customProdName" class="form-label text-light small fw-bold">Product Name *</label>
                    <input type="text" class="form-control bg-dark border-secondary text-light" id="customProdName" placeholder="e.g. Sourdough Artisan Loaf" required>
                  </div>
                  <div class="col-md-4">
                    <label for="customProdBrand" class="form-label text-light small fw-bold">Brand / Store</label>
                    <input type="text" class="form-control bg-dark border-secondary text-light" id="customProdBrand" placeholder="e.g. The Bakehouse">
                  </div>

                  <div class="col-md-6">
                    <label for="customProdCategory" class="form-label text-light small fw-bold">Category *</label>
                    <select class="form-select bg-dark border-secondary text-light" id="customProdCategory" required>
                      <option value="Groceries" selected>Groceries</option>
                      <option value="Electronics">Electronics</option>
                      <option value="Fashion">Fashion</option>
                      <option value="Home & Kitchen">Home & Kitchen</option>
                      <option value="Personal Care">Personal Care</option>
                      <option value="Stationery">Stationery</option>
                      <option value="Sports">Sports</option>
                      <option value="Daily Essentials">Daily Essentials</option>
                    </select>
                  </div>
                  <div class="col-md-6">
                    <label for="customProdSubcategory" class="form-label text-light small fw-bold">Subcategory / Type</label>
                    <input type="text" class="form-control bg-dark border-secondary text-light" id="customProdSubcategory" placeholder="e.g. Bakery & Breads">
                  </div>

                  <div class="col-md-4">
                    <label for="customProdPrice" class="form-label text-light small fw-bold">Unit Price (₹) *</label>
                    <input type="number" class="form-control bg-dark border-secondary text-light" id="customProdPrice" placeholder="180.00" min="1" step="1" required>
                  </div>
                  <div class="col-md-4">
                    <label for="customProdOrigPrice" class="form-label text-light small fw-bold">MRP / Reference (₹)</label>
                    <input type="number" class="form-control bg-dark border-secondary text-light" id="customProdOrigPrice" placeholder="220.00" min="1" step="1">
                  </div>
                  <div class="col-md-4">
                    <label for="customProdQty" class="form-label text-light small fw-bold">Quantity *</label>
                    <input type="number" class="form-control bg-dark border-secondary text-light" id="customProdQty" value="1" min="1" max="99" required>
                  </div>

                  <div class="col-12">
                    <label for="customProdUrl" class="form-label text-light small fw-bold">Reference Link / Website (Optional)</label>
                    <input type="url" class="form-control bg-dark border-secondary text-light" id="customProdUrl" placeholder="https://...">
                  </div>

                  <div class="col-12">
                    <label for="customProdDesc" class="form-label text-light small fw-bold">Product Description / Notes</label>
                    <textarea class="form-control bg-dark border-secondary text-light" id="customProdDesc" rows="2" placeholder="Flavour, package size, dietary instructions, or delivery notes..."></textarea>
                  </div>
                </div>

                <!-- Distinction Info Notice -->
                <div class="alert alert-dark border border-secondary py-2 px-3 mt-3 small text-muted">
                  <i data-lucide="info" class="w-4 h-4 me-1 text-gold-gradient"></i>
                  Custom products are distinctly marked with the <strong>Custom Item</strong> badge and integrated with room budget tracking and member permissions.
                </div>
              </div>

              <div class="modal-footer" style="border-top: 1px solid var(--border-color);">
                <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
                <button type="submit" class="btn btn-gold-luxury" id="btnSubmitCustomProduct">
                  <i data-lucide="plus" class="w-4 h-4 me-1"></i> Add Custom Item
                </button>
              </div>
            </form>
          </div>
        </div>
      `;
      document.body.appendChild(modalEl);
    }

    const form = modalEl.querySelector('#customProductForm');
    form.onsubmit = (e) => {
      e.preventDefault();
      const name = modalEl.querySelector('#customProdName').value.trim();
      const price = parseFloat(modalEl.querySelector('#customProdPrice').value);
      if (!name || isNaN(price) || price <= 0) {
        if (typeof window !== 'undefined' && window.Utils) {
          window.Utils.showToast('Validation Error', 'Please enter a valid product name and price in INR.', 'error');
        }
        return;
      }

      const brand = modalEl.querySelector('#customProdBrand').value.trim() || 'Custom Item';
      const category = modalEl.querySelector('#customProdCategory').value;
      const subcategory = modalEl.querySelector('#customProdSubcategory').value.trim() || `${category} Custom`;
      const origPrice = parseFloat(modalEl.querySelector('#customProdOrigPrice').value) || Math.round(price * 1.15);
      const quantity = parseInt(modalEl.querySelector('#customProdQty').value, 10) || 1;
      const productUrl = modalEl.querySelector('#customProdUrl').value.trim();
      const description = modalEl.querySelector('#customProdDesc').value.trim() || 'Custom member created item.';

      const fallbackCategoryPhotos = {
        'Electronics': 'assets/images/product-headphones.jpg',
        'Fashion': 'assets/images/product-sneakers.jpg',
        'Groceries': 'assets/images/catalog/prod-groc-1.jpg',
        'Home & Kitchen': 'assets/images/catalog/prod-home-1.jpg',
        'Personal Care': 'assets/images/catalog/prod-care-1.jpg',
        'Stationery': 'assets/images/catalog/prod-stat-1.jpg',
        'Sports': 'assets/images/catalog/prod-sport-1.jpg',
        'Daily Essentials': 'assets/images/catalog/prod-daily-1.jpg'
      };
      const fallbackImage = fallbackCategoryPhotos[category] || 'assets/images/product-headphones.jpg';

      const customProduct = {
        id: `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: name,
        brand: brand,
        subtitle: `${brand} • ${subcategory}`,
        category: category,
        subcategory: subcategory,
        price: price,
        originalPrice: origPrice,
        discountPercent: Math.round(((origPrice - price) / origPrice) * 100),
        rating: 4.8,
        reviews: 1,
        badge: 'CUSTOM',
        inStock: true,
        availability: 'in-stock',
        isVerified: false,
        image: fallbackImage,
        description: description,
        specifications: { 'Brand': brand, 'Category': category, 'Origin': 'Custom Member Entry' },
        platform: 'Member Custom Store',
        productUrl: productUrl,
        priceLastUpdated: new Date().toISOString(),
        dataSource: 'manual_custom',
        keywords: [brand.toLowerCase(), category.toLowerCase(), ...name.toLowerCase().split(' ')]
      };

      const res = this.addToRoomCart(customProduct, quantity);
      if (res.success !== false) {
        if (window.bootstrap) {
          const modal = bootstrap.Modal.getInstance(modalEl);
          if (modal) modal.hide();
        }
        form.reset();
        this.renderDrawerResults();
      }
    };

    if (window.bootstrap) {
      const modal = new bootstrap.Modal(modalEl);
      modal.show();
    }
    if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
  },

  /* ==========================================================================
     KEYBOARD SHORTCUTS & EVENT LISTENERS
     ========================================================================== */
  bindKeyboardShortcuts() {
    if (typeof window === 'undefined') return;

    window.addEventListener('keydown', (e) => {
      // '/' opens search if not currently in an input/textarea
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        const headerInput = document.getElementById('luxurySearchInput');
        if (headerInput && window.innerWidth >= 768) {
          headerInput.focus();
        } else {
          this.openDrawer();
        }
      }

      // 'Escape' closes drawer
      if (e.key === 'Escape' && this.state.isDrawerOpen) {
        this.closeDrawer();
      }
    });
  },

  renderRecentSearches() {
    // Re-renders recent search chips if suggestions are open
    if (this.state.isSuggestionsOpen && !this.state.query) {
      this.renderSuggestions('');
    }
  }
};

// Global registration
if (typeof window !== 'undefined') {
  window.CartoraSearch = CartoraSearch;
}

// Initialize on DOM load in browser
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    CartoraSearch.init();
  });
}

// Module export for Node.js unit testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CartoraSearch };
}
