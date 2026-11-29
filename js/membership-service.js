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

      return window.StorageManager.getRoomMembers(roomCode);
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

      roomCode = room.code.toUpperCase();
      const user = window.CartoraAuth?.getUser?.();
      if (!user?.id) throw new Error('Please sign in first.');
      const { approvedMembers, pendingRequests } = window.StorageManager.getRoomMembers(roomCode);
      if (approvedMembers.some(m => m.id === user.id)) return { success: true, status: 'approved', roomCode };
      if (pendingRequests.some(m => m.id === user.id)) return { success: true, status: 'pending', roomCode };
      if (approvedMembers.length >= (room.memberLimit || 10)) throw new Error('Room is full.');
      const name = user.user_metadata?.full_name || user.email || 'Demo member';
      const member = { id: user.id, name, email: user.email, role: 'member', status: 'approved', avatar: name.slice(0,2).toUpperCase(), canAddItems: true, canApproveItems: false, canInvite: true };
      if (room.permissions?.joinApproval) {
        pendingRequests.push({ ...member, status: 'pending' });
        localStorage.setItem('cartora_demo_pending_members_' + roomCode, JSON.stringify(pendingRequests));
        return { success: true, status: 'pending', requiresApproval: true, roomCode };
      }
      approvedMembers.push(member);
      localStorage.setItem('cartora_demo_members_' + roomCode, JSON.stringify(approvedMembers));
      window.StorageManager.updateRoom(roomCode, { membersCount: approvedMembers.length });
      window.StorageManager.logActivity(roomCode, 'member_joined', { targetType: 'member', targetId: user.id, targetName: name });

      return {
        success: true,
        status: 'approved',
        roomCode,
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

      for (const room of window.StorageManager.getRooms()) {
        const key = 'cartora_demo_invites_' + room.code;
        const invites = JSON.parse(localStorage.getItem(key) || '[]');
        const invite = invites.find(i => i.invite_token === inviteToken);
        if (!invite) continue;
        if (invite.is_revoked || Date.parse(invite.expires_at) <= Date.now() || (invite.max_uses != null && invite.uses_count >= invite.max_uses)) throw new Error('Invitation expired or unavailable.');
        const result = await this.joinRoom(room.code, password);
        invite.uses_count = (invite.uses_count || 0) + 1;
        localStorage.setItem(key, JSON.stringify(invites));
        return { ...result, roomCode: room.code };
      }
      throw new Error('Invitation not found.');
    }

    /**
     * Approve or Decline a pending joining request
     */
    async respondToJoinRequest(roomCode, userId, approve) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.respondToJoinRequest(roomCode, userId, approve);
      }

      const room = window.StorageManager.getRoomByCode(roomCode);
      if (!room || room.adminId !== window.CartoraAuth?.getUser?.()?.id) throw new Error('Only the owner can review requests.');
      return window.StorageManager.manageMember(roomCode, userId, approve ? 'approve_join' : 'reject_join');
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
