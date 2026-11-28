/**
 * CARTORA — DASHBOARD CONTROLLER
 * Phase 3: Room Creation, Category System, Role-Aware Filtering & QR Sharing Integration
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Only execute on dashboard page
  if (!document.getElementById('dashboardRoomsGrid')) return;

  // Route protection
  if (window.CartoraAuth && !window.CartoraAuth.requireAuth()) {
    return;
  }

  const state = {
    currentTab: 'all', // 'all' | 'my-rooms' | 'joined' | 'pending' | 'archived'
    selectedCategory: 'all',
    searchQuery: '',
    isLoading: true
  };

  async function getRoomsData() {
    if (window.CartoraRepository) {
      return await window.CartoraRepository.getRooms();
    }
    return window.StorageManager ? window.StorageManager.getRooms() : [];
  }

  async function getItemsData() {
    if (window.CartoraRepository) {
      return await window.CartoraRepository.getItems();
    }
    return window.StorageManager ? window.StorageManager.getItems() : [];
  }

  async function init() {
    await renderDashboardStats();
    await renderRooms();
    setupFilters();
    setupCreateRoomForm();
    setupJoinRoomForm();
    await setupNotifications();

    // Listen for storage / repository updates
    window.addEventListener('cartora:rooms-updated', async () => {
      await renderDashboardStats();
      await renderRooms();
    });

    window.addEventListener('cartora:storage-synced', async (e) => {
      if (e.detail.key === STORAGE_KEYS.ROOMS || e.detail.key === STORAGE_KEYS.ITEMS) {
        await renderDashboardStats();
        await renderRooms();
      }
    });

    window.addEventListener('cartora:connection-changed', async () => {
      await renderDashboardStats();
      await renderRooms();
    });

    window.addEventListener('cartora:currency-changed', async () => {
      await renderDashboardStats();
      await renderRooms();
    });

    window.addEventListener('cartora:profile-updated', async () => {
      await renderDashboardStats();
      await renderRooms();
    });
  }

  /**
   * Calculate and update top stats metrics
   */
  async function renderDashboardStats() {
    const rooms = await getRoomsData();
    const allItems = await getItemsData();

    const activeRooms = rooms.filter(r => r.status === 'active' || r.status === 'locked');
    const totalExpenses = rooms.reduce((sum, r) => sum + (Number(r.spent) || 0), 0);
    const pendingApprovals = allItems.filter(i => i.status === 'pending');
    const freeDeliveryQualified = rooms.filter(r => (Number(r.spent) || 0) >= (Number(r.freeDeliveryThreshold) || 0) && (Number(r.freeDeliveryThreshold) || 0) > 0).length;

    const activeRoomsCountEl = document.getElementById('statActiveRoomsCount');
    const totalExpensesEl = document.getElementById('statTotalExpenses');
    const pendingApprovalsEl = document.getElementById('statPendingApprovalsCount');
    const qualifiedFreeDeliveryEl = document.getElementById('statFreeDeliveryCount');

    if (activeRoomsCountEl) activeRoomsCountEl.textContent = activeRooms.length;
    if (totalExpensesEl) totalExpensesEl.textContent = Utils.formatCurrency(totalExpenses);
    if (pendingApprovalsEl) pendingApprovalsEl.textContent = pendingApprovals.length;
    if (qualifiedFreeDeliveryEl) qualifiedFreeDeliveryEl.textContent = `${freeDeliveryQualified}/${rooms.length}`;
  }

  /**
   * Determine user's role in a given room
   */
  function getUserRoleInRoom(room) {
    const currentUser = window.CartoraAuth ? window.CartoraAuth.getUser() : null;
    const currentEmail = currentUser?.email || 'alex.rivera@cartora.demo';
    const currentName = currentUser?.user_metadata?.full_name || 'Alex Rivera';

    if (room.adminName === currentName || room.owner_email === currentEmail || room.user_role === 'owner') {
      return 'owner';
    }
    if (room.user_role === 'co-admin') {
      return 'co-admin';
    }
    if (room.isOwner !== false) {
      // By default in demo mode for first room
      return room.code === 'CART-4092' ? 'owner' : 'member';
    }
    return 'member';
  }

  /**
   * Render filtered rooms list with empty state and loaders
   */
  async function renderRooms() {
    const grid = document.getElementById('dashboardRoomsGrid');
    if (!grid) return;

    let rooms = await getRoomsData();

    // Tab Filter
    if (state.currentTab === 'archived') {
      rooms = rooms.filter(r => r.status === 'archived');
    } else if (state.currentTab === 'my-rooms') {
      rooms = rooms.filter(r => r.status !== 'archived' && getUserRoleInRoom(r) === 'owner');
    } else if (state.currentTab === 'joined') {
      rooms = rooms.filter(r => r.status !== 'archived' && getUserRoleInRoom(r) !== 'owner');
    } else if (state.currentTab === 'pending') {
      // Pending join requests or rooms awaiting admin action
      rooms = rooms.filter(r => {
        const pendingKey = 'cartora_demo_pending_members_' + r.code;
        const pending = JSON.parse(localStorage.getItem(pendingKey) || '[]');
        return pending.length > 0 || r.has_pending_request;
      });
    } else {
      // 'all' excludes archived by default
      rooms = rooms.filter(r => r.status !== 'archived');
    }

    // Category Filter
    if (state.selectedCategory !== 'all') {
      rooms = rooms.filter(r => (r.category || '').toLowerCase() === state.selectedCategory.toLowerCase());
    }

    // Search Query
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.toLowerCase();
      rooms = rooms.filter(r => 
        (r.name || '').toLowerCase().includes(q) || 
        (r.code || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.category || '').toLowerCase().includes(q)
      );
    }

    // Empty state
    if (rooms.length === 0) {
      const isLiveMode = window.CartoraSupabase && window.CartoraSupabase.isConfigured() && window.CartoraSupabase.getMode() === 'supabase';
      
      grid.innerHTML = `
        <div class="col-12 text-center py-5">
          <div style="color: var(--text-muted); margin-bottom: var(--space-3);">
            <i data-lucide="package-search" class="w-12 h-12"></i>
          </div>
          <h4 style="font-weight: 700;">No Rooms Found</h4>
          <p style="color: var(--text-secondary); max-width: 440px; margin: 0 auto var(--space-4);">
            ${isLiveMode 
              ? 'You have no rooms matching this filter in your Supabase account. Create or join a room to collaborate!' 
              : 'No rooms match your current filters. Try selecting "All Rooms" or create a new room to collaborate.'}
          </p>
          <div class="d-flex justify-content-center gap-2">
            <button class="btn-cartora btn-primary-cartora" data-bs-toggle="modal" data-bs-target="#createRoomModal">
              <i data-lucide="plus-circle" class="w-4 h-4"></i> Create New Room
            </button>
            <button class="btn-cartora btn-outline-cartora" data-bs-toggle="modal" data-bs-target="#joinRoomModal">
              <i data-lucide="log-in" class="w-4 h-4"></i> Join with Code
            </button>
          </div>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    grid.innerHTML = rooms.map(room => {
      const budget = Number(room.budget) || 0;
      const spent = Number(room.spent) || 0;
      const spentPercent = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
      let progressColor = 'bg-progress-normal';
      if (spentPercent >= 90) progressColor = 'bg-progress-danger';
      else if (spentPercent >= 75) progressColor = 'bg-progress-warning';

      // Mode Badge
      const isApproval = room.mode === 'approval';
      const modeBadge = isApproval
        ? `<span class="cartora-badge badge-approval-mode"><i data-lucide="shield-check" class="w-3 h-3"></i> Approval Mode</span>`
        : `<span class="cartora-badge badge-open-mode"><i data-lucide="zap" class="w-3 h-3"></i> Open Mode</span>`;

      // Status Badge
      let statusBadge = `<span class="cartora-badge" style="background:var(--bg-subtle); color:var(--text-secondary);"><i data-lucide="circle-dot" class="w-3 h-3 text-cartora-success"></i> Active</span>`;
      if (room.status === 'locked' || room.isLocked) {
        statusBadge = `<span class="cartora-badge badge-priority-urgent"><i data-lucide="lock" class="w-3 h-3"></i> Locked</span>`;
      } else if (room.status === 'archived') {
        statusBadge = `<span class="cartora-badge" style="background:var(--bg-subtle); color:var(--text-muted);"><i data-lucide="archive" class="w-3 h-3"></i> Archived</span>`;
      }

      // Role Badge
      const role = getUserRoleInRoom(room);
      let roleBadge = `<span class="cartora-badge" style="background:var(--bg-subtle); color:var(--text-secondary);"><i data-lucide="user" class="w-3 h-3"></i> Member</span>`;
      if (role === 'owner') {
        roleBadge = `<span class="cartora-badge badge-admin"><i data-lucide="crown" class="w-3 h-3"></i> Owner</span>`;
      } else if (role === 'co-admin') {
        roleBadge = `<span class="cartora-badge badge-approval-mode"><i data-lucide="shield" class="w-3 h-3"></i> Co-Admin</span>`;
      }

      // Free Delivery
      const freeDeliveryThreshold = Number(room.freeDeliveryThreshold) || 0;
      const freeDeliveryStatus = freeDeliveryThreshold > 0 && spent >= freeDeliveryThreshold
        ? '<span class="text-cartora-success fw-bold"><i data-lucide="truck" class="w-3 h-3"></i> Free Shipping Met</span>'
        : (freeDeliveryThreshold > 0 ? `<span>${Utils.formatCurrency(freeDeliveryThreshold - spent)} to Free Delivery</span>` : '<span>Standard Delivery</span>');

      // Deadline Display
      let deadlineHtml = '';
      if (room.deadline) {
        const today = new Date().toISOString().split('T')[0];
        const isPast = room.deadline < today;
        deadlineHtml = `
          <div class="d-flex align-items-center gap-1 ${isPast ? 'text-cartora-error fw-bold' : 'text-muted'}" style="font-size: 0.75rem;">
            <i data-lucide="calendar" class="w-3 h-3"></i>
            <span>${isPast ? 'Ended: ' : 'Deadline: '}<strong>${room.deadline}</strong></span>
          </div>
        `;
      }

      return `
        <div class="room-card">
          <div class="room-card-header">
            <div>
              <div class="d-flex align-items-center gap-2 mb-1">
                <span class="room-title">${Utils.sanitize(room.name)}</span>
                ${roleBadge}
              </div>
              <div class="d-flex align-items-center gap-2">
                <button class="room-code-badge" data-copy="${room.code}" title="Click to copy room code">
                  <i data-lucide="hash" class="w-3 h-3"></i> ${room.code}
                  <i data-lucide="copy" class="w-3 h-3 ms-1 text-muted"></i>
                </button>
                ${statusBadge}
              </div>
            </div>
            ${modeBadge}
          </div>

          <p style="font-size: 0.875rem; color: var(--text-secondary); margin: 0; line-height: 1.4;">
            ${Utils.sanitize(room.description || 'Shared collaborative shopping cart.')}
          </p>

          <div class="room-budget-preview">
            <div class="room-budget-labels">
              <span>Spent: <strong>${Utils.formatCurrency(spent)}</strong></span>
              <span>Budget: <strong>${budget > 0 ? Utils.formatCurrency(budget) : 'No cap'}</strong></span>
            </div>
            <div class="cartora-progress">
              <div class="cartora-progress-bar ${progressColor}" style="width: ${spentPercent}%"></div>
            </div>
            <div class="d-flex justify-content-between text-muted" style="font-size: 0.75rem;">
              <span>${spentPercent}% utilized</span>
              ${freeDeliveryStatus}
            </div>
          </div>

          <div class="room-card-footer">
            <div class="d-flex flex-column gap-1">
              <div class="d-flex align-items-center gap-2">
                <span class="badge" style="background-color: var(--bg-subtle); color: var(--text-secondary); font-size: 0.75rem;">
                  <i data-lucide="users" class="w-3 h-3"></i> ${room.membersCount || 1} / ${room.memberLimit || 10} members
                </span>
                <span class="badge" style="background-color: var(--bg-subtle); color: var(--text-secondary); font-size: 0.75rem;">
                  <i data-lucide="tag" class="w-3 h-3"></i> ${Utils.sanitize(room.category || 'Grocery Shopping')}
                </span>
              </div>
              ${deadlineHtml}
            </div>

            <div class="d-flex align-items-center gap-2">
              <button class="btn-cartora btn-secondary-cartora btn-sm-cartora btn-share-room" data-room-code="${room.code}" title="Share / Invite via Link & QR Code">
                <i data-lucide="share-2" class="w-3 h-3"></i>
              </button>
              <a href="room.html?code=${room.code}" class="btn-cartora btn-primary-cartora btn-sm-cartora">
                <span>Open Cart</span> <i data-lucide="arrow-right" class="w-3 h-3"></i>
              </a>
            </div>
          </div>
        </div>
      `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
    attachCopyHandlers();
    attachShareHandlers(rooms);
  }

  /**
   * Setup tabs and search query listeners
   */
  function setupFilters() {
    // Tab filtering (All Rooms, My Rooms, Joined Rooms, Pending Requests, Archived)
    const tabs = document.querySelectorAll('.dashboard-tabs button');
    tabs.forEach(tab => {
      tab.addEventListener('click', async (e) => {
        tabs.forEach(t => t.classList.remove('active'));
        e.target.classList.add('active');
        state.currentTab = e.target.getAttribute('data-tab') || 'all';
        await renderRooms();
      });
    });

    // Category filtering
    const categorySelect = document.getElementById('categoryFilterSelect');
    if (categorySelect) {
      categorySelect.addEventListener('change', async (e) => {
        state.selectedCategory = e.target.value;
        await renderRooms();
      });
    }

    // Search filtering
    const searchInput = document.getElementById('roomSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', Utils.debounce(async (e) => {
        state.searchQuery = e.target.value;
        await renderRooms();
      }, 250));
    }
  }

  /**
   * Create Room Form Handler
   */
  function setupCreateRoomForm() {
    const form = document.getElementById('createRoomForm');
    if (!form) return;

    // Category conditional text input for "Custom Shopping"
    const catSelect = form.querySelector('#roomCategory');
    const customContainer = form.querySelector('#customCategoryContainer');
    const customInput = form.querySelector('#customCategoryInput');
    if (catSelect && customContainer) {
      catSelect.addEventListener('change', (e) => {
        if (e.target.value === 'Custom Shopping') {
          customContainer.classList.remove('d-none');
          if (customInput) customInput.focus();
        } else {
          customContainer.classList.add('d-none');
          if (customInput) customInput.value = '';
        }
      });
    }

    // Password visibility toggle
    const togglePwdBtn = form.querySelector('#toggleRoomPasswordBtn');
    const pwdInput = form.querySelector('#roomPassword');
    if (togglePwdBtn && pwdInput) {
      togglePwdBtn.addEventListener('click', () => {
        const isPwd = pwdInput.type === 'password';
        pwdInput.type = isPwd ? 'text' : 'password';
        togglePwdBtn.innerHTML = isPwd 
          ? '<i data-lucide="eye-off" class="w-4 h-4"></i>' 
          : '<i data-lucide="eye" class="w-4 h-4"></i>';
        if (window.lucide) window.lucide.createIcons();
      });
    }

    // Master notification toggle
    const masterNotif = form.querySelector('#notifMasterToggle');
    const childNotifs = form.querySelectorAll('.child-notif-toggle');

    if (masterNotif) {
      masterNotif.addEventListener('change', (e) => {
        childNotifs.forEach(chk => {
          chk.checked = e.target.checked;
          chk.disabled = !e.target.checked;
        });
      });
    }

    // Budget enabled toggle
    const budgetToggle = form.querySelector('#budgetEnabled');
    const budgetFields = form.querySelector('#budgetFieldsContainer');
    if (budgetToggle && budgetFields) {
      budgetToggle.addEventListener('change', (e) => {
        budgetFields.style.display = e.target.checked ? 'flex' : 'none';
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const nameVal = form.querySelector('#roomName').value.trim();
      const catVal = form.querySelector('#roomCategory').value;
      const customCatVal = customInput ? customInput.value.trim() : '';

      if (!nameVal) {
        Utils.showToast('Validation Error', 'Room name is required.', 'error');
        return;
      }
      if (!catVal) {
        Utils.showToast('Validation Error', 'Please select a room category.', 'error');
        return;
      }
      if (catVal === 'Custom Shopping' && !customCatVal) {
        Utils.showToast('Validation Error', 'Please enter your custom category name.', 'error');
        return;
      }

      // Check deadline not in past
      const deadlineVal = form.querySelector('#roomDeadline').value;
      if (deadlineVal) {
        const today = new Date().toISOString().split('T')[0];
        if (deadlineVal < today) {
          Utils.showToast('Invalid Deadline', 'Shopping deadline cannot be in the past.', 'error');
          return;
        }
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status"></span> Creating...';
      }

      const roomMode = form.querySelector('input[name="roomMode"]:checked').value;
      const budgetEnabled = form.querySelector('#budgetEnabled').checked;
      const budgetMode = form.querySelector('input[name="roomBudgetMode"]:checked')?.value || 'flexible';

      const newRoomData = {
        name: nameVal,
        description: form.querySelector('#roomDescription').value.trim(),
        category: catVal,
        customCategory: customCatVal,
        mode: roomMode,
        deadline: deadlineVal || null,
        memberLimit: Number(form.querySelector('#roomMemberLimit').value) || 10,
        password: pwdInput && pwdInput.value.trim() ? pwdInput.value.trim() : null,
        budgetEnabled: budgetEnabled,
        budgetMode: budgetMode,
        budget: budgetEnabled ? Number(form.querySelector('#roomBudgetAmount').value) : 0,
        perMemberBudget: budgetEnabled ? Number(form.querySelector('#roomPerMemberBudget')?.value || 0) : 0,
        freeDeliveryThreshold: budgetEnabled ? (Number(form.querySelector('#freeDeliveryThreshold').value) || 0) : 0,
        requireApproval: form.querySelector('#permJoinApproval').checked,
        permissions: {
          editOwnItems: form.querySelector('#permEditOwn').checked,
          deleteOwnItems: form.querySelector('#permDeleteOwn').checked,
          allowComments: form.querySelector('#permComments').checked,
          allowVoting: form.querySelector('#permVoting').checked,
          joinApproval: form.querySelector('#permJoinApproval').checked,
          allowInvites: form.querySelector('#permInvites').checked
        },
        notifications: {
          master: masterNotif ? masterNotif.checked : true,
          itemAdded: form.querySelector('#notifItemAdd')?.checked ?? true,
          itemEdited: form.querySelector('#notifItemEdit')?.checked ?? true,
          itemRemoved: form.querySelector('#notifItemRemove')?.checked ?? true,
          memberJoined: form.querySelector('#notifMemberJoin')?.checked ?? true,
          memberLeft: form.querySelector('#notifMemberLeave')?.checked ?? true,
          approvalRequested: form.querySelector('#notifApprovalReq')?.checked ?? true,
          budgetExceeded: form.querySelector('#notifBudgetOver')?.checked ?? true,
          deadlineApproaching: form.querySelector('#notifDeadlineApproaching')?.checked ?? true
        }
      };

      try {
        let created;
        if (window.CartoraRoomService) {
          created = await window.CartoraRoomService.createRoom(newRoomData);
        } else if (window.CartoraRepository) {
          created = await window.CartoraRepository.createRoom(newRoomData);
        } else {
          created = window.StorageManager.createRoom(newRoomData);
        }

        // Dismiss modal
        const modalEl = document.getElementById('createRoomModal');
        if (modalEl && window.bootstrap) {
          const modalInstance = bootstrap.Modal.getInstance(modalEl);
          if (modalInstance) modalInstance.hide();
        }

        form.reset();
        if (customContainer) customContainer.classList.add('d-none');
        Utils.showToast('Room Created!', `Room "${created.name}" created with code ${created.code}.`, 'success');
        await renderDashboardStats();
        await renderRooms();
      } catch (err) {
        Utils.showToast('Creation Failed', err.message || 'Could not create room in database.', 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i> Create Room';
          if (window.lucide) window.lucide.createIcons();
        }
      }
    });
  }

  /**
   * Join Room Form Handler
   */
  function setupJoinRoomForm() {
    const form = document.getElementById('joinRoomForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const codeInput = form.querySelector('#joinRoomCode');
      const enteredCode = codeInput.value.trim().toUpperCase();
      const pwdInput = form.querySelector('#joinRoomPassword');
      const password = pwdInput ? pwdInput.value.trim() : null;

      if (!enteredCode) {
        Utils.showToast('Validation Error', 'Please enter a valid room code.', 'error');
        return;
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status"></span> Joining...';
      }

      try {
        if (window.CartoraMembershipService) {
          const res = await window.CartoraMembershipService.joinRoom(enteredCode, password);
          if (res.requiresApproval) {
            Utils.showToast('Join Request Submitted', res.message, 'info');
          } else {
            Utils.showToast('Room Joined!', `Entering ${enteredCode}...`, 'success');
            setTimeout(() => {
              window.location.href = `room.html?code=${enteredCode}`;
            }, 500);
          }
        } else {
          // Direct fallback
          window.location.href = `room.html?code=${enteredCode}`;
        }

        // Hide modal
        const modalEl = document.getElementById('joinRoomModal');
        if (modalEl && window.bootstrap) {
          const modalInstance = bootstrap.Modal.getInstance(modalEl);
          if (modalInstance) modalInstance.hide();
        }
      } catch (err) {
        Utils.showToast('Join Failed', err.message || 'Could not join room.', 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<i data-lucide="arrow-right" class="w-4 h-4"></i> Join Room';
          if (window.lucide) window.lucide.createIcons();
        }
      }
    });

    // Code input auto-formatter (e.g. typing "4092" -> "CART-4092")
    const codeInput = form.querySelector('#joinRoomCode');
    if (codeInput) {
      codeInput.addEventListener('input', (e) => {
        let val = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
        if (!val.startsWith('CART-') && val.length > 0 && !val.includes('-')) {
          if (val.startsWith('CART')) {
            val = 'CART-' + val.substring(4);
          } else {
            val = 'CART-' + val;
          }
        }
        e.target.value = val;
      });
    }
  }

  /**
   * Notification Flyout rendering
   */
  async function setupNotifications() {
    const list = document.getElementById('dashboardNotificationsList');
    if (!list) return;

    let notifs = [];
    if (window.CartoraRepository) {
      notifs = await window.CartoraRepository.getNotifications();
    } else {
      notifs = window.StorageManager ? window.StorageManager.getNotifications() : [];
    }

    list.innerHTML = notifs.map(n => `
      <div class="notification-item ${n.unread ? 'unread' : ''}">
        ${n.unread ? '<div class="unread-dot"></div>' : '<div style="width:8px;"></div>'}
        <div style="flex: 1;">
          <div class="d-flex align-items-center justify-content-between mb-1">
            <span style="font-weight: 700; font-size: 0.8125rem;">${Utils.sanitize(n.title)}</span>
            <span style="font-size: 0.72rem; color: var(--text-muted);">${n.time || 'Recent'}</span>
          </div>
          <div style="font-size: 0.8125rem; color: var(--text-secondary);">${Utils.sanitize(n.message)}</div>
        </div>
      </div>
    `).join('');
  }

  function attachCopyHandlers() {
    document.querySelectorAll('[data-copy]').forEach(el => {
      el.onclick = (e) => {
        e.stopPropagation();
        const text = el.getAttribute('data-copy');
        Utils.copyToClipboard(text, `Room code ${text} copied!`);
      };
    });
  }

  function attachShareHandlers(rooms) {
    document.querySelectorAll('.btn-share-room').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const code = btn.getAttribute('data-room-code');
        const room = rooms.find(r => r.code === code);
        if (room && window.CartoraInvitationService) {
          window.CartoraInvitationService.openShareModal(room);
        }
      };
    });
  }

  await init();
});
