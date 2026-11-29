/**
 * CARTORA — ROOM MEMBERSHIP MANAGEMENT SERVICE
 * Phase 3: Roster Management, Joining Approval Workflows, Role Escalation & Owner Transfers
 */

(function (window) {
  'use strict';

  class CartoraMembershipService {
    /**
     * Get members and pending join requests for a room
     */
    async getRoomMembers(roomCode) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.getRoomMembers(roomCode);
      }

      // Demo mode fallback
      const room = window.StorageManager.getRoomByCode(roomCode);
      const members = [
        { id: 'user-alex', name: 'Alex Rivera (You)', role: 'owner', status: 'approved', avatar: 'AR' },
        { id: 'user-sarah', name: 'Sarah Lin', role: 'co-admin', status: 'approved', avatar: 'SL' },
        { id: 'user-marcus', name: 'Marcus Vance', role: 'member', status: 'approved', avatar: 'MV' },
        { id: 'user-elena', name: 'Elena Rostova', role: 'member', status: 'approved', avatar: 'ER' }
      ];

      const pendingKey = 'cartora_demo_pending_members_' + roomCode;
      const pending = JSON.parse(localStorage.getItem(pendingKey) || '[]');

      return {
        approvedMembers: members,
        pendingRequests: pending
      };
    }

    /**
     * Join Room by Code (with optional password)
     */
    async joinRoom(roomCode, password = null) {
      if (!roomCode) throw new Error('Room code is required.');

      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.joinRoom(roomCode, password);
      }

      // Demo mode handling
      const room = window.StorageManager.getRoomByCode(roomCode);
      if (!room) {
        throw new Error('Room not found. Please verify the code.');
      }

      if (room.status === 'archived') {
        throw new Error('This room has been archived and is not accepting new members.');
      }

      if (room.password && room.password !== password) {
        throw new Error('Incorrect room password.');
      }

      if (room.membersCount >= (room.memberLimit || 10)) {
        throw new Error('Room has reached its maximum member capacity.');
      }

      const requiresApproval = Boolean(room.permissions?.joinApproval);
      if (requiresApproval) {
        const pendingKey = 'cartora_demo_pending_members_' + roomCode;
        const pending = JSON.parse(localStorage.getItem(pendingKey) || '[]');
        const user = window.CartoraAuth?.getUser();
        const pendingUser = {
          id: user?.id || 'demo-req-' + Date.now(),
          name: user?.user_metadata?.full_name || 'New Shopper',
          role: 'member',
          status: 'pending',
          avatar: 'NS',
          requested_at: new Date().toISOString()
        };
        pending.push(pendingUser);
        localStorage.setItem(pendingKey, JSON.stringify(pending));

        return {
          success: true,
          status: 'pending',
          requiresApproval: true,
          message: 'Your request to join has been submitted for admin approval.'
        };
      }

      // Direct join
      room.membersCount = (room.membersCount || 1) + 1;
      window.StorageManager.updateRoom(roomCode, { membersCount: room.membersCount });

      return {
        success: true,
        status: 'approved',
        requiresApproval: false,
        message: 'Successfully joined room!'
      };
    }

    /**
     * Join Room via Invitation Token
     */
    async joinViaInvitation(inviteToken, password = null) {
      if (!inviteToken) throw new Error('Invitation token is required.');

      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.joinViaInvitation(inviteToken, password);
      }

      return {
        success: true,
        status: 'approved',
        message: 'Joined room via invitation link.'
      };
    }

    /**
     * Approve or Decline a pending joining request
     */
    async respondToJoinRequest(roomCode, userId, approve) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.respondToJoinRequest(roomCode, userId, approve);
      }

      // Demo mode fallback
      const pendingKey = 'cartora_demo_pending_members_' + roomCode;
      let pending = JSON.parse(localStorage.getItem(pendingKey) || '[]');
      pending = pending.filter(p => p.id !== userId);
      localStorage.setItem(pendingKey, JSON.stringify(pending));

      if (approve) {
        const room = window.StorageManager.getRoomByCode(roomCode);
        if (room) {
          window.StorageManager.updateRoom(roomCode, { membersCount: (room.membersCount || 1) + 1 });
        }
      }

      return {
        success: true,
        action: approve ? 'approved' : 'declined',
        message: approve ? 'Member request approved!' : 'Member request declined.'
      };
    }

    /**
     * Promote a member to Co-Admin (owner only)
     */
    async promoteCoAdmin(roomCode, userId) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.manageRoomMember(roomCode, userId, 'promote_co_admin');
      }
      return { success: true, message: 'Member promoted to Co-Admin.' };
    }

    async promoteToCoAdmin(roomCode, userId) {
      return this.promoteCoAdmin(roomCode, userId);
    }

    /**
     * Demote a Co-Admin to standard Member (owner only)
     */
    async demoteToMember(roomCode, userId) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.manageRoomMember(roomCode, userId, 'demote_member');
      }
      return { success: true, message: 'Co-Admin demoted to standard member.' };
    }

    /**
     * Remove member from room (admin only)
     */
    async removeMember(roomCode, userId) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.manageRoomMember(roomCode, userId, 'remove_member');
      }
      if (window.StorageManager) {
        return window.StorageManager.manageMember(roomCode, userId, 'remove_member');
      }
      return { success: true, message: 'Member removed from room.' };
    }

    /**
     * Update member permissions and limits
     */
    async updateMemberPermissions(roomCode, userId, options) {
      if (window.CartoraRepository && typeof window.CartoraRepository.updateMemberPermissions === 'function') {
        return await window.CartoraRepository.updateMemberPermissions(roomCode, userId, options);
      }
      if (window.StorageManager) {
        return window.StorageManager.manageMember(roomCode, userId, 'update_permissions', options);
      }
      return { success: true, message: 'Member permissions updated.' };
    }

    /**
     * Leave room (with owner transfer rule enforcement)
     */
    async leaveRoom(roomCode) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.manageRoomMember(roomCode, null, 'leave_room');
      }
      return { success: true, message: 'You have left the room.' };
    }

    /**
     * Transfer Room Ownership (owner only)
     */
    async transferOwnership(roomCode, newOwnerId) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.transferRoomOwnership(roomCode, newOwnerId);
      }
      return { success: true, message: 'Room ownership transferred successfully.' };
    }
  }

  window.CartoraMembershipService = new CartoraMembershipService();
})(window);
