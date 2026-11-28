/**
 * CARTORA — ROOM ROLES & PERMISSIONS ENGINE
 * Phase 4: Role-Based Access Control (RBAC) & Service-Layer Enforcement
 * Roles: 'owner' | 'co-admin' | 'member'
 */

(function (window) {
  'use strict';

  const ROLES = {
    OWNER: 'owner',
    CO_ADMIN: 'co-admin',
    MEMBER: 'member'
  };

  const ITEM_STATUSES = {
    PENDING: 'pending',
    APPROVED: 'approved',
    REJECTED: 'rejected',
    CHANGES_REQUESTED: 'changes_requested',
    CANCELLED: 'cancelled',
    REMOVED: 'removed'
  };

  class CartoraPermissions {
    constructor() {
      this.ROLES = ROLES;
      this.ITEM_STATUSES = ITEM_STATUSES;
    }

    /**
     * Check if a role has full room owner privileges
     */
    isOwner(role) {
      return (role || '').toLowerCase() === ROLES.OWNER;
    }

    /**
     * Check if a role has admin privileges (Owner or Co-Admin)
     */
    isAdmin(role) {
      const r = (role || '').toLowerCase();
      return r === ROLES.OWNER || r === ROLES.CO_ADMIN;
    }

    /**
     * 1. Room Administration & Settings Permissions
     */
    canModifyRoomSettings(role) {
      return this.isOwner(role);
    }

    canTransferOwnership(role) {
      return this.isOwner(role);
    }

    canDeleteRoom(role) {
      return this.isOwner(role);
    }

    canArchiveRoom(role) {
      return this.isOwner(role);
    }

    canRestoreRoom(role) {
      return this.isOwner(role);
    }

    canLockCart(role) {
      return this.isAdmin(role);
    }

    canLockRoom(role) {
      return this.isAdmin(role);
    }

    canModifyBudget(role) {
      return this.isOwner(role);
    }

    canSwitchRoomMode(role) {
      return this.isOwner(role);
    }

    /**
     * 2. Product Approvals & Shared Cart Permissions
     */
    canApproveItems(role) {
      return this.isAdmin(role);
    }

    canRejectItems(role) {
      return this.isAdmin(role);
    }

    canRequestItemChanges(role) {
      return this.isAdmin(role);
    }

    canEditAnyItem(role) {
      return this.isAdmin(role);
    }

    canRemoveAnyItem(role) {
      return this.isAdmin(role);
    }

    canAddProducts(role, memberOverrides = {}, room = {}) {
      if (room.isLocked || room.lockProductAdditions) return false;
      if (memberOverrides.canAddItems === false) return false;
      return true;
    }

    canEditItem(actorRole, actorId, item, roomPermissions = {}) {
      if (this.isAdmin(actorRole)) return true;
      const isAuthor = (item.addedByUserId === actorId) || (item.addedBy && item.addedBy.includes('You'));
      if (isAuthor) {
        if (item.status === ITEM_STATUSES.PENDING || item.status === ITEM_STATUSES.CHANGES_REQUESTED) {
          return true;
        }
        return roomPermissions.editOwnItems !== false;
      }
      return false;
    }

    canCancelItem(actorRole, actorId, item) {
      if (this.isAdmin(actorRole)) return true;
      const isAuthor = (item.addedByUserId === actorId) || (item.addedBy && item.addedBy.includes('You'));
      if (isAuthor && (item.status === ITEM_STATUSES.PENDING || item.status === ITEM_STATUSES.CHANGES_REQUESTED)) {
        return true;
      }
      return false;
    }

    canDeleteItem(actorRole, actorId, item, roomPermissions = {}) {
      if (this.isAdmin(actorRole)) return true;
      const isAuthor = (item.addedByUserId === actorId) || (item.addedBy && item.addedBy.includes('You'));
      if (isAuthor) {
        if (item.status === ITEM_STATUSES.PENDING || item.status === ITEM_STATUSES.CHANGES_REQUESTED) {
          return true;
        }
        return roomPermissions.deleteOwnItems !== false;
      }
      return false;
    }

    /**
     * 3. Member Management Permissions
     */
    canApproveJoinRequests(role) {
      return this.isAdmin(role);
    }

    canPromoteCoAdmin(role) {
      return this.isOwner(role);
    }

    canDemoteCoAdmin(role) {
      return this.isOwner(role);
    }

    canRemoveMember(actorRole, targetRole) {
      const a = (actorRole || '').toLowerCase();
      const t = (targetRole || '').toLowerCase();

      // Owner can NEVER be removed without ownership transfer
      if (t === ROLES.OWNER) {
        return false;
      }

      // Owner can remove co-admins and members
      if (a === ROLES.OWNER) {
        return true;
      }

      // Co-admin can only remove standard members (cannot remove other co-admins)
      if (a === ROLES.CO_ADMIN) {
        return t === ROLES.MEMBER;
      }

      return false;
    }

    canLeaveRoom(role) {
      // Owner cannot leave without transferring ownership
      return !this.isOwner(role);
    }

    /**
     * 4. Smart Cart & Session Permissions (Phase 5)
     */
    canFinalizeSession(role) {
      return this.isAdmin(role);
    }

    canPerformBulkAction(role, actionType) {
      if (actionType === 'approve' || actionType === 'reject') {
        return this.isAdmin(role);
      }
      return true; // Members can bulk manage their own items
    }

    canRestoreItem(role, item, currentUserId) {
      if (this.isAdmin(role)) return true;
      const isAuthor = (item.addedByUserId === currentUserId) || (item.addedBy && item.addedBy.includes('You'));
      return isAuthor;
    }

    /**
     * 5. Notification Permissions
     */
    canReceiveAdminNotifications(role) {
      return this.isAdmin(role);
    }
  }

  window.CartoraPermissions = new CartoraPermissions();
})(window);
