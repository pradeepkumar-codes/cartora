/**
 * CARTORA — SMART SHARED SHOPPING CART CONTROLLER
 * Phase 5: Dynamic Cart Rendering, Multi-Attribute Filtering, Bulk Actions,
 * Free Delivery & Cost Calculator, Duplicate Resolution & Session Finalization
 */

(function (window) {
  'use strict';

  let currentRoomCode = 'CART-4092';
  let activeTab = 'approved'; // 'approved' | 'pending'
  let viewMode = 'list'; // 'list' | 'grid'
  let groupMode = 'none'; // 'none' | 'category' | 'member'
  let selectedItemIds = new Set();
  let duplicateCandidate = null;

  // Filter States
  const filterState = {
    search: '',
    category: 'all',
    member: 'all',
    priority: 'all',
    type: 'all',
    sort: 'recent' // 'recent' | 'price-asc' | 'price-desc'
  };

  /**
   * Initialize Cart Page
   */
  async function initCartPage() {
    // 1. Resolve room code
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code');
    if (codeParam) {
      currentRoomCode = codeParam.trim().toUpperCase();
    } else {
      try {
        const active = sessionStorage.getItem('cartora_active_room_code');
        if (active) currentRoomCode = active.trim().toUpperCase();
      } catch (e) {}
    }

    try {
      sessionStorage.setItem('cartora_active_room_code', currentRoomCode);
    } catch (e) {}

    // 2. Setup event listeners
    window.addEventListener('cartora:cart-updated', () => {
      renderCartPage();
    });
    window.addEventListener('cartora:items-updated', () => {
      renderCartPage();
    });
    window.addEventListener('cartora:rooms-updated', () => {
      renderCartPage();
    });

    // 3. Bind UI event controls
    bindFilterControls();
    bindBulkActionControls();
    bindAddItemModalControls();

    // 4. Connect to Centralized Realtime Engine
    if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.subscribeToRoom === 'function') {
      window.CartoraRealtimeService.subscribeToRoom(currentRoomCode, {
        cart_updated: () => renderCartPage(),
        budget_updated: () => renderCartPage(),
        room_updated: () => renderCartPage(),
        presence_sync: (members) => renderPresenceAvatars(members)
      });
    }

    // 5. Initial Render
    await renderCartPage();

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  /**
   * Render Full Cart Page
   */
  async function renderCartPage() {
    const service = window.CartoraCartService;
    if (!service) return;

    const room = service.getRoom(currentRoomCode);
    const costs = service.calculateCosts(currentRoomCode);

    // 1. Render Header & Room Switcher
    renderHeaderInfo(room);

    // 2. Render Budget & Delivery Progress Bars
    renderProgressBars(room, costs);

    // 3. Render Smart Rule-Based Suggestions
    renderSuggestions(service.getSuggestions(currentRoomCode));

    // 4. Render Cart Items List / Grid
    renderCartItems(costs);

    // 5. Render Cost Calculator Sidebar
    renderOrderSummary(room, costs);

    // 6. Update Tab Counters & Badge Indicators
    updateTabCounters(costs);

    // 7. Update Bulk Action Bar State
    updateBulkActionBar();

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  /**
   * Header Information: Title, Code, Room Mode & Strict/Flexible Badge
   */
  function renderHeaderInfo(room) {
    const labelEl = document.getElementById('activeRoomLabel');
    if (labelEl && room) {
      labelEl.textContent = `${room.name || 'Room'} (${currentRoomCode})`;
    }

    const roomTitleEl = document.getElementById('cartRoomTitle');
    if (roomTitleEl && room) {
      roomTitleEl.textContent = `${room.name || 'Room Shopping Cart'}`;
    }

    const modeBadgeEl = document.getElementById('cartRoomModeBadge');
    if (modeBadgeEl && room) {
      const mode = (room.mode || 'approval').toLowerCase();
      if (mode === 'open') {
        modeBadgeEl.className = 'cartora-badge badge-open';
        modeBadgeEl.innerHTML = '<i data-lucide="zap" class="w-3.5 h-3.5"></i> Open Mode';
      } else {
        modeBadgeEl.className = 'cartora-badge badge-approval';
        modeBadgeEl.innerHTML = '<i data-lucide="shield-check" class="w-3.5 h-3.5"></i> Approval Mode';
      }
    }

    const budgetBadgeEl = document.getElementById('cartBudgetModeBadge');
    if (budgetBadgeEl && room) {
      if (!room.budgetEnabled) {
        budgetBadgeEl.className = 'cartora-badge';
        budgetBadgeEl.style.background = 'var(--bg-subtle)';
        budgetBadgeEl.style.color = 'var(--text-muted)';
        budgetBadgeEl.textContent = 'No Budget Cap';
      } else if (room.budgetMode === 'strict') {
        budgetBadgeEl.className = 'cartora-badge badge-demo';
        budgetBadgeEl.textContent = 'Strict Budget Active';
      } else {
        budgetBadgeEl.className = 'cartora-badge badge-gold';
        budgetBadgeEl.textContent = 'Flexible Budget Active';
      }
    }

    // Lock Indicator
    const lockNoticeEl = document.getElementById('cartLockNotice');
    if (lockNoticeEl) {
      if (room && (room.isLocked || room.lockCartEditing)) {
        lockNoticeEl.classList.remove('d-none');
      } else {
        lockNoticeEl.classList.add('d-none');
      }
    }
  }

  /**
   * Render Active Online Member Presence Avatars
   */
  function renderPresenceAvatars(members) {
    const container = document.getElementById('cartOnlinePresenceContainer');
    if (!container) return;
    if (!Array.isArray(members) || !members.length) {
      container.innerHTML = '';
      return;
    }

    const html = members.slice(0, 5).map(m => {
      const initials = m.avatar || (m.name ? m.name.slice(0, 2).toUpperCase() : 'M');
      const isOwner = m.role === 'owner';
      const borderClass = isOwner ? 'border-warning' : 'border-gold-subtle';
      return `<div class="avatar avatar-xs rounded-circle d-inline-flex align-items-center justify-content-center text-xs fw-bold ${borderClass}" 
                   style="width: 24px; height: 24px; background: rgba(212, 175, 55, 0.2); color: #F5E6C8; border: 1px solid;" 
                   title="${m.name || 'Member'} (${m.role || 'Member'}) - Online">
                ${initials}
              </div>`;
    }).join('');

    const extra = members.length > 5 ? `<span class="small text-muted ms-1">+${members.length - 5}</span>` : '';
    container.innerHTML = `<span class="small text-muted me-1 d-none d-sm-inline">Online:</span> ${html}${extra}`;
  }

  /**
   * Budget & Free Delivery Progress Bars
   */
  function renderProgressBars(room, costs) {
    // Budget Utilization Gauge
    const spentEl = document.getElementById('cartSpentDisplay');
    const budgetEl = document.getElementById('cartBudgetDisplay');
    const remainingEl = document.getElementById('cartRemainingBadge');
    const progressBar = document.getElementById('cartProgressBar');

    if (spentEl) spentEl.textContent = `₹${costs.approvedSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    if (budgetEl) {
      if (costs.budgetEnabled && costs.roomBudget > 0) {
        budgetEl.textContent = `₹${costs.roomBudget.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
      } else {
        budgetEl.textContent = 'No Limit';
      }
    }

    if (remainingEl) {
      if (!costs.budgetEnabled || costs.roomBudget <= 0) {
        remainingEl.textContent = 'Unlimited Budget';
        remainingEl.className = 'cartora-badge badge-gold';
      } else if (costs.remainingBudget < 0) {
        remainingEl.textContent = `₹${Math.abs(costs.remainingBudget).toLocaleString('en-IN', { minimumFractionDigits: 2 })} Over Budget`;
        remainingEl.className = 'cartora-badge text-danger';
        remainingEl.style.background = 'rgba(239, 68, 68, 0.15)';
        remainingEl.style.border = '1px solid rgba(239, 68, 68, 0.4)';
      } else {
        remainingEl.textContent = `₹${costs.remainingBudget.toLocaleString('en-IN', { minimumFractionDigits: 2 })} Remaining`;
        remainingEl.className = 'cartora-badge badge-gold';
        remainingEl.style.background = '';
        remainingEl.style.border = '';
      }
    }

    if (progressBar) {
      progressBar.style.width = `${costs.budgetUtilizationPct}%`;
      if (costs.budgetUtilizationPct >= 100) {
        progressBar.style.background = 'linear-gradient(90deg, #F59E0B 0%, #EF4444 100%)';
      } else if (costs.budgetUtilizationPct >= 80) {
        progressBar.style.background = 'linear-gradient(90deg, #E8D5B5 0%, #F59E0B 100%)';
      } else {
        progressBar.style.background = 'var(--gold-gradient)';
      }
    }

    // Free Delivery Progress Gauge
    const deliveryGauge = document.getElementById('cartDeliveryGauge');
    const deliveryProgress = document.getElementById('cartDeliveryProgress');
    const deliveryLabel = document.getElementById('cartDeliveryLabel');

    if (deliveryProgress) deliveryProgress.style.width = `${costs.freeDeliveryPercent}%`;
    if (deliveryLabel) {
      if (costs.isFreeDeliveryUnlocked) {
        deliveryLabel.innerHTML = '<span class="text-success fw-bold"><i data-lucide="check-circle" class="w-3.5 h-3.5"></i> FREE Delivery Unlocked!</span>';
      } else if (costs.remainingForFreeDelivery > 0) {
        deliveryLabel.innerHTML = `Add <strong>₹${costs.remainingForFreeDelivery.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong> for Free Delivery`;
      }
    }
  }

  /**
   * Smart Rule-Based Suggestions
   */
  function renderSuggestions(suggestions) {
    const container = document.getElementById('cartSuggestionsContainer');
    if (!container) return;

    if (!suggestions || !suggestions.length) {
      container.innerHTML = '';
      container.classList.add('d-none');
      return;
    }

    container.classList.remove('d-none');
    container.innerHTML = `
      <div class="d-flex flex-column gap-2 mb-4">
        ${suggestions.map(s => {
          let badgeClass = 'badge-gold';
          let borderStyle = 'border-color: rgba(232, 213, 181, 0.3);';
          if (s.level === 'warning' || s.level === 'danger') {
            badgeClass = 'bg-warning text-dark';
            borderStyle = 'border-color: rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.08);';
          } else if (s.level === 'success') {
            badgeClass = 'bg-success text-white';
            borderStyle = 'border-color: rgba(16, 185, 129, 0.4); background: rgba(16, 185, 129, 0.08);';
          }

          let actionHtml = '';
          if (s.type === 'lower_price_alternative' && s.alternativeProduct) {
            actionHtml = `
              <button class="btn btn-sm btn-gold-outline py-1 px-2" onclick="swapWithAlternative('${s.currentItemId}', '${s.alternativeProduct.id}')">
                <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i> Switch &amp; Save
              </button>
            `;
          } else if (s.actionFilter) {
            actionHtml = `
              <button class="btn btn-sm btn-gold-outline py-1 px-2" onclick="applyPriorityFilter('${s.actionFilter}')">
                <i data-lucide="filter" class="w-3.5 h-3.5"></i> ${s.actionText || 'Filter'}
              </button>
            `;
          } else if (s.actionText) {
            actionHtml = `
              <button class="btn btn-sm btn-gold-outline py-1 px-2" onclick="if(window.CartoraSearch) window.CartoraSearch.openDrawer();">
                <i data-lucide="plus" class="w-3.5 h-3.5"></i> ${s.actionText}
              </button>
            `;
          }

          return `
            <div class="glass-panel-luxury p-3 rounded-3 d-flex flex-wrap justify-content-between align-items-center gap-3" style="${borderStyle}">
              <div class="d-flex align-items-center gap-3">
                <div class="avatar avatar-sm" style="background: var(--bg-surface-elevated); border: 1px solid var(--border-color); color: var(--gold-primary);">
                  <i data-lucide="${s.type === 'free_delivery' ? 'truck' : s.type === 'budget_recovery' ? 'pie-chart' : s.type === 'lower_price_alternative' ? 'sparkles' : 'info'}" class="w-4 h-4"></i>
                </div>
                <div>
                  <div class="d-flex align-items-center gap-2 mb-0.5">
                    <span class="badge ${badgeClass} rounded-pill" style="font-size: 0.7rem;">${s.title}</span>
                  </div>
                  <p class="small text-secondary mb-0">${s.message}</p>
                </div>
              </div>
              <div>${actionHtml}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  /**
   * Render Filtered & Grouped Cart Items
   */
  function renderCartItems(costs) {
    const service = window.CartoraCartService;
    let items = service.getRoomItems(currentRoomCode, { includeDeleted: false });

    // 1. Filter by active tab (approved vs pending)
    if (activeTab === 'approved') {
      items = items.filter(i => i.status === 'approved');
    } else {
      items = items.filter(i => i.status === 'pending' || i.status === 'changes_requested');
    }

    // 2. Search query filter
    if (filterState.search.trim()) {
      const q = filterState.search.toLowerCase();
      items = items.filter(i => 
        (i.name && i.name.toLowerCase().includes(q)) ||
        (i.brand && i.brand.toLowerCase().includes(q)) ||
        (i.category && i.category.toLowerCase().includes(q)) ||
        (i.notes && i.notes.toLowerCase().includes(q)) ||
        (i.addedBy && i.addedBy.toLowerCase().includes(q))
      );
    }

    // 3. Category filter
    if (filterState.category !== 'all') {
      items = items.filter(i => (i.category || '').toLowerCase() === filterState.category.toLowerCase());
    }

    // 4. Member filter
    if (filterState.member !== 'all') {
      items = items.filter(i => (i.addedBy || '').toLowerCase() === filterState.member.toLowerCase());
    }

    // 5. Priority filter
    if (filterState.priority !== 'all') {
      items = items.filter(i => service.normalizePriority(i.priority) === filterState.priority);
    }

    // 6. Expense type filter
    if (filterState.type !== 'all') {
      if (filterState.type === 'shared') {
        items = items.filter(i => i.expenseType === 'shared' || i.isShared !== false);
      } else if (filterState.type === 'personal') {
        items = items.filter(i => i.expenseType === 'personal' || i.isShared === false);
      }
    }

    // 7. Sorting
    if (filterState.sort === 'price-asc') {
      items.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (filterState.sort === 'price-desc') {
      items.sort((a, b) => Number(b.price) - Number(a.price));
    } else {
      // Recent (newest first)
      items.sort((a, b) => new Date(b.addedAt || b.createdAt || 0) - new Date(a.addedAt || a.createdAt || 0));
    }

    // Render items container or empty state
    const approvedSection = document.getElementById('approvedItemsSection');
    const pendingSection = document.getElementById('pendingItemsSection');
    const emptyState = document.getElementById('cartEmptyState');
    const listContainer = document.getElementById('cartItemsDynamicContainer');

    if (!listContainer) return;

    if (items.length === 0) {
      listContainer.innerHTML = '';
      if (emptyState) emptyState.classList.remove('d-none');
      return;
    }

    if (emptyState) emptyState.classList.add('d-none');

    // Grouping logic: None | Category | Member
    if (groupMode === 'category') {
      const grouped = {};
      items.forEach(i => {
        const cat = i.category || 'General';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(i);
      });

      listContainer.innerHTML = Object.keys(grouped).map(catName => `
        <div class="mb-4">
          <div class="d-flex align-items-center gap-2 mb-2 pb-1 border-bottom border-subtle">
            <span class="cartora-badge badge-gold"><i data-lucide="tag" class="w-3.5 h-3.5"></i> ${catName}</span>
            <span class="text-muted small">(${grouped[catName].length} items)</span>
          </div>
          <div class="${viewMode === 'grid' ? 'row g-3' : 'd-flex flex-column gap-3'}">
            ${grouped[catName].map(item => renderSingleItem(item, viewMode)).join('')}
          </div>
        </div>
      `).join('');
    } else if (groupMode === 'member') {
      const grouped = {};
      items.forEach(i => {
        const member = i.addedBy || 'Alex Rivera';
        if (!grouped[member]) grouped[member] = [];
        grouped[member].push(i);
      });

      listContainer.innerHTML = Object.keys(grouped).map(memberName => `
        <div class="mb-4">
          <div class="d-flex align-items-center gap-2 mb-2 pb-1 border-bottom border-subtle">
            <span class="cartora-badge badge-approval"><i data-lucide="user" class="w-3.5 h-3.5"></i> ${memberName}</span>
            <span class="text-muted small">(${grouped[memberName].length} items)</span>
          </div>
          <div class="${viewMode === 'grid' ? 'row g-3' : 'd-flex flex-column gap-3'}">
            ${grouped[memberName].map(item => renderSingleItem(item, viewMode)).join('')}
          </div>
        </div>
      `).join('');
    } else {
      // Normal flat list/grid
      listContainer.innerHTML = `
        <div class="${viewMode === 'grid' ? 'row g-3' : 'd-flex flex-column gap-3'}">
          ${items.map(item => renderSingleItem(item, viewMode)).join('')}
        </div>
      `;
    }

    // Bind item card interaction buttons
    bindItemActions();
  }

  /**
   * Render Individual Item Card (List or Grid)
   */
  function renderSingleItem(item, mode = 'list') {
    const isSelected = selectedItemIds.has(item.id);
    const lineTotal = Number(item.price) * Number(item.quantity);
    const service = window.CartoraCartService;
    const normPriority = service.normalizePriority(item.priority);

    // Priority Badge
    let priorityBadge = '';
    if (normPriority === 'essential') {
      priorityBadge = '<span class="cartora-badge badge-priority-essential"><i data-lucide="alert-circle" class="w-3 h-3"></i> Essential</span>';
    } else if (normPriority === 'optional') {
      priorityBadge = '<span class="cartora-badge badge-priority-optional">Optional</span>';
    } else {
      priorityBadge = '<span class="cartora-badge badge-priority-normal">Normal</span>';
    }

    // Expense Type Badge
    const isPersonal = item.expenseType === 'personal' || item.isShared === false;
    const expenseBadge = isPersonal
      ? `<span class="cartora-badge badge-flexible"><i data-lucide="user" class="w-3 h-3"></i> Personal (${item.personalFor || item.addedBy})</span>`
      : '<span class="cartora-badge badge-gold"><i data-lucide="users" class="w-3 h-3"></i> Shared Pool</span>';

    // Status Badge
    let statusBadge = '';
    if (item.status === 'pending') {
      statusBadge = '<span class="cartora-badge badge-pending"><i data-lucide="clock" class="w-3 h-3"></i> Pending Review</span>';
    } else if (item.status === 'changes_requested') {
      statusBadge = '<span class="cartora-badge bg-warning text-dark"><i data-lucide="edit-3" class="w-3 h-3"></i> Changes Requested</span>';
    } else {
      statusBadge = '<span class="cartora-badge badge-open"><i data-lucide="check" class="w-3 h-3"></i> Approved</span>';
    }

    const imageSrc = item.image || 'assets/logo/cartora-icon.svg';

    if (mode === 'grid') {
      return `
        <div class="col-md-6 col-xl-4">
          <div class="glass-panel-luxury p-3 rounded-4 illuminated-border h-100 d-flex flex-column justify-content-between cart-item-card ${isSelected ? 'border-gold' : ''}" data-id="${item.id}">
            <div>
              <div class="d-flex justify-content-between align-items-start mb-2">
                <div class="form-check m-0">
                  <input class="form-check-input item-select-checkbox" type="checkbox" data-id="${item.id}" ${isSelected ? 'checked' : ''} aria-label="Select item">
                </div>
                <div class="d-flex gap-1 flex-wrap justify-content-end">
                  ${priorityBadge}
                  ${expenseBadge}
                </div>
              </div>

              <div class="text-center my-2">
                <img src="${imageSrc}" alt="${item.name}" class="rounded-3" style="width: 100%; height: 140px; object-fit: contain; background: rgba(0,0,0,0.2);">
              </div>

              <h6 class="fw-bold text-white mb-1 text-truncate" title="${item.name}">${item.name}</h6>
              <div class="small text-muted mb-2">${item.brand ? `${item.brand} • ` : ''}${item.category || 'General'}</div>

              <div class="d-flex justify-content-between align-items-baseline mb-2">
                <span class="fs-5 fw-bold text-gold-gradient">₹${lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                <span class="small text-muted">₹${Number(item.price).toLocaleString('en-IN', { minimumFractionDigits: 2 })} / unit</span>
              </div>
            </div>

            <div class="pt-2 border-top border-subtle d-flex justify-content-between align-items-center">
              <div class="d-flex align-items-center gap-1">
                <button type="button" class="qty-control-btn btn-qty-dec" data-id="${item.id}">−</button>
                <input type="number" class="qty-number form-control form-control-sm text-center p-0 border-0 bg-transparent text-white fw-bold input-direct-qty" style="width: 32px;" value="${item.quantity}" min="1" max="99" data-id="${item.id}">
                <button type="button" class="qty-control-btn btn-qty-inc" data-id="${item.id}">+</button>
              </div>

              <div class="d-flex align-items-center gap-2">
                <button type="button" class="btn btn-sm btn-link text-muted p-0 text-decoration-none btn-item-priority" data-id="${item.id}" title="Cycle Priority">
                  <i data-lucide="flag" class="w-4 h-4"></i>
                </button>
                <button type="button" class="btn btn-sm btn-link text-danger p-0 text-decoration-none btn-item-remove" data-id="${item.id}" title="Remove Item">
                  <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // Standard List View
    return `
      <div class="glass-panel-luxury p-3 rounded-4 illuminated-border cart-item-card ${isSelected ? 'border-gold' : ''}" data-id="${item.id}">
        <div class="d-flex gap-3 align-items-start">
          <div class="form-check pt-2">
            <input class="form-check-input item-select-checkbox" type="checkbox" data-id="${item.id}" ${isSelected ? 'checked' : ''} aria-label="Select item">
          </div>

          <img src="${imageSrc}" alt="${item.name}" class="cart-item-photo" onerror="this.src='assets/logo/cartora-icon.svg'">

          <div class="flex-grow-1 min-w-0">
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-1">
              <div>
                <div class="d-flex flex-wrap gap-1 align-items-center mb-1">
                  ${statusBadge}
                  ${priorityBadge}
                  ${expenseBadge}
                </div>
                <h5 class="fw-bold mb-0 text-white text-truncate" title="${item.name}">${item.name}</h5>
                <div class="small text-muted mt-0.5">
                  ${item.brand ? `<strong>${item.brand}</strong> ` : ''}
                  ${item.model ? `(${item.model}) • ` : ''}
                  <span>${item.category || 'General'}</span>
                  ${item.retailerUrl ? ` • <a href="${item.retailerUrl}" target="_blank" rel="noopener noreferrer" class="text-gold-gradient text-decoration-none"><i data-lucide="external-link" class="w-3 h-3"></i> Retailer</a>` : ''}
                </div>
                ${item.notes ? `<div class="small text-secondary mt-1"><i data-lucide="file-text" class="w-3 h-3 me-1"></i>${item.notes}</div>` : ''}
              </div>

              <div class="text-end">
                <span class="fw-bold text-gold-gradient fs-5" id="itemPrice-${item.id}">₹${lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                <div class="text-muted small">₹${Number(item.price).toLocaleString('en-IN', { minimumFractionDigits: 2 })} / unit</div>
              </div>
            </div>

            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 pt-2 border-top border-subtle">
              <div class="d-flex align-items-center gap-2 text-muted small">
                <div class="avatar avatar-xs" style="width: 22px; height: 22px; font-size: 0.65rem; background: var(--bg-surface-elevated); border: 1px solid var(--border-color);">
                  ${item.addedByAvatar || 'AR'}
                </div>
                <span>Added by <strong>${item.addedBy || 'Member'}</strong></span>
              </div>

              <div class="d-flex align-items-center gap-3">
                <!-- Quantity Stepper with Direct Input -->
                <div class="d-flex align-items-center gap-1">
                  <button type="button" class="qty-control-btn btn-qty-dec" data-id="${item.id}" aria-label="Decrease quantity">−</button>
                  <input type="number" class="qty-number form-control form-control-sm text-center p-0 border-0 bg-transparent text-white fw-bold input-direct-qty" style="width: 36px;" value="${item.quantity}" min="1" max="99" data-id="${item.id}">
                  <button type="button" class="qty-control-btn btn-qty-inc" data-id="${item.id}" aria-label="Increase quantity">+</button>
                </div>

                <!-- Priority Cycle Button -->
                <button type="button" class="btn btn-sm btn-link text-muted p-0 text-decoration-none btn-item-priority" data-id="${item.id}" title="Toggle Priority: Essential / Normal / Optional">
                  <i data-lucide="flag" class="w-4 h-4"></i>
                </button>

                <!-- Expense Type Toggle -->
                <button type="button" class="btn btn-sm btn-link text-muted p-0 text-decoration-none btn-item-type" data-id="${item.id}" title="Toggle Shared / Personal">
                  <i data-lucide="users" class="w-4 h-4"></i>
                </button>

                <!-- Remove Button -->
                <button type="button" class="btn btn-sm btn-link text-danger p-0 text-decoration-none btn-item-remove" data-id="${item.id}" title="Remove Item">
                  <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Bind item action buttons (steppers, removes, direct input, priority)
   */
  function bindItemActions() {
    const service = window.CartoraCartService;

    // Checkbox selections
    document.querySelectorAll('.item-select-checkbox').forEach(cb => {
      cb.onchange = (e) => {
        const id = cb.getAttribute('data-id');
        if (e.target.checked) selectedItemIds.add(id);
        else selectedItemIds.delete(id);
        updateBulkActionBar();
      };
    });

    // Quantity Increment
    document.querySelectorAll('.btn-qty-inc').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        try {
          service.incrementQuantity(id);
          window.CartoraUI?.showToast?.('Quantity Updated', 'Item quantity increased.', 'info');
        } catch (err) {
          window.CartoraUI?.showToast?.('Budget Ceiling Exceeded', err.message, 'error');
        }
      };
    });

    // Quantity Decrement
    document.querySelectorAll('.btn-qty-dec').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        try {
          service.decrementQuantity(id);
        } catch (err) {
          window.CartoraUI?.showToast?.('Error', err.message, 'error');
        }
      };
    });

    // Direct Quantity Input
    document.querySelectorAll('.input-direct-qty').forEach(inp => {
      inp.onchange = () => {
        const id = inp.getAttribute('data-id');
        const val = parseInt(inp.value, 10);
        try {
          service.updateQuantity(id, val);
          window.CartoraUI?.showToast?.('Quantity Set', `Quantity updated to ${val}.`, 'info');
        } catch (err) {
          window.CartoraUI?.showToast?.('Invalid Quantity', err.message, 'error');
          renderCartPage(); // restore previous
        }
      };
    });

    // Remove Item
    document.querySelectorAll('.btn-item-remove').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        try {
          service.removeItem(id, 'User removed from shared cart');
          showUndoRemoveToast();
        } catch (err) {
          window.CartoraUI?.showToast?.('Action Blocked', err.message, 'error');
        }
      };
    });

    // Cycle Priority (Essential -> Normal -> Optional -> Essential)
    document.querySelectorAll('.btn-item-priority').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        const items = service.getRoomItems(currentRoomCode);
        const item = items.find(i => i.id === id);
        if (item) {
          const current = service.normalizePriority(item.priority);
          const next = current === 'essential' ? 'normal' : current === 'normal' ? 'optional' : 'essential';
          service.setPriority(id, next);
          window.CartoraUI?.showToast?.('Priority Updated', `Set to ${next.toUpperCase()}.`, 'info');
        }
      };
    });

    // Toggle Expense Type (Shared <-> Personal)
    document.querySelectorAll('.btn-item-type').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        const items = service.getRoomItems(currentRoomCode);
        const item = items.find(i => i.id === id);
        if (item) {
          const nextType = (item.expenseType === 'personal' || item.isShared === false) ? 'shared' : 'personal';
          service.setExpenseType(id, nextType);
          window.CartoraUI?.showToast?.('Expense Type Changed', `Item is now ${nextType === 'personal' ? 'Personal' : 'Shared Pool'}.`, 'info');
        }
      };
    });
  }

  /**
   * Undo Remove Toast with Interactive Button
   */
  function showUndoRemoveToast() {
    const toastContainer = document.getElementById('cartUndoToastContainer');
    if (!toastContainer) {
      window.CartoraUI?.showToast?.('Item Removed', 'The item was removed from the cart.', 'warning');
      return;
    }

    toastContainer.innerHTML = `
      <div class="glass-panel-luxury p-3 rounded-3 illuminated-border d-flex align-items-center justify-content-between gap-3 shadow-lg" style="background: rgba(26, 26, 36, 0.95); border-color: var(--gold-primary);">
        <div class="d-flex align-items-center gap-2">
          <i data-lucide="trash-2" class="w-4 h-4 text-warning"></i>
          <span class="text-white small">Item removed from cart.</span>
        </div>
        <div class="d-flex align-items-center gap-2">
          <button class="btn btn-sm btn-gold-luxury py-1 px-3" onclick="triggerRestoreItem()">
            <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Undo
          </button>
          <button class="btn btn-sm btn-link text-muted p-0" onclick="this.parentElement.parentElement.remove()">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();

    setTimeout(() => {
      if (toastContainer.firstElementChild) {
        toastContainer.firstElementChild.remove();
      }
    }, 8000);
  }

  /**
   * Order Summary & Cost Calculator
   */
  function renderOrderSummary(room, costs) {
    const subtotalEl = document.getElementById('summarySubtotal');
    const deliveryEl = document.getElementById('summaryDeliveryFee');
    const discountEl = document.getElementById('summaryDiscount');
    const grandTotalEl = document.getElementById('summaryGrandTotal');
    const pendingValEl = document.getElementById('summaryPendingValue');
    const memberSharesContainer = document.getElementById('memberSpendingBreakdownList');

    if (subtotalEl) {
      subtotalEl.textContent = `₹${costs.approvedSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    }

    if (deliveryEl) {
      if (costs.isFreeDeliveryUnlocked) {
        deliveryEl.innerHTML = '<span class="text-success fw-bold">FREE (₹0.00)</span>';
      } else {
        deliveryEl.textContent = `₹${costs.deliveryFee.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
      }
    }

    if (discountEl) {
      discountEl.textContent = costs.manualDiscount > 0 
        ? `-₹${costs.manualDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` 
        : '₹0.00';
    }

    if (grandTotalEl) {
      grandTotalEl.textContent = `₹${costs.estimatedFinalTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    }

    if (pendingValEl) {
      pendingValEl.textContent = `₹${costs.pendingTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    }

    // Per-Member Spending Breakdown
    if (memberSharesContainer) {
      const shares = costs.memberShares || {};
      const keys = Object.keys(shares);
      if (!keys.length) {
        memberSharesContainer.innerHTML = '<span class="text-muted small">No approved member spending yet.</span>';
      } else {
        memberSharesContainer.innerHTML = keys.map(k => `
          <div class="d-flex justify-content-between align-items-center py-1 border-bottom border-subtle small">
            <span class="text-white">${k}</span>
            <strong class="text-gold-gradient">₹${shares[k].toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
          </div>
        `).join('');
      }
    }
  }

  /**
   * Tab Counters (Approved vs Pending)
   */
  function updateTabCounters(costs) {
    const countAppEl = document.getElementById('countApproved');
    const countPenEl = document.getElementById('countPending');
    if (countAppEl) countAppEl.textContent = costs.approvedCount;
    if (countPenEl) countPenEl.textContent = costs.pendingCount;
  }

  /**
   * Bulk Action Bar
   */
  function updateBulkActionBar() {
    const bar = document.getElementById('cartBulkActionBar');
    const countBadge = document.getElementById('bulkSelectedCount');
    if (!bar) return;

    if (selectedItemIds.size > 0) {
      bar.classList.remove('d-none');
      if (countBadge) countBadge.textContent = selectedItemIds.size;
    } else {
      bar.classList.add('d-none');
    }
  }

  /**
   * Bind Filter Controls
   */
  function bindFilterControls() {
    // Search input
    const searchInp = document.getElementById('cartItemSearchInput');
    if (searchInp) {
      searchInp.oninput = (e) => {
        filterState.search = e.target.value;
        renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
      };
    }

    // Category filter
    const catSelect = document.getElementById('cartCategoryFilterSelect');
    if (catSelect) {
      catSelect.onchange = (e) => {
        filterState.category = e.target.value;
        renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
      };
    }

    // Priority filter
    const prioSelect = document.getElementById('cartPriorityFilterSelect');
    if (prioSelect) {
      prioSelect.onchange = (e) => {
        filterState.priority = e.target.value;
        renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
      };
    }

    // Expense type filter
    const typeSelect = document.getElementById('cartTypeFilterSelect');
    if (typeSelect) {
      typeSelect.onchange = (e) => {
        filterState.type = e.target.value;
        renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
      };
    }

    // Sort select
    const sortSelect = document.getElementById('cartSortSelect');
    if (sortSelect) {
      sortSelect.onchange = (e) => {
        filterState.sort = e.target.value;
        renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
      };
    }

    // Group select
    const groupSelect = document.getElementById('cartGroupSelect');
    if (groupSelect) {
      groupSelect.onchange = (e) => {
        groupMode = e.target.value;
        renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
      };
    }

    // View toggles
    const btnGrid = document.getElementById('btnCartViewGrid');
    const btnList = document.getElementById('btnCartViewList');
    if (btnGrid && btnList) {
      btnGrid.onclick = () => {
        viewMode = 'grid';
        btnGrid.classList.add('active');
        btnList.classList.remove('active');
        renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
      };
      btnList.onclick = () => {
        viewMode = 'list';
        btnList.classList.add('active');
        btnGrid.classList.remove('active');
        renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
      };
    }
  }

  /**
   * Bind Bulk Action Controls
   */
  function bindBulkActionControls() {
    const service = window.CartoraCartService;

    // Select All
    const selectAllBtn = document.getElementById('btnBulkSelectAll');
    if (selectAllBtn) {
      selectAllBtn.onclick = () => {
        const items = service.getRoomItems(currentRoomCode);
        items.forEach(i => selectedItemIds.add(i.id));
        renderCartPage();
      };
    }

    // Deselect All
    const deselectBtn = document.getElementById('btnBulkDeselectAll');
    if (deselectBtn) {
      deselectBtn.onclick = () => {
        selectedItemIds.clear();
        updateBulkActionBar();
        document.querySelectorAll('.item-select-checkbox').forEach(cb => cb.checked = false);
      };
    }

    // Bulk Remove
    const bulkRemoveBtn = document.getElementById('btnBulkRemove');
    if (bulkRemoveBtn) {
      bulkRemoveBtn.onclick = () => {
        if (!selectedItemIds.size) return;
        if (confirm(`Remove ${selectedItemIds.size} selected item(s) from shared cart?`)) {
          service.bulkRemove(Array.from(selectedItemIds));
          selectedItemIds.clear();
          showUndoRemoveToast();
          renderCartPage();
        }
      };
    }

    // Bulk Priority
    document.querySelectorAll('.bulk-set-priority-item').forEach(el => {
      el.onclick = (e) => {
        e.preventDefault();
        const prio = el.getAttribute('data-priority');
        service.bulkSetPriority(Array.from(selectedItemIds), prio);
        window.CartoraUI?.showToast?.('Priorities Updated', `Set ${selectedItemIds.size} item(s) to ${prio.toUpperCase()}.`, 'info');
        renderCartPage();
      };
    });

    // Bulk Expense Type
    document.querySelectorAll('.bulk-set-type-item').forEach(el => {
      el.onclick = (e) => {
        e.preventDefault();
        const type = el.getAttribute('data-type');
        service.bulkSetExpenseType(Array.from(selectedItemIds), type);
        window.CartoraUI?.showToast?.('Expense Types Updated', `Set ${selectedItemIds.size} item(s) to ${type.toUpperCase()}.`, 'info');
        renderCartPage();
      };
    });

    // Bulk Approve
    const bulkApproveBtn = document.getElementById('btnBulkApprove');
    if (bulkApproveBtn) {
      bulkApproveBtn.onclick = () => {
        if (!selectedItemIds.size) return;
        service.bulkApprove(Array.from(selectedItemIds));
        selectedItemIds.clear();
        renderCartPage();
      };
    }
  }

  /**
   * Bind Add Item Modal Controls (URL Import, Manual, Quick List)
   */
  function bindAddItemModalControls() {
    const service = window.CartoraCartService;

    // URL Import Form
    const urlForm = document.getElementById('formImportUrl');
    if (urlForm) {
      urlForm.onsubmit = async (e) => {
        e.preventDefault();
        const urlInp = document.getElementById('inputImportUrl');
        const url = urlInp ? urlInp.value.trim() : '';
        if (!url) return;

        try {
          const res = await service.addItemFromUrl(url, currentRoomCode);
          if (res.duplicateDetected) {
            handleDuplicatePrompt(res.duplicateInfo, res.candidateData);
          } else {
            window.CartoraUI?.showToast?.('Product Imported', res.message, 'success');
            const modalEl = document.getElementById('addItemModal');
            if (modalEl && window.bootstrap) window.bootstrap.Modal.getInstance(modalEl)?.hide();
            renderCartPage();
          }
        } catch (err) {
          window.CartoraUI?.showToast?.('Import Error', err.message, 'error');
        }
      };
    }

    // Manual Entry Form
    const manualForm = document.getElementById('formManualItem');
    if (manualForm) {
      manualForm.onsubmit = async (e) => {
        e.preventDefault();
        const name = document.getElementById('manualItemName')?.value;
        const brand = document.getElementById('manualItemBrand')?.value || '';
        const price = parseFloat(document.getElementById('manualItemPrice')?.value || 0);
        const category = document.getElementById('manualItemCategory')?.value || 'General';
        const priority = document.getElementById('manualItemPriority')?.value || 'normal';
        const expenseType = document.getElementById('manualItemType')?.value || 'shared';
        const notes = document.getElementById('manualItemNotes')?.value || '';

        try {
          const res = await service.addItemManual({
            name, brand, price, category, priority, expenseType, notes
          }, currentRoomCode);

          if (res.duplicateDetected) {
            handleDuplicatePrompt(res.duplicateInfo, res.candidateData);
          } else {
            window.CartoraUI?.showToast?.('Item Added', res.message, 'success');
            const modalEl = document.getElementById('addItemModal');
            if (modalEl && window.bootstrap) window.bootstrap.Modal.getInstance(modalEl)?.hide();
            renderCartPage();
          }
        } catch (err) {
          window.CartoraUI?.showToast?.('Validation Error', err.message, 'error');
        }
      };
    }

    // Quick List Form
    const quickForm = document.getElementById('formQuickList');
    if (quickForm) {
      quickForm.onsubmit = async (e) => {
        e.preventDefault();
        const raw = document.getElementById('quickListInput')?.value;
        if (!raw) return;

        try {
          const res = await service.addItemQuickList(raw, currentRoomCode);
          if (res.duplicateDetected) {
            handleDuplicatePrompt(res.duplicateInfo, res.candidateData);
          } else {
            window.CartoraUI?.showToast?.('Quick Item Added', res.message, 'success');
            document.getElementById('quickListInput').value = '';
            const modalEl = document.getElementById('addItemModal');
            if (modalEl && window.bootstrap) window.bootstrap.Modal.getInstance(modalEl)?.hide();
            renderCartPage();
          }
        } catch (err) {
          window.CartoraUI?.showToast?.('Parse Error', err.message, 'error');
        }
      };
    }
  }

  /**
   * Handle Duplicate Prompt Modal
   */
  function handleDuplicatePrompt(duplicateInfo, candidateData) {
    duplicateCandidate = { duplicateInfo, candidateData };
    const modalEl = document.getElementById('duplicateDetectionModal');
    if (!modalEl) return;

    const nameEl = document.getElementById('dupExistingName');
    const metaEl = document.getElementById('dupExistingMeta');
    const photoEl = document.getElementById('dupExistingPhoto');
    const reasonEl = document.getElementById('dupReasonMessage');

    const ex = duplicateInfo.existingItem;
    if (nameEl) nameEl.textContent = ex.name;
    if (metaEl) metaEl.innerHTML = `Current Quantity: <strong>${duplicateInfo.existingQuantity}</strong> • Added by <strong>${duplicateInfo.addedBy}</strong> (${duplicateInfo.approvalStatus})`;
    if (photoEl && ex.image) photoEl.src = ex.image;
    if (reasonEl) reasonEl.textContent = duplicateInfo.reason;

    if (window.bootstrap) {
      const bsModal = new window.bootstrap.Modal(modalEl);
      bsModal.show();
    }
  }

  // Global window functions for modal buttons
  window.triggerDuplicateMerge = async function () {
    if (!duplicateCandidate) return;
    const service = window.CartoraCartService;
    try {
      await service.resolveDuplicateMerge(duplicateCandidate.duplicateInfo.existingItem.id, duplicateCandidate.candidateData.quantity || 1);
      window.CartoraUI?.showToast?.('Quantity Increased', 'Merged with existing item in cart.', 'success');
      closeDuplicateModal();
      renderCartPage();
    } catch (err) {
      window.CartoraUI?.showToast?.('Merge Blocked', err.message, 'error');
    }
  };

  window.triggerDuplicateSeparate = async function () {
    if (!duplicateCandidate) return;
    const service = window.CartoraCartService;
    try {
      await service.resolveDuplicateSeparate(duplicateCandidate.candidateData, currentRoomCode);
      window.CartoraUI?.showToast?.('Added Separately', 'Item added as a separate personal item.', 'info');
      closeDuplicateModal();
      renderCartPage();
    } catch (err) {
      window.CartoraUI?.showToast?.('Addition Error', err.message, 'error');
    }
  };

  function closeDuplicateModal() {
    const modalEl = document.getElementById('duplicateDetectionModal');
    if (modalEl && window.bootstrap) {
      const inst = window.bootstrap.Modal.getInstance(modalEl);
      if (inst) inst.hide();
    }
    duplicateCandidate = null;
  }

  window.triggerRestoreItem = function () {
    const service = window.CartoraCartService;
    try {
      service.restoreLastRemoved();
      window.CartoraUI?.showToast?.('Restored', 'Item restored to shared cart.', 'success');
      const toastContainer = document.getElementById('cartUndoToastContainer');
      if (toastContainer) toastContainer.innerHTML = '';
      renderCartPage();
    } catch (err) {
      window.CartoraUI?.showToast?.('Restoration Failed', err.message, 'error');
    }
  };

  window.toggleCartTab = function (tab) {
    activeTab = tab;
    const btnApp = document.getElementById('tabApprovedItemsBtn');
    const btnPen = document.getElementById('tabPendingItemsBtn');
    if (tab === 'approved') {
      btnApp?.classList.add('active');
      btnPen?.classList.remove('active');
    } else {
      btnPen?.classList.add('active');
      btnApp?.classList.remove('active');
    }
    renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
  };

  window.switchRoom = function (code, name) {
    currentRoomCode = code.toUpperCase();
    try {
      sessionStorage.setItem('cartora_active_room_code', currentRoomCode);
    } catch (e) {}

    if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.subscribeToRoom === 'function') {
      window.CartoraRealtimeService.subscribeToRoom(currentRoomCode);
    }

    window.CartoraUI?.showToast?.('Room Switched', `Displaying cart for ${name}.`, 'info');
    renderCartPage();
  };

  window.finalizeSession = function () {
    const service = window.CartoraCartService;
    if (confirm('Finalize this shared shopping session? This will lock the cart and produce an immutable expense snapshot.')) {
      try {
        const snap = service.finalizeSession(currentRoomCode, 'Completed Shared Order');
        window.CartoraUI?.showToast?.('Shopping Session Finalized', `Snapshot generated: ${snap.id}. Cart is now locked.`, 'success');
        renderCartPage();
      } catch (err) {
        window.CartoraUI?.showToast?.('Action Blocked', err.message, 'error');
      }
    }
  };

  window.swapWithAlternative = async function (currentItemId, alternativeProductId) {
    const service = window.CartoraCartService;
    try {
      const items = service.getRoomItems(currentRoomCode);
      const curr = items.find(i => i.id === currentItemId);
      if (!curr) return;

      // Remove current and add cheaper alternative
      service.removeItem(currentItemId, 'Swapped with cheaper alternative');
      await service.addItemFromCatalog(alternativeProductId, currentRoomCode, {
        priority: curr.priority,
        expenseType: curr.expenseType,
        quantity: curr.quantity
      });
      window.CartoraUI?.showToast?.('Smart Swap Complete', 'Swapped with lower-priced alternative from catalog.', 'success');
      renderCartPage();
    } catch (err) {
      window.CartoraUI?.showToast?.('Swap Failed', err.message, 'error');
    }
  };

  window.applyPriorityFilter = function (priority) {
    filterState.priority = priority;
    const select = document.getElementById('cartPriorityFilterSelect');
    if (select) select.value = priority;
    renderCartItems(window.CartoraCartService.calculateCosts(currentRoomCode));
  };

  // Expose Controller
  window.CartoraCart = {
    init: initCartPage,
    render: renderCartPage,
    getRoomCode: () => currentRoomCode
  };

  // Auto-init on DOM ready
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('cartItemsDynamicContainer') || document.getElementById('approvedItemsSection')) {
      initCartPage();
    }
  });

})(window);
