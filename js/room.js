/**
 * CARTORA — ROOM WORKSPACE & ADMIN CONTROLLER
 * Phase 3: Comprehensive Workspace Management with Real Membership, Join Approvals, QR Sharing & Lifecycle Controls
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Only execute on room workspace page
  if (!document.getElementById('roomWorkspaceContainer')) return;

  // Route protection
  if (window.CartoraAuth && !window.CartoraAuth.requireAuth()) {
    return;
  }

  const urlParams = new URLSearchParams(window.location.search);
  const activeRoomCode = urlParams.get('code') || 'CART-4092';

  let currentRoom = null;
  if (window.CartoraRepository) {
    currentRoom = await window.CartoraRepository.getRoomByCode(activeRoomCode);
  }
  if (!currentRoom && window.StorageManager) {
    currentRoom = window.StorageManager.getRoomByCode(activeRoomCode);
    if (!currentRoom) {
      const allRooms = window.StorageManager.getRooms();
      currentRoom = allRooms.length > 0 ? allRooms[0] : null;
    }
  }

  const workspaceState = {
    room: currentRoom,
    activeTab: 'cart', // 'cart' | 'approvals' | 'members' | 'history' | 'chat' | 'expenses' | 'receipts' | 'settings'
    itemCategoryFilter: 'all',
    itemPriorityFilter: 'all',
    itemSearchQuery: '',
    viewMode: 'table', // 'table' | 'grid'
    pendingRejectItemId: null,
    membersData: {
      approvedMembers: [],
      pendingRequests: []
    }
  };

  async function refreshRoomData() {
    if (!workspaceState.room) return;
    if (window.CartoraRepository) {
      workspaceState.room = await window.CartoraRepository.getRoomByCode(workspaceState.room.code);
    } else {
      workspaceState.room = window.StorageManager.getRoomByCode(workspaceState.room.code);
    }
  }

  async function init() {
    if (!workspaceState.room) {
      Utils.showToast('Room Not Found', 'Defaulting to demo room CART-4092', 'warning');
      return;
    }

    sessionStorage.setItem('cartora_active_room_code', workspaceState.room.code);
    document.querySelectorAll('a[href="cart.html"]').forEach(a => { a.href = 'cart.html?code=' + encodeURIComponent(workspaceState.room.code); });
    renderRoomHeader();
    renderBudgetBar();
    await renderActiveTab();
    setupTabNavigation();
    setupAddItemForm();
    setupRejectReasonModal();
    setupChatComposer();
    setupAdminSettings();
    setupInviteButtons();

    // Connect to Centralized Realtime Engine
    if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.subscribeToRoom === 'function' && workspaceState.room) {
      window.CartoraRealtimeService.subscribeToRoom(workspaceState.room.code, {
        cart_updated: async () => {
          await refreshRoomData();
          renderBudgetBar();
          await renderActiveTab();
        },
        budget_updated: async () => {
          await refreshRoomData();
          renderBudgetBar();
        },
        room_updated: async () => {
          await refreshRoomData();
          renderRoomHeader();
          renderBudgetBar();
          if (workspaceState.activeTab === 'settings') renderSettingsTab();
        },
        presence_sync: (members) => {
          renderRoomPresence(members);
        }
      });
    }

    // Storage listeners
    window.addEventListener('cartora:items-updated', async () => {
      await refreshRoomData();
      if (!workspaceState.room) return;
      renderRoomHeader();
      renderBudgetBar();
      await renderActiveTab();
    });

    window.addEventListener('cartora:rooms-updated', async () => {
      await refreshRoomData();
      renderRoomHeader();
      renderBudgetBar();
      if (workspaceState.activeTab === 'settings') renderSettingsTab();
    });

    window.addEventListener('cartora:currency-changed', async () => {
      await refreshRoomData();
      renderBudgetBar();
      await renderActiveTab();
    });

    window.addEventListener('cartora:profile-updated', async () => {
      await refreshRoomData();
      renderRoomHeader();
      renderBudgetBar();
      await renderActiveTab();
    });
  }

  /**
   * Header Information (Title, Code, Mode badge, Lock badge, Action buttons)
   */
  function renderRoomHeader() {
    const r = workspaceState.room;
    if (!r) return;

    const titleEl = document.getElementById('roomHeaderTitle');
    const descEl = document.getElementById('roomHeaderDesc');
    if (titleEl) titleEl.textContent = r.name;
    if (descEl) descEl.textContent = r.description || 'Shared collaborative shopping cart.';
    
    const codeBtn = document.getElementById('roomHeaderCodeBadge');
    if (codeBtn) {
      codeBtn.setAttribute('data-copy', r.code);
      codeBtn.innerHTML = `<i data-lucide="hash" class="w-3 h-3"></i> <span>${r.code}</span> <i data-lucide="copy" class="w-3 h-3 ms-1 text-muted"></i>`;
      codeBtn.onclick = () => Utils.copyToClipboard(r.code, `Room code ${r.code} copied!`);
    }

    // Room Mode badge
    const modeBadgeContainer = document.getElementById('roomHeaderModeBadge');
    if (modeBadgeContainer) {
      if (r.mode === 'approval') {
        modeBadgeContainer.innerHTML = `<span class="cartora-badge badge-approval-mode"><i data-lucide="shield-check" class="w-3 h-3"></i> Approval Mode</span>`;
      } else {
        modeBadgeContainer.innerHTML = `<span class="cartora-badge badge-open-mode"><i data-lucide="zap" class="w-3 h-3"></i> Open Mode</span>`;
      }
    }

    // Cart Lock badge
    const lockBadgeContainer = document.getElementById('roomHeaderLockBadge');
    if (lockBadgeContainer) {
      if (r.isLocked || r.status === 'locked') {
        lockBadgeContainer.innerHTML = `<span class="cartora-badge badge-priority-urgent"><i data-lucide="lock" class="w-3 h-3"></i> Cart Locked</span>`;
      } else {
        lockBadgeContainer.innerHTML = `<span class="cartora-badge" style="background-color: var(--bg-subtle); color: var(--text-secondary);"><i data-lucide="unlock" class="w-3 h-3"></i> Cart Open</span>`;
      }
    }

    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * Render Live Online Member Presence in Room Header
   */
  function renderRoomPresence(members) {
    const stack = document.getElementById('roomHeaderAvatarStack');
    if (!stack || !Array.isArray(members) || !members.length) return;
    stack.innerHTML = members.slice(0, 5).map(m => {
      const isOwner = m.role === 'owner';
      const border = isOwner ? 'style="border: 2px solid #D4AF37;"' : '';
      const initials = m.avatar || (m.name ? m.name.slice(0, 2).toUpperCase() : 'M');
      return `<div class="avatar" ${border} title="${m.name || 'Member'} (${m.role || 'Member'}) - Online">${initials}</div>`;
    }).join('');
  }

  /**
   * Setup Invite / Share Buttons
   */
  function setupInviteButtons() {
    const headerBtn = document.getElementById('btnHeaderInvite');
    if (headerBtn) {
      headerBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (window.CartoraInvitationService && workspaceState.room) {
          window.CartoraInvitationService.openShareModal(workspaceState.room);
        }
      });
    }

    const paneBtn = document.getElementById('btnPaneInvite');
    if (paneBtn) {
      paneBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (window.CartoraInvitationService && workspaceState.room) {
          window.CartoraInvitationService.openShareModal(workspaceState.room);
        }
      });
    }
  }

  /**
   * Financial & Budget Progress Bar: Displays Total, Used, Remaining, Pending Value & Utilization Bar
   */
  function renderBudgetBar() {
    const r = workspaceState.room;
    if (!r) return;

    let items = [];
    if (window.StorageManager) {
      items = window.StorageManager.getItems(r.code);
    }
    const approvedItems = items.filter(i => i.status === 'approved');
    const pendingItems = items.filter(i => i.status === 'pending');

    const spentTotal = approvedItems.reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);
    const budgetTotal = Number(r.budget) || 0;
    const pendingTotal = pendingItems.reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);
    const budgetEnabled = r.budgetEnabled !== false;
    const budgetMode = r.budgetMode || 'flexible';
    const remainingBudget = budgetTotal - spentTotal;

    const spentPercent = (budgetEnabled && budgetTotal > 0) 
      ? Math.round((spentTotal / budgetTotal) * 100) 
      : 0;

    // Free delivery threshold
    const freeDeliveryGoal = Number(r.freeDeliveryThreshold) || 400.00;
    const freeDeliveryPercent = freeDeliveryGoal > 0 
      ? Math.min(100, Math.round((spentTotal / freeDeliveryGoal) * 100)) 
      : 100;

    // 1. Five Core Metrics in Top Overview
    const metricTotalEl = document.getElementById('metricTotalBudget');
    const metricUsedEl = document.getElementById('metricUsedBudget');
    const metricRemainingEl = document.getElementById('metricRemainingBudget');
    const metricPendingEl = document.getElementById('metricPendingValue');
    const metricPendingCountEl = document.getElementById('metricPendingCountBadge');
    const budgetModeBadgeEl = document.getElementById('budgetModeBadge');

    if (metricTotalEl) {
      metricTotalEl.textContent = budgetEnabled ? Utils.formatCurrency(budgetTotal) : 'No Limit';
    }
    if (metricUsedEl) {
      metricUsedEl.textContent = Utils.formatCurrency(spentTotal);
    }
    if (metricRemainingEl) {
      if (!budgetEnabled || budgetTotal <= 0) {
        metricRemainingEl.textContent = 'Unlimited';
        metricRemainingEl.style.color = 'var(--text-secondary)';
      } else if (remainingBudget < 0) {
        metricRemainingEl.textContent = `-${Utils.formatCurrency(Math.abs(remainingBudget))}`;
        metricRemainingEl.style.color = 'var(--error)';
      } else {
        metricRemainingEl.textContent = Utils.formatCurrency(remainingBudget);
        metricRemainingEl.style.color = 'var(--text-primary)';
      }
    }
    if (metricPendingEl) {
      metricPendingEl.textContent = Utils.formatCurrency(pendingTotal);
    }
    if (metricPendingCountEl) {
      metricPendingCountEl.textContent = pendingItems.length;
    }
    if (budgetModeBadgeEl) {
      if (!budgetEnabled) {
        budgetModeBadgeEl.textContent = 'Disabled';
        budgetModeBadgeEl.className = 'cartora-badge';
        budgetModeBadgeEl.style.background = 'var(--bg-subtle)';
        budgetModeBadgeEl.style.color = 'var(--text-muted)';
      } else if (budgetMode === 'strict') {
        budgetModeBadgeEl.textContent = 'Strict Budget';
        budgetModeBadgeEl.className = 'cartora-badge badge-admin';
      } else {
        budgetModeBadgeEl.textContent = 'Flexible Budget';
        budgetModeBadgeEl.className = 'cartora-badge badge-open-mode';
      }
    }

    // 2. Budget Gauge & Labels
    const spentLabel = document.getElementById('budgetBarSpentLabel');
    const budgetProgress = document.getElementById('budgetBarProgressBar');
    const budgetPercentLabel = document.getElementById('budgetBarPercentLabel');
    const budgetStatusNotice = document.getElementById('budgetBarStatusNotice');

    if (spentLabel) {
      if (budgetEnabled && budgetTotal > 0) {
        spentLabel.innerHTML = `<strong>${Utils.formatCurrency(spentTotal)}</strong> / ${Utils.formatCurrency(budgetTotal)}`;
      } else {
        spentLabel.innerHTML = `<strong>${Utils.formatCurrency(spentTotal)}</strong> / No Budget Cap`;
      }
    }

    if (budgetProgress) {
      const cappedWidth = Math.min(100, Math.max(0, spentPercent));
      budgetProgress.style.width = `${cappedWidth}%`;
      budgetProgress.className = 'cartora-progress-bar ' + (
        spentPercent >= 100 ? 'bg-progress-danger' : 
        spentPercent >= 80 ? 'bg-progress-warning' : 
        'bg-progress-normal'
      );
    }

    if (budgetPercentLabel) {
      if (budgetEnabled && budgetTotal > 0) {
        budgetPercentLabel.textContent = `${spentPercent}% budget used`;
      } else {
        budgetPercentLabel.textContent = 'Budget tracking disabled';
      }
    }

    if (budgetStatusNotice) {
      if (!budgetEnabled || budgetTotal <= 0) {
        budgetStatusNotice.innerHTML = `<span>No cap enforced</span>`;
      } else if (spentPercent >= 100) {
        budgetStatusNotice.innerHTML = `<span class="text-danger fw-bold"><i data-lucide="alert-triangle" class="w-3 h-3"></i> Budget Reached (${spentPercent}%)</span>`;
      } else if (spentPercent >= 80) {
        budgetStatusNotice.innerHTML = `<span class="text-warning fw-bold"><i data-lucide="alert-circle" class="w-3 h-3"></i> Warning Threshold (80%+)</span>`;
      } else {
        budgetStatusNotice.innerHTML = `<span>Normal (&lt;80%)</span>`;
      }
    }

    // 3. Free Shipping Tracker
    const deliveryProgress = document.getElementById('freeDeliveryProgressBar');
    const deliveryLabel = document.getElementById('freeDeliveryProgressLabel');
    const deliveryGoalLabel = document.getElementById('freeDeliveryGoalLabel');

    if (deliveryGoalLabel) {
      deliveryGoalLabel.textContent = `${Utils.formatCurrency(freeDeliveryGoal)} Goal`;
    }
    if (deliveryProgress) deliveryProgress.style.width = `${freeDeliveryPercent}%`;
    if (deliveryLabel) {
      if (spentTotal >= freeDeliveryGoal && freeDeliveryGoal > 0) {
        deliveryLabel.innerHTML = `<span class="text-cartora-success fw-bold"><i data-lucide="check-circle" class="w-3 h-3"></i> Free Delivery Unlocked!</span>`;
      } else if (freeDeliveryGoal > 0) {
        const remaining = freeDeliveryGoal - spentTotal;
        deliveryLabel.innerHTML = `Add <strong>${Utils.formatCurrency(remaining)}</strong> for Free Delivery`;
      } else {
        deliveryLabel.innerHTML = `<span>Standard Delivery Applicable</span>`;
      }
    }

    // 4. Pending approval badge count in tabs
    const pendingCountBadge = document.getElementById('tabPendingApprovalsBadge');
    if (pendingCountBadge) {
      pendingCountBadge.textContent = pendingItems.length;
      pendingCountBadge.style.display = pendingItems.length > 0 ? 'inline-block' : 'none';
    }

    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * Tab Navigation System
   */
  function setupTabNavigation() {
    const tabButtons = document.querySelectorAll('.workspace-tab-btn');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const tabTarget = btn.getAttribute('data-tab');
        if (!tabTarget) return;

        tabButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        workspaceState.activeTab = tabTarget;
        await renderActiveTab();
      });
    });
  }

  async function renderActiveTab() {
    const sections = document.querySelectorAll('.workspace-section-pane');
    sections.forEach(s => s.classList.add('d-none'));

    const targetSection = document.getElementById(`pane-${workspaceState.activeTab}`);
    if (targetSection) targetSection.classList.remove('d-none');

    switch (workspaceState.activeTab) {
      case 'cart':
        renderCartTab();
        break;
      case 'approvals':
        renderApprovalsTab();
        break;
      case 'members':
        await renderMembersTab();
        break;
      case 'history':
        renderHistoryTab();
        break;
      case 'chat':
        renderChatTab();
        break;
      case 'expenses':
        renderExpensesTab();
        break;
      case 'receipts':
        renderReceiptsTab();
        break;
      case 'settings':
        renderSettingsTab();
        break;
    }

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  /**
   * 1. SHARED CART TAB
   */
  function renderCartTab() {
    const tableBody = document.getElementById('cartTableBody');
    if (!tableBody) return;

    let items = window.StorageManager.getItems(workspaceState.room.code).filter(i => i.status === 'approved' && !i.isDeleted);

    // Filters
    if (workspaceState.itemCategoryFilter !== 'all') {
      items = items.filter(i => (i.category || '').toLowerCase() === workspaceState.itemCategoryFilter.toLowerCase());
    }
    if (workspaceState.itemPriorityFilter !== 'all') {
      items = items.filter(i => {
        const norm = window.CartoraCartService ? window.CartoraCartService.normalizePriority(i.priority) : i.priority;
        return norm === workspaceState.itemPriorityFilter || i.priority === workspaceState.itemPriorityFilter;
      });
    }
    if (workspaceState.itemSearchQuery.trim()) {
      const q = workspaceState.itemSearchQuery.toLowerCase();
      items = items.filter(i => i.name.toLowerCase().includes(q) || (i.notes && i.notes.toLowerCase().includes(q)));
    }

    if (items.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="8" class="text-center py-5">
            <div style="color: var(--text-muted); margin-bottom: var(--space-3);">
              <i data-lucide="shopping-bag" class="w-12 h-12"></i>
            </div>
            <h5 style="font-weight: 700;">Cart is empty</h5>
            <p style="color: var(--text-secondary); max-width: 360px; margin: 0 auto var(--space-3);">
              No approved items match your filters. Add an item or review pending requests.
            </p>
            <button class="btn-cartora btn-cartora-primary btn-cartora-sm" data-bs-toggle="modal" data-bs-target="#addItemModal">
              <i data-lucide="plus" class="w-4 h-4"></i> Add New Item
            </button>
          </td>
        </tr>
      `;
      updateCartFinancialSummary([]);
      return;
    }

    tableBody.innerHTML = items.map(item => {
      const lineTotal = Number(item.price) * Number(item.quantity);
      const priorityBadge = `<span class="cartora-badge badge-priority-${item.priority}">${(item.priority || 'NORMAL').toUpperCase()}</span>`;
      const allocationBadge = item.isShared 
        ? `<span class="badge" style="background-color: var(--bg-subtle); color: var(--text-secondary);"><i data-lucide="users" class="w-3 h-3"></i> Shared</span>` 
        : `<span class="badge" style="background-color: var(--warning-subtle); color: var(--warning);"><i data-lucide="user" class="w-3 h-3"></i> Personal</span>`;

      return `
        <tr data-item-id="${item.id}">
          <td class="product-td" data-label="Product">
            <div class="product-cell">
              <img src="${item.image || 'assets/logo/cartora-icon.svg'}" alt="${item.name}" class="product-thumb" onerror="this.src='assets/logo/cartora-icon.svg'">
              <div class="product-details">
                <div class="product-name">${Utils.sanitize(item.name)}</div>
                <div class="product-meta">
                  <span>${item.category}</span> • 
                  <span>Added by ${item.addedBy}</span>
                </div>
              </div>
            </div>
          </td>
          <td data-label="Category">${item.category}</td>
          <td data-label="Priority">${priorityBadge}</td>
          <td data-label="Unit Price">${Utils.formatCurrency(item.price)}</td>
          <td data-label="Quantity" class="text-center">
            <div class="qty-stepper d-inline-flex">
              <button type="button" class="btn-qty-decrement" data-id="${item.id}" aria-label="Decrease quantity">-</button>
              <span class="px-2">${item.quantity}</span>
              <button type="button" class="btn-qty-increment" data-id="${item.id}" aria-label="Increase quantity">+</button>
            </div>
          </td>
          <td data-label="Total" style="font-weight: 700; color: var(--text-primary);">${Utils.formatCurrency(lineTotal)}</td>
          <td data-label="Added By">${item.addedBy}</td>
          <td data-label="Actions" class="text-end">
            <button class="btn-icon-cartora btn-delete-item text-cartora-error" data-id="${item.id}" title="Remove item from cart" aria-label="Remove item">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');

    updateCartFinancialSummary(items);
    attachCartItemActions();
  }

  function attachCartItemActions() {
    document.querySelectorAll('.btn-qty-increment').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        if (window.CartoraCartService) {
          try {
            window.CartoraCartService.incrementQuantity(id);
            renderBudgetBar();
            renderCartTab();
          } catch (err) {
            Utils.showToast('Strict Budget Block', err.message, 'error');
          }
        } else {
          const item = window.StorageManager.getItems().find(i => i.id === id);
          if (item) {
            try {
              window.StorageManager.updateItem(id, { quantity: Number(item.quantity) + 1 });
              renderBudgetBar();
              renderCartTab();
            } catch (err) {
              Utils.showToast('Strict Budget Block', err.message, 'error');
            }
          }
        }
      };
    });

    document.querySelectorAll('.btn-qty-decrement').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        if (window.CartoraCartService) {
          try {
            window.CartoraCartService.decrementQuantity(id);
            renderBudgetBar();
            renderCartTab();
          } catch (err) {
            Utils.showToast('Action Blocked', err.message, 'error');
          }
        } else {
          const item = window.StorageManager.getItems().find(i => i.id === id);
          if (item) {
            const newQty = Number(item.quantity) - 1;
            if (newQty <= 0) {
              window.StorageManager.deleteItem(id);
            } else {
              window.StorageManager.updateItem(id, { quantity: newQty });
            }
            renderBudgetBar();
            renderCartTab();
          }
        }
      };
    });

    document.querySelectorAll('.btn-delete-item').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        if (confirm('Remove this item from the shared cart?')) {
          if (window.CartoraCartService) {
            window.CartoraCartService.removeItem(id, 'Removed in room workspace');
            Utils.showToast('Item Removed', 'Item removed from shared cart. (Undo available in Cart page)', 'warning');
          } else {
            window.StorageManager.deleteItem(id);
            Utils.showToast('Item Removed', 'The item was removed from the cart.', 'info');
          }
          renderBudgetBar();
          renderCartTab();
        }
      };
    });
  }

  function updateCartFinancialSummary(items) {
    const subtotal = items.reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);
    const tax = subtotal * 0.0825; // 8.25% demo tax
    const freeDeliveryGoal = Number(workspaceState.room.freeDeliveryThreshold) || 400.00;
    const shipping = subtotal >= freeDeliveryGoal || subtotal === 0 ? 0.00 : 15.00;
    const grandTotal = subtotal + tax + shipping;

    const subtotalEl = document.getElementById('cartSummarySubtotal');
    const taxEl = document.getElementById('cartSummaryTax');
    const shippingEl = document.getElementById('cartSummaryDelivery');
    const grandTotalEl = document.getElementById('cartSummaryGrandTotal');

    if (subtotalEl) subtotalEl.textContent = Utils.formatCurrency(subtotal);
    if (taxEl) taxEl.textContent = Utils.formatCurrency(tax);
    if (shippingEl) shippingEl.textContent = shipping === 0 ? 'FREE (Threshold met)' : Utils.formatCurrency(shipping);
    if (grandTotalEl) grandTotalEl.textContent = Utils.formatCurrency(grandTotal);
  }

  /**
   * 2. PENDING APPROVALS TAB
   */
  function renderApprovalsTab() {
    const container = document.getElementById('approvalsListContainer');
    if (!container) return;

    const pendingItems = window.StorageManager.getItems(workspaceState.room.code).filter(i => i.status === 'pending');

    if (pendingItems.length === 0) {
      container.innerHTML = `
        <div class="text-center py-5">
          <div style="color: var(--success); margin-bottom: var(--space-3);">
            <i data-lucide="check-check" class="w-12 h-12"></i>
          </div>
          <h5 style="font-weight: 700;">All Items Approved!</h5>
          <p style="color: var(--text-secondary); max-width: 420px; margin: 0 auto;">
            There are currently no pending item requests waiting for administrative review.
          </p>
        </div>
      `;
      return;
    }

    container.innerHTML = pendingItems.map(item => `
      <div class="approval-item-card">
        <div class="d-flex align-items-center gap-3">
          <img src="${item.image || 'assets/logo/cartora-icon.svg'}" alt="${item.name}" class="product-thumb" onerror="this.src='assets/logo/cartora-icon.svg'">
          <div>
            <div class="d-flex align-items-center gap-2 mb-1">
              <span style="font-weight: 700; font-size: 1rem;">${Utils.sanitize(item.name)}</span>
              <span class="cartora-badge badge-priority-${item.priority}">${(item.priority || 'NORMAL').toUpperCase()}</span>
              ${!item.isShared ? '<span class="cartora-badge badge-priority-med">Personal Item</span>' : ''}
            </div>
            <div style="font-size: 0.8125rem; color: var(--text-muted);">
              Requested by <strong>${item.addedBy}</strong> • Qty: <strong>${item.quantity}</strong> • Est: <strong>${Utils.formatCurrency(Number(item.price) * Number(item.quantity))}</strong>
            </div>
            ${item.notes ? `<div style="font-size: 0.8125rem; color: var(--text-secondary); margin-top: 4px; font-style: italic;">"${Utils.sanitize(item.notes)}"</div>` : ''}
          </div>
        </div>

        <div class="approval-actions d-flex align-items-center gap-2">
          <button class="btn-cartora btn-cartora-outline btn-cartora-sm btn-reject-item" data-id="${item.id}" data-name="${item.name}">
            <i data-lucide="x" class="w-3 h-3"></i> Reject...
          </button>
          <button class="btn-cartora btn-cartora-primary btn-cartora-sm btn-approve-item" data-id="${item.id}" data-name="${item.name}">
            <i data-lucide="check" class="w-3 h-3"></i> Approve
          </button>
        </div>
      </div>
    `).join('');

    // Bind Approve (with strict budget revalidation)
    container.querySelectorAll('.btn-approve-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const name = btn.getAttribute('data-name');
        const item = window.StorageManager.getItems().find(i => i.id === id);
        if (!item) return;

        // Revalidate strict budget before approving
        const validation = window.StorageManager.validateItemBudget(workspaceState.room.code, item, 'approved', item.id);
        if (!validation.valid) {
          Utils.showToast('Strict Budget Block', validation.message, 'error');
          return;
        }

        try {
          window.StorageManager.updateItem(id, { status: 'approved' });
          if (validation.warning) {
            Utils.showToast('Item Approved (Notice)', validation.message, 'warning');
          } else {
            Utils.showToast('Item Approved', `"${name}" has been added to the final shopping cart.`, 'success');
          }
          renderBudgetBar();
          renderApprovalsTab();
        } catch (err) {
          Utils.showToast('Approval Failed', err.message, 'error');
        }
      });
    });

    // Bind Reject with modal
    container.querySelectorAll('.btn-reject-item').forEach(btn => {
      btn.addEventListener('click', () => {
        workspaceState.pendingRejectItemId = btn.getAttribute('data-id');
        const name = btn.getAttribute('data-name');
        
        const targetLabel = document.getElementById('rejectItemTargetName');
        if (targetLabel) targetLabel.textContent = `Rejecting: ${name}`;
        
        const modalEl = document.getElementById('rejectReasonModal');
        if (modalEl && window.bootstrap) {
          const modal = new bootstrap.Modal(modalEl);
          modal.show();
        }
      });
    });
  }

  function setupRejectReasonModal() {
    const confirmBtn = document.getElementById('btnConfirmRejectItem');
    if (!confirmBtn) return;

    confirmBtn.addEventListener('click', () => {
      const id = workspaceState.pendingRejectItemId;
      if (!id) return;

      const reasonSelect = document.getElementById('rejectReasonPreset');
      const customNotes = document.getElementById('rejectReasonNotes').value.trim();
      const finalReason = customNotes || (reasonSelect ? reasonSelect.value : 'Administrative rejection');

      window.StorageManager.updateItem(id, { status: 'rejected', rejectionReason: finalReason });
      
      const modalEl = document.getElementById('rejectReasonModal');
      if (modalEl && window.bootstrap) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
      }

      Utils.showToast('Item Rejected', `Reason: ${finalReason}`, 'warning');
      renderBudgetBar();
      renderApprovalsTab();
    });
  }

  /**
   * 3. ADD ITEM MODAL HANDLER
   */
  function setupAddItemForm() {
    const form = document.getElementById('addItemForm');
    if (!form) return;

    form.addEventListener('submit', (e) => {
      e.preventDefault();

      if (!Validation.validateAddItem(form)) {
        Utils.showToast('Validation Error', 'Please complete the required item fields.', 'error');
        return;
      }

      const r = workspaceState.room;
      if (r.isLocked || r.status === 'locked') {
        Utils.showToast('Cart Locked', 'This room cart is currently locked by the admin. No new items can be added.', 'error');
        return;
      }

      // If room is in Approval mode, non-admin additions become 'pending'
      const status = r.mode === 'approval' ? 'pending' : 'approved';
      const isShared = form.querySelector('#itemIsShared') ? form.querySelector('#itemIsShared').checked : true;

      const newItem = {
        roomCode: r.code,
        name: form.querySelector('#addItemName').value.trim(),
        category: form.querySelector('#addItemCategory').value,
        price: Number(form.querySelector('#addItemPrice').value),
        quantity: Number(form.querySelector('#addItemQty').value),
        priority: form.querySelector('#addItemPriority').value,
        isShared: isShared,
        personalFor: !isShared ? form.querySelector('#addItemPersonalUser')?.value || '' : '',
        image: form.querySelector('#addItemImageUrl')?.value.trim() || 'assets/logo/cartora-icon.svg',
        notes: form.querySelector('#addItemNotes')?.value.trim() || '',
        status: status
      };

      // Smart Duplicate Detection Gate
      if (window.CartoraCartService && typeof window.CartoraCartService.detectDuplicate === 'function') {
        const dupCheck = window.CartoraCartService.detectDuplicate(r.code, newItem);
        if (dupCheck.isDuplicate) {
          if (confirm(`Duplicate Product Alert!\n${dupCheck.reason}\n\nClick OK to merge and increase existing item quantity (+${newItem.quantity}), or Cancel to abort.`)) {
            try {
              window.CartoraCartService.resolveDuplicateMerge(dupCheck.existingItem.id, newItem.quantity);
              Utils.showToast('Merged with Existing Item', `Increased quantity for "${dupCheck.existingItem.name}".`, 'success');
              const modalEl = document.getElementById('addItemModal');
              if (modalEl && window.bootstrap) {
                const modal = bootstrap.Modal.getInstance(modalEl);
                if (modal) modal.hide();
              }
              form.reset();
              Validation.resetForm(form);
              renderBudgetBar();
              renderActiveTab();
              return;
            } catch (err) {
              Utils.showToast('Budget Blocked', err.message, 'error');
              return;
            }
          } else {
            return;
          }
        }
      }

      // Budget Validation Gate
      const validation = window.StorageManager.validateItemBudget(r.code, newItem, status);
      if (!validation.valid) {
        Utils.showToast('Strict Budget Blocked', validation.message, 'error');
        return;
      }

      try {
        const saved = window.StorageManager.addItem(newItem);
        window.StorageManager.logActivity(r.code, 'item_added', { targetId: saved.id, targetName: saved.name, updatedValue: { quantity: saved.quantity, price: saved.price } });
      } catch (err) {
        Utils.showToast('Budget Blocked', err.message, 'error');
        return;
      }

      // Hide modal
      const modalEl = document.getElementById('addItemModal');
      if (modalEl && window.bootstrap) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
      }

      form.reset();
      Validation.resetForm(form);

      if (status === 'pending') {
        Utils.showToast('Request Submitted', `"${newItem.name}" submitted for admin approval.`, 'info');
      } else if (validation.warning) {
        Utils.showToast('Added with Budget Warning', `"${newItem.name}" added to cart. ${validation.message}`, 'warning');
      } else {
        Utils.showToast('Item Added', `"${newItem.name}" added directly to shared cart.`, 'success');
      }

      renderBudgetBar();
      renderActiveTab();
    });
  }

  /**
   * 4. MEMBERS TAB & GATEKEEPER APPROVALS
   */
  async function renderMembersTab() {
    const list = document.getElementById('membersListContainer');
    if (!list) return;

    const roomCode = workspaceState.room.code;
    let roster = { approvedMembers: [], pendingRequests: [] };

    if (window.CartoraMembershipService) {
      roster = await window.CartoraMembershipService.getRoomMembers(roomCode);
    } else {
      // Fallback roster
      roster.approvedMembers = [
        { id: 'user-alex', name: 'Alex Rivera (You)', role: 'owner', email: 'alex.rivera@cartora.demo', avatar: 'AR' },
        { id: 'user-sarah', name: 'Sarah Lin', role: 'co-admin', email: 'sarah.lin@example.com', avatar: 'SL' },
        { id: 'user-marcus', name: 'Marcus Vance', role: 'member', email: 'marcus.v@example.com', avatar: 'MV' },
        { id: 'user-elena', name: 'Elena Rostova', role: 'member', email: 'elena.rostova@example.com', avatar: 'ER' }
      ];
    }

    workspaceState.membersData = roster;

    // 1. Pending Join Requests Section (Visible to Admins / Owners)
    const pendingSection = document.getElementById('pendingJoinRequestsSection');
    const pendingList = document.getElementById('pendingRequestsListContainer');
    const pendingCountBadge = document.getElementById('pendingRequestsCountBadge');

    if (pendingSection && pendingList) {
      if (roster.pendingRequests && roster.pendingRequests.length > 0) {
        pendingSection.classList.remove('d-none');
        if (pendingCountBadge) pendingCountBadge.textContent = roster.pendingRequests.length;

        pendingList.innerHTML = roster.pendingRequests.map(req => `
          <div class="cartora-card p-3 d-flex align-items-center justify-content-between">
            <div class="d-flex align-items-center gap-3">
              <div class="avatar avatar-md" style="background: var(--warning-subtle); color: var(--warning);">
                ${req.avatar || '??'}
              </div>
              <div>
                <strong style="color: var(--text-primary); font-size: 0.9375rem;">${Utils.sanitize(req.name || req.email || 'Shopper')}</strong>
                <div style="font-size: 0.75rem; color: var(--text-muted);">
                  Requested to join • ${req.requested_at ? new Date(req.requested_at).toLocaleDateString() : 'Just now'}
                </div>
              </div>
            </div>
            <div class="d-flex align-items-center gap-2">
              <button class="btn-cartora btn-cartora-outline btn-cartora-sm btn-decline-join" data-request-id="${req.id}" data-name="${req.name || req.email}">
                <i data-lucide="x" class="w-3 h-3"></i> Decline
              </button>
              <button class="btn-cartora btn-cartora-primary btn-cartora-sm btn-approve-join" data-request-id="${req.id}" data-name="${req.name || req.email}">
                <i data-lucide="check" class="w-3 h-3"></i> Approve
              </button>
            </div>
          </div>
        `).join('');

        // Attach join response actions
        pendingList.querySelectorAll('.btn-approve-join').forEach(btn => {
          btn.onclick = async () => {
            const reqId = btn.getAttribute('data-request-id');
            const name = btn.getAttribute('data-name');
            try {
              if (window.CartoraMembershipService) {
                await window.CartoraMembershipService.respondToJoinRequest(roomCode, reqId, 'approve');
              }
              Utils.showToast('Request Approved', `${name} is now an approved member!`, 'success');
              await renderMembersTab();
            } catch (err) {
              Utils.showToast('Action Failed', err.message, 'error');
            }
          };
        });

        pendingList.querySelectorAll('.btn-decline-join').forEach(btn => {
          btn.onclick = async () => {
            const reqId = btn.getAttribute('data-request-id');
            const name = btn.getAttribute('data-name');
            try {
              if (window.CartoraMembershipService) {
                await window.CartoraMembershipService.respondToJoinRequest(roomCode, reqId, 'reject');
              }
              Utils.showToast('Request Declined', `Join request from ${name} was declined.`, 'info');
              await renderMembersTab();
            } catch (err) {
              Utils.showToast('Action Failed', err.message, 'error');
            }
          };
        });
      } else {
        pendingSection.classList.add('d-none');
      }
    }

    // 2. Active Approved Members List
    const activeCountBadge = document.getElementById('activeMembersCountBadge');
    if (activeCountBadge) {
      activeCountBadge.textContent = `${roster.approvedMembers.length} Members`;
    }

    list.innerHTML = roster.approvedMembers.map(m => {
      let roleBadge = `<span class="cartora-badge" style="background:var(--bg-subtle); color:var(--text-secondary);">Member</span>`;
      if (m.role === 'owner') {
        roleBadge = `<span class="cartora-badge badge-admin"><i data-lucide="crown" class="w-3 h-3"></i> Room Owner</span>`;
      } else if (m.role === 'co-admin') {
        roleBadge = `<span class="cartora-badge badge-approval-mode"><i data-lucide="shield" class="w-3 h-3"></i> Co-Admin</span>`;
      }

      // Actions menu
      let actionButtons = '';
      if (m.role !== 'owner') {
        actionButtons = `
          <div class="dropdown">
            <button class="btn-icon-cartora" data-bs-toggle="dropdown" aria-label="Member options">
              <i data-lucide="more-vertical" class="w-4 h-4"></i>
            </button>
            <ul class="dropdown-menu dropdown-menu-end shadow-sm">
              ${m.role === 'member' ? `
                <li><a class="dropdown-item btn-promote-member" href="#" data-user-id="${m.id}" data-name="${m.name}"><i data-lucide="shield-check" class="w-4 h-4 me-2 text-primary"></i> Promote to Co-Admin</a></li>
              ` : `
                <li><a class="dropdown-item btn-demote-member" href="#" data-user-id="${m.id}" data-name="${m.name}"><i data-lucide="user-minus" class="w-4 h-4 me-2 text-secondary"></i> Demote to Member</a></li>
              `}
              <li><hr class="dropdown-divider"></li>
              <li><a class="dropdown-item text-danger btn-remove-member" href="#" data-user-id="${m.id}" data-name="${m.name}"><i data-lucide="user-x" class="w-4 h-4 me-2 text-danger"></i> Remove from Room</a></li>
            </ul>
          </div>
        `;
      } else {
        actionButtons = `<span style="font-size: 0.8125rem; color: var(--text-muted); font-style: italic;">Owner</span>`;
      }

      return `
        <div class="cartora-card mb-3 p-3 d-flex align-items-center justify-content-between">
          <div class="d-flex align-items-center gap-3">
            <div class="avatar avatar-md">${m.avatar || Utils.getInitials(m.name)}</div>
            <div>
              <div class="d-flex align-items-center gap-2">
                <strong style="color: var(--text-primary); font-size: 0.9375rem;">${Utils.sanitize(m.name)}</strong>
                ${roleBadge}
              </div>
              <div style="font-size: 0.8125rem; color: var(--text-muted);">${m.email || 'active collaborator'}</div>
            </div>
          </div>

          <div class="d-flex align-items-center gap-3">
            ${actionButtons}
          </div>
        </div>
      `;
    }).join('');

    // Attach actions
    list.querySelectorAll('.btn-promote-member').forEach(btn => {
      btn.onclick = async (e) => {
        e.preventDefault();
        const userId = btn.getAttribute('data-user-id');
        const name = btn.getAttribute('data-name');
        try {
          if (window.CartoraMembershipService) {
            await window.CartoraMembershipService.promoteToCoAdmin(roomCode, userId);
          }
          Utils.showToast('Promoted', `${name} is now a Co-Admin of this room.`, 'success');
          await renderMembersTab();
        } catch (err) {
          Utils.showToast('Promotion Failed', err.message, 'error');
        }
      };
    });

    list.querySelectorAll('.btn-demote-member').forEach(btn => {
      btn.onclick = async (e) => {
        e.preventDefault();
        const userId = btn.getAttribute('data-user-id');
        const name = btn.getAttribute('data-name');
        try {
          if (window.CartoraMembershipService) {
            await window.CartoraMembershipService.demoteToMember(roomCode, userId);
          }
          Utils.showToast('Demoted', `${name} is now a standard Member.`, 'info');
          await renderMembersTab();
        } catch (err) {
          Utils.showToast('Demotion Failed', err.message, 'error');
        }
      };
    });

    list.querySelectorAll('.btn-remove-member').forEach(btn => {
      btn.onclick = async (e) => {
        e.preventDefault();
        const userId = btn.getAttribute('data-user-id');
        const name = btn.getAttribute('data-name');
        if (confirm(`Remove ${name} from this room? They will lose access to the shared cart.`)) {
          try {
            if (window.CartoraMembershipService) {
              await window.CartoraMembershipService.removeMember(roomCode, userId);
            }
            Utils.showToast('Member Removed', `${name} was removed from the room.`, 'warning');
            await renderMembersTab();
          } catch (err) {
            Utils.showToast('Removal Failed', err.message, 'error');
          }
        }
      };
    });

    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * 5. ACTIVITY HISTORY TAB
   */
  function renderHistoryTab() {
    const list = document.getElementById('historyTimelineContainer');
    if (!list) return;

    const activities = [
      { user: 'Elena Rostova', action: 'requested item', target: 'Ultra-Soft Bamboo Paper Towels', time: '12 minutes ago', badge: 'info' },
      { user: 'Marcus Vance', action: 'added personal request', target: 'Cold Brew Concentrate', time: '45 minutes ago', badge: 'warning' },
      { user: 'Alex Rivera (Owner)', action: 'approved item', target: 'Organic Oat Milk (64 fl oz)', time: '2 hours ago', badge: 'success' },
      { user: 'Sarah Lin', action: 'joined room', target: 'Apartment 4B Weekly Groceries', time: '5 hours ago', badge: 'primary' },
      { user: 'System', action: 'budget warning', target: 'Room passed 65% spending threshold', time: '1 day ago', badge: 'warning' }
    ];

    list.innerHTML = activities.map(act => `
      <div class="d-flex align-items-start gap-3 py-3 border-bottom" style="border-color: var(--border-subtle) !important;">
        <div class="avatar avatar-sm">${Utils.getInitials(act.user)}</div>
        <div style="flex: 1;">
          <div style="font-size: 0.875rem; color: var(--text-primary);">
            <strong>${act.user}</strong> ${act.action} <span style="font-weight: 600; color: var(--primary);">"${act.target}"</span>
          </div>
          <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 2px;">${act.time}</div>
        </div>
      </div>
    `).join('');

    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * 6. GROUP CHAT TAB
   */
  function renderChatTab() {
    const messagesBox = document.getElementById('chatMessagesContainer');
    if (!messagesBox) return;
    messagesBox.scrollTop = messagesBox.scrollHeight;
  }

  function setupChatComposer() {
    const sendBtn = document.getElementById('btnSendChatMessage');
    const input = document.getElementById('chatMessageInput');
    const container = document.getElementById('chatMessagesContainer');
    if (!sendBtn || !input || !container) return;

    const sendMessage = () => {
      const text = input.value.trim();
      if (!text) return;

      const bubble = document.createElement('div');
      bubble.className = 'chat-bubble sent';
      bubble.innerHTML = `
        <div style="font-size: 0.75rem; font-weight: 700; opacity: 0.9; margin-bottom: 2px;">You</div>
        <div>${Utils.sanitize(text)}</div>
        <div style="font-size: 0.6875rem; opacity: 0.75; text-align: right; margin-top: 2px;">Just now</div>
      `;

      container.appendChild(bubble);
      input.value = '';
      container.scrollTop = container.scrollHeight;
    };

    sendBtn.addEventListener('click', sendMessage);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendMessage();
      }
    });
  }

  /**
   * 7. EXPENSES TAB
   */
  function renderExpensesTab() {
    const container = document.getElementById('expensesBreakdownContainer');
    if (!container) return;

    const members = [
      { name: 'Alex Rivera (Owner)', personal: 28.50, shared: 75.40, total: 103.90, percent: 30 },
      { name: 'Sarah Lin (Co-Admin)', personal: 12.00, shared: 75.40, total: 87.40, percent: 25 },
      { name: 'Marcus Vance', personal: 0.00, shared: 75.40, total: 75.40, percent: 22 },
      { name: 'Elena Rostova', personal: 0.00, shared: 75.40, total: 75.40, percent: 23 }
    ];

    container.innerHTML = members.map(m => `
      <div class="member-expense-card mb-3">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <strong>${m.name}</strong>
          <span style="font-weight: 700; color: var(--primary); font-size: 1.1rem;">${Utils.formatCurrency(m.total)}</span>
        </div>
        <div class="cartora-progress mb-2">
          <div class="cartora-progress-bar bg-progress-normal" style="width: ${m.percent}%"></div>
        </div>
        <div class="d-flex justify-content-between text-muted" style="font-size: 0.8125rem;">
          <span>Personal items: <strong>${Utils.formatCurrency(m.personal)}</strong></span>
          <span>Shared split share: <strong>${Utils.formatCurrency(m.shared)}</strong></span>
        </div>
      </div>
    `).join('');
  }

  /**
   * 8. RECEIPTS TAB
   */
  function renderReceiptsTab() {
    // Receipts tab view
  }

  /**
   * Helper: Check if current user is an authorized admin / owner
   */
  function isCurrentUserAdmin() {
    const r = workspaceState.room;
    if (!r) return false;
    const user = window.CartoraAuth ? window.CartoraAuth.getUser() : null;
    const currentUserId = user?.id || 'user-alex';
    const currentEmail = (user?.email || '').toLowerCase();

    // Check room owner id or name match
    if (r.adminId && r.adminId === currentUserId) return true;
    if (r.owner_id && r.owner_id === currentUserId) return true;
    if (r.adminName && (r.adminName.includes('(You)') || r.adminName === user?.user_metadata?.full_name)) return true;

    // Check roster role if populated
    if (workspaceState.membersData?.approvedMembers?.length > 0) {
      const member = workspaceState.membersData.approvedMembers.find(m => 
        (m.id && m.id === currentUserId) || 
        (m.email && m.email.toLowerCase() === currentEmail)
      );
      if (member) {
        return (member.role === 'owner' || member.role === 'co-admin');
      }
    }
    return true; // Default fallback for demo mode
  }

  /**
   * 9. ROOM SETTINGS & ADMIN CONTROLS TAB
   */
  function renderSettingsTab() {
    const r = workspaceState.room;
    if (!r) return;

    const form = document.getElementById('adminRoomSettingsForm');
    if (!form) return;

    const isAdmin = isCurrentUserAdmin();
    const noticeEl = form.querySelector('#adminSettingsPermissionNotice');
    const submitBtn = form.querySelector('#saveRoomSettingsBtn');

    if (!isAdmin) {
      if (noticeEl) noticeEl.classList.remove('d-none');
      if (submitBtn) submitBtn.disabled = true;
      form.querySelectorAll('input, select, textarea').forEach(el => el.disabled = true);
    } else {
      if (noticeEl) noticeEl.classList.add('d-none');
      if (submitBtn) submitBtn.disabled = false;
      form.querySelectorAll('input, select, textarea').forEach(el => el.disabled = false);
    }

    const nameInput = form.querySelector('#adminSettingsRoomName');
    const descInput = form.querySelector('#adminSettingsDesc');
    const catSelect = form.querySelector('#adminSettingsCategory');
    const budgetToggle = form.querySelector('#adminSettingsBudgetEnabled');
    const budgetContainer = form.querySelector('#adminSettingsBudgetContainer');
    const budgetInput = form.querySelector('#adminSettingsBudget');
    const perMemberInput = form.querySelector('#adminSettingsPerMemberBudget');
    const freeDeliveryInput = form.querySelector('#adminSettingsFreeDelivery');

    if (nameInput) nameInput.value = r.name || '';
    if (descInput) descInput.value = r.description || '';
    if (catSelect && r.category) catSelect.value = r.category;

    if (budgetToggle) {
      budgetToggle.checked = r.budgetEnabled !== false;
    }
    if (budgetContainer) {
      budgetContainer.style.display = (r.budgetEnabled !== false) ? 'block' : 'none';
    }

    // Budget Mode radios
    const strictRadio = form.querySelector('#adminBudgetModeStrict');
    const flexRadio = form.querySelector('#adminBudgetModeFlexible');
    if (r.budgetMode === 'strict') {
      if (strictRadio) strictRadio.checked = true;
    } else {
      if (flexRadio) flexRadio.checked = true;
    }

    if (budgetInput) budgetInput.value = r.budget !== undefined ? r.budget : 500;
    if (perMemberInput) perMemberInput.value = r.perMemberBudget !== undefined ? r.perMemberBudget : 125;
    if (freeDeliveryInput) freeDeliveryInput.value = r.freeDeliveryThreshold !== undefined ? r.freeDeliveryThreshold : 400;

    // Operating mode
    const modeApprovalRadio = form.querySelector('#modeApproval');
    const modeOpenRadio = form.querySelector('#modeOpen');
    if (r.mode === 'approval' && modeApprovalRadio) modeApprovalRadio.checked = true;
    else if (modeOpenRadio) modeOpenRadio.checked = true;

    // Cart Lock Switch
    const lockSwitch = form.querySelector('#adminCartLockSwitch');
    if (lockSwitch) lockSwitch.checked = (r.isLocked || r.status === 'locked');
  }

  function setupAdminSettings() {
    const form = document.getElementById('adminRoomSettingsForm');
    if (!form) return;

    // Budget tracking toggle listener
    const budgetToggle = form.querySelector('#adminSettingsBudgetEnabled');
    const budgetContainer = form.querySelector('#adminSettingsBudgetContainer');
    if (budgetToggle && budgetContainer) {
      budgetToggle.addEventListener('change', (e) => {
        budgetContainer.style.display = e.target.checked ? 'block' : 'none';
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      if (!isCurrentUserAdmin()) {
        Utils.showToast('Permission Denied', 'Only room administrators can modify room settings.', 'error');
        return;
      }

      const newMode = form.querySelector('input[name="settingsOperatingMode"]:checked')?.value || 'approval';
      const isLocked = form.querySelector('#adminCartLockSwitch')?.checked || false;
      const budgetEnabled = form.querySelector('#adminSettingsBudgetEnabled')?.checked ?? true;
      const budgetMode = form.querySelector('input[name="adminSettingsBudgetMode"]:checked')?.value || 'flexible';

      const updates = {
        name: form.querySelector('#adminSettingsRoomName').value.trim(),
        description: form.querySelector('#adminSettingsDesc').value.trim(),
        category: form.querySelector('#adminSettingsCategory')?.value || 'Grocery Shopping',
        budgetEnabled: budgetEnabled,
        budgetMode: budgetMode,
        budget: budgetEnabled ? (Number(form.querySelector('#adminSettingsBudget').value) || 0) : 0,
        perMemberBudget: budgetEnabled ? (Number(form.querySelector('#adminSettingsPerMemberBudget')?.value) || 0) : 0,
        freeDeliveryThreshold: budgetEnabled ? (Number(form.querySelector('#adminSettingsFreeDelivery').value) || 0) : 0,
        mode: newMode,
        isLocked: isLocked,
        status: isLocked ? 'locked' : 'active'
      };

      try {
        if (window.CartoraRoomService) {
          await window.CartoraRoomService.toggleCartLock(workspaceState.room.code, isLocked);
        }
        if (window.StorageManager) {
          window.StorageManager.updateRoom(workspaceState.room.code, updates);
        }
        if (window.CartoraRepository && window.CartoraAuth?.getMode() === 'supabase') {
          await window.CartoraRepository.updateRoom(workspaceState.room.code, updates);
        }
        Utils.showToast('Settings Saved', 'Administrative room budget configurations updated.', 'success');
        await refreshRoomData();
        renderRoomHeader();
        renderBudgetBar();
      } catch (err) {
        Utils.showToast('Save Failed', err.message, 'error');
      }
    });

    // Direct Cart Lock switch toggle
    const lockSwitch = form.querySelector('#adminCartLockSwitch');
    if (lockSwitch) {
      lockSwitch.addEventListener('change', async (e) => {
        const lock = e.target.checked;
        try {
          if (window.CartoraRoomService) {
            await window.CartoraRoomService.toggleCartLock(workspaceState.room.code, lock);
          } else {
            window.StorageManager.updateRoom(workspaceState.room.code, { isLocked: lock, status: lock ? 'locked' : 'active' });
          }
          Utils.showToast(lock ? 'Cart Locked' : 'Cart Unlocked', lock ? 'Members cannot add new items while locked.' : 'Members may add items.', lock ? 'warning' : 'success');
          await refreshRoomData();
          renderRoomHeader();
        } catch (err) {
          Utils.showToast('Lock Failed', err.message, 'error');
        }
      });
    }

    // Archive Room button
    const archiveBtn = document.getElementById('btnArchiveRoom');
    if (archiveBtn) {
      archiveBtn.addEventListener('click', async () => {
        if (confirm(`Archive room "${workspaceState.room.name}"? It will be moved to archived rooms and locked.`)) {
          try {
            if (window.CartoraRoomService) {
              await window.CartoraRoomService.archiveRoom(workspaceState.room.code);
            } else {
              window.StorageManager.updateRoom(workspaceState.room.code, { status: 'archived', isLocked: true });
            }
            Utils.showToast('Room Archived', 'Room has been archived.', 'info');
            setTimeout(() => {
              window.location.href = 'dashboard.html';
            }, 600);
          } catch (err) {
            Utils.showToast('Archive Failed', err.message, 'error');
          }
        }
      });
    }

    // Delete Room button
    const deleteBtn = document.getElementById('btnDeleteRoom');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', async () => {
        if (confirm(`Are you sure you want to permanently delete room "${workspaceState.room.name}"? This action cannot be undone.`)) {
          try {
            if (window.CartoraRoomService) {
              await window.CartoraRoomService.deleteRoom(workspaceState.room.code);
            } else {
              window.StorageManager.deleteRoom(workspaceState.room.code);
            }
            Utils.showToast('Room Deleted', 'The room has been removed.', 'error');
            setTimeout(() => {
              window.location.href = 'dashboard.html';
            }, 600);
          } catch (err) {
            Utils.showToast('Delete Failed', err.message, 'error');
          }
        }
      });
    }

    // Transfer Ownership button (open modal and populate select)
    const openTransferBtn = document.getElementById('btnTransferOwnershipOpen');
    if (openTransferBtn) {
      openTransferBtn.addEventListener('click', () => {
        const select = document.getElementById('newAdminSelect');
        if (select && workspaceState.membersData?.approvedMembers) {
          const eligible = workspaceState.membersData.approvedMembers.filter(m => m.role !== 'owner');
          if (eligible.length === 0) {
            select.innerHTML = '<option value="" disabled>No eligible members to transfer to</option>';
          } else {
            select.innerHTML = eligible.map(m => `
              <option value="${m.id || m.name}">${Utils.sanitize(m.name)} (${m.role})</option>
            `).join('');
          }
        }
      });
    }

    // Confirm Ownership Transfer
    const transferConfirmBtn = document.getElementById('btnConfirmTransferOwnership');
    if (transferConfirmBtn) {
      transferConfirmBtn.addEventListener('click', async () => {
        const select = document.getElementById('newAdminSelect');
        const targetId = select ? select.value : null;
        if (!targetId) {
          Utils.showToast('Error', 'Please select an eligible member.', 'error');
          return;
        }

        try {
          if (window.CartoraMembershipService) {
            await window.CartoraMembershipService.transferOwnership(workspaceState.room.code, targetId);
          } else {
            workspaceState.room.adminName = targetId;
            window.StorageManager.updateRoom(workspaceState.room.code, { adminName: targetId });
          }

          Utils.showToast('Ownership Transferred', `Room ownership transferred successfully.`, 'success');
          const modalEl = document.getElementById('transferOwnershipModal');
          if (modalEl && window.bootstrap) {
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();
          }

          await refreshRoomData();
          renderRoomHeader();
          await renderMembersTab();
        } catch (err) {
          Utils.showToast('Transfer Failed', err.message, 'error');
        }
      });
    }
  }

  await init();
});
