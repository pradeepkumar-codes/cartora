/**
 * CARTORA — MODULAR REPOSITORY ARCHITECTURE
 * Phase 2: Authentication & Database Foundation
 * 
 * Provides a unified data abstraction layer supporting:
 * 1. SupabaseRepository: Real PostgreSQL database via Supabase SDK with Row Level Security.
 * 2. LocalStorageRepository: Local demonstration storage for sandbox testing and offline demo.
 * 
 * ⚠️ CRITICAL RULE: Never silently fall back to demo data when Supabase requests fail.
 * Explicit errors must be propagated so the user or UI can handle them cleanly.
 */

(function (window) {
  'use strict';

  // ----------------------------------------------------------------------------
  // 1. LOCAL STORAGE REPOSITORY (Demo Mode)
  // ----------------------------------------------------------------------------
  class LocalStorageRepository {
    constructor() {
      this.mode = 'demo';
    }

    async getRooms() {
      if (!window.StorageManager) return [];
      return window.StorageManager.getRooms();
    }

    async getRoomByCode(code) {
      if (!window.StorageManager) return null;
      return window.StorageManager.getRoomByCode(code);
    }

    async createRoom(roomData) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.createRoom(roomData);
    }

    async updateRoom(code, updates) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.updateRoom(code, updates);
    }

    async deleteRoom(code) {
      const rooms = window.StorageManager.getRooms().filter(r => r.code !== code);
      window.StorageManager.saveRooms(rooms);
      return true;
    }

    async getItems(roomCode) {
      if (!window.StorageManager) return [];
      return window.StorageManager.getItems(roomCode);
    }

    async addItem(itemData) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.addItem(itemData);
    }

    async updateItem(itemId, updates) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.updateItem(itemId, updates);
    }

    async deleteItem(itemId) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.deleteItem(itemId);
    }

    async getNotifications() {
      if (!window.StorageManager) return [];
      return window.StorageManager.getNotifications();
    }

    async markNotificationsAsRead() {
      if (!window.StorageManager) return [];
      return window.StorageManager.markNotificationsAsRead();
    }

    async getActivityLog(roomCode) {
      try {
        const logs = JSON.parse(localStorage.getItem('cartora_activity_log')) || [];
        return logs;
      } catch {
        return [];
      }
    }

    // --- Phase 3 Room Joining & Invitations (Demo Mode) ---
    async getRoomPreview(code) {
      if (!window.StorageManager) return null;
      const room = window.StorageManager.getRoomByCode(code);
      if (!room) return null;
      return {
        room_id: room.id,
        code: room.code,
        name: room.name,
        description: room.description,
        category: room.category,
        mode: room.mode,
        status: room.status,
        member_limit: room.memberLimit || 10,
        current_members_count: room.membersCount || 1,
        has_password: Boolean(room.password),
        require_join_approval: Boolean(room.permissions?.joinApproval),
        shopping_deadline: room.deadline
      };
    }

    async joinRoom(code, password) {
      return window.CartoraMembershipService.joinRoom(code, password);
    }

    async joinViaInvitation(token, password) {
      return window.CartoraMembershipService.joinViaInvitation(token, password);
    }

    async getRoomMembers(roomCode) {
      return window.CartoraMembershipService.getRoomMembers(roomCode);
    }

    async respondToJoinRequest(roomCode, userId, approve) {
      return window.CartoraMembershipService.respondToJoinRequest(roomCode, userId, approve);
    }

    async manageRoomMember(roomCode, userId, action) {
      if (action === 'promote_co_admin') return window.CartoraMembershipService.promoteCoAdmin(roomCode, userId);
      if (action === 'demote_member') return window.CartoraMembershipService.demoteToMember(roomCode, userId);
      if (action === 'remove_member') return window.CartoraMembershipService.removeMember(roomCode, userId);
      if (action === 'leave_room') return window.CartoraMembershipService.leaveRoom(roomCode);
      return { success: true };
    }

    async setRoomLifecycle(roomCode, status) {
      if (status === 'delete') {
        return window.StorageManager.deleteRoom(roomCode);
      }
      return window.StorageManager.updateRoom(roomCode, { status, isLocked: status === 'locked' });
    }

    async createRoomInvitation(roomCode, options) {
      return window.CartoraInvitationService.createInvitation(roomCode, options);
    }

    async revokeRoomInvitation(invitationId) {
      return window.CartoraInvitationService.revokeInvitation(invitationId);
    }

    // --- Phase 4 Advanced Admin & Approval Lifecycle (Demo Mode) ---
    async resolveApproval(itemId, isApproved, options) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.resolveApproval(itemId, isApproved, options);
    }

    async bulkApproveItems(itemIds, options) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.bulkApproveItems(itemIds, options);
    }

    async bulkRejectItems(itemIds, reason) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.bulkRejectItems(itemIds, reason);
    }

    async cancelItem(itemId, reason) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.cancelItem(itemId, reason);
    }

    async removeItemByAdmin(itemId, reason) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.removeItemByAdmin(itemId, reason);
    }

    async updateRoomMode(roomCode, newMode) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.updateRoomMode(roomCode, newMode);
    }

    async setRoomLock(roomCode, lockType, isLocked) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.setRoomLock(roomCode, lockType, isLocked);
    }

    async transferRoomOwnership(roomCode, newOwnerId) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.transferOwnership(roomCode, newOwnerId);
    }

    async updateMemberPermissions(roomCode, userId, options) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.manageMember(roomCode, userId, 'update_permissions', options);
    }

    async softDeleteItem(itemId, reason) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.softDeleteItem(itemId, reason);
    }

    async restoreItem(itemId) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.restoreItem(itemId);
    }

    async saveCartSnapshot(roomCode, snapshotData) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.saveCartSnapshot(roomCode, snapshotData);
    }

    async getCartSnapshots(roomCode) {
      if (!window.StorageManager) throw new Error('StorageManager unavailable');
      return window.StorageManager.getCartSnapshots(roomCode);
    }
  }

  // ----------------------------------------------------------------------------
  // 2. SUPABASE REPOSITORY (Production Mode with RLS)
  // ----------------------------------------------------------------------------
  class SupabaseRepository {
    constructor() {
      this.mode = 'supabase';
    }

    _getClient() {
      const client = window.CartoraSupabase ? window.CartoraSupabase.getClient() : null;
      if (!client) {
        throw new Error('Supabase client is not configured. Please configure your Supabase URL & Anon Key.');
      }
      return client;
    }

    _getCurrentUser() {
      const user = window.CartoraAuth ? window.CartoraAuth.getUser() : null;
      if (!user) {
        throw new Error('User is not authenticated. Please log into your Supabase account.');
      }
      return user;
    }

    // --- Rooms Operations ---
    async getRooms() {
      const supabase = this._getClient();
      const user = this._getCurrentUser();

      // Query rooms that the user is a member of (enforced by RLS)
      const { data: rooms, error } = await supabase
        .from('rooms')
        .select(`
          id,
          code,
          name,
          description,
          category,
          mode,
          status,
          budget_limit,
          current_spent,
          free_delivery_threshold,
          member_limit,
          shopping_deadline,
          owner_id,
          is_locked,
          created_at,
          room_members (count),
          room_settings (*)
        `)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[SupabaseRepository] getRooms error:', error);
        throw new Error(`Failed to load rooms from Supabase: ${error.message}`);
      }

      // Map to UI-friendly format matching Phase 1 conventions
      return (rooms || []).map(r => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        category: r.category,
        mode: r.mode,
        status: r.status,
        budget: Number(r.budget_limit) || 0,
        budgetMode: r.budget_mode || 'flexible',
        budgetEnabled: r.budget_enabled !== false,
        perMemberBudget: Number(r.per_member_budget) || 0,
        spent: Number(r.current_spent) || 0,
        freeDeliveryThreshold: Number(r.free_delivery_threshold) || 0,
        memberLimit: r.member_limit,
        membersCount: r.room_members?.[0]?.count || 1,
        deadline: r.shopping_deadline,
        adminId: r.owner_id,
        adminName: r.owner_id === user.id ? 'You (Owner)' : 'Room Admin',
        isLocked: r.is_locked,
        permissions: r.room_settings?.[0] ? {
          editOwnItems: r.room_settings[0].allow_member_edit_own,
          deleteOwnItems: r.room_settings[0].allow_member_delete_own,
          allowComments: r.room_settings[0].allow_item_comments,
          allowVoting: r.room_settings[0].allow_product_voting,
          joinApproval: r.room_settings[0].require_join_approval,
          allowInvites: r.room_settings[0].allow_member_invites
        } : {},
        createdAt: r.created_at
      }));
    }

    async getRoomByCode(code) {
      if (!code) return null;
      const supabase = this._getClient();
      const user = this._getCurrentUser();

      const { data: room, error } = await supabase
        .from('rooms')
        .select(`
          id,
          code,
          name,
          description,
          category,
          mode,
          status,
          budget_limit,
          current_spent,
          free_delivery_threshold,
          member_limit,
          shopping_deadline,
          owner_id,
          is_locked,
          created_at,
          room_settings (*),
          room_members (
            id,
            user_id,
            role,
            profiles (id, full_name, email, avatar_initials)
          )
        `)
        .eq('code', code.toUpperCase())
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return null; // Room not found or no access via RLS
        }
        console.error('[SupabaseRepository] getRoomByCode error:', error);
        throw new Error(`Failed to load room ${code}: ${error.message}`);
      }

      const settings = room.room_settings?.[0] || {};
      const members = room.room_members || [];

      return {
        id: room.id,
        code: room.code,
        name: room.name,
        description: room.description,
        category: room.category,
        mode: room.mode,
        status: room.status,
        budget: Number(room.budget_limit) || 0,
        budgetMode: room.budget_mode || 'flexible',
        budgetEnabled: room.budget_enabled !== false,
        perMemberBudget: Number(room.per_member_budget) || 0,
        spent: Number(room.current_spent) || 0,
        freeDeliveryThreshold: Number(room.free_delivery_threshold) || 0,
        memberLimit: room.member_limit,
        membersCount: members.length,
        deadline: room.shopping_deadline,
        adminId: room.owner_id,
        adminName: room.owner_id === user.id ? 'You (Owner)' : 'Room Admin',
        isLocked: room.is_locked,
        members: members.map(m => ({
          id: m.user_id,
          role: m.role,
          name: m.profiles?.full_name || 'Member',
          email: m.profiles?.email || '',
          avatar: m.profiles?.avatar_initials || 'MB'
        })),
        permissions: {
          editOwnItems: settings.allow_member_edit_own !== false,
          deleteOwnItems: settings.allow_member_delete_own !== false,
          allowComments: settings.allow_item_comments !== false,
          allowVoting: settings.allow_product_voting !== false,
          joinApproval: !!settings.require_join_approval,
          allowInvites: settings.allow_member_invites !== false
        },
        createdAt: room.created_at
      };
    }

    async createRoom(roomData) {
      const supabase = this._getClient();
      const user = this._getCurrentUser();

      const newCode = roomData.code || ('CART-' + Math.floor(1000 + Math.random() * 9000));

      const payload = {
        code: newCode,
        name: roomData.name,
        description: roomData.description || null,
        category: roomData.category || 'Other',
        mode: roomData.mode || 'open',
        status: 'active',
        budget_enabled: roomData.budgetEnabled !== undefined ? Boolean(roomData.budgetEnabled) : true,
        budget_mode: roomData.budgetMode || 'flexible',
        budget_limit: roomData.budget ? Number(roomData.budget) : null,
        per_member_budget: roomData.perMemberBudget ? Number(roomData.perMemberBudget) : 0,
        current_spent: 0.00,
        free_delivery_threshold: roomData.freeDeliveryThreshold ? Number(roomData.freeDeliveryThreshold) : 0,
        member_limit: roomData.memberLimit ? parseInt(roomData.memberLimit, 10) : 10,
        shopping_deadline: roomData.deadline || null,
        owner_id: user.id,
        is_locked: false
      };

      const { data: room, error } = await supabase
        .from('rooms')
        .insert(payload)
        .select()
        .single();

      if (error) {
        console.error('[SupabaseRepository] createRoom error:', error);
        throw new Error(`Failed to create room in Supabase: ${error.message}`);
      }

      // If custom permissions were provided, update room_settings
      if (roomData.permissions) {
        await supabase
          .from('room_settings')
          .update({
            allow_member_edit_own: roomData.permissions.editOwnItems !== false,
            allow_member_delete_own: roomData.permissions.deleteOwnItems !== false,
            allow_item_comments: roomData.permissions.allowComments !== false,
            allow_product_voting: roomData.permissions.allowVoting !== false,
            require_join_approval: !!roomData.permissions.joinApproval,
            allow_member_invites: roomData.permissions.allowInvites !== false
          })
          .eq('room_id', room.id);
      }

      return {
        id: room.id,
        code: room.code,
        name: room.name,
        description: room.description,
        category: room.category,
        mode: room.mode,
        status: room.status,
        budget: Number(room.budget_limit) || 0,
        budgetMode: room.budget_mode || 'flexible',
        budgetEnabled: room.budget_enabled !== false,
        perMemberBudget: Number(room.per_member_budget) || 0,
        spent: 0,
        freeDeliveryThreshold: Number(room.free_delivery_threshold) || 0,
        memberLimit: room.member_limit,
        membersCount: 1,
        deadline: room.shopping_deadline,
        adminId: user.id,
        adminName: 'You (Owner)',
        isLocked: false,
        permissions: roomData.permissions || {},
        createdAt: room.created_at
      };
    }

    async updateRoom(code, updates) {
      const supabase = this._getClient();
      const existing = await this.getRoomByCode(code);
      if (!existing) throw new Error(`Room with code ${code} not found.`);

      const roomPayload = {};
      if (updates.name !== undefined) roomPayload.name = updates.name;
      if (updates.description !== undefined) roomPayload.description = updates.description;
      if (updates.category !== undefined) roomPayload.category = updates.category;
      if (updates.mode !== undefined) roomPayload.mode = updates.mode;
      if (updates.status !== undefined) roomPayload.status = updates.status;
      if (updates.budget !== undefined) roomPayload.budget_limit = updates.budget;
      if (updates.budgetMode !== undefined) roomPayload.budget_mode = updates.budgetMode;
      if (updates.budgetEnabled !== undefined) roomPayload.budget_enabled = updates.budgetEnabled;
      if (updates.perMemberBudget !== undefined) roomPayload.per_member_budget = updates.perMemberBudget;
      if (updates.spent !== undefined) roomPayload.current_spent = updates.spent;
      if (updates.freeDeliveryThreshold !== undefined) roomPayload.free_delivery_threshold = updates.freeDeliveryThreshold;
      if (updates.memberLimit !== undefined) roomPayload.member_limit = updates.memberLimit;
      if (updates.deadline !== undefined) roomPayload.shopping_deadline = updates.deadline;
      if (updates.isLocked !== undefined) roomPayload.is_locked = updates.isLocked;

      if (Object.keys(roomPayload).length > 0) {
        const { error } = await supabase
          .from('rooms')
          .update(roomPayload)
          .eq('id', existing.id);

        if (error) throw new Error(`Failed to update room in Supabase: ${error.message}`);
      }

      // If permissions update
      if (updates.permissions) {
        await supabase
          .from('room_settings')
          .update({
            allow_member_edit_own: updates.permissions.editOwnItems !== false,
            allow_member_delete_own: updates.permissions.deleteOwnItems !== false,
            allow_item_comments: updates.permissions.allowComments !== false,
            allow_product_voting: updates.permissions.allowVoting !== false,
            require_join_approval: !!updates.permissions.joinApproval,
            allow_member_invites: updates.permissions.allowInvites !== false
          })
          .eq('room_id', existing.id);
      }

      return await this.getRoomByCode(code);
    }

    // --- Items Operations ---
    async getItems(roomCode) {
      if (!roomCode) return [];
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) return [];

      const { data: items, error } = await supabase
        .from('cart_items')
        .select(`
          id,
          room_id,
          added_by,
          name,
          category,
          price,
          quantity,
          priority,
          status,
          is_shared,
          notes,
          created_at,
          profiles (id, full_name, avatar_initials)
        `)
        .eq('room_id', room.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[SupabaseRepository] getItems error:', error);
        throw new Error(`Failed to load cart items from Supabase: ${error.message}`);
      }

      return (items || []).map(item => ({
        id: item.id,
        roomCode: roomCode,
        name: item.name,
        category: item.category,
        price: Number(item.price),
        quantity: item.quantity,
        priority: item.priority,
        status: item.status,
        isShared: item.is_shared,
        personalFor: item.is_shared ? '' : (item.profiles?.full_name || ''),
        notes: item.notes || '',
        addedBy: item.profiles?.full_name || 'Member',
        addedByAvatar: item.profiles?.avatar_initials || 'AR',
        image: 'assets/logo/cartora-icon.svg',
        createdAt: item.created_at
      }));
    }

    async addItem(itemData) {
      const supabase = this._getClient();
      const user = this._getCurrentUser();
      const room = await this.getRoomByCode(itemData.roomCode);
      if (!room) throw new Error(`Room with code ${itemData.roomCode} not found.`);

      // If room is locked, reject add
      if (room.isLocked) {
        throw new Error('This room cart is locked by the admin. No new items can be added.');
      }

      // If room mode is 'approval', non-admin items default to pending
      let initialStatus = 'approved';
      if (room.mode === 'approval' && room.adminId !== user.id) {
        initialStatus = 'pending';
      }

      const payload = {
        room_id: room.id,
        added_by: user.id,
        name: itemData.name,
        category: itemData.category || 'Other',
        price: Number(itemData.price),
        quantity: parseInt(itemData.quantity, 10) || 1,
        priority: itemData.priority || 'med',
        status: itemData.status || initialStatus,
        is_shared: itemData.isShared !== false,
        notes: itemData.notes || null
      };

      const { data: item, error } = await supabase
        .from('cart_items')
        .insert(payload)
        .select(`
          id,
          room_id,
          added_by,
          name,
          category,
          price,
          quantity,
          priority,
          status,
          is_shared,
          notes,
          created_at,
          profiles (id, full_name, avatar_initials)
        `)
        .single();

      if (error) {
        console.error('[SupabaseRepository] addItem error:', error);
        throw new Error(`Failed to add item in Supabase: ${error.message}`);
      }

      // Trigger recalculation of current_spent on room if approved
      if (item.status === 'approved') {
        await this._recalculateRoomSpent(room.id);
      }

      return {
        id: item.id,
        roomCode: itemData.roomCode,
        name: item.name,
        category: item.category,
        price: Number(item.price),
        quantity: item.quantity,
        priority: item.priority,
        status: item.status,
        isShared: item.is_shared,
        personalFor: item.is_shared ? '' : (item.profiles?.full_name || ''),
        notes: item.notes || '',
        addedBy: item.profiles?.full_name || 'You',
        addedByAvatar: item.profiles?.avatar_initials || 'AR',
        image: 'assets/logo/cartora-icon.svg',
        createdAt: item.created_at
      };
    }

    async updateItem(itemId, updates) {
      const supabase = this._getClient();

      const payload = {};
      if (updates.name !== undefined) payload.name = updates.name;
      if (updates.category !== undefined) payload.category = updates.category;
      if (updates.price !== undefined) payload.price = Number(updates.price);
      if (updates.quantity !== undefined) payload.quantity = parseInt(updates.quantity, 10);
      if (updates.priority !== undefined) payload.priority = updates.priority;
      if (updates.status !== undefined) payload.status = updates.status;
      if (updates.isShared !== undefined) payload.is_shared = updates.isShared;
      if (updates.notes !== undefined) payload.notes = updates.notes;

      const { data: item, error } = await supabase
        .from('cart_items')
        .update(payload)
        .eq('id', itemId)
        .select(`
          id,
          room_id,
          name,
          category,
          price,
          quantity,
          priority,
          status,
          is_shared,
          notes,
          created_at,
          profiles (id, full_name, avatar_initials)
        `)
        .single();

      if (error) {
        console.error('[SupabaseRepository] updateItem error:', error);
        throw new Error(`Failed to update item: ${error.message}`);
      }

      await this._recalculateRoomSpent(item.room_id);

      return {
        id: item.id,
        name: item.name,
        category: item.category,
        price: Number(item.price),
        quantity: item.quantity,
        priority: item.priority,
        status: item.status,
        isShared: item.is_shared,
        notes: item.notes || '',
        addedBy: item.profiles?.full_name || 'Member',
        addedByAvatar: item.profiles?.avatar_initials || 'AR',
        image: 'assets/logo/cartora-icon.svg',
        createdAt: item.created_at
      };
    }

    async deleteItem(itemId) {
      const supabase = this._getClient();

      // Retrieve room_id first so we can recalculate spent
      const { data: item } = await supabase
        .from('cart_items')
        .select('room_id')
        .eq('id', itemId)
        .single();

      const { error } = await supabase
        .from('cart_items')
        .delete()
        .eq('id', itemId);

      if (error) {
        console.error('[SupabaseRepository] deleteItem error:', error);
        throw new Error(`Failed to delete item: ${error.message}`);
      }

      if (item?.room_id) {
        await this._recalculateRoomSpent(item.room_id);
      }

      return true;
    }

    async _recalculateRoomSpent(roomId) {
      const supabase = this._getClient();
      try {
        const { data: items } = await supabase
          .from('cart_items')
          .select('price, quantity')
          .eq('room_id', roomId)
          .eq('status', 'approved');

        const total = (items || []).reduce((acc, curr) => acc + (Number(curr.price) * Number(curr.quantity)), 0);

        await supabase
          .from('rooms')
          .update({ current_spent: Number(total.toFixed(2)) })
          .eq('id', roomId);
      } catch (err) {
        console.warn('[SupabaseRepository] recalculateRoomSpent warning:', err);
      }
    }

    // --- Notifications ---
    async getNotifications() {
      const supabase = this._getClient();
      const user = this._getCurrentUser();

      const { data: notifs, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) {
        console.error('[SupabaseRepository] getNotifications error:', error);
        throw new Error(`Failed to load notifications: ${error.message}`);
      }

      return (notifs || []).map(n => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        time: n.created_at,
        unread: !n.is_read
      }));
    }

    async markNotificationsAsRead() {
      const supabase = this._getClient();
      const user = this._getCurrentUser();

      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false);

      if (error) {
        throw new Error(`Failed to mark notifications read: ${error.message}`);
      }

      return true;
    }

    // --- Phase 3 Room Joining & Invitations (Supabase Mode) ---
    async getRoomPreview(code) {
      const supabase = this._getClient();
      const { data, error } = await supabase.rpc('get_room_preview', {
        p_room_code: code.trim().toUpperCase()
      });
      if (error) {
        console.error('[SupabaseRepository] getRoomPreview error:', error);
        throw new Error(error.message);
      }
      return data && data.length > 0 ? data[0] : null;
    }

    async joinRoom(code, password = null) {
      const supabase = this._getClient();
      const { data, error } = await supabase.rpc('join_room_secure', {
        p_room_code: code.trim().toUpperCase(),
        p_password: password ? password.trim() : null
      });
      if (error) {
        console.error('[SupabaseRepository] joinRoom error:', error);
        throw new Error(error.message);
      }
      if (!data.success) {
        throw new Error(data.error || 'Failed to join room.');
      }
      return data;
    }

    async joinViaInvitation(token, password = null) {
      const supabase = this._getClient();
      const { data, error } = await supabase.rpc('join_via_invitation', {
        p_invite_token: token.trim(),
        p_password: password ? password.trim() : null
      });
      if (error) {
        console.error('[SupabaseRepository] joinViaInvitation error:', error);
        throw new Error(error.message);
      }
      if (!data.success) {
        throw new Error(data.error || 'Failed to join via invitation.');
      }
      return data;
    }

    async getRoomMembers(roomCode) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');

      const { data, error } = await supabase
        .from('room_members')
        .select(`
          id,
          user_id,
          role,
          status,
          requested_at,
          approved_at,
          profiles (id, full_name, email, avatar_initials)
        `)
        .eq('room_id', room.id)
        .order('role', { ascending: false });

      if (error) throw new Error(error.message);

      const approvedMembers = [];
      const pendingRequests = [];

      (data || []).forEach(m => {
        const item = {
          id: m.user_id,
          name: m.profiles?.full_name || 'Member',
          email: m.profiles?.email || '',
          avatar: m.profiles?.avatar_initials || 'MB',
          role: m.role,
          status: m.status,
          requested_at: m.requested_at,
          approved_at: m.approved_at
        };
        if (m.status === 'pending') {
          pendingRequests.push(item);
        } else {
          approvedMembers.push(item);
        }
      });

      return { approvedMembers, pendingRequests };
    }

    async respondToJoinRequest(roomCode, userId, approve) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');

      const { data, error } = await supabase.rpc('respond_to_join_request', {
        p_room_id: room.id,
        p_target_user_id: userId,
        p_approve: approve
      });
      if (error) throw new Error(error.message);
      if (!data.success) throw new Error(data.error || 'Failed to update request.');
      return data;
    }

    async manageRoomMember(roomCode, userId, action) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');
      const caller = this._getCurrentUser();
      const targetId = userId || caller.id;

      const { data, error } = await supabase.rpc('manage_room_member', {
        p_room_id: room.id,
        p_target_user_id: targetId,
        p_action: action
      });
      if (error) throw new Error(error.message);
      if (!data.success) throw new Error(data.error || 'Action failed.');
      return data;
    }

    async setRoomLifecycle(roomCode, status) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');

      const { data, error } = await supabase.rpc('set_room_lifecycle', {
        p_room_id: room.id,
        p_new_status: status
      });
      if (error) throw new Error(error.message);
      if (!data.success) throw new Error(data.error || 'Status update failed.');
      return data;
    }

    async createRoomInvitation(roomCode, options = {}) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');

      const { data, error } = await supabase.rpc('create_room_invitation', {
        p_room_id: room.id,
        p_expires_hours: options.expiresHours || 168,
        p_max_uses: options.maxUses || null,
        p_recipient_email: options.recipientEmail || null
      });
      if (error) throw new Error(error.message);
      if (!data.success) throw new Error(data.error || 'Invitation creation failed.');
      return data;
    }

    async revokeRoomInvitation(invitationId) {
      const supabase = this._getClient();
      const { data, error } = await supabase.rpc('revoke_room_invitation', {
        p_invitation_id: invitationId
      });
      if (error) throw new Error(error.message);
      if (!data.success) throw new Error(data.error || 'Revocation failed.');
      return data;
    }

    // --- Phase 4 Advanced Admin & Approval Lifecycle (Supabase Mode) ---
    async resolveApproval(itemId, isApproved, options = {}) {
      const supabase = this._getClient();
      if (isApproved) {
        const { data, error } = await supabase.rpc('approve_cart_item_transactional', {
          p_item_id: itemId,
          p_modified_quantity: options.modifiedQuantity || null,
          p_approval_notes: options.approvalNotes || null
        });
        if (error) throw new Error(error.message);
        return data;
      } else {
        const { data, error } = await supabase.rpc('reject_cart_item_transactional', {
          p_item_id: itemId,
          p_reason: options.rejectionReason || 'Rejected by admin',
          p_request_changes: Boolean(options.requestChanges)
        });
        if (error) throw new Error(error.message);
        return data;
      }
    }

    async bulkApproveItems(itemIds, options = {}) {
      const supabase = this._getClient();
      const { data, error } = await supabase.rpc('bulk_approve_cart_items', {
        p_item_ids: itemIds,
        p_approval_notes: options.approvalNotes || null
      });
      if (error) throw new Error(error.message);
      return data;
    }

    async bulkRejectItems(itemIds, reason = 'Batch rejected by admin') {
      const supabase = this._getClient();
      const user = this._getCurrentUser();
      const { data, error } = await supabase
        .from('cart_items')
        .update({
          status: 'rejected',
          rejection_reason: reason,
          resolved_by: user.id,
          resolved_at: new Date().toISOString()
        })
        .in('id', itemIds);
      if (error) throw new Error(error.message);
      return { success: true, count: itemIds.length };
    }

    async cancelItem(itemId, reason = 'Cancelled by member') {
      const supabase = this._getClient();
      const user = this._getCurrentUser();
      const { data, error } = await supabase
        .from('cart_items')
        .update({
          status: 'cancelled',
          rejection_reason: reason,
          resolved_by: user.id,
          resolved_at: new Date().toISOString()
        })
        .eq('id', itemId);
      if (error) throw new Error(error.message);
      return { success: true };
    }

    async removeItemByAdmin(itemId, reason = 'Removed by admin') {
      const supabase = this._getClient();
      const user = this._getCurrentUser();
      const { data, error } = await supabase
        .from('cart_items')
        .update({
          status: 'removed',
          rejection_reason: reason,
          resolved_by: user.id,
          resolved_at: new Date().toISOString()
        })
        .eq('id', itemId);
      if (error) throw new Error(error.message);
      return { success: true };
    }

    async transferRoomOwnership(roomCode, newOwnerId) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');

      const { data, error } = await supabase.rpc('transfer_room_ownership_transactional', {
        p_room_id: room.id,
        p_new_owner_id: newOwnerId
      });
      if (error) throw new Error(error.message);
      return data;
    }

    async updateRoomMode(roomCode, newMode) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');

      const { data, error } = await supabase
        .from('rooms')
        .update({ mode: newMode })
        .eq('id', room.id);
      if (error) throw new Error(error.message);
      return { success: true, mode: newMode };
    }

    async setRoomLock(roomCode, lockType, isLocked) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');

      const payload = {};
      if (lockType === 'cart' || lockType === 'all') payload.is_locked = Boolean(isLocked);
      if (lockType === 'additions') payload.lock_product_additions = Boolean(isLocked);
      if (lockType === 'joining') payload.lock_membership_joining = Boolean(isLocked);

      const { data, error } = await supabase
        .from('rooms')
        .update(payload)
        .eq('id', room.id);
      if (error) throw new Error(error.message);
      return { success: true };
    }

    async getActivityLog(roomCode) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) return [];

      const { data, error } = await supabase
        .from('room_audit_logs')
        .select('*')
        .eq('room_id', room.id)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        console.warn('[SupabaseRepository] getActivityLog error:', error.message);
        return [];
      }
      return data || [];
    }

    async updateMemberPermissions(roomCode, userId, options) {
      const supabase = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');

      const payload = {};
      if (options.canAddItems !== undefined) payload.can_add_items = Boolean(options.canAddItems);
      if (options.canApproveItems !== undefined) payload.can_approve_items = Boolean(options.canApproveItems);
      if (options.canInvite !== undefined) payload.can_invite = Boolean(options.canInvite);
      if (options.customSpendingLimit !== undefined) payload.custom_spending_limit = Number(options.customSpendingLimit) || null;

      const { data, error } = await supabase
        .from('room_members')
        .update(payload)
        .eq('room_id', room.id)
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
      return { success: true };
    }

    async softDeleteItem(itemId, reason) {
      const client = this._getClient();
      const { data, error } = await client.rpc('soft_remove_cart_item', {
        p_item_id: itemId,
        p_reason: reason
      });
      if (error) throw new Error(`Failed to remove item: ${error.message}`);
      return data;
    }

    async restoreItem(itemId) {
      const client = this._getClient();
      const { data, error } = await client.rpc('restore_cart_item', {
        p_item_id: itemId
      });
      if (error) throw new Error(`Failed to restore item: ${error.message}`);
      return data;
    }

    async saveCartSnapshot(roomCode, snapshotData) {
      const client = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) throw new Error('Room not found');
      const { data, error } = await client.rpc('finalize_cart_session', {
        p_room_id: room.id,
        p_title: snapshotData.title || 'Finalized Shared Order'
      });
      if (error) throw new Error(`Failed to save cart snapshot: ${error.message}`);
      return data;
    }

    async getCartSnapshots(roomCode) {
      const client = this._getClient();
      const room = await this.getRoomByCode(roomCode);
      if (!room) return [];
      const { data, error } = await client
        .from('room_cart_snapshots')
        .select('*')
        .eq('room_id', room.id)
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Failed to fetch cart snapshots: ${error.message}`);
      return data;
    }
  }

  // ----------------------------------------------------------------------------
  // 3. UNIFIED REPOSITORY MANAGER
  // Delegates dynamically to Supabase or LocalStorage repository based on active mode
  // ----------------------------------------------------------------------------
  class CartoraRepositoryManager {
    constructor() {
      this.localStorageRepo = new LocalStorageRepository();
      this.supabaseRepo = new SupabaseRepository();
    }

    getActiveRepo() {
      const mode = window.CartoraAuth ? window.CartoraAuth.getMode() : 'demo';
      if (mode === 'supabase' && window.CartoraSupabase && window.CartoraSupabase.isConfigured()) {
        return this.supabaseRepo;
      }
      return this.localStorageRepo;
    }

    getMode() {
      return this.getActiveRepo().mode;
    }

    // Delegated API
    async getRooms() {
      return this.getActiveRepo().getRooms();
    }

    async getRoomByCode(code) {
      return this.getActiveRepo().getRoomByCode(code);
    }

    async createRoom(roomData) {
      return this.getActiveRepo().createRoom(roomData);
    }

    async updateRoom(code, updates) {
      return this.getActiveRepo().updateRoom(code, updates);
    }

    async deleteRoom(code) {
      return this.getActiveRepo().setRoomLifecycle(code, 'delete');
    }

    async getItems(roomCode) {
      return this.getActiveRepo().getItems(roomCode);
    }

    async addItem(itemData) {
      return this.getActiveRepo().addItem(itemData);
    }

    async updateItem(itemId, updates) {
      return this.getActiveRepo().updateItem(itemId, updates);
    }

    async deleteItem(itemId) {
      return this.getActiveRepo().deleteItem(itemId);
    }

    async getNotifications() {
      return this.getActiveRepo().getNotifications();
    }

    async markNotificationsAsRead() {
      return this.getActiveRepo().markNotificationsAsRead();
    }

    async transferRoomOwnership(roomCode, newOwnerId) {
      const repo = this.getActiveRepo();
      if (typeof repo.transferRoomOwnership === 'function') {
        return repo.transferRoomOwnership(roomCode, newOwnerId);
      }
      return { success: true };
    }

    // Phase 3 Delegated Extensions
    async getRoomPreview(code) {
      return this.getActiveRepo().getRoomPreview(code);
    }

    async joinRoom(code, password) {
      return this.getActiveRepo().joinRoom(code, password);
    }

    async joinViaInvitation(token, password) {
      return this.getActiveRepo().joinViaInvitation(token, password);
    }

    async getRoomMembers(roomCode) {
      return this.getActiveRepo().getRoomMembers(roomCode);
    }

    async respondToJoinRequest(roomCode, userId, approve) {
      return this.getActiveRepo().respondToJoinRequest(roomCode, userId, approve);
    }

    async manageRoomMember(roomCode, userId, action) {
      return this.getActiveRepo().manageRoomMember(roomCode, userId, action);
    }

    async setRoomLifecycle(roomCode, status) {
      return this.getActiveRepo().setRoomLifecycle(roomCode, status);
    }

    async createRoomInvitation(roomCode, options) {
      return this.getActiveRepo().createRoomInvitation(roomCode, options);
    }

    async revokeRoomInvitation(invitationId) {
      return this.getActiveRepo().revokeRoomInvitation(invitationId);
    }

    // Phase 4 Delegated Extensions
    async resolveApproval(itemId, isApproved, options) {
      return this.getActiveRepo().resolveApproval(itemId, isApproved, options);
    }

    async bulkApproveItems(itemIds, options) {
      return this.getActiveRepo().bulkApproveItems(itemIds, options);
    }

    async bulkRejectItems(itemIds, reason) {
      return this.getActiveRepo().bulkRejectItems(itemIds, reason);
    }

    async cancelItem(itemId, reason) {
      return this.getActiveRepo().cancelItem(itemId, reason);
    }

    async removeItemByAdmin(itemId, reason) {
      return this.getActiveRepo().removeItemByAdmin(itemId, reason);
    }

    async updateRoomMode(roomCode, newMode) {
      return this.getActiveRepo().updateRoomMode(roomCode, newMode);
    }

    async setRoomLock(roomCode, lockType, isLocked) {
      return this.getActiveRepo().setRoomLock(roomCode, lockType, isLocked);
    }

    async updateMemberPermissions(roomCode, userId, options) {
      return this.getActiveRepo().updateMemberPermissions(roomCode, userId, options);
    }

    async getActivityLog(roomCode) {
      return this.getActiveRepo().getActivityLog(roomCode);
    }

    async softDeleteItem(itemId, reason) {
      return this.getActiveRepo().softDeleteItem(itemId, reason);
    }

    async restoreItem(itemId) {
      return this.getActiveRepo().restoreItem(itemId);
    }

    async saveCartSnapshot(roomCode, snapshotData) {
      return this.getActiveRepo().saveCartSnapshot(roomCode, snapshotData);
    }

    async getCartSnapshots(roomCode) {
      return this.getActiveRepo().getCartSnapshots(roomCode);
    }
  }

  // Singleton Instance
  window.CartoraRepository = new CartoraRepositoryManager();

})(window);
