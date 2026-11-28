/**
 * CARTORA — ROOM MANAGEMENT SERVICE
 * Phase 3: Room Creation, Mode Configuration, Categories & Lifecycle Management
 */

(function (window) {
  'use strict';

  const ROOM_CATEGORIES = [
    { id: 'grocery', name: 'Grocery Shopping', icon: 'shopping-cart', desc: 'Household groceries, pantry essentials, fresh produce' },
    { id: 'hostel', name: 'Hostel Shopping', icon: 'home', desc: 'Hostel/dorm room provisions, midnight snacks, sharing' },
    { id: 'family', name: 'Family Shopping', icon: 'users', desc: 'Home appliances, weekly provisions, kids supplies' },
    { id: 'office', name: 'Office Supplies', icon: 'briefcase', desc: 'Coffee beans, stationery, ergonomic desk equipment' },
    { id: 'party', name: 'Party Shopping', icon: 'sparkles', desc: 'Celebrations, birthdays, BBQ ingredients, drinks' },
    { id: 'travel', name: 'Travel Shopping', icon: 'compass', desc: 'Road trips, weekend getaways, luggage, camping' },
    { id: 'custom', name: 'Custom Shopping', icon: 'tag', desc: 'Custom tailored collaborative shopping group' }
  ];

  class CartoraRoomService {
    constructor() {
      this.categories = ROOM_CATEGORIES;
    }

    getCategories() {
      return this.categories;
    }

    /**
     * Create a new room with all Phase 3 options
     */
    async createRoom(data) {
      const name = (data.name || '').trim();
      if (!name) {
        throw new Error('Room name is required.');
      }

      // Deadline validation
      let deadline = data.deadline || null;
      if (deadline) {
        const today = new Date().toISOString().split('T')[0];
        if (deadline < today) {
          throw new Error('Shopping deadline cannot be in the past.');
        }
      }

      // Category handling (support custom)
      let category = data.category || 'Grocery Shopping';
      if (category === 'Custom Shopping' && data.customCategory && data.customCategory.trim()) {
        category = data.customCategory.trim();
      }

      const payload = {
        name,
        description: (data.description || '').trim(),
        category,
        mode: data.mode === 'open' ? 'open' : 'approval',
        budgetEnabled: data.budgetEnabled !== false,
        budgetMode: data.budgetMode === 'strict' ? 'strict' : 'flexible',
        budget: Number(data.budget) || 0,
        perMemberBudget: Number(data.perMemberBudget) || 0,
        freeDeliveryThreshold: Number(data.freeDeliveryThreshold) || 0,
        memberLimit: Math.max(1, Number(data.memberLimit) || 10),
        deadline,
        password: data.password ? data.password.trim() : null,
        requireApproval: Boolean(data.requireApproval),
        permissions: {
          editOwnItems: data.permissions?.editOwnItems !== false,
          deleteOwnItems: data.permissions?.deleteOwnItems !== false,
          allowComments: data.permissions?.allowComments !== false,
          allowVoting: data.permissions?.allowVoting !== false,
          joinApproval: Boolean(data.requireApproval),
          allowInvites: data.permissions?.allowInvites !== false
        },
        notifications: {
          master: data.notifications?.master !== false,
          itemAdded: data.notifications?.itemAdded !== false,
          itemEdited: data.notifications?.itemEdited !== false,
          itemRemoved: data.notifications?.itemRemoved !== false,
          memberJoined: data.notifications?.memberJoined !== false,
          memberLeft: Boolean(data.notifications?.memberLeft),
          approvalRequested: data.notifications?.approvalRequested !== false,
          budgetExceeded: data.notifications?.budgetExceeded !== false,
          deadlineApproaching: data.notifications?.deadlineApproaching !== false
        }
      };

      if (window.CartoraRepository) {
        return await window.CartoraRepository.createRoom(payload);
      }
      return window.StorageManager.createRoom(payload);
    }

    /**
     * Get minimal public room preview for joining
     */
    async getRoomPreview(roomCode) {
      if (!roomCode) throw new Error('Room code is required.');
      const code = roomCode.trim().toUpperCase();

      if (window.CartoraRepository) {
        return await window.CartoraRepository.getRoomPreview(code);
      }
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
        shopping_deadline: room.deadline,
        budget: Number(room.budget) || 0,
        per_member_budget: Number(room.perMemberBudget) || 0,
        budget_mode: room.budgetMode || 'flexible',
        budget_enabled: room.budgetEnabled !== false
      };
    }

    /**
     * Update room settings (policies, budget, notifications)
     */
    async updateRoomSettings(roomCode, updates) {
      if (!roomCode) throw new Error('Room code is required.');
      if (window.CartoraRepository) {
        return await window.CartoraRepository.updateRoom(roomCode, updates);
      }
      return window.StorageManager.updateRoom(roomCode, updates);
    }

    /**
     * Switch Room Mode (Open vs Approval)
     */
    async switchRoomMode(roomCode, mode) {
      if (!roomCode) throw new Error('Room code is required.');
      const validMode = mode === 'open' ? 'open' : 'approval';
      if (window.CartoraRepository && typeof window.CartoraRepository.updateRoomMode === 'function') {
        return await window.CartoraRepository.updateRoomMode(roomCode, validMode);
      }
      return window.StorageManager.updateRoomMode(roomCode, validMode);
    }

    /**
     * Granular Room & Cart Locking
     */
    async setRoomLock(roomCode, lockType, isLocked) {
      if (!roomCode) throw new Error('Room code is required.');
      if (window.CartoraRepository && typeof window.CartoraRepository.setRoomLock === 'function') {
        return await window.CartoraRepository.setRoomLock(roomCode, lockType, isLocked);
      }
      return window.StorageManager.setRoomLock(roomCode, lockType, isLocked);
    }

    /**
     * Archive room
     */
    async archiveRoom(roomCode) {
      if (window.CartoraRepository) {
        return await window.CartoraRepository.setRoomLifecycle(roomCode, 'archived');
      }
      return window.StorageManager.updateRoom(roomCode, { status: 'archived' });
    }

    /**
     * Restore room
     */
    async restoreRoom(roomCode) {
      if (window.CartoraRepository) {
        return await window.CartoraRepository.setRoomLifecycle(roomCode, 'active');
      }
      return window.StorageManager.updateRoom(roomCode, { status: 'active' });
    }

    /**
     * Lock or Unlock cart
     */
    async toggleCartLock(roomCode, lock) {
      const status = lock ? 'locked' : 'active';
      if (window.CartoraRepository) {
        return await window.CartoraRepository.setRoomLifecycle(roomCode, status);
      }
      return window.StorageManager.updateRoom(roomCode, { isLocked: lock, status });
    }

    /**
     * Delete room permanently (owner only)
     */
    async deleteRoom(roomCode) {
      if (window.CartoraRepository) {
        return await window.CartoraRepository.deleteRoom(roomCode);
      }
      return window.StorageManager.deleteRoom(roomCode);
    }
  }

  window.CartoraRoomService = new CartoraRoomService();
})(window);
