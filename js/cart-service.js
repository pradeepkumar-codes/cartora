/**
 * CARTORA — SMART SHARED SHOPPING CART SERVICE
 * Phase 5: Centralized Cart Operations, Duplicate Intelligence, Cost Calculations,
 * Lifecycle Management, Bulk Actions & Rule-Based Suggestions
 */

(function (window) {
  'use strict';

  // Constants & Enums
  const PRIORITIES = {
    ESSENTIAL: 'essential',
    NORMAL: 'normal',
    OPTIONAL: 'optional'
  };

  const EXPENSE_TYPES = {
    SHARED: 'shared',
    PERSONAL: 'personal'
  };

  // State for In-Memory Undo Stack
  let lastQuantityChange = null; // { itemId, previousQty, newQty, timestamp }
  let recentlyRemovedStack = []; // array of { item, removedAt }

  class CartoraCartService {
    constructor() {
      this.PRIORITIES = PRIORITIES;
      this.EXPENSE_TYPES = EXPENSE_TYPES;
    }

    /**
     * Helper to get active user ID and name
     */
    getCurrentUser() {
      if (window.CartoraAuth && typeof window.CartoraAuth.getUser === 'function') {
        const u = window.CartoraAuth.getUser();
        if (u) {
          const name = u.user_metadata?.full_name || u.profile?.full_name || u.email?.split('@')[0] || 'Alex Rivera (You)';
          const avatar = (name.match(/\b\w/g) || []).slice(0, 2).join('').toUpperCase() || 'AR';
          return { id: u.id || 'user-alex', name, avatar };
        }
      }
      if (window.StorageManager && typeof window.StorageManager.getCurrentUser === 'function') {
        const smUser = window.StorageManager.getCurrentUser();
        if (smUser) return smUser;
      }
      return { id: 'user-alex', name: 'Alex Rivera (You)', avatar: 'AR' };
    }

    /**
     * Helper to get verified product catalog
     */
    getCatalog() {
      if (window.CARTORA_PRODUCTS && Array.isArray(window.CARTORA_PRODUCTS)) {
        return window.CARTORA_PRODUCTS;
      }
      if (window.PRODUCTS_DATA && Array.isArray(window.PRODUCTS_DATA)) {
        return window.PRODUCTS_DATA;
      }
      return [];
    }

    /**
     * Resolve target room code from parameter, localStorage, or fallback
     */
    resolveRoomCode(roomCode) {
      if (roomCode && typeof roomCode === 'string' && roomCode.trim()) {
        return roomCode.trim().toUpperCase();
      }
      try {
        const active = sessionStorage.getItem('cartora_active_room_code');
        if (active) return active.trim().toUpperCase();
      } catch (e) {}
      return 'CART-4092';
    }

    /**
     * Normalize priority to 'essential' | 'normal' | 'optional'
     */
    normalizePriority(priority) {
      const p = (priority || '').toLowerCase();
      if (p === 'essential' || p === 'urgent' || p === 'high') return PRIORITIES.ESSENTIAL;
      if (p === 'optional' || p === 'low') return PRIORITIES.OPTIONAL;
      return PRIORITIES.NORMAL;
    }

    /**
     * Normalize name: lowercase, strip non-alphanumeric, collapse whitespace
     */
    normalizeName(name) {
      if (!name) return '';
      return String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    }

    /**
     * Extract product retailer identifier (e.g. Amazon ASIN or Flipkart PID) from URL
     */
    extractRetailerId(url) {
      if (!url || typeof url !== 'string') return null;
      try {
        // Amazon ASIN: /dp/B0XXXXXXXX or /gp/product/B0XXXXXXXX
        const amazonMatch = url.match(/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
        if (amazonMatch) return amazonMatch[1].toUpperCase();

        // Flipkart PID: pid=XXXXXXXX
        const flipkartMatch = url.match(/[?&]pid=([A-Z0-9]+)/i);
        if (flipkartMatch) return flipkartMatch[1];

        // Generic trailing slug or id
        const cleanUrl = url.split('?')[0].replace(/\/+$/, '');
        const lastPart = cleanUrl.split('/').pop();
        if (lastPart && lastPart.length >= 6) return lastPart;
      } catch (e) {}
      return null;
    }

    /**
     * =========================================================================
     * 1. SMART DUPLICATE DETECTION
     * =========================================================================
     * Detects if an item already exists in the given room based on:
     * - Product ID (catalog ID)
     * - Brand and Model match
     * - Normalized name match
     * - Retailer identifier match
     * - Variant match
     */
    detectDuplicate(roomCode, candidate) {
      const resolvedCode = this.resolveRoomCode(roomCode);
      const existingItems = this.getRoomItems(resolvedCode, { includeDeleted: false });

      if (!candidate || !existingItems.length) {
        return { isDuplicate: false };
      }

      const candidateNormName = this.normalizeName(candidate.name);
      const candidateBrand = (candidate.brand || '').trim().toLowerCase();
      const candidateModel = (candidate.model || '').trim().toLowerCase();
      const candidateRetailerId = candidate.retailerIdentifier || this.extractRetailerId(candidate.retailerUrl);
      const candidateVariant = (candidate.variant || '').trim().toLowerCase();

      for (const item of existingItems) {
        // Skip comparing against itself if updating
        if (candidate.id && item.id === candidate.id) continue;

        // 1. Product ID Match (Exact catalog product)
        if (candidate.productId && item.productId && candidate.productId === item.productId) {
          // If variants are different, it's a variant addition, not an exact duplicate
          const itemVariant = (item.variant || '').trim().toLowerCase();
          if (candidateVariant && itemVariant && candidateVariant !== itemVariant) {
            continue;
          }
          return {
            isDuplicate: true,
            matchType: 'product_id',
            existingItem: item,
            existingQuantity: Number(item.quantity) || 1,
            addedBy: item.addedBy || 'Another member',
            approvalStatus: item.status || 'approved',
            reason: `Exact catalog match: "${item.name}" is already in the cart.`
          };
        }

        // 2. Brand & Model Match
        if (candidateBrand && candidateModel && item.brand && item.model) {
          if (candidateBrand === item.brand.trim().toLowerCase() && candidateModel === item.model.trim().toLowerCase()) {
            return {
              isDuplicate: true,
              matchType: 'brand_model',
              existingItem: item,
              existingQuantity: Number(item.quantity) || 1,
              addedBy: item.addedBy || 'Another member',
              approvalStatus: item.status || 'approved',
              reason: `Matching Brand & Model (${item.brand} ${item.model}) is already in the room.`
            };
          }
        }

        // 3. Retailer Product Identifier Match
        const itemRetailerId = item.retailerIdentifier || this.extractRetailerId(item.retailerUrl);
        if (candidateRetailerId && itemRetailerId && candidateRetailerId === itemRetailerId) {
          return {
            isDuplicate: true,
            matchType: 'retailer_identifier',
            existingItem: item,
            existingQuantity: Number(item.quantity) || 1,
            addedBy: item.addedBy || 'Another member',
            approvalStatus: item.status || 'approved',
            reason: `Retailer product (ID: ${itemRetailerId}) is already in the room.`
          };
        }

        // 4. Normalized Product Name Match
        const itemNormName = this.normalizeName(item.name);
        if (candidateNormName && itemNormName && candidateNormName === itemNormName) {
          return {
            isDuplicate: true,
            matchType: 'normalized_name',
            existingItem: item,
            existingQuantity: Number(item.quantity) || 1,
            addedBy: item.addedBy || 'Another member',
            approvalStatus: item.status || 'approved',
            reason: `Identical product name "${item.name}" already exists in the room.`
          };
        }
      }

      return { isDuplicate: false };
    }

    /**
     * =========================================================================
     * 2. CENTRALIZED PRODUCT ADDITION METHODS
     * =========================================================================
     */

    /**
     * Core item addition with duplicate detection, permissions, and room mode integration
     */
    async addItem(rawItemData, options = {}) {
      const roomCode = this.resolveRoomCode(rawItemData.roomCode);
      const room = this.getRoom(roomCode);

      if (!room) {
        throw new Error(`Room with code "${roomCode}" was not found.`);
      }

      // Check Room Lock status
      if (room.isLocked || room.lockProductAdditions || room.status === 'archived' || room.cartLifecycleStatus === 'archived') {
        throw new Error('Product additions to this room are currently locked by the administrator.');
      }

      const currentUser = this.getCurrentUser();

      // Check duplicate detection unless explicitly bypassed
      if (!options.bypassDuplicateCheck) {
        const dupCheck = this.detectDuplicate(roomCode, rawItemData);
        if (dupCheck.isDuplicate) {
          return {
            duplicateDetected: true,
            duplicateInfo: dupCheck,
            candidateData: rawItemData,
            message: dupCheck.reason
          };
        }
      }

      // Validate Quantity
      let quantity = parseInt(rawItemData.quantity || 1, 10);
      if (isNaN(quantity) || quantity < 1) quantity = 1;
      if (quantity > 99) quantity = 99;

      // Validate Price
      const price = Math.max(0, Number(rawItemData.price) || 0);

      // Determine Priority
      const priority = this.normalizePriority(rawItemData.priority);

      // Determine Expense Type
      const expenseType = (rawItemData.expenseType === EXPENSE_TYPES.PERSONAL || rawItemData.isShared === false)
        ? EXPENSE_TYPES.PERSONAL
        : EXPENSE_TYPES.SHARED;
      const isShared = expenseType === EXPENSE_TYPES.SHARED;

      // Determine Status by Room Mode: Open Mode -> approved, Approval Mode -> pending
      const roomMode = (room.mode || 'approval').toLowerCase();
      let status = 'pending';
      let approvalStatus = 'pending';

      if (roomMode === 'open') {
        status = 'approved';
        approvalStatus = 'approved';
      }

      // Build structured item record
      const fullItem = {
        id: rawItemData.id || `item-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        roomCode,
        productId: rawItemData.productId || null,
        name: String(rawItemData.name || 'Untitled Item').trim(),
        brand: rawItemData.brand || '',
        model: rawItemData.model || '',
        variant: rawItemData.variant || '',
        retailerIdentifier: rawItemData.retailerIdentifier || this.extractRetailerId(rawItemData.retailerUrl),
        category: rawItemData.category || 'General',
        price,
        quantity,
        totalPrice: Number((price * quantity).toFixed(2)),
        image: rawItemData.image || 'assets/logo/cartora-icon.svg',
        addedBy: rawItemData.addedBy || (currentUser && currentUser.name) || 'Alex Rivera (You)',
        addedById: rawItemData.addedById || (currentUser && currentUser.id) || 'user-alex',
        addedByAvatar: rawItemData.addedByAvatar || (currentUser && currentUser.avatar) || 'AR',
        priority,
        status,
        approvalStatus,
        expenseType,
        isShared,
        personalFor: !isShared ? (rawItemData.personalFor || rawItemData.addedBy || (currentUser && currentUser.name) || 'Alex Rivera (You)') : '',
        notes: rawItemData.notes ? String(rawItemData.notes).trim() : '',
        retailerUrl: rawItemData.retailerUrl || '',
        isDeleted: false,
        createdAt: new Date().toISOString().split('T')[0],
        addedAt: new Date().toISOString()
      };

      // Strict Budget Verification in Open Mode
      if (status === 'approved' && window.StorageManager && typeof window.StorageManager.validateItemBudget === 'function') {
        const validation = window.StorageManager.validateItemBudget(roomCode, fullItem, 'approved');
        if (!validation.valid) {
          throw new Error(validation.message || 'Cannot add item: Strict budget ceiling exceeded.');
        }
      }

      // Save via StorageManager / Repository
      if (window.StorageManager && typeof window.StorageManager.addItem === 'function') {
        window.StorageManager.addItem(fullItem);
      } else {
        const items = this.getRoomItems();
        items.unshift(fullItem);
        localStorage.setItem('cartora_cart_items', JSON.stringify(items));
      }

      // Audit Log
      if (window.StorageManager && typeof window.StorageManager.logActivity === 'function') {
        window.StorageManager.logActivity(roomCode, status === 'approved' ? 'item_added_open_mode' : 'item_submitted_approval', {
          targetId: fullItem.id,
          targetName: fullItem.name,
          updatedValue: { price: fullItem.price, quantity: fullItem.quantity, expenseType }
        });
      }

      // Dispatch UI update
      this.dispatchCartUpdate(roomCode);

      return {
        success: true,
        item: fullItem,
        status,
        isApproved: status === 'approved',
        message: status === 'approved' 
          ? `Added "${fullItem.name}" directly to approved cart.`
          : `Submitted "${fullItem.name}" to host for approval.`
      };
    }

    /**
     * Add product from Catalog or Homepage Product Card
     */
    async addItemFromCatalog(productId, roomCode, options = {}) {
      const catalog = this.getCatalog();
      const catalogProduct = catalog.find(p => p.id === productId);

      if (!catalogProduct) {
        throw new Error(`Catalog product with ID "${productId}" not found.`);
      }

      return this.addItem({
        productId: catalogProduct.id,
        name: catalogProduct.name,
        brand: catalogProduct.brand,
        model: catalogProduct.model,
        category: catalogProduct.category,
        price: catalogProduct.price,
        image: catalogProduct.image,
        retailerUrl: catalogProduct.retailerUrl,
        roomCode,
        priority: options.priority || PRIORITIES.NORMAL,
        expenseType: options.expenseType || EXPENSE_TYPES.SHARED,
        notes: options.notes || ''
      }, options);
    }

    /**
     * Add product via external Retailer URL Import
     */
    async addItemFromUrl(url, roomCode, options = {}) {
      if (!url || typeof url !== 'string' || !url.startsWith('http')) {
        throw new Error('Please enter a valid HTTP/HTTPS retailer product URL.');
      }

      const retailerId = this.extractRetailerId(url);
      
      // Auto-match against 208-product catalog if available
      let matchedCatalog = null;
      const catalog = this.getCatalog();
      if (catalog.length > 0) {
        matchedCatalog = catalog.find(p => p.retailerUrl && p.retailerUrl.toLowerCase() === url.toLowerCase());
        if (!matchedCatalog && retailerId) {
          matchedCatalog = catalog.find(p => p.retailerUrl && p.retailerUrl.includes(retailerId));
        }
      }

      if (matchedCatalog) {
        return this.addItemFromCatalog(matchedCatalog.id, roomCode, options);
      }

      // Parse domain name for retailer attribution
      let domainName = 'External Retailer';
      try {
        const u = new URL(url);
        domainName = u.hostname.replace('www.', '');
      } catch (e) {}

      // Manual or parsed item
      const candidate = {
        name: options.name || `Imported Item (${domainName})`,
        brand: options.brand || domainName,
        model: options.model || (retailerId || 'Standard Model'),
        category: options.category || 'General',
        price: options.price !== undefined ? Number(options.price) : 499.00,
        quantity: options.quantity || 1,
        image: options.image || 'assets/logo/cartora-icon.svg',
        retailerUrl: url,
        retailerIdentifier: retailerId,
        roomCode,
        priority: options.priority || PRIORITIES.NORMAL,
        expenseType: options.expenseType || EXPENSE_TYPES.SHARED,
        notes: options.notes || `Imported from ${domainName}`
      };

      return this.addItem(candidate, options);
    }

    /**
     * Add product via Manual Form Entry
     */
    async addItemManual(manualData, roomCode, options = {}) {
      if (!manualData.name || !manualData.name.trim()) {
        throw new Error('Product name is required.');
      }
      if (manualData.price === undefined || isNaN(manualData.price) || Number(manualData.price) < 0) {
        throw new Error('Valid price is required.');
      }

      return this.addItem({
        ...manualData,
        roomCode
      }, options);
    }

    /**
     * Add product via Quick Shopping List Entry (single line text parsing)
     * e.g. "2x Amul Butter 500g ₹275 #essential"
     */
    async addItemQuickList(rawText, roomCode, options = {}) {
      if (!rawText || !rawText.trim()) {
        throw new Error('Please enter an item line.');
      }

      let text = rawText.trim();
      let qty = 1;
      let price = 100.00;
      let priority = PRIORITIES.NORMAL;
      let expenseType = EXPENSE_TYPES.SHARED;

      // Extract quantity: e.g. "2x " or "3 x "
      const qtyMatch = text.match(/^(\d+)\s*[xX]\s+/);
      if (qtyMatch) {
        qty = parseInt(qtyMatch[1], 10);
        text = text.replace(qtyMatch[0], '');
      }

      // Extract priority tags: #essential, #urgent, #optional
      if (text.includes('#essential') || text.includes('#urgent')) {
        priority = PRIORITIES.ESSENTIAL;
        text = text.replace(/#(essential|urgent)/gi, '').trim();
      } else if (text.includes('#optional') || text.includes('#low')) {
        priority = PRIORITIES.OPTIONAL;
        text = text.replace(/#(optional|low)/gi, '').trim();
      }

      // Extract expense type tag: #personal, #shared
      if (text.includes('#personal')) {
        expenseType = EXPENSE_TYPES.PERSONAL;
        text = text.replace(/#personal/gi, '').trim();
      } else if (text.includes('#shared')) {
        expenseType = EXPENSE_TYPES.SHARED;
        text = text.replace(/#shared/gi, '').trim();
      }

      // Extract price: ₹350 or 350 INR or @350
      const priceMatch = text.match(/(?:₹|@|inr\s*)\s*(\d+(?:\.\d{1,2})?)/i) || text.match(/\b(\d+(?:\.\d{1,2})?)\s*(?:rs|inr|₹)\b/i);
      if (priceMatch) {
        price = parseFloat(priceMatch[1]);
        text = text.replace(priceMatch[0], '').trim();
      }

      const itemName = text.replace(/[,;]+$/, '').trim() || 'Shopping List Item';

      // Attempt matching catalog
      let catalogMatch = null;
      const catalog = this.getCatalog();
      if (catalog.length > 0) {
        const norm = this.normalizeName(itemName);
        catalogMatch = catalog.find(p => this.normalizeName(p.name) === norm || norm.includes(this.normalizeName(p.name)));
      }

      return this.addItem({
        name: catalogMatch ? catalogMatch.name : itemName,
        productId: catalogMatch ? catalogMatch.id : null,
        brand: catalogMatch ? catalogMatch.brand : '',
        model: catalogMatch ? catalogMatch.model : '',
        category: catalogMatch ? catalogMatch.category : 'General',
        price: catalogMatch ? catalogMatch.price : price,
        image: catalogMatch ? catalogMatch.image : 'assets/logo/cartora-icon.svg',
        quantity: qty,
        priority,
        expenseType,
        roomCode
      }, options);
    }

    /**
     * Move from Saved Wishlist into Room Cart
     */
    async moveFromWishlist(wishlistItem, roomCode, options = {}) {
      if (!wishlistItem) throw new Error('Wishlist item required.');
      return this.addItem({
        productId: wishlistItem.productId || wishlistItem.id,
        name: wishlistItem.name,
        brand: wishlistItem.brand || '',
        category: wishlistItem.category || 'General',
        price: wishlistItem.price || 0,
        image: wishlistItem.image || 'assets/logo/cartora-icon.svg',
        retailerUrl: wishlistItem.retailerUrl || '',
        roomCode,
        priority: options.priority || PRIORITIES.NORMAL,
        expenseType: options.expenseType || EXPENSE_TYPES.SHARED
      }, options);
    }

    /**
     * Duplicate Resolution: Merge by Increasing Quantity of Existing Item
     */
    async resolveDuplicateMerge(existingItemId, additionalQty = 1) {
      const items = this.getRoomItems();
      const item = items.find(i => i.id === existingItemId);
      if (!item) throw new Error('Existing item not found.');

      const newQty = (Number(item.quantity) || 1) + (Number(additionalQty) || 1);
      return this.updateQuantity(existingItemId, newQty);
    }

    /**
     * Duplicate Resolution: Add as Separate Personal Item (bypasses duplicate lock)
     */
    async resolveDuplicateSeparate(candidateData, roomCode) {
      return this.addItem({
        ...candidateData,
        roomCode: roomCode || candidateData.roomCode,
        expenseType: EXPENSE_TYPES.PERSONAL,
        isShared: false
      }, { bypassDuplicateCheck: true });
    }

    /**
     * =========================================================================
     * 3. QUANTITY MANAGEMENT & UNDO
     * =========================================================================
     */
    updateQuantity(itemId, newQty) {
      let qty = parseInt(newQty, 10);
      if (isNaN(qty) || qty < 1) {
        throw new Error('Quantity must be at least 1.');
      }
      if (qty > 99) {
        throw new Error('Maximum quantity is 99 units.');
      }

      const items = this.getRoomItems();
      const item = items.find(i => i.id === itemId);
      if (!item) {
        throw new Error('Item not found.');
      }

      const room = this.getRoom(item.roomCode);
      if (room && (room.isLocked || room.lockCartEditing)) {
        throw new Error('Cart is locked by the host. Quantity adjustments are disabled.');
      }

      const previousQty = Number(item.quantity) || 1;
      if (previousQty === qty) return item;

      // Record undo checkpoint
      lastQuantityChange = {
        itemId,
        previousQty,
        newQty: qty,
        timestamp: Date.now()
      };

      // Strict budget check if item is approved
      if (item.status === 'approved' && window.StorageManager && typeof window.StorageManager.validateItemBudget === 'function') {
        const simulated = { ...item, quantity: qty };
        const validation = window.StorageManager.validateItemBudget(item.roomCode, simulated, 'approved', itemId);
        if (!validation.valid) {
          throw new Error(validation.message || 'Strict budget exceeded: cannot increase quantity.');
        }
      }

      // Apply update
      if (window.StorageManager && typeof window.StorageManager.updateItem === 'function') {
        window.StorageManager.updateItem(itemId, { quantity: qty, totalPrice: Number((Number(item.price) * qty).toFixed(2)) });
      } else {
        item.quantity = qty;
        item.totalPrice = Number((Number(item.price) * qty).toFixed(2));
        localStorage.setItem('cartora_cart_items', JSON.stringify(items));
      }

      this.dispatchCartUpdate(item.roomCode);
      return item;
    }

    incrementQuantity(itemId) {
      const items = this.getRoomItems();
      const item = items.find(i => i.id === itemId);
      if (!item) throw new Error('Item not found.');
      return this.updateQuantity(itemId, (Number(item.quantity) || 1) + 1);
    }

    decrementQuantity(itemId) {
      const items = this.getRoomItems();
      const item = items.find(i => i.id === itemId);
      if (!item) throw new Error('Item not found.');
      const current = Number(item.quantity) || 1;
      if (current <= 1) {
        return this.removeItem(itemId, 'Removed by decreasing quantity to 0');
      }
      return this.updateQuantity(itemId, current - 1);
    }

    undoQuantityChange() {
      if (!lastQuantityChange) {
        throw new Error('No recent quantity modification to undo.');
      }
      const { itemId, previousQty } = lastQuantityChange;
      lastQuantityChange = null;
      return this.updateQuantity(itemId, previousQty);
    }

    canUndoQuantityChange() {
      return lastQuantityChange !== null && (Date.now() - lastQuantityChange.timestamp) < 60000;
    }

    /**
     * =========================================================================
     * 4. ITEM REMOVAL & RESTORATION (UNDO STACK)
     * =========================================================================
     */
    removeItem(itemId, reason = null) {
      const items = this.getRoomItems(null, { includeDeleted: true });
      const item = items.find(i => i.id === itemId);
      if (!item) throw new Error('Item not found.');

      const room = this.getRoom(item.roomCode);
      if (room && (room.isLocked || room.lockCartEditing)) {
        throw new Error('Cart editing is locked. Cannot remove items.');
      }

      // Push copy to undo stack
      recentlyRemovedStack.push({
        item: { ...item },
        removedAt: Date.now()
      });

      // Mark as soft-deleted in storage
      if (window.StorageManager && typeof window.StorageManager.updateItem === 'function') {
        window.StorageManager.updateItem(itemId, { 
          isDeleted: true, 
          deletedAt: new Date().toISOString(),
          status: 'removed',
          rejectionReason: reason 
        });
      } else {
        item.isDeleted = true;
        item.status = 'removed';
        localStorage.setItem('cartora_cart_items', JSON.stringify(items));
      }

      // Recalculate room spent
      if (window.StorageManager && typeof window.StorageManager.recalculateRoomSpent === 'function') {
        window.StorageManager.recalculateRoomSpent(item.roomCode);
      }

      // Audit Log
      if (window.StorageManager && typeof window.StorageManager.logActivity === 'function') {
        window.StorageManager.logActivity(item.roomCode, 'item_removed', {
          targetId: item.id,
          targetName: item.name,
          reason
        });
      }

      this.dispatchCartUpdate(item.roomCode);
      return { success: true, removedItem: item };
    }

    restoreLastRemoved() {
      if (!recentlyRemovedStack.length) {
        throw new Error('No recently removed item to restore.');
      }

      const { item } = recentlyRemovedStack.pop();
      const room = this.getRoom(item.roomCode);

      // Revalidate budget if item was approved
      if (item.status === 'approved' && window.StorageManager && typeof window.StorageManager.validateItemBudget === 'function') {
        const validation = window.StorageManager.validateItemBudget(item.roomCode, item, 'approved');
        if (!validation.valid) {
          // Put back on stack if restoration blocked
          recentlyRemovedStack.push({ item, removedAt: Date.now() });
          throw new Error(`Cannot restore item: ${validation.message}`);
        }
      }

      // Restore
      if (window.StorageManager && typeof window.StorageManager.updateItem === 'function') {
        window.StorageManager.updateItem(item.id, {
          isDeleted: false,
          deletedAt: null,
          status: item.previousStatus || 'approved'
        });
      } else {
        const items = this.getRoomItems(null, { includeDeleted: true });
        const existing = items.find(i => i.id === item.id);
        if (existing) {
          existing.isDeleted = false;
          existing.status = 'approved';
          localStorage.setItem('cartora_cart_items', JSON.stringify(items));
        }
      }

      // Recalculate room spent
      if (window.StorageManager && typeof window.StorageManager.recalculateRoomSpent === 'function') {
        window.StorageManager.recalculateRoomSpent(item.roomCode);
      }

      // Log activity
      if (window.StorageManager && typeof window.StorageManager.logActivity === 'function') {
        window.StorageManager.logActivity(item.roomCode, 'item_restored', {
          targetId: item.id,
          targetName: item.name
        });
      }

      this.dispatchCartUpdate(item.roomCode);
      return { success: true, restoredItem: item };
    }

    canRestore() {
      return recentlyRemovedStack.length > 0;
    }

    /**
     * =========================================================================
     * 5. PRIORITIES & EXPENSE TYPES
     * =========================================================================
     */
    setPriority(itemId, priority) {
      const normalized = this.normalizePriority(priority);
      const items = this.getRoomItems();
      const item = items.find(i => i.id === itemId);
      if (!item) throw new Error('Item not found.');

      if (window.StorageManager && typeof window.StorageManager.updateItem === 'function') {
        window.StorageManager.updateItem(itemId, { priority: normalized });
      } else {
        item.priority = normalized;
        localStorage.setItem('cartora_cart_items', JSON.stringify(items));
      }

      this.dispatchCartUpdate(item.roomCode);
      return item;
    }

    setExpenseType(itemId, expenseType, personalFor = '') {
      const isPersonal = expenseType === EXPENSE_TYPES.PERSONAL;
      const items = this.getRoomItems();
      const item = items.find(i => i.id === itemId);
      if (!item) throw new Error('Item not found.');

      const updates = {
        expenseType: isPersonal ? EXPENSE_TYPES.PERSONAL : EXPENSE_TYPES.SHARED,
        isShared: !isPersonal,
        personalFor: isPersonal ? (personalFor || item.addedBy) : ''
      };

      if (window.StorageManager && typeof window.StorageManager.updateItem === 'function') {
        window.StorageManager.updateItem(itemId, updates);
      } else {
        Object.assign(item, updates);
        localStorage.setItem('cartora_cart_items', JSON.stringify(items));
      }

      this.dispatchCartUpdate(item.roomCode);
      return item;
    }

    /**
     * =========================================================================
     * 6. BULK CART ACTIONS
     * =========================================================================
     */
    bulkRemove(itemIds, reason = 'Bulk removal by user') {
      if (!Array.isArray(itemIds) || !itemIds.length) return { count: 0 };
      let removedCount = 0;
      for (const id of itemIds) {
        try {
          this.removeItem(id, reason);
          removedCount++;
        } catch (e) {}
      }
      return { count: removedCount };
    }

    bulkSetPriority(itemIds, priority) {
      if (!Array.isArray(itemIds) || !itemIds.length) return { count: 0 };
      let count = 0;
      for (const id of itemIds) {
        try {
          this.setPriority(id, priority);
          count++;
        } catch (e) {}
      }
      return { count };
    }

    bulkSetExpenseType(itemIds, expenseType) {
      if (!Array.isArray(itemIds) || !itemIds.length) return { count: 0 };
      let count = 0;
      for (const id of itemIds) {
        try {
          this.setExpenseType(id, expenseType);
          count++;
        } catch (e) {}
      }
      return { count };
    }

    bulkApprove(itemIds) {
      if (window.StorageManager && typeof window.StorageManager.bulkApproveItems === 'function') {
        return window.StorageManager.bulkApproveItems(itemIds);
      }
      return { approvedCount: 0 };
    }

    bulkReject(itemIds, reason = 'Bulk rejection by host') {
      if (window.StorageManager && typeof window.StorageManager.bulkRejectItems === 'function') {
        return window.StorageManager.bulkRejectItems(itemIds, reason);
      }
      return { rejectedCount: 0 };
    }

    clearEligibleItems(roomCode, statusFilter = 'approved') {
      const items = this.getRoomItems(roomCode).filter(i => i.status === statusFilter);
      return this.bulkRemove(items.map(i => i.id), `Cleared all ${statusFilter} items`);
    }

    /**
     * =========================================================================
     * 7. FINANCIAL CALCULATIONS & FREE DELIVERY GAUGE (PAISE PRECISION)
     * =========================================================================
     */
    calculateCosts(roomCode) {
      const code = this.resolveRoomCode(roomCode);
      const room = this.getRoom(code);
      const items = this.getRoomItems(code, { includeDeleted: false });

      const approvedItems = items.filter(i => i.status === 'approved');
      const pendingItems = items.filter(i => i.status === 'pending');

      // Integer paise calculations to eliminate floating point drift
      let approvedSubtotalPaise = 0;
      let sharedSubtotalPaise = 0;
      let personalSubtotalPaise = 0;
      const memberSharesPaise = {};

      for (const item of approvedItems) {
        const itemQty = Number(item.quantity) || 1;
        const itemPricePaise = Math.round(Number(item.price) * 100);
        const lineTotalPaise = itemPricePaise * itemQty;

        approvedSubtotalPaise += lineTotalPaise;

        if (item.expenseType === EXPENSE_TYPES.PERSONAL || item.isShared === false) {
          personalSubtotalPaise += lineTotalPaise;
        } else {
          sharedSubtotalPaise += lineTotalPaise;
        }

        const memberKey = (!item.isShared && item.personalFor) ? item.personalFor : (item.addedBy || 'Alex Rivera (You)');
        memberSharesPaise[memberKey] = (memberSharesPaise[memberKey] || 0) + lineTotalPaise;
      }

      let pendingTotalPaise = 0;
      for (const item of pendingItems) {
        const itemQty = Number(item.quantity) || 1;
        const itemPricePaise = Math.round(Number(item.price) * 100);
        pendingTotalPaise += (itemPricePaise * itemQty);
      }

      const approvedSubtotal = approvedSubtotalPaise / 100;
      const pendingTotal = pendingTotalPaise / 100;
      const sharedTotal = sharedSubtotalPaise / 100;
      const personalTotal = personalSubtotalPaise / 100;

      // Free Delivery logic
      const freeDeliveryThreshold = room ? Number(room.freeDeliveryThreshold || 400.00) : 400.00;
      const isFreeDeliveryUnlocked = approvedSubtotal >= freeDeliveryThreshold && freeDeliveryThreshold > 0;
      const remainingForFreeDelivery = isFreeDeliveryUnlocked ? 0 : Math.max(0, freeDeliveryThreshold - approvedSubtotal);
      const deliveryFee = isFreeDeliveryUnlocked ? 0 : (room ? Number(room.estimatedDeliveryFee || 49.00) : 49.00);

      const manualDiscount = room ? Number(room.manualDiscount || 0.00) : 0.00;
      const estimatedFinalTotal = Math.max(0, approvedSubtotal + deliveryFee - manualDiscount);

      // Budget metrics
      const roomBudget = room ? Number(room.budget || 500.00) : 500.00;
      const budgetEnabled = room ? room.budgetEnabled !== false : true;
      const remainingBudget = roomBudget - approvedSubtotal;
      const budgetUtilizationPct = roomBudget > 0 ? Math.min(100, Math.round((approvedSubtotal / roomBudget) * 100)) : 0;

      // Convert member shares to INR float
      const memberShares = {};
      for (const k of Object.keys(memberSharesPaise)) {
        memberShares[k] = memberSharesPaise[k] / 100;
      }

      return {
        roomCode: code,
        approvedCount: approvedItems.length,
        pendingCount: pendingItems.length,
        totalItemsCount: items.length,
        approvedSubtotal,
        pendingTotal,
        sharedTotal,
        personalTotal,
        freeDeliveryThreshold,
        isFreeDeliveryUnlocked,
        remainingForFreeDelivery,
        freeDeliveryPercent: freeDeliveryThreshold > 0 ? Math.min(100, Math.round((approvedSubtotal / freeDeliveryThreshold) * 100)) : 100,
        deliveryFee,
        manualDiscount,
        estimatedFinalTotal,
        roomBudget,
        budgetEnabled,
        remainingBudget,
        budgetUtilizationPct,
        budgetMode: room ? room.budgetMode : 'strict',
        memberShares
      };
    }

    /**
     * =========================================================================
     * 8. RULE-BASED SMART SUGGESTIONS
     * =========================================================================
     */
    getSuggestions(roomCode) {
      const code = this.resolveRoomCode(roomCode);
      const costs = this.calculateCosts(code);
      const items = this.getRoomItems(code, { includeDeleted: false });
      const suggestions = [];

      // 1. Free Delivery Progress Suggestion
      if (!costs.isFreeDeliveryUnlocked && costs.remainingForFreeDelivery > 0) {
        suggestions.push({
          type: 'free_delivery',
          level: 'info',
          title: 'Free Delivery Progress',
          message: `Add ₹${costs.remainingForFreeDelivery.toFixed(2)} more in approved products to unlock Free Delivery (Save ₹${costs.deliveryFee.toFixed(2)}).`,
          actionText: 'Browse Essentials'
        });
      }

      // 2. Budget Overrun Warning & Optional Items Removal Tip
      if (costs.remainingBudget < 0) {
        const optionalItems = items.filter(i => i.status === 'approved' && i.priority === PRIORITIES.OPTIONAL);
        if (optionalItems.length) {
          const optionalSum = optionalItems.reduce((acc, i) => acc + (Number(i.price) * Number(i.quantity)), 0);
          suggestions.push({
            type: 'budget_recovery',
            level: 'warning',
            title: 'Budget Optimization Available',
            message: `Room is ₹${Math.abs(costs.remainingBudget).toFixed(2)} over budget. You have ${optionalItems.length} "Optional" items totaling ₹${optionalSum.toFixed(2)} that can be deferred.`,
            actionText: 'Review Optional Items',
            actionFilter: 'optional'
          });
        } else {
          suggestions.push({
            type: 'over_budget',
            level: 'danger',
            title: 'Budget Ceiling Exceeded',
            message: `Approved items exceed the room budget by ₹${Math.abs(costs.remainingBudget).toFixed(2)}. Adjust item quantities or request an admin budget increase.`,
            actionText: 'Adjust Quantities'
          });
        }
      }

      // 3. Lower-priced Catalog Alternatives
      const catalog = this.getCatalog();
      if (catalog.length > 0) {
        for (const item of items) {
          if (item.status === 'approved' && item.price > 500) {
            const cheaper = catalog.find(p => 
              p.category === item.category && 
              p.price < item.price * 0.7 && 
              p.price > 0 &&
              p.id !== item.productId
            );
            if (cheaper) {
              const diff = item.price - cheaper.price;
              suggestions.push({
                type: 'lower_price_alternative',
                level: 'success',
                title: 'Savings Opportunity',
                message: `Replace "${item.name}" (₹${item.price}) with verified "${cheaper.name}" (₹${cheaper.price}) to save ₹${diff.toFixed(2)}.`,
                alternativeProduct: cheaper,
                currentItemId: item.id
              });
              break; // limit to 1 alternative tip at a time
            }
          }
        }
      }

      // 4. Missing Essential Categories
      const categoriesPresent = new Set(items.map(i => (i.category || '').toLowerCase()));
      const essentialCategories = ['groceries', 'daily essentials', 'personal care'];
      const missing = essentialCategories.filter(c => !categoriesPresent.has(c));
      if (missing.length && items.length > 0) {
        const readableMissing = missing.map(m => m.charAt(0).toUpperCase() + m.slice(1)).join(', ');
        suggestions.push({
          type: 'missing_category',
          level: 'neutral',
          title: 'Pantry Checklist Reminder',
          message: `Your shared cart has no items under: ${readableMissing}. Would you like to check household essentials?`,
          actionText: 'Browse Catalog'
        });
      }

      return suggestions;
    }

    /**
     * =========================================================================
     * 9. CART LIFECYCLE: FINALIZING SESSION & SNAPSHOTS
     * =========================================================================
     */
    finalizeSession(roomCode, title = 'Finalized Shared Order') {
      const code = this.resolveRoomCode(roomCode);
      const room = this.getRoom(code);
      if (!room) throw new Error('Room not found.');

      const currentUser = this.getCurrentUser();
      const costs = this.calculateCosts(code);
      const approvedItems = this.getRoomItems(code).filter(i => i.status === 'approved');

      if (!approvedItems.length) {
        throw new Error('Cannot finalize an empty shopping cart. Add and approve items first.');
      }

      const snapshot = {
        id: `snap-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        roomCode: code,
        title,
        finalizedBy: currentUser.name,
        finalizedById: currentUser.id,
        subtotal: costs.approvedSubtotal,
        deliveryFee: costs.deliveryFee,
        discount: costs.manualDiscount,
        grandTotal: costs.estimatedFinalTotal,
        itemsCount: approvedItems.length,
        approvedItems: approvedItems.map(i => ({ ...i })),
        memberShares: costs.memberShares,
        status: 'completed',
        createdAt: new Date().toISOString()
      };

      // Persist snapshot in localStorage
      try {
        const snaps = JSON.parse(localStorage.getItem('cartora_cart_snapshots') || '[]');
        snaps.unshift(snapshot);
        localStorage.setItem('cartora_cart_snapshots', JSON.stringify(snaps));
      } catch (e) {}

      // Update room state: set cartLifecycleStatus = 'completed' and lock cart
      if (window.StorageManager && typeof window.StorageManager.updateRoom === 'function') {
        window.StorageManager.updateRoom(code, {
          cartLifecycleStatus: 'completed',
          isLocked: true,
          lockCartEditing: true
        });
      }

      // Audit Log
      if (window.StorageManager && typeof window.StorageManager.logActivity === 'function') {
        window.StorageManager.logActivity(code, 'cart_session_finalized', {
          targetId: snapshot.id,
          targetName: title,
          updatedValue: { grandTotal: snapshot.grandTotal, itemsCount: snapshot.itemsCount }
        });
      }

      this.dispatchCartUpdate(code);
      return snapshot;
    }

    getCartSnapshots(roomCode) {
      const code = this.resolveRoomCode(roomCode);
      try {
        const snaps = JSON.parse(localStorage.getItem('cartora_cart_snapshots') || '[]');
        return snaps.filter(s => s.roomCode.toUpperCase() === code.toUpperCase());
      } catch (e) {
        return [];
      }
    }

    setCartLock(roomCode, isLocked) {
      const code = this.resolveRoomCode(roomCode);
      if (window.StorageManager && typeof window.StorageManager.setRoomLock === 'function') {
        return window.StorageManager.setRoomLock(code, 'cart', isLocked);
      }
      return null;
    }

    /**
     * =========================================================================
     * 10. INTERNAL HELPERS
     * =========================================================================
     */
    getRoom(roomCode) {
      const code = this.resolveRoomCode(roomCode);
      if (window.StorageManager && typeof window.StorageManager.getRoomByCode === 'function') {
        return window.StorageManager.getRoomByCode(code);
      }
      try {
        const rooms = JSON.parse(localStorage.getItem('cartora_rooms_data') || '[]');
        return rooms.find(r => (r.code || '').toUpperCase() === code.toUpperCase()) || null;
      } catch (e) {
        return null;
      }
    }

    getRoomItems(roomCode, options = {}) {
      const code = roomCode ? this.resolveRoomCode(roomCode) : null;
      let items = [];
      if (window.StorageManager && typeof window.StorageManager.getItems === 'function') {
        items = window.StorageManager.getItems(code);
      } else {
        try {
          items = JSON.parse(localStorage.getItem('cartora_cart_items') || '[]');
          if (code) {
            items = items.filter(i => (i.roomCode || '').toUpperCase() === code.toUpperCase());
          }
        } catch (e) {
          items = [];
        }
      }

      if (!options.includeDeleted) {
        items = items.filter(i => !i.isDeleted && i.status !== 'removed');
      }

      return items;
    }

    dispatchCartUpdate(roomCode) {
      if (typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('cartora:cart-updated', { detail: { roomCode } }));
        window.dispatchEvent(new CustomEvent('cartora:items-updated', { detail: { roomCode } }));
      }
      if (window.CartoraRealtimeService && typeof window.CartoraRealtimeService.broadcastCartChange === 'function') {
        window.CartoraRealtimeService.broadcastCartChange('cart_updated', { roomCode });
      }
    }
  }

  // Export Singleton
  window.CartoraCartService = new CartoraCartService();

})(typeof window !== 'undefined' ? window : global);
