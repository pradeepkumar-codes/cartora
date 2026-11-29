/**
 * CARTORA — DATA & STORAGE ENGINE
 * LocalStorage management with mock collaborative state and cross-tab storage event synchronization
 */

const STORAGE_KEYS = {
  ROOMS: 'cartora_rooms_data',
  ITEMS: 'cartora_cart_items',
  NOTIFICATIONS: 'cartora_notifications_data',
  USER: 'cartora_current_user',
  ACTIVITY: 'cartora_activity_log',
  CART_SNAPSHOTS: 'cartora_cart_snapshots'
};

const INITIAL_DEMO_ROOMS = [
  {
    id: 'room-1',
    code: 'CART-4092',
    name: 'Apartment 4B Weekly Groceries',
    description: 'Shared grocery and pantry replenishment list for Apartment 4B roommates.',
    category: 'Groceries',
    mode: 'approval', // 'open' | 'approval'
    status: 'active', // 'active' | 'recent' | 'archived'
    budgetEnabled: true,
    budgetMode: 'strict', // 'flexible' | 'strict'
    budget: 500.00,
    perMemberBudget: 150.00,
    spent: 342.60,
    freeDeliveryThreshold: 400.00,
    memberLimit: 6,
    membersCount: 4,
    deadline: '2026-11-30',
    adminId: 'user-alex',
    adminName: 'Alex Rivera (You)',
    isLocked: false,
    permissions: {
      editOwnItems: true,
      deleteOwnItems: true,
      allowComments: true,
      allowVoting: true,
      joinApproval: true,
      allowInvites: true
    },
    notifications: {
      master: true,
      itemAdded: true,
      itemEdited: true,
      itemRemoved: true,
      memberJoined: true,
      memberLeft: false,
      approvalRequested: true,
      budgetExceeded: true,
      deadlineApproaching: true
    },
    createdAt: '2026-11-20'
  },
  {
    id: 'room-2',
    code: 'CART-8821',
    name: 'Tech Office Snacks & Gear',
    description: 'Weekly team snack bar restock, sparkling water, and ergonomics equipment.',
    category: 'Electronics',
    mode: 'open',
    status: 'active',
    budgetEnabled: true,
    budgetMode: 'flexible',
    budget: 1200.00,
    perMemberBudget: 300.00,
    spent: 840.00,
    freeDeliveryThreshold: 500.00,
    memberLimit: 12,
    membersCount: 6,
    deadline: '2026-12-05',
    adminId: 'user-alex',
    adminName: 'Alex Rivera (You)',
    isLocked: false,
    permissions: {
      editOwnItems: true,
      deleteOwnItems: true,
      allowComments: true,
      allowVoting: true,
      joinApproval: false,
      allowInvites: true
    },
    notifications: {
      master: true,
      itemAdded: true,
      itemEdited: false,
      itemRemoved: false,
      memberJoined: true,
      memberLeft: false,
      approvalRequested: true,
      budgetExceeded: true,
      deadlineApproaching: true
    },
    createdAt: '2026-11-22'
  },
  {
    id: 'room-3',
    code: 'CART-3105',
    name: 'Weekend Beach House Getaway',
    description: 'Shared supplies, BBQ ingredients, drinks, and beach equipment for 8 friends.',
    category: 'Event',
    mode: 'approval',
    status: 'recent',
    budgetEnabled: true,
    budgetMode: 'flexible',
    budget: 450.00,
    perMemberBudget: 0,
    spent: 430.50,
    freeDeliveryThreshold: 350.00,
    memberLimit: 10,
    membersCount: 8,
    deadline: '2026-11-25',
    adminId: 'user-sarah',
    adminName: 'Sarah Lin',
    isLocked: true,
    permissions: {
      editOwnItems: true,
      deleteOwnItems: true,
      allowComments: true,
      allowVoting: true,
      joinApproval: true,
      allowInvites: true
    },
    notifications: {
      master: true,
      itemAdded: true,
      itemEdited: true,
      itemRemoved: true,
      memberJoined: true,
      memberLeft: false,
      approvalRequested: true,
      budgetExceeded: true,
      deadlineApproaching: true
    },
    createdAt: '2026-11-15'
  },
  {
    id: 'room-4',
    code: 'CART-1920',
    name: 'Fall Semester Dorm Supplies',
    description: 'Shared cleaning gear, printer paper, kitchen essentials, and dorm lighting.',
    category: 'Supplies',
    mode: 'open',
    status: 'archived',
    budgetEnabled: false,
    budgetMode: 'flexible',
    budget: 300.00,
    perMemberBudget: 0,
    spent: 295.00,
    freeDeliveryThreshold: 200.00,
    memberLimit: 4,
    membersCount: 3,
    deadline: '2026-10-15',
    adminId: 'user-alex',
    adminName: 'Alex Rivera (You)',
    isLocked: true,
    permissions: {
      editOwnItems: false,
      deleteOwnItems: false,
      allowComments: false,
      allowVoting: false,
      joinApproval: true,
      allowInvites: false
    },
    notifications: {
      master: false,
      itemAdded: false,
      itemEdited: false,
      itemRemoved: false,
      memberJoined: false,
      memberLeft: false,
      approvalRequested: false,
      budgetExceeded: false,
      deadlineApproaching: false
    },
    createdAt: '2026-09-01'
  }
];

const INITIAL_DEMO_ITEMS = [
  {
    id: 'item-1',
    roomCode: 'CART-4092',
    name: 'Organic Oat Milk (64 fl oz, 2-Pack)',
    category: 'Beverages',
    price: 4.99,
    quantity: 2,
    image: 'assets/images/catalog/prod-groc-8.jpg',
    addedBy: 'Sarah Lin',
    addedByAvatar: 'SL',
    priority: 'high', // 'low' | 'med' | 'high' | 'urgent'
    status: 'approved', // 'approved' | 'pending' | 'rejected'
    isShared: true,
    personalFor: '',
    notes: 'Please grab the unsweetened version if available.',
    createdAt: '2026-11-24'
  },
  {
    id: 'item-2',
    roomCode: 'CART-4092',
    name: 'Hass Avocados (Bag of 5)',
    category: 'Groceries',
    price: 5.49,
    quantity: 1,
    image: 'assets/images/catalog/prod-groc-2.jpg',
    addedBy: 'Alex Rivera (You)',
    addedByAvatar: 'AR',
    priority: 'med',
    status: 'approved',
    isShared: true,
    personalFor: '',
    notes: 'Firm ones that ripen in 2-3 days.',
    createdAt: '2026-11-24'
  },
  {
    id: 'item-3',
    roomCode: 'CART-4092',
    name: 'Artisanal Rosemary Sourdough Loaf',
    category: 'Bakery',
    price: 6.25,
    quantity: 1,
    image: 'assets/images/catalog/prod-groc-4.jpg',
    addedBy: 'Marcus Vance',
    addedByAvatar: 'MV',
    priority: 'low',
    status: 'approved',
    isShared: true,
    personalFor: '',
    notes: 'Fresh bakery section.',
    createdAt: '2026-11-23'
  },
  {
    id: 'item-4',
    roomCode: 'CART-4092',
    name: 'Fair Trade Dark Roast Beans (2 lb)',
    category: 'Beverages',
    price: 18.50,
    quantity: 1,
    image: 'assets/images/catalog/prod-groc-7.jpg',
    addedBy: 'Elena Rostova',
    addedByAvatar: 'ER',
    priority: 'urgent',
    status: 'approved',
    isShared: true,
    personalFor: '',
    notes: 'Whole bean preferred for the espresso grinder.',
    createdAt: '2026-11-23'
  },
  {
    id: 'item-5',
    roomCode: 'CART-4092',
    name: 'Plant-Based Dish Soap Refill (36 oz)',
    category: 'Household',
    price: 8.90,
    quantity: 1,
    image: 'assets/images/catalog/prod-daily-2.jpg',
    addedBy: 'Alex Rivera (You)',
    addedByAvatar: 'AR',
    priority: 'med',
    status: 'approved',
    isShared: true,
    personalFor: '',
    notes: 'Lemon or Eucalyptus fragrance.',
    createdAt: '2026-11-22'
  },
  {
    id: 'item-6',
    roomCode: 'CART-4092',
    name: 'Free-Range Organic Large Eggs (Dozen)',
    category: 'Groceries',
    price: 5.80,
    quantity: 2,
    image: 'assets/images/catalog/prod-groc-3.jpg',
    addedBy: 'Sarah Lin',
    addedByAvatar: 'SL',
    priority: 'high',
    status: 'approved',
    isShared: true,
    personalFor: '',
    notes: 'Check for cracked shells.',
    createdAt: '2026-11-24'
  },
  {
    id: 'item-7',
    roomCode: 'CART-4092',
    name: 'Single Origin Cold Brew Concentrate (32 oz)',
    category: 'Beverages',
    price: 11.99,
    quantity: 1,
    image: 'assets/images/catalog/prod-groc-6.jpg',
    addedBy: 'Marcus Vance',
    addedByAvatar: 'MV',
    priority: 'med',
    status: 'pending',
    isShared: false,
    personalFor: 'Marcus Vance',
    notes: 'Personal beverage expense, Marcus will reimburse directly.',
    createdAt: '2026-11-25'
  },
  {
    id: 'item-8',
    roomCode: 'CART-4092',
    name: 'Ultra-Soft Bamboo Paper Towels (6ct)',
    category: 'Household',
    price: 16.99,
    quantity: 1,
    image: 'assets/images/catalog/prod-daily-1.jpg',
    addedBy: 'Elena Rostova',
    addedByAvatar: 'ER',
    priority: 'high',
    status: 'pending',
    isShared: true,
    personalFor: '',
    notes: 'Running out of kitchen towels, essential restock.',
    createdAt: '2026-11-25'
  },
  {
    id: 'item-9',
    roomCode: 'CART-4092',
    name: 'Gourmet Black Truffle Infused Olive Oil',
    category: 'Gourmet',
    price: 24.50,
    quantity: 1,
    image: 'assets/images/catalog/prod-groc-10.jpg',
    addedBy: 'Guest Roommate',
    addedByAvatar: 'GR',
    priority: 'low',
    status: 'pending',
    isShared: true,
    personalFor: '',
    notes: 'For pasta night this weekend.',
    createdAt: '2026-11-25'
  }
];

const INITIAL_NOTIFICATIONS = [
  {
    id: 'notif-1',
    category: 'approvals',
    title: 'New Item Approval Request',
    message: 'Elena Rostova requested Ultra-Soft Bamboo Paper Towels (₹1,399.00) in CART-4092.',
    time: '12 minutes ago',
    unread: true,
    type: 'warning'
  },
  {
    id: 'notif-2',
    category: 'approvals',
    title: 'Personal Item Request',
    message: 'Marcus Vance submitted Cold Brew Concentrate (₹980.00) marked as personal.',
    time: '45 minutes ago',
    unread: true,
    type: 'info'
  },
  {
    id: 'notif-3',
    category: 'budget',
    title: 'Budget Alert (68% Reached)',
    message: 'Apartment 4B Groceries has reached ₹342.60 of ₹500.00 maximum budget.',
    time: '3 hours ago',
    unread: false,
    type: 'warning'
  },
  {
    id: 'notif-4',
    category: 'activity',
    title: 'Member Joined',
    message: 'Sarah Lin joined the room "Apartment 4B Weekly Groceries".',
    time: '1 day ago',
    unread: false,
    type: 'success'
  }
];

const Storage = {
  init() {
    if (!localStorage.getItem(STORAGE_KEYS.ROOMS)) {
      localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(INITIAL_DEMO_ROOMS));
    }
    if (!localStorage.getItem(STORAGE_KEYS.ITEMS)) {
      localStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(INITIAL_DEMO_ITEMS));
    }
    if (!localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS)) {
      localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(INITIAL_NOTIFICATIONS));
    }
    if (!localStorage.getItem(STORAGE_KEYS.USER)) {
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify({
        id: 'user-alex',
        name: 'Alex Rivera',
        email: 'alex.rivera@cartora.demo',
        role: 'Household Admin',
        avatar: 'AR'
      }));
    }

    // Cross-tab synchronization
    window.addEventListener('storage', (event) => {
      if (event.storageArea === localStorage) {
        if (event.key === STORAGE_KEYS.ITEMS || event.key === STORAGE_KEYS.ACTIVITY) {
          window.dispatchEvent(new CustomEvent('cartora:items-updated'));
        }

        if (event.key === STORAGE_KEYS.ROOMS) {
          window.dispatchEvent(new CustomEvent('cartora:rooms-updated'));
        }

        if (event.key && (
          event.key.startsWith('cartora_demo_members_') ||
          event.key.startsWith('cartora_demo_pending_members_')
        )) {
          window.dispatchEvent(new CustomEvent('cartora:items-updated'));
        }
      }
      window.dispatchEvent(new CustomEvent('cartora:storage-synced', {
        detail: { key: event.key, newValue: event.newValue }
      }));
    });
  },

  // Rooms CRUD
  getRooms() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.ROOMS)) || [];
    } catch {
      return INITIAL_DEMO_ROOMS;
    }
  },

  saveRooms(rooms) {
    localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(rooms));
    window.dispatchEvent(new CustomEvent('cartora:rooms-updated'));
    if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.broadcastRoomChange === 'function') {
      window.CartoraRealtimeService.broadcastRoomChange('rooms_updated', { count: rooms.length });
    }
  },

  getRoomByCode(code) {
    const rooms = this.getRooms();
    return rooms.find(r => r.code.toUpperCase() === (code || '').toUpperCase()) || null;
  },

  createRoom(roomData) {
    const owner = window.CartoraAuth?.getUser?.();
    const profile = window.CartoraAuth?.getProfile?.();
    const ownerId = owner?.id || 'user-alex';
    const ownerName = profile?.full_name || owner?.user_metadata?.full_name || owner?.email || 'Alex Rivera (You)';
    const rooms = this.getRooms();
    const newRoom = {
      id: `room-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      code: Utils.generateRoomCode(),
      status: 'active',
      spent: 0.00,
      membersCount: 1,
      adminId: ownerId,
      adminName: ownerName,
      isLocked: false,
      budgetEnabled: roomData.budgetEnabled !== undefined ? Boolean(roomData.budgetEnabled) : true,
      budgetMode: roomData.budgetMode === 'strict' ? 'strict' : 'flexible',
      budget: roomData.budget !== undefined ? Number(roomData.budget) : 500.00,
      perMemberBudget: roomData.perMemberBudget !== undefined ? Number(roomData.perMemberBudget) : 0.00,
      freeDeliveryThreshold: roomData.freeDeliveryThreshold !== undefined ? Number(roomData.freeDeliveryThreshold) : 400.00,
      alert80Sent: false,
      alert100Sent: false,
      createdAt: new Date().toISOString().split('T')[0],
      ...roomData
    };
    newRoom.adminId = ownerId;
    newRoom.adminName = ownerName;

    const ownerMember = {
      id: ownerId,
      name: ownerName,
      email: owner?.email || 'alex.rivera@cartora.demo',
      role: 'owner',
      status: 'approved',
      avatar: ownerName.slice(0, 2).toUpperCase(),
      canAddItems: true,
      canApproveItems: true,
      canInvite: true,
      customSpendingLimit: 0,
      spendingContribution: 0,
      joinedAt: new Date().toISOString().split('T')[0]
    };

    localStorage.setItem(
      'cartora_demo_members_' + newRoom.code.toUpperCase(),
      JSON.stringify([ownerMember])
    );

    rooms.unshift(newRoom);
    this.saveRooms(rooms);
    return newRoom;
  },

  updateRoom(code, updates) {
    const rooms = this.getRooms();
    const index = rooms.findIndex(r => r.code === code);
    if (index !== -1) {
      rooms[index] = { ...rooms[index], ...updates };
      this.saveRooms(rooms);
      return rooms[index];
    }
    return null;
  },

  /**
   * Room Budget Engine: Validates item addition/approval against room limits
   * - Strict mode: blocks addition/approval exceeding total or per-member ceiling
   * - Flexible mode: permits addition with warning/toast notification
   * - Pending items do not consume approved budget
   */
  validateItemBudget(roomCode, itemData, targetStatus = null, excludeItemId = null) {
    if (!roomCode || !itemData) return { valid: true };
    const room = this.getRoomByCode(roomCode);
    if (!room) return { valid: true };

    const effectiveStatus = targetStatus || itemData.status || 'pending';
    // Pending items do not count toward approved budget limits
    if (effectiveStatus !== 'approved') {
      return { valid: true, pendingOnly: true };
    }

    if (!room.budgetEnabled || Number(room.budget) <= 0) {
      return { valid: true };
    }

    const itemCost = Number(itemData.price || 0) * (Number(itemData.quantity) || 1);
    const allItems = this.getItems(roomCode);
    const approvedItems = allItems.filter(i => i.status === 'approved' && i.id !== excludeItemId);
    const currentApprovedTotal = approvedItems.reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);

    const roomBudget = Number(room.budget);
    const roomBudgetMode = room.budgetMode || 'flexible';

    // 1. Strict Total Room Budget Check
    if (roomBudgetMode === 'strict' && (currentApprovedTotal + itemCost) > roomBudget) {
      const remaining = Math.max(0, roomBudget - currentApprovedTotal);
      return {
        valid: false,
        reason: 'room_budget_exceeded',
        roomBudgetMode: 'strict',
        itemCost,
        currentApprovedTotal,
        roomBudget,
        remainingBudget: remaining,
        message: `Strict Budget Exceeded: Adding this item (₹${itemCost.toLocaleString('en-IN', {minimumFractionDigits: 2})}) would exceed remaining budget of ₹${remaining.toLocaleString('en-IN', {minimumFractionDigits: 2})} (Total: ₹${roomBudget.toLocaleString('en-IN', {minimumFractionDigits: 2})}, Approved: ₹${currentApprovedTotal.toLocaleString('en-IN', {minimumFractionDigits: 2})}).`
      };
    }

    // 2. Strict Per-Member Budget Check (if configured > 0)
    const perMemberLimit = Number(room.perMemberBudget) || 0;
    if (roomBudgetMode === 'strict' && perMemberLimit > 0) {
      const author = (itemData.addedBy || '').trim().toLowerCase();
      const memberApprovedSpent = approvedItems
        .filter(i => (i.addedBy || '').trim().toLowerCase() === author)
        .reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);

      if ((memberApprovedSpent + itemCost) > perMemberLimit) {
        const remainingMember = Math.max(0, perMemberLimit - memberApprovedSpent);
        return {
          valid: false,
          reason: 'member_budget_exceeded',
          roomBudgetMode: 'strict',
          itemCost,
          memberApprovedSpent,
          perMemberLimit,
          remainingMemberBudget: remainingMember,
          message: `Member Spending Limit Exceeded: Item cost (₹${itemCost.toLocaleString('en-IN', {minimumFractionDigits: 2})}) exceeds personal spending limit of ₹${perMemberLimit.toLocaleString('en-IN', {minimumFractionDigits: 2})} (Your Approved Spend: ₹${memberApprovedSpent.toLocaleString('en-IN', {minimumFractionDigits: 2})}).`
        };
      }
    }

    // Flexible mode warning
    if (roomBudgetMode === 'flexible' && (currentApprovedTotal + itemCost) > roomBudget) {
      return {
        valid: true,
        warning: 'budget_exceeded',
        roomBudgetMode: 'flexible',
        itemCost,
        currentApprovedTotal,
        roomBudget,
        message: `Notice: Approved cart total will reach ₹${(currentApprovedTotal + itemCost).toLocaleString('en-IN', {minimumFractionDigits: 2})}, exceeding the room target budget of ₹${roomBudget.toLocaleString('en-IN', {minimumFractionDigits: 2})}.`
      };
    }

    return { valid: true };
  },

  // Items CRUD
  getItems(roomCode, options = {}) {
    try {
      let allItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.ITEMS)) || [];
      if (!options.includeDeleted) {
        allItems = allItems.filter(item => !item.isDeleted && item.status !== 'removed');
      }
      if (!roomCode) return allItems;
      return allItems.filter(item => item.roomCode.toUpperCase() === roomCode.toUpperCase());
    } catch {
      return INITIAL_DEMO_ITEMS;
    }
  },

  saveItems(items) {
    localStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('cartora:items-updated'));
    if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.broadcastCartChange === 'function') {
      window.CartoraRealtimeService.broadcastCartChange('items_updated', { count: items.length });
    }
  },

  addItem(itemData) {
    const allItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.ITEMS)) || [];
    const currentUser = window.CartoraAuth ? window.CartoraAuth.getUser() : null;
    const authorName = currentUser?.user_metadata?.full_name || currentUser?.profile?.full_name || 'Alex Rivera (You)';
    const authorAvatar = (authorName.match(/\b\w/g) || []).slice(0, 2).join('').toUpperCase() || 'AR';

    const newItem = {
      id: `item-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      addedBy: authorName,
      addedByAvatar: authorAvatar,
      createdAt: new Date().toISOString().split('T')[0],
      ...itemData
    };

    // Strict Budget Validation if item enters as 'approved' (e.g. Open Mode)
    if (newItem.status === 'approved') {
      const validation = this.validateItemBudget(newItem.roomCode, newItem, 'approved');
      if (!validation.valid) {
        throw new Error(validation.message);
      }
    }

    allItems.unshift(newItem);
    this.saveItems(allItems);

    // Update room spent tally
    this.recalculateRoomSpent(newItem.roomCode);

    // Background sync to Supabase if live
    if (window.CartoraSupabase && window.CartoraSupabase.isConfigured() && window.CartoraAuth?.getMode() === 'supabase') {
      window.CartoraRepository?.supabaseRepo?.addItem(itemData).catch(err => {
        console.warn('[StorageManager] Supabase sync item warning:', err.message);
      });
    }

    return newItem;
  },

  updateItem(itemId, updates) {
    const allItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.ITEMS)) || [];
    const index = allItems.findIndex(i => i.id === itemId);
    if (index !== -1) {
      const simulatedItem = { ...allItems[index], ...updates };

      // Revalidate budget if item is approved (or transitioning to approved)
      if (simulatedItem.status === 'approved') {
        const validation = this.validateItemBudget(simulatedItem.roomCode, simulatedItem, 'approved', itemId);
        if (!validation.valid) {
          throw new Error(validation.message);
        }
      }

      allItems[index] = simulatedItem;
      this.saveItems(allItems);
      this.recalculateRoomSpent(allItems[index].roomCode);

      // Background sync to Supabase if live
      if (window.CartoraSupabase && window.CartoraSupabase.isConfigured() && window.CartoraAuth?.getMode() === 'supabase') {
        window.CartoraRepository?.supabaseRepo?.updateItem(itemId, updates).catch(err => {
          console.warn('[StorageManager] Supabase update item warning:', err.message);
        });
      }

      return allItems[index];
    }
    return null;
  },

  deleteItem(itemId) {
    let allItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.ITEMS)) || [];
    const item = allItems.find(i => i.id === itemId);
    const roomCode = item ? item.roomCode : null;
    allItems = allItems.filter(i => i.id !== itemId);
    this.saveItems(allItems);
    if (roomCode) {
      this.recalculateRoomSpent(roomCode);
    }

    // Background sync to Supabase if live
    if (window.CartoraSupabase && window.CartoraSupabase.isConfigured() && window.CartoraAuth?.getMode() === 'supabase') {
      window.CartoraRepository?.supabaseRepo?.deleteItem(itemId).catch(err => {
        console.warn('[StorageManager] Supabase delete item warning:', err.message);
      });
    }
  },

  softDeleteItem(itemId, reason = null) {
    let allItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.ITEMS)) || [];
    const index = allItems.findIndex(i => i.id === itemId);
    if (index !== -1) {
      const item = allItems[index];
      const previousStatus = item.status;
      allItems[index] = {
        ...item,
        isDeleted: true,
        deletedAt: new Date().toISOString(),
        previousStatus,
        status: 'removed',
        rejectionReason: reason || item.rejectionReason
      };
      this.saveItems(allItems);
      if (item.roomCode) {
        this.recalculateRoomSpent(item.roomCode);
      }
      return allItems[index];
    }
    return null;
  },

  restoreItem(itemId) {
    let allItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.ITEMS)) || [];
    const index = allItems.findIndex(i => i.id === itemId);
    if (index !== -1) {
      const item = allItems[index];
      const restoredStatus = item.previousStatus || 'approved';

      // Revalidate budget if item was approved
      if (restoredStatus === 'approved') {
        const validation = this.validateItemBudget(item.roomCode, item, 'approved', itemId);
        if (!validation.valid) {
          throw new Error(`Cannot restore item: ${validation.message}`);
        }
      }

      allItems[index] = {
        ...item,
        isDeleted: false,
        deletedAt: null,
        status: restoredStatus
      };
      this.saveItems(allItems);
      if (item.roomCode) {
        this.recalculateRoomSpent(item.roomCode);
      }
      return allItems[index];
    }
    return null;
  },

  saveCartSnapshot(roomCode, snapshotData) {
    const snaps = this.getCartSnapshots(roomCode);
    const newSnapshot = {
      id: `snap-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      roomCode: (roomCode || '').toUpperCase(),
      createdAt: new Date().toISOString(),
      ...snapshotData
    };
    try {
      const allSnaps = JSON.parse(localStorage.getItem(STORAGE_KEYS.CART_SNAPSHOTS) || '[]');
      allSnaps.unshift(newSnapshot);
      localStorage.setItem(STORAGE_KEYS.CART_SNAPSHOTS, JSON.stringify(allSnaps));
    } catch (e) {}
    return newSnapshot;
  },

  getCartSnapshots(roomCode) {
    try {
      const allSnaps = JSON.parse(localStorage.getItem(STORAGE_KEYS.CART_SNAPSHOTS) || '[]');
      if (!roomCode) return allSnaps;
      return allSnaps.filter(s => (s.roomCode || '').toUpperCase() === roomCode.toUpperCase());
    } catch (e) {
      return [];
    }
  },

  recalculateRoomSpent(roomCode) {
    const items = this.getItems(roomCode).filter(i => i.status === 'approved');
    const total = items.reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);
    const roundedTotal = Number(total.toFixed(2));

    const room = this.getRoomByCode(roomCode);
    if (!room) return;

    let alert80Sent = Boolean(room.alert80Sent);
    let alert100Sent = Boolean(room.alert100Sent);
    const budgetTotal = Number(room.budget) || 0;
    const budgetEnabled = room.budgetEnabled !== false;
    const notifsEnabled = room.notifications ? room.notifications.budgetExceeded !== false : true;

    // Check 80% and 100% notification thresholds (with deduplication)
    if (budgetEnabled && budgetTotal > 0 && notifsEnabled) {
      const pct = (roundedTotal / budgetTotal) * 100;
      if (pct >= 100 && !alert100Sent) {
        alert100Sent = true;
        alert80Sent = true;
        this.addNotification({
          category: 'budget',
          title: 'Budget Alert (100% Reached)',
          message: `${room.name} has reached 100% of maximum budget (₹${roundedTotal.toLocaleString('en-IN', {minimumFractionDigits: 2})} of ₹${budgetTotal.toLocaleString('en-IN', {minimumFractionDigits: 2})}).`,
          type: 'danger'
        });
      } else if (pct >= 80 && pct < 100 && !alert80Sent) {
        alert80Sent = true;
        this.addNotification({
          category: 'budget',
          title: 'Budget Alert (80% Reached)',
          message: `${room.name} has reached ${Math.round(pct)}% of maximum budget (₹${roundedTotal.toLocaleString('en-IN', {minimumFractionDigits: 2})} of ₹${budgetTotal.toLocaleString('en-IN', {minimumFractionDigits: 2})}).`,
          type: 'warning'
        });
      }

      if (pct < 80) {
        alert80Sent = false;
        alert100Sent = false;
      } else if (pct < 100) {
        alert100Sent = false;
      }
    }

    this.updateRoom(roomCode, { spent: roundedTotal, alert80Sent, alert100Sent });
  },

  // Notifications
  getNotifications() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS)) || [];
    } catch {
      return INITIAL_NOTIFICATIONS;
    }
  },

  addNotification(notifData) {
    const notifs = this.getNotifications();
    const newNotif = {
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      time: 'Just now',
      unread: true,
      ...notifData
    };
    notifs.unshift(newNotif);
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifs));
    window.dispatchEvent(new CustomEvent('cartora:notifications-updated'));
    if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.broadcastNotification === 'function') {
      window.CartoraRealtimeService.broadcastNotification(newNotif);
    }
    return newNotif;
  },

  markNotificationsAsRead() {
    const notifs = this.getNotifications().map(n => ({ ...n, unread: false }));
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifs));
    window.dispatchEvent(new CustomEvent('cartora:notifications-updated'));
    return notifs;
  },

  // User Profile
  getCurrentUser() {
    const user = window.CartoraAuth?.getUser?.();
    if (user) {
      const name = user.user_metadata?.full_name || user.email || "Demo user";
      return { id: user.id, name, email: user.email, avatar: name.slice(0, 2).toUpperCase() };
    }
    try {
      const u = JSON.parse(localStorage.getItem(STORAGE_KEYS.USER));
      if (u) return u;
    } catch {}
    return { id: 'user-alex', name: 'Alex Rivera (You)', role: 'owner', avatar: 'AR' };
  },

  // --------------------------------------------------------------------------
  // Phase 4: Activity & Audit Logging Engine
  // --------------------------------------------------------------------------
  logActivity(roomCode, actionType, details = {}) {
    try {
      const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ACTIVITY) || '[]');
      const currentUser = this.getCurrentUser();
      const newEntry = {
        id: `log-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        roomCode: (roomCode || '').toUpperCase(),
        actionType,
        actorId: details.actorId || currentUser?.id || 'user-alex',
        actorName: details.actorName || currentUser?.name || 'Alex Rivera (You)',
        targetType: details.targetType || 'item',
        targetId: details.targetId || null,
        targetName: details.targetName || null,
        previousValue: details.previousValue || null,
        updatedValue: details.updatedValue || null,
        reason: details.reason || null,
        timestamp: new Date().toISOString()
      };
      logs.unshift(newEntry);
      if (logs.length > 500) logs.pop();
      localStorage.setItem(STORAGE_KEYS.ACTIVITY, JSON.stringify(logs));
      window.dispatchEvent(new CustomEvent('cartora:activity-logged', { detail: newEntry }));
      if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.broadcastActivity === 'function') {
        window.CartoraRealtimeService.broadcastActivity(newEntry);
      }
      return newEntry;
    } catch (err) {
      console.warn('[StorageManager] logActivity error:', err);
      return null;
    }
  },

  getActivityLogs(roomCode) {
    try {
      const allLogs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ACTIVITY) || '[]');
      if (!roomCode) return allLogs;
      return allLogs.filter(l => (l.roomCode || '').toUpperCase() === (roomCode || '').toUpperCase());
    } catch {
      return [];
    }
  },

  // --------------------------------------------------------------------------
  // Phase 4: Advanced Approval Lifecycle & Item Management
  // --------------------------------------------------------------------------
  resolveApproval(itemId, isApproved, options = {}) {
    const allItems = this.getItems();
    const itemIndex = allItems.findIndex(i => i.id === itemId);
    if (itemIndex === -1) {
      throw new Error(`Cart item not found: ${itemId}`);
    }

    const item = allItems[itemIndex];
    const prevStatus = item.status;
    const prevQty = item.quantity;
    const actor = this.getCurrentUser();

    if (isApproved) {
      const newQty = options.modifiedQuantity !== undefined ? Math.max(1, parseInt(options.modifiedQuantity, 10)) : item.quantity;
      const simulatedItem = { ...item, quantity: newQty, status: 'approved' };

      // Atomic Strict Budget Validation prior to approval
      const budgetCheck = this.validateItemBudget(item.roomCode, simulatedItem, 'approved', itemId);
      if (!budgetCheck.valid) {
        throw new Error(budgetCheck.message);
      }

      item.quantity = newQty;
      item.status = 'approved';
      item.approvalNotes = options.approvalNotes || null;
      item.rejectionReason = null;
      item.resolvedBy = actor?.id || 'user-alex';
      item.resolvedAt = new Date().toISOString();

      allItems[itemIndex] = item;
      this.saveItems(allItems);
      this.recalculateRoomSpent(item.roomCode);

      // Audit Log
      this.logActivity(item.roomCode, 'item_approved', {
        targetType: 'item',
        targetId: item.id,
        targetName: item.name,
        previousValue: { status: prevStatus, quantity: prevQty },
        updatedValue: { status: 'approved', quantity: newQty, price: item.price },
        reason: options.approvalNotes || 'Approved by admin'
      });

      // Notification
      this.addNotification({
        category: 'approval',
        type: 'success',
        title: `Item Approved: ${item.name}`,
        message: `"${item.name}" (Qty: ${newQty}) was approved and added to the shared cart.`,
        metadata: { itemId: item.id, roomCode: item.roomCode }
      });

      return { success: true, item, message: `"${item.name}" approved successfully.` };
    } else {
      const isChangesRequested = Boolean(options.requestChanges);
      const newStatus = isChangesRequested ? 'changes_requested' : 'rejected';
      const reason = options.rejectionReason || (isChangesRequested ? 'Please adjust specifications or quantity.' : 'Not suitable for current cart.');

      item.status = newStatus;
      item.rejectionReason = reason;
      item.resolvedBy = actor?.id || 'user-alex';
      item.resolvedAt = new Date().toISOString();

      allItems[itemIndex] = item;
      this.saveItems(allItems);
      this.recalculateRoomSpent(item.roomCode);

      // Audit Log
      this.logActivity(item.roomCode, isChangesRequested ? 'item_changes_requested' : 'item_rejected', {
        targetType: 'item',
        targetId: item.id,
        targetName: item.name,
        previousValue: { status: prevStatus },
        updatedValue: { status: newStatus },
        reason
      });

      // Notification
      this.addNotification({
        category: 'approval',
        type: isChangesRequested ? 'warning' : 'danger',
        title: isChangesRequested ? `Changes Requested: ${item.name}` : `Item Rejected: ${item.name}`,
        message: `Reason: ${reason}`,
        metadata: { itemId: item.id, roomCode: item.roomCode, reason }
      });

      return { success: true, item, message: isChangesRequested ? `Changes requested for "${item.name}".` : `"${item.name}" rejected.` };
    }
  },

  bulkApproveItems(itemIds, options = {}) {
    if (!Array.isArray(itemIds) || itemIds.length === 0) {
      return { success: true, approvedCount: 0, errors: [] };
    }

    let approvedCount = 0;
    const errors = [];

    for (const id of itemIds) {
      try {
        this.resolveApproval(id, true, options);
        approvedCount++;
      } catch (err) {
        errors.push({ itemId: id, error: err.message });
      }
    }

    return {
      success: approvedCount > 0,
      approvedCount,
      totalRequested: itemIds.length,
      errors
    };
  },

  bulkRejectItems(itemIds, reason = 'Batch rejected by admin') {
    if (!Array.isArray(itemIds) || itemIds.length === 0) {
      return { success: true, rejectedCount: 0 };
    }

    let count = 0;
    for (const id of itemIds) {
      try {
        this.resolveApproval(id, false, { rejectionReason: reason });
        count++;
      } catch (err) {
        console.warn('[StorageManager] bulkReject item error:', err);
      }
    }
    return { success: true, rejectedCount: count };
  },

  cancelItem(itemId, reason = 'Cancelled by member') {
    const allItems = this.getItems();
    const item = allItems.find(i => i.id === itemId);
    if (!item) throw new Error(`Item ${itemId} not found.`);

    if (item.status !== 'pending' && item.status !== 'changes_requested') {
      throw new Error(`Only pending or changes_requested items can be cancelled.`);
    }

    const prevStatus = item.status;
    item.status = 'cancelled';
    item.rejectionReason = reason;
    this.saveItems(allItems);

    this.logActivity(item.roomCode, 'item_cancelled', {
      targetType: 'item',
      targetId: item.id,
      targetName: item.name,
      previousValue: { status: prevStatus },
      updatedValue: { status: 'cancelled' },
      reason
    });

    return { success: true, item };
  },

  removeItemByAdmin(itemId, reason = 'Removed by admin') {
    const allItems = this.getItems();
    const item = allItems.find(i => i.id === itemId);
    if (!item) throw new Error(`Item ${itemId} not found.`);

    const prevStatus = item.status;
    item.status = 'removed';
    item.rejectionReason = reason;
    this.saveItems(allItems);
    this.recalculateRoomSpent(item.roomCode);

    this.logActivity(item.roomCode, 'item_removed', {
      targetType: 'item',
      targetId: item.id,
      targetName: item.name,
      previousValue: { status: prevStatus },
      updatedValue: { status: 'removed' },
      reason
    });

    return { success: true, item };
  },

  // --------------------------------------------------------------------------
  // Phase 4: Member Roster & Role Escalation
  // --------------------------------------------------------------------------
  getRoomMembers(roomCode) {
    const code = (roomCode || '').toUpperCase();
    const storageKey = 'cartora_demo_members_' + code;
    let members = [];
    try {
      members = JSON.parse(localStorage.getItem(storageKey));
    } catch {}

    if (!members || !Array.isArray(members) || members.length === 0) {
      members = [
        { id: 'user-alex', name: 'Alex Rivera (You)', email: 'alex.rivera@cartora.demo', role: 'owner', status: 'approved', avatar: 'AR', canAddItems: true, canApproveItems: true, canInvite: true, customSpendingLimit: 0, spendingContribution: 120.00, joinedAt: '2026-11-20' },
        { id: 'user-sarah', name: 'Sarah Lin', email: 'sarah.lin@cartora.demo', role: 'co-admin', status: 'approved', avatar: 'SL', canAddItems: true, canApproveItems: true, canInvite: true, customSpendingLimit: 0, spendingContribution: 115.50, joinedAt: '2026-11-21' },
        { id: 'user-marcus', name: 'Marcus Vance', email: 'marcus.vance@cartora.demo', role: 'member', status: 'approved', avatar: 'MV', canAddItems: true, canApproveItems: false, canInvite: true, customSpendingLimit: 0, spendingContribution: 62.10, joinedAt: '2026-11-22' },
        { id: 'user-elena', name: 'Elena Rostova', email: 'elena.rostova@cartora.demo', role: 'member', status: 'approved', avatar: 'ER', canAddItems: true, canApproveItems: false, canInvite: false, customSpendingLimit: 0, spendingContribution: 45.00, joinedAt: '2026-11-23' }
      ];
      localStorage.setItem(storageKey, JSON.stringify(members));
    }

    const pendingKey = 'cartora_demo_pending_members_' + code;
    let pending = [];
    try {
      pending = JSON.parse(localStorage.getItem(pendingKey) || '[]');
    } catch {}

    return {
      approvedMembers: members,
      pendingRequests: pending
    };
  },

  manageMember(roomCode, userId, action, options = {}) {
    const code = (roomCode || '').toUpperCase();
    const storageKey = 'cartora_demo_members_' + code;
    const { approvedMembers, pendingRequests } = this.getRoomMembers(code);
    const room = this.getRoomByCode(code);

    if (action === 'approve_join') {
      const reqIndex = pendingRequests.findIndex(p => p.id === userId);
      if (reqIndex === -1) throw new Error('Join request not found.');
      const user = pendingRequests[reqIndex];
      pendingRequests.splice(reqIndex, 1);
      localStorage.setItem('cartora_demo_pending_members_' + code, JSON.stringify(pendingRequests));

      const newMember = {
        id: user.id,
        name: user.name,
        email: user.email || `${user.name.toLowerCase().replace(/\s+/g, '.')}@cartora.demo`,
        role: 'member',
        status: 'approved',
        avatar: user.avatar || (user.name.match(/\b\w/g) || []).slice(0, 2).join('').toUpperCase(),
        canAddItems: true,
        canApproveItems: false,
        canInvite: true,
        customSpendingLimit: 0,
        spendingContribution: 0.00,
        joinedAt: new Date().toISOString().split('T')[0]
      };
      approvedMembers.push(newMember);
      localStorage.setItem(storageKey, JSON.stringify(approvedMembers));

      if (room) {
        this.updateRoom(code, { membersCount: approvedMembers.length });
      }

      this.logActivity(code, 'member_joined', {
        targetType: 'member',
        targetId: user.id,
        targetName: user.name,
        reason: 'Join request approved by admin'
      });

      return { success: true, member: newMember, message: `${user.name} approved and admitted to room.` };
    }

    if (action === 'reject_join') {
      const filtered = pendingRequests.filter(p => p.id !== userId);
      localStorage.setItem('cartora_demo_pending_members_' + code, JSON.stringify(filtered));
      this.logActivity(code, 'join_request_rejected', {
        targetType: 'member',
        targetId: userId,
        reason: options.reason || 'Declined by admin'
      });
      return { success: true, message: 'Join request declined.' };
    }

    const memberIndex = approvedMembers.findIndex(m => m.id === userId);
    if (memberIndex === -1) throw new Error(`Member ${userId} not found.`);
    const member = approvedMembers[memberIndex];

    if (action === 'promote_co_admin') {
      member.role = 'co-admin';
      member.canApproveItems = true;
      localStorage.setItem(storageKey, JSON.stringify(approvedMembers));
      this.logActivity(code, 'member_promoted', {
        targetType: 'member',
        targetId: member.id,
        targetName: member.name,
        updatedValue: { role: 'co-admin' },
        reason: 'Promoted to Co-Admin'
      });
      return { success: true, member, message: `${member.name} promoted to Co-Admin.` };
    }

    if (action === 'demote_member') {
      member.role = 'member';
      member.canApproveItems = false;
      localStorage.setItem(storageKey, JSON.stringify(approvedMembers));
      this.logActivity(code, 'member_demoted', {
        targetType: 'member',
        targetId: member.id,
        targetName: member.name,
        updatedValue: { role: 'member' },
        reason: 'Demoted to standard Member'
      });
      return { success: true, member, message: `${member.name} demoted to Member.` };
    }

    if (action === 'remove_member') {
      if (member.role === 'owner') {
        throw new Error('The room owner cannot be removed. You must transfer ownership first.');
      }
      approvedMembers.splice(memberIndex, 1);
      localStorage.setItem(storageKey, JSON.stringify(approvedMembers));
      if (room) {
        this.updateRoom(code, { membersCount: Math.max(1, approvedMembers.length) });
      }
      this.logActivity(code, 'member_removed', {
        targetType: 'member',
        targetId: member.id,
        targetName: member.name,
        reason: options.reason || 'Removed by room admin'
      });
      return { success: true, message: `${member.name} has been removed from this room.` };
    }

    if (action === 'update_permissions') {
      if (options.canAddItems !== undefined) member.canAddItems = Boolean(options.canAddItems);
      if (options.canApproveItems !== undefined) member.canApproveItems = Boolean(options.canApproveItems);
      if (options.canInvite !== undefined) member.canInvite = Boolean(options.canInvite);
      if (options.customSpendingLimit !== undefined) member.customSpendingLimit = Number(options.customSpendingLimit) || 0;
      localStorage.setItem(storageKey, JSON.stringify(approvedMembers));
      return { success: true, member, message: `Permissions updated for ${member.name}.` };
    }

    return { success: true };
  },

  transferOwnership(roomCode, newOwnerId) {
    const code = (roomCode || '').toUpperCase();
    const storageKey = 'cartora_demo_members_' + code;
    const { approvedMembers } = this.getRoomMembers(code);
    const targetMember = approvedMembers.find(m => m.id === newOwnerId);
    if (!targetMember) throw new Error('Target new owner must be an approved room member.');

    const currentOwner = approvedMembers.find(m => m.role === 'owner');
    if (currentOwner) {
      currentOwner.role = 'co-admin';
    }
    targetMember.role = 'owner';
    targetMember.canApproveItems = true;
    localStorage.setItem(storageKey, JSON.stringify(approvedMembers));

    this.updateRoom(code, {
      adminId: targetMember.id,
      adminName: targetMember.name
    });

    this.logActivity(code, 'ownership_transferred', {
      targetType: 'member',
      targetId: targetMember.id,
      targetName: targetMember.name,
      reason: `Ownership transferred from ${currentOwner?.name || 'Previous Owner'} to ${targetMember.name}`
    });

    return { success: true, newOwner: targetMember, message: `Room ownership transferred to ${targetMember.name}.` };
  },

  // --------------------------------------------------------------------------
  // Phase 4: Room Mode Switching, Locking & Lifecycle Controls
  // --------------------------------------------------------------------------
  updateRoomMode(roomCode, newMode) {
    const code = (roomCode || '').toUpperCase();
    const room = this.getRoomByCode(code);
    if (!room) throw new Error(`Room ${code} not found.`);

    const prevMode = room.mode;
    const updated = this.updateRoom(code, { mode: newMode });

    this.logActivity(code, 'mode_switched', {
      targetType: 'room',
      targetId: room.id,
      targetName: room.name,
      previousValue: { mode: prevMode },
      updatedValue: { mode: newMode },
      reason: `Room mode switched to ${newMode === 'open' ? 'Open Mode' : 'Approval Mode'}`
    });

    return updated;
  },

  setRoomLock(roomCode, lockType, isLocked) {
    const code = (roomCode || '').toUpperCase();
    const room = this.getRoomByCode(code);
    if (!room) throw new Error(`Room ${code} not found.`);

    const updates = {};
    if (lockType === 'cart' || lockType === 'all') updates.isLocked = Boolean(isLocked);
    if (lockType === 'additions') updates.lockProductAdditions = Boolean(isLocked);
    if (lockType === 'joining') updates.lockMembershipJoining = Boolean(isLocked);

    const updated = this.updateRoom(code, updates);

    this.logActivity(code, isLocked ? 'room_locked' : 'room_unlocked', {
      targetType: 'room',
      targetId: room.id,
      targetName: room.name,
      updatedValue: updates,
      reason: `${lockType} ${isLocked ? 'locked' : 'unlocked'} by administrator`
    });

    return updated;
  },

  deleteRoom(roomCode) {
    const room = this.getRoomByCode(roomCode);
    const user = window.CartoraAuth?.getUser?.();

    if (!room) throw new Error('Room not found.');
    if (!user || user.id !== room.adminId) {
      throw new Error('Only the room owner can delete this room.');
    }

    return this.setRoomLifecycle(roomCode, 'deleted');
  },

  setRoomLifecycle(roomCode, status) {
    const code = (roomCode || '').toUpperCase();
    if (status === 'deleted') {
      const rooms = this.getRooms().filter(r => r.code !== code);
      this.saveRooms(rooms);
      return { success: true, status: 'deleted' };
    }

    const updated = this.updateRoom(code, {
      status,
      isLocked: status === 'archived'
    });

    this.logActivity(code, status === 'archived' ? 'room_archived' : 'room_restored', {
      targetType: 'room',
      reason: `Room lifecycle state changed to ${status}`
    });

    return updated;
  }
};

Storage.init();
window.StorageManager = Storage;
window.CartoraStorage = Storage;
