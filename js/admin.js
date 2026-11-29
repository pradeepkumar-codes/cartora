/**
 * CARTORA — ADVANCED ROOM ADMINISTRATION CONTROLLER
 * Phase 4: Room Roles & Permissions, Approval Queue, Member Controls & Audit Trail
 */

(function (window) {
  'use strict';

  let currentRoomCode = 'CART-4092';
  let roomData = null;
  let roomItems = [];
  let roomMembers = { approvedMembers: [], pendingRequests: [] };
  let roomAuditLogs = [];
  let activeRejectItemId = null;
  let isActionRequestChanges = false;

  // Initialize Admin Dashboard
  async function initAdminDashboard() {
    // 1. Resolve room code from URL params or localStorage
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code');
    if (codeParam) {
      currentRoomCode = codeParam.trim().toUpperCase();
    } else {
      const active = sessionStorage.getItem('cartora_active_room_code');
      if (active) currentRoomCode = active.trim().toUpperCase();
    }

    // 2. Load all room data
    await loadAdminData();

    // 3. Setup event listeners
    window.addEventListener('cartora:items-updated', async () => {
      await loadAdminData(true);
    });
    window.addEventListener('cartora:rooms-updated', async () => {
      await loadAdminData(true);
    });
    window.addEventListener('cartora:activity-logged', async () => {
      await loadAuditLogs();
      renderLogsTab();
    });

    // 4. Connect to Centralized Realtime Engine
    if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.subscribeToRoom === 'function') {
      window.CartoraRealtimeService.subscribeToRoom(currentRoomCode, {
        cart_updated: () => loadAdminData(true),
        approval_updated: () => loadAdminData(true),
        budget_updated: () => loadAdminData(true),
        room_updated: () => loadAdminData(true),
        member_joined: () => loadAdminData(true),
        member_removed: () => loadAdminData(true),
        activity_logged: () => {
          loadAuditLogs();
          renderLogsTab();
        },
        presence_sync: (members) => renderAdminPresence(members)
      });
    }

    if (window.lucide) window.lucide.createIcons();
  }

  function renderAdminPresence(members) {
    const container = document.getElementById('adminOnlinePresenceContainer');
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

  // Load room details, items, members, and logs
  async function loadAdminData(silent = false) {
    try {
      if (window.CartoraRepository) {
        roomData = await window.CartoraRepository.getRoomByCode(currentRoomCode);
        roomItems = await window.CartoraRepository.getItems(currentRoomCode);
        roomMembers = await window.CartoraRepository.getRoomMembers(currentRoomCode);
        roomAuditLogs = await window.CartoraRepository.getActivityLog(currentRoomCode);
      } else if (window.StorageManager) {
        roomData = window.StorageManager.getRoomByCode(currentRoomCode);
        roomItems = window.StorageManager.getItems(currentRoomCode);
        roomMembers = window.StorageManager.getRoomMembers(currentRoomCode);
        roomAuditLogs = window.StorageManager.getActivityLogs(currentRoomCode);
      }

      if (!roomData) {
        // Fallback to demo room 1 if specified code not found
        currentRoomCode = 'CART-4092';
        if (window.StorageManager) {
          roomData = window.StorageManager.getRoomByCode('CART-4092');
          roomItems = window.StorageManager.getItems('CART-4092');
          roomMembers = window.StorageManager.getRoomMembers('CART-4092');
          roomAuditLogs = window.StorageManager.getActivityLogs('CART-4092');
        }
      }

      renderHeader();
      renderQuickStats();
      renderApprovalsTab();
      renderMembersTab();
      renderBudgetTab();
      renderLogsTab();

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error('[Admin] Error loading admin data:', err);
      if (!silent && window.CartoraUI) {
        window.CartoraUI.showToast('Load Warning', 'Could not sync live room data. Showing local state.', 'warning');
      }
    }
  }

  async function loadAuditLogs() {
    try {
      if (window.CartoraRepository) {
        roomAuditLogs = await window.CartoraRepository.getActivityLog(currentRoomCode);
      } else if (window.StorageManager) {
        roomAuditLogs = window.StorageManager.getActivityLogs(currentRoomCode);
      }
    } catch {}
  }

  // Render Admin Header Banner
  function renderHeader() {
    if (!roomData) return;
    const titleEl = document.getElementById('adminRoomTitle');
    if (titleEl) titleEl.textContent = roomData.name || 'Room Administration';

    const modeBadge = document.getElementById('adminRoomModeBadge');
    if (modeBadge) {
      const isApproval = roomData.mode === 'approval';
      modeBadge.className = `cartora-badge ${isApproval ? 'badge-approval' : 'badge-open'}`;
      modeBadge.innerHTML = `<i data-lucide="${isApproval ? 'shield-check' : 'shopping-bag'}" class="w-3.5 h-3.5"></i> ${isApproval ? 'Approval Mode' : 'Open Mode'}`;
    }

    const lockBtn = document.getElementById('btnToggleRoomLock');
    const lockIcon = document.getElementById('lockIcon');
    const lockText = document.getElementById('lockBtnText');
    if (lockBtn && lockText) {
      const isLocked = Boolean(roomData.isLocked);
      if (isLocked) {
        lockBtn.className = 'btn btn-danger py-2 px-3';
        lockText.textContent = 'Unlock Cart';
        if (lockIcon) lockIcon.setAttribute('data-lucide', 'lock');
      } else {
        lockBtn.className = 'btn-gold-luxury py-2 px-3';
        lockText.textContent = 'Lock Cart';
        if (lockIcon) lockIcon.setAttribute('data-lucide', 'unlock');
      }
    }

    // Update enter room link
    const enterRoomLink = document.querySelector('a[href^="room.html"]');
    if (enterRoomLink) {
      enterRoomLink.href = `room.html?code=${roomData.code}`;
    }
  }

  // Render 4 Quick Stats Cards
  function renderQuickStats() {
    if (!roomData) return;
    const pendingItems = roomItems.filter(i => i.status === 'pending' || i.status === 'changes_requested');
    const approvedItems = roomItems.filter(i => i.status === 'approved');
    const spentTotal = approvedItems.reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);
    const budgetLimit = Number(roomData.budget) || 0;
    const remainingBudget = Math.max(0, budgetLimit - spentTotal);
    const activeMemberCount = (roomMembers.approvedMembers || []).length;
    const memberLimit = roomData.memberLimit || 10;
    const pendingJoinCount = (roomMembers.pendingRequests || []).length;

    // 1. Pending Approvals
    const countEl = document.getElementById('adminPendingCount');
    if (countEl) countEl.textContent = pendingItems.length;

    const navBadge = document.querySelector('#tabApprovalsBtn .badge');
    if (navBadge) navBadge.textContent = pendingItems.length;

    // 2. Budget
    const budgetEl = document.getElementById('adminBudgetVal');
    if (budgetEl) {
      budgetEl.textContent = `₹${budgetLimit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
      const sub = budgetEl.parentElement?.nextElementSibling;
      if (sub) {
        const isStrict = roomData.budgetMode === 'strict';
        sub.innerHTML = `<i data-lucide="${isStrict ? 'shield-alert' : 'info'}" class="w-3.5 h-3.5 text-${isStrict ? 'danger' : 'warning'}"></i> ${isStrict ? 'Strict ceiling mode' : 'Flexible budget'}`;
      }
    }

    // 3. Approved Spending
    const spentEl = document.getElementById('adminSpentVal');
    if (spentEl) {
      spentEl.textContent = `₹${spentTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
      const sub = spentEl.parentElement?.nextElementSibling;
      if (sub && budgetLimit > 0) {
        const pct = Math.min(100, Math.round((spentTotal / budgetLimit) * 100));
        sub.innerHTML = `<i data-lucide="check-circle" class="w-3.5 h-3.5 text-success"></i> ${pct}% utilized (₹${remainingBudget.toLocaleString('en-IN', { minimumFractionDigits: 0 })} left)`;
      }
    }

    // 4. Active Members
    const membersEl = document.getElementById('adminMembersCount');
    if (membersEl) {
      membersEl.textContent = `${activeMemberCount} / ${memberLimit}`;
      const sub = membersEl.parentElement?.nextElementSibling;
      if (sub) {
        sub.innerHTML = `<i data-lucide="users" class="w-3.5 h-3.5 text-gold-gradient"></i> ${pendingJoinCount} pending join request${pendingJoinCount === 1 ? '' : 's'}`;
      }
    }
  }

  // 1. Product Approvals Tab
  function renderApprovalsTab() {
    const container = document.getElementById('pendingApprovalCards');
    if (!container) return;

    const pendingItems = roomItems.filter(i => i.status === 'pending' || i.status === 'changes_requested');
    const approveAllBtn = document.querySelector('button[onclick="approveAllPending()"]');
    if (approveAllBtn) {
      approveAllBtn.innerHTML = `<i data-lucide="check-check" class="w-4 h-4"></i> Approve All (${pendingItems.length})`;
      approveAllBtn.disabled = pendingItems.length === 0;
    }

    if (pendingItems.length === 0) {
      container.innerHTML = `
        <div class="col-12 text-center py-5">
          <div class="d-inline-flex align-items-center justify-content-center p-3 rounded-circle mb-3" style="background: rgba(34, 197, 94, 0.15);">
            <i data-lucide="check-circle" class="w-8 h-8 text-success"></i>
          </div>
          <h5 class="fw-bold text-white mb-1">All Pending Items Approved</h5>
          <p class="text-secondary small mb-0">The approval queue is clean. New items added by members in Approval Mode will appear here.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = pendingItems.map(item => {
      const isChangesReq = item.status === 'changes_requested';
      const imgSrc = item.image || 'assets/logo/cartora-icon.svg';
      const itemPrice = Number(item.price) || 0;
      const itemTotal = itemPrice * (Number(item.quantity) || 1);

      return `
        <div class="col-md-6 col-lg-4" id="approvalCard-${item.id}">
          <div class="glass-panel-luxury p-3 rounded-4 illuminated-border h-100 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex gap-3 align-items-center mb-2">
                <img src="${imgSrc}" alt="${Utils.escapeHtml(item.name)}" class="rounded-3" style="width: 64px; height: 64px; object-fit: cover; border: 1px solid var(--border-color);" onerror="this.src='assets/logo/cartora-icon.svg'">
                <div class="overflow-hidden">
                  <div class="d-flex align-items-center gap-1 mb-1">
                    <span class="cartora-badge ${isChangesReq ? 'badge-strict' : 'badge-pending'}">${isChangesReq ? 'Changes Requested' : 'Awaiting Review'}</span>
                    <span class="badge bg-secondary" style="font-size: 0.65rem;">${Utils.escapeHtml(item.category || 'General')}</span>
                  </div>
                  <h6 class="fw-bold mb-0 text-white text-truncate" title="${Utils.escapeHtml(item.name)}">${Utils.escapeHtml(item.name)}</h6>
                  <div class="d-flex align-items-center gap-2 mt-1">
                    <span class="text-gold-gradient fw-bold">₹${itemPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    <small class="text-muted">Total: ₹${itemTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</small>
                  </div>
                </div>
              </div>

              <div class="d-flex align-items-center justify-content-between small text-muted mb-2 p-2 rounded" style="background: var(--bg-surface-elevated);">
                <span>Added by: <strong>${Utils.escapeHtml(item.addedBy || 'Member')}</strong></span>
                <div class="d-flex align-items-center gap-1">
                  <label class="small text-secondary mb-0" for="qty-${item.id}">Qty:</label>
                  <input type="number" id="qty-${item.id}" class="form-control form-control-sm text-center py-0 px-1" style="width: 50px; height: 24px; background: var(--bg-surface); color: var(--text-primary); border-color: var(--border-color);" value="${item.quantity || 1}" min="1" max="99">
                </div>
              </div>

              ${item.notes ? `<p class="small text-secondary mb-2 fst-italic">"${Utils.escapeHtml(item.notes)}"</p>` : ''}
              ${item.rejectionReason ? `<div class="p-2 rounded mb-2 border border-warning" style="background: rgba(245, 158, 11, 0.1);"><small class="text-warning d-block"><strong>Previous Note:</strong> ${Utils.escapeHtml(item.rejectionReason)}</small></div>` : ''}
            </div>

            <div class="pt-2 border-top border-subtle mt-2">
              <div class="d-flex gap-2 mb-1">
                <button type="button" class="btn-gold-luxury btn-sm flex-fill" onclick="adminApproveItem('${item.id}', '${Utils.escapeHtml(item.name)}')">
                  <i data-lucide="check" class="w-3.5 h-3.5"></i> Approve
                </button>
                <button type="button" class="btn btn-outline-warning btn-sm py-1 px-2" title="Request member to change specifications or quantity" onclick="openRejectModal('${item.id}', true)">
                  <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Adjust
                </button>
                <button type="button" class="btn btn-outline-danger btn-sm py-1 px-2" title="Reject item" onclick="openRejectModal('${item.id}', false)">
                  <i data-lucide="x" class="w-3.5 h-3.5"></i> Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // 2. Members & Permissions Tab
  function renderMembersTab() {
    // 2.1 Pending Join Requests Table
    const pendingTbody = document.querySelector('#sectionMembers tbody');
    const pendingContainer = document.querySelector('#sectionMembers .border-warning');
    const pendingCountBadge = document.querySelector('#sectionMembers .border-warning h5');

    const pendingRequests = roomMembers.pendingRequests || [];
    if (pendingCountBadge) {
      pendingCountBadge.textContent = `Pending Room Join Requests (${pendingRequests.length})`;
    }

    if (pendingTbody) {
      if (pendingRequests.length === 0) {
        pendingTbody.innerHTML = `
          <tr>
            <td colspan="5" class="text-center py-3 text-muted small">
              <i data-lucide="check" class="w-4 h-4 text-success me-1"></i> No pending membership join requests.
            </td>
          </tr>
        `;
      } else {
        pendingTbody.innerHTML = pendingRequests.map(req => `
          <tr id="joinRequestRow-${req.id}">
            <td>
              <div class="d-flex align-items-center gap-2">
                <div class="avatar avatar-sm bg-primary text-white">${Utils.escapeHtml(req.avatar || 'MB')}</div>
                <strong class="text-white">${Utils.escapeHtml(req.name)}</strong>
              </div>
            </td>
            <td class="text-muted small">${Utils.escapeHtml(req.email || 'pending@cartora.demo')}</td>
            <td class="text-muted small">${req.requested_at ? new Date(req.requested_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'}</td>
            <td class="text-secondary small fst-italic">"${Utils.escapeHtml(req.notes || 'Room access requested.')}"</td>
            <td class="text-end">
              <button type="button" class="btn btn-sm btn-success py-1 px-2 me-1" onclick="adminResolveJoin('${req.id}', true)">Approve</button>
              <button type="button" class="btn btn-sm btn-outline-danger py-1 px-2" onclick="adminResolveJoin('${req.id}', false)">Reject</button>
            </td>
          </tr>
        `).join('');
      }
    }

    // 2.2 Approved Members Table
    const membersTbody = document.querySelectorAll('#sectionMembers tbody')[1];
    const approved = roomMembers.approvedMembers || [];
    if (membersTbody) {
      membersTbody.innerHTML = approved.map(m => {
        const isOwner = m.role === 'owner';
        const isCoAdmin = m.role === 'co-admin';
        const roleBadge = isOwner 
          ? '<span class="cartora-badge badge-gold">Host Owner</span>'
          : (isCoAdmin ? '<span class="cartora-badge badge-approval">Co-Admin</span>' : '<span class="cartora-badge badge-open">Member</span>');

        const memberItems = roomItems.filter(i => (i.addedBy && i.addedBy.includes(m.name)) || i.addedByUserId === m.id);
        const memberSpent = memberItems.filter(i => i.status === 'approved').reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);

        let controlsHtml = '';
        if (isOwner) {
          controlsHtml = `
            <button type="button" class="btn btn-sm btn-outline-warning py-1 px-2" onclick="openTransferOwnershipModal()" title="Transfer full room ownership to another member">
              <i data-lucide="crown" class="w-3.5 h-3.5"></i> Transfer Ownership
            </button>
          `;
        } else if (isCoAdmin) {
          controlsHtml = `
            <button type="button" class="btn btn-sm btn-outline-secondary py-1 px-2 me-1" onclick="adminChangeRole('${m.id}', 'demote_member', '${Utils.escapeHtml(m.name)}')">Demote to Member</button>
            <button type="button" class="btn btn-sm btn-outline-danger py-1 px-2" onclick="adminRemoveMember('${m.id}', '${Utils.escapeHtml(m.name)}')">Remove</button>
          `;
        } else {
          controlsHtml = `
            <button type="button" class="btn btn-sm btn-outline-secondary py-1 px-2 me-1" onclick="adminChangeRole('${m.id}', 'promote_co_admin', '${Utils.escapeHtml(m.name)}')">Promote Co-Admin</button>
            <button type="button" class="btn btn-sm btn-outline-danger py-1 px-2" onclick="adminRemoveMember('${m.id}', '${Utils.escapeHtml(m.name)}')">Remove</button>
          `;
        }

        return `
          <tr id="memberRow-${m.id}">
            <td>
              <div class="d-flex align-items-center gap-2">
                <div class="avatar avatar-sm" style="${isOwner ? 'background: var(--gold-gradient); color: #080808; font-weight: 700;' : 'background: var(--bg-surface-elevated); color: var(--text-primary); border: 1px solid var(--border-color);'}">
                  ${Utils.escapeHtml(m.avatar || 'MB')}
                </div>
                <div>
                  <strong class="text-white">${Utils.escapeHtml(m.name)}</strong> ${isOwner ? '<span class="badge bg-warning text-dark ms-1">Owner</span>' : ''}
                  <div class="small text-muted">${Utils.escapeHtml(m.email || 'user@cartora.demo')}</div>
                </div>
              </div>
            </td>
            <td>${roleBadge}</td>
            <td class="text-white">${memberItems.length} item${memberItems.length === 1 ? '' : 's'}</td>
            <td class="text-gold-gradient fw-semibold">₹${memberSpent.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            <td>
              <small class="${isOwner ? 'text-success' : (isCoAdmin ? 'text-warning' : 'text-secondary')}">
                ${isOwner ? 'Full System Access' : (isCoAdmin ? 'Can Approve & Manage Items' : 'Add & Edit Own Items')}
              </small>
            </td>
            <td class="text-end">${controlsHtml}</td>
          </tr>
        `;
      }).join('');
    }
  }

  // 3. Budget & Mode Settings Tab
  function renderBudgetTab() {
    if (!roomData) return;
    const modeRadios = document.querySelectorAll('input[name="adminSettingsRoomMode"]');
    modeRadios.forEach(r => {
      r.checked = (r.value === roomData.mode);
    });

    const budgetModeRadios = document.querySelectorAll('input[name="adminSettingsBudgetMode"]');
    budgetModeRadios.forEach(r => {
      r.checked = (r.value === (roomData.budgetMode || 'strict'));
    });

    const budgetInput = document.getElementById('adminInputBudget');
    if (budgetInput) budgetInput.value = Number(roomData.budget) || 5000;

    const memberBudgetInput = document.getElementById('adminInputMemberBudget');
    if (memberBudgetInput) memberBudgetInput.value = Number(roomData.perMemberBudget) || 1500;

    const thresholdInput = document.getElementById('adminInputThreshold');
    if (thresholdInput) thresholdInput.value = Number(roomData.freeDeliveryThreshold) || 500;

    const notifs = roomData.notifications || {};
    const alert80 = document.getElementById('alert80');
    if (alert80) alert80.checked = notifs.budgetExceeded !== false;
    const alert100 = document.getElementById('alert100');
    if (alert100) alert100.checked = notifs.budgetExceeded !== false;
    const alertJoin = document.getElementById('alertJoin');
    if (alertJoin) alertJoin.checked = notifs.memberJoined !== false;
  }

  // 4. Audit & Activity Logs Tab
  function renderLogsTab() {
    const tbody = document.getElementById('adminAuditLogBody');
    if (!tbody) return;

    if (!roomAuditLogs || roomAuditLogs.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-4 text-muted small">
            <i data-lucide="history" class="w-5 h-5 mb-1 d-block mx-auto text-secondary"></i>
            No audit records logged for room ${currentRoomCode} yet.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = roomAuditLogs.map(log => {
      const timeStr = log.timestamp ? new Date(log.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recent';
      const actionType = log.actionType || log.action_type || 'system_event';

      let badgeClass = 'badge-open';
      if (actionType.includes('approved') || actionType.includes('admitted')) badgeClass = 'badge-gold';
      else if (actionType.includes('rejected') || actionType.includes('removed')) badgeClass = 'badge-strict';
      else if (actionType.includes('locked') || actionType.includes('mode')) badgeClass = 'badge-approval';

      const actionTitle = actionType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      const actor = log.actorName || log.actor_name || 'System';
      const detailText = log.reason || log.targetName || log.target_name || 'Administrative operation';

      return `
        <tr>
          <td class="text-muted small">${timeStr}</td>
          <td><strong class="text-white">${actionTitle}</strong></td>
          <td class="text-secondary">${Utils.escapeHtml(actor)}</td>
          <td class="small text-secondary">${Utils.escapeHtml(detailText)}</td>
          <td><span class="cartora-badge ${badgeClass}">${Utils.escapeHtml(actionType)}</span></td>
        </tr>
      `;
    }).join('');
  }

  // --------------------------------------------------------------------------
  // Admin Action Handlers
  // --------------------------------------------------------------------------

  // Approve a single item (with optional modified quantity)
  window.adminApproveItem = async function (itemId, itemName) {
    try {
      const qtyInput = document.getElementById(`qty-${itemId}`);
      const newQty = qtyInput ? parseInt(qtyInput.value, 10) : undefined;

      if (window.CartoraRepository && typeof window.CartoraRepository.resolveApproval === 'function') {
        await window.CartoraRepository.resolveApproval(itemId, true, { modifiedQuantity: newQty });
      } else if (window.StorageManager) {
        window.StorageManager.resolveApproval(itemId, true, { modifiedQuantity: newQty });
      }

      window.CartoraUI.showToast('Item Approved', `"${itemName}" was approved and added to the shared cart.`, 'success');
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Approval Blocked', err.message, 'danger');
    }
  };

  // Open rejection / change request modal
  window.openRejectModal = function (itemId, requestChanges = false) {
    activeRejectItemId = itemId;
    isActionRequestChanges = requestChanges;

    const item = roomItems.find(i => i.id === itemId);
    const itemName = item ? item.name : 'Selected Item';

    const promptMsg = requestChanges 
      ? `Request changes for "${itemName}":\nEnter notes/specifications for member:`
      : `Reject "${itemName}":\nEnter optional rejection reason:`;

    const defaultReason = requestChanges ? 'Please check pack size or adjust quantity.' : 'Exceeds current shopping budget ceiling.';
    const reason = window.prompt(promptMsg, defaultReason);

    if (reason !== null) {
      window.adminRejectItem(itemId, reason, requestChanges, itemName);
    }
  };

  // Reject an item or request changes
  window.adminRejectItem = async function (itemId, reason, requestChanges, itemName) {
    try {
      if (window.CartoraRepository && typeof window.CartoraRepository.resolveApproval === 'function') {
        await window.CartoraRepository.resolveApproval(itemId, false, {
          rejectionReason: reason,
          requestChanges: Boolean(requestChanges)
        });
      } else if (window.StorageManager) {
        window.StorageManager.resolveApproval(itemId, false, {
          rejectionReason: reason,
          requestChanges: Boolean(requestChanges)
        });
      }

      window.CartoraUI.showToast(
        requestChanges ? 'Changes Requested' : 'Item Rejected',
        `"${itemName}" has been ${requestChanges ? 'returned to member for changes' : 'rejected'}.`,
        requestChanges ? 'warning' : 'info'
      );
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Action Failed', err.message, 'danger');
    }
  };

  // Approve all pending items
  window.approveAllPending = async function () {
    const pendingItems = roomItems.filter(i => i.status === 'pending' || i.status === 'changes_requested');
    if (pendingItems.length === 0) return;

    const itemIds = pendingItems.map(i => i.id);
    try {
      let result;
      if (window.CartoraRepository && typeof window.CartoraRepository.bulkApproveItems === 'function') {
        result = await window.CartoraRepository.bulkApproveItems(itemIds);
      } else if (window.StorageManager) {
        result = window.StorageManager.bulkApproveItems(itemIds);
      }

      if (result && result.errors && result.errors.length > 0) {
        window.CartoraUI.showToast('Batch Partial Approval', `Approved ${result.approvedCount} items. ${result.errors.length} blocked by budget limits.`, 'warning');
      } else {
        window.CartoraUI.showToast('Batch Approval', `All ${pendingItems.length} items approved and added to the cart.`, 'success');
      }
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Batch Approval Error', err.message, 'danger');
    }
  };

  // Resolve pending join request
  window.adminResolveJoin = async function (userId, isAccepted) {
    try {
      if (window.CartoraRepository && typeof window.CartoraRepository.respondToJoinRequest === 'function') {
        await window.CartoraRepository.respondToJoinRequest(currentRoomCode, userId, isAccepted);
      } else if (window.StorageManager) {
        window.StorageManager.manageMember(currentRoomCode, userId, isAccepted ? 'approve_join' : 'reject_join');
      }

      window.CartoraUI.showToast(
        isAccepted ? 'Member Admitted' : 'Request Declined',
        isAccepted ? 'New member has been admitted to the room.' : 'Membership request declined.',
        isAccepted ? 'success' : 'info'
      );
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Error', err.message, 'danger');
    }
  };

  // Promote / Demote member
  window.adminChangeRole = async function (userId, action, memberName) {
    try {
      if (window.CartoraMembershipService && typeof window.CartoraMembershipService[action === 'promote_co_admin' ? 'promoteCoAdmin' : 'demoteToMember'] === 'function') {
        await window.CartoraMembershipService[action === 'promote_co_admin' ? 'promoteCoAdmin' : 'demoteToMember'](currentRoomCode, userId);
      } else if (window.StorageManager) {
        window.StorageManager.manageMember(currentRoomCode, userId, action);
      }

      window.CartoraUI.showToast(
        'Role Updated',
        `${memberName} is now ${action === 'promote_co_admin' ? 'a Co-Admin' : 'a standard Member'}.`,
        'success'
      );
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Error', err.message, 'danger');
    }
  };

  // Remove member
  window.adminRemoveMember = async function (userId, memberName) {
    if (!confirm(`Are you sure you want to remove ${memberName} from this room? They will lose access to the shared cart.`)) {
      return;
    }

    try {
      if (window.CartoraMembershipService && typeof window.CartoraMembershipService.removeMember === 'function') {
        await window.CartoraMembershipService.removeMember(currentRoomCode, userId);
      } else if (window.StorageManager) {
        window.StorageManager.manageMember(currentRoomCode, userId, 'remove_member');
      }

      window.CartoraUI.showToast('Member Removed', `${memberName} has been removed from this room.`, 'warning');
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Removal Blocked', err.message, 'danger');
    }
  };

  // Open Transfer Ownership Modal
  window.openTransferOwnershipModal = function () {
    const approved = (roomMembers.approvedMembers || []).filter(m => m.role !== 'owner');
    if (approved.length === 0) {
      alert('No other approved members available in this room to transfer ownership to.');
      return;
    }

    const optionsText = approved.map((m, idx) => `${idx + 1}. ${m.name} (${m.role})`).join('\n');
    const choice = prompt(`Select member to transfer ownership to:\n\n${optionsText}\n\nEnter member number (1-${approved.length}):`);
    if (!choice) return;

    const idx = parseInt(choice.trim(), 10) - 1;
    if (isNaN(idx) || idx < 0 || idx >= approved.length) {
      alert('Invalid selection.');
      return;
    }

    const target = approved[idx];
    if (confirm(`CONFIRM OWNERSHIP TRANSFER:\n\nAre you sure you want to transfer full room ownership to ${target.name}?\nYou will become a Co-Admin.`)) {
      transferRoomOwnership(target.id, target.name);
    }
  };

  async function transferRoomOwnership(newOwnerId, newOwnerName) {
    try {
      if (window.CartoraRepository && typeof window.CartoraRepository.transferRoomOwnership === 'function') {
        await window.CartoraRepository.transferRoomOwnership(currentRoomCode, newOwnerId);
      } else if (window.StorageManager) {
        window.StorageManager.transferOwnership(currentRoomCode, newOwnerId);
      }

      window.CartoraUI.showToast('Ownership Transferred', `Room ownership transferred to ${newOwnerName}.`, 'success');
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Transfer Failed', err.message, 'danger');
    }
  }

  // Toggle Cart Lock
  window.toggleRoomLock = async function () {
    if (!roomData) return;
    const willLock = !roomData.isLocked;

    try {
      if (window.CartoraRoomService && typeof window.CartoraRoomService.setRoomLock === 'function') {
        await window.CartoraRoomService.setRoomLock(currentRoomCode, 'cart', willLock);
      } else if (window.StorageManager) {
        window.StorageManager.setRoomLock(currentRoomCode, 'cart', willLock);
      }

      window.CartoraUI.showToast(
        willLock ? 'Room Cart Locked' : 'Room Cart Unlocked',
        willLock ? 'Members cannot add or edit items until unlocked.' : 'Members may now add and edit items.',
        willLock ? 'warning' : 'success'
      );
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Lock Failed', err.message, 'danger');
    }
  };

  // Save Room Policy & Budget Settings
  window.saveAdminSettings = async function (e) {
    if (e) e.preventDefault();

    const mode = document.querySelector('input[name="adminSettingsRoomMode"]:checked')?.value || 'approval';
    const budgetMode = document.querySelector('input[name="adminSettingsBudgetMode"]:checked')?.value || 'strict';
    const budget = parseFloat(document.getElementById('adminInputBudget')?.value || '5000');
    const perMemberBudget = parseFloat(document.getElementById('adminInputMemberBudget')?.value || '1500');
    const freeDelivery = parseFloat(document.getElementById('adminInputThreshold')?.value || '500');

    const alert80 = Boolean(document.getElementById('alert80')?.checked);
    const alert100 = Boolean(document.getElementById('alert100')?.checked);
    const alertJoin = Boolean(document.getElementById('alertJoin')?.checked);

    const updates = {
      mode,
      budgetMode,
      budget,
      perMemberBudget,
      freeDeliveryThreshold: freeDelivery,
      notifications: {
        ...(roomData?.notifications || {}),
        budgetExceeded: alert80 || alert100,
        memberJoined: alertJoin
      }
    };

    try {
      if (window.CartoraRoomService && typeof window.CartoraRoomService.updateRoomSettings === 'function') {
        await window.CartoraRoomService.updateRoomSettings(currentRoomCode, updates);
      } else if (window.StorageManager) {
        window.StorageManager.updateRoom(currentRoomCode, updates);
      }

      window.CartoraUI.showToast('Policies Saved', 'Room budget ceilings and operational mode saved successfully.', 'success');
      await loadAdminData(true);
    } catch (err) {
      window.CartoraUI.showToast('Save Failed', err.message, 'danger');
    }
  };

  // Tab switching helper
  window.switchAdminTab = function (tabKey) {
    document.querySelectorAll('.admin-tab-section').forEach(el => el.classList.add('d-none'));
    document.querySelectorAll('.nav-pill-item').forEach(el => el.classList.remove('active'));

    if (tabKey === 'approvals') {
      document.getElementById('sectionApprovals')?.classList.remove('d-none');
      document.getElementById('tabApprovalsBtn')?.classList.add('active');
    } else if (tabKey === 'members') {
      document.getElementById('sectionMembers')?.classList.remove('d-none');
      document.getElementById('tabMembersBtn')?.classList.add('active');
    } else if (tabKey === 'budget') {
      document.getElementById('sectionBudget')?.classList.remove('d-none');
      document.getElementById('tabBudgetBtn')?.classList.add('active');
    } else if (tabKey === 'logs') {
      document.getElementById('sectionLogs')?.classList.remove('d-none');
      document.getElementById('tabLogsBtn')?.classList.add('active');
    }
    if (window.lucide) window.lucide.createIcons();
  };

  // Expose controller
  window.CartoraAdmin = {
    init: initAdminDashboard,
    loadData: loadAdminData,
    approveItem: window.adminApproveItem,
    rejectItem: window.adminRejectItem,
    approveAll: window.approveAllPending,
    toggleLock: window.toggleRoomLock,
    saveSettings: window.saveAdminSettings,
    resolveJoin: window.adminResolveJoin,
    changeRole: window.adminChangeRole,
    removeMember: window.adminRemoveMember,
    transferOwnership: window.openTransferOwnershipModal
  };

  // DOM ready hook
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAdminDashboard);
  } else {
    initAdminDashboard();
  }
})(window);
