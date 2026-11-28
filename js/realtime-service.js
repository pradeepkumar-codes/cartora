/**
 * CARTORA — CENTRALIZED REALTIME ENGINE (PHASE 6)
 * Real-time Collaborative Synchronization, Presence Tracking, and State Convergence
 *
 * Supports:
 * 1. Live Supabase Realtime: PostgreSQL Logical Replication (CDC), Presence & Broadcast channels.
 * 2. Local Demo Synchronization: Native BroadcastChannel API & Storage event cross-tab synchronization.
 * 3. Connection State Machine: connected, synchronizing, reconnecting, offline, sync_failed.
 * 4. Exponential Backoff & Automatic Reconnection.
 * 5. Event Deduplication with Sliding Window TTL.
 * 6. Optimistic UI Transaction Helper with Automatic Rollback on Conflict.
 * 7. Live Presence Tracking (Online members, avatars, active counts).
 * 8. Room-Specific Channel Lifecycle with Zero Duplicate Subscriptions & Leak Prevention.
 */

(function (window) {
  'use strict';

  // Connection status constants
  const CONNECTION_STATUS = {
    CONNECTED: 'connected',
    SYNCHRONIZING: 'synchronizing',
    RECONNECTING: 'reconnecting',
    OFFLINE: 'offline',
    SYNC_FAILED: 'sync_failed'
  };

  // Channel types
  const CHANNEL_EVENTS = {
    CART_UPDATED: 'cart_updated',
    CART_ITEM_ADDED: 'cart_item_added',
    CART_ITEM_UPDATED: 'cart_item_updated',
    CART_ITEM_REMOVED: 'cart_item_removed',
    CART_ITEM_RESTORED: 'cart_item_restored',
    CART_FINALIZED: 'cart_finalized',
    APPROVAL_UPDATED: 'approval_updated',
    ROOM_UPDATED: 'room_updated',
    BUDGET_UPDATED: 'budget_updated',
    MEMBER_JOINED: 'member_joined',
    MEMBER_REMOVED: 'member_removed',
    ROLE_CHANGED: 'role_changed',
    ACTIVITY_LOGGED: 'activity_logged',
    NOTIFICATION: 'notification_received',
    PRESENCE_SYNC: 'presence_sync',
    PRESENCE_JOIN: 'presence_join',
    PRESENCE_LEAVE: 'presence_leave'
  };

  class CartoraRealtimeService {
    constructor() {
      this.status = CONNECTION_STATUS.OFFLINE;
      this.currentRoomCode = null;
      this.supabaseChannel = null;
      this.localBroadcastChannel = null;
      this.eventListeners = new Map();
      this.recentEventIds = new Set();
      this.eventTtlMap = new Map();
      this.onlineMembers = new Map();
      this.lastSyncedAt = null;
      this.reconnectAttempts = 0;
      this.maxReconnectAttempts = 6;
      this.reconnectTimer = null;
      this.presenceHeartbeatTimer = null;
      this.tabId = `tab-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

      // Bind storage listeners for multi-tab fallback
      this._handleStorageEvent = this._handleStorageEvent.bind(this);
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('storage', this._handleStorageEvent);
        window.addEventListener('online', () => this._handleNetworkOnline());
        window.addEventListener('offline', () => this._handleNetworkOffline());
      }
    }

    /**
     * Operational Mode: 'supabase' (Live Cross-Device) vs 'local_demo' (Multi-Tab Browser)
     */
    getMode() {
      if (window.CartoraConfig && window.CartoraConfig.isConfigured && window.CartoraSupabase) {
        const client = window.CartoraSupabase.getClient();
        if (client) return 'supabase';
      }
      return 'local_demo';
    }

    isLiveMode() {
      return this.getMode() === 'supabase';
    }

    getConnectionStatus() {
      return this.status;
    }

    getLastSyncedAt() {
      return this.lastSyncedAt;
    }

    /**
     * Subscribe to a specific shopping room
     */
    async subscribeToRoom(roomCode, callbacks = {}) {
      if (!roomCode || typeof roomCode !== 'string') return;
      const cleanCode = roomCode.trim().toUpperCase();

      // If already subscribed to this room, update callbacks without recreating channel
      if (this.currentRoomCode === cleanCode && (this.supabaseChannel || this.localBroadcastChannel)) {
        this._registerCallbacks(callbacks);
        return;
      }

      // Cleanup prior room subscription to prevent memory leaks and duplicate handlers
      if (this.currentRoomCode && this.currentRoomCode !== cleanCode) {
        await this.unsubscribeFromRoom(this.currentRoomCode);
      }

      this.currentRoomCode = cleanCode;
      this._registerCallbacks(callbacks);
      this._setStatus(CONNECTION_STATUS.SYNCHRONIZING);

      const mode = this.getMode();

      if (mode === 'supabase') {
        await this._initSupabaseChannel(cleanCode);
      } else {
        this._initLocalDemoChannel(cleanCode);
      }

      this.lastSyncedAt = new Date().toISOString();
      this._setStatus(CONNECTION_STATUS.CONNECTED);
      this._broadcastLocal('cartora:realtime-synced', { roomCode: cleanCode, timestamp: this.lastSyncedAt });
    }

    /**
     * Unsubscribe and clean up active channels and timers
     */
    async unsubscribeFromRoom(roomCode) {
      const code = (roomCode || this.currentRoomCode || '').trim().toUpperCase();

      // Supabase Channel Cleanup
      if (this.supabaseChannel) {
        try {
          if (window.CartoraSupabase && window.CartoraSupabase.getClient()) {
            const client = window.CartoraSupabase.getClient();
            await client.removeChannel(this.supabaseChannel);
          }
        } catch (e) {
          console.warn('[CartoraRealtime] Channel removal error:', e.message);
        }
        this.supabaseChannel = null;
      }

      // Local BroadcastChannel Cleanup
      if (this.localBroadcastChannel) {
        try {
          // Announce leave before close
          this.localBroadcastChannel.postMessage({
            type: 'presence_leave',
            roomCode: code,
            tabId: this.tabId,
            timestamp: Date.now()
          });
          this.localBroadcastChannel.close();
        } catch (e) {}
        this.localBroadcastChannel = null;
      }

      if (this.presenceHeartbeatTimer) {
        clearInterval(this.presenceHeartbeatTimer);
        this.presenceHeartbeatTimer = null;
      }

      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }

      this.onlineMembers.clear();
      this._emit('presence_sync', []);
      this.currentRoomCode = null;
      this._setStatus(CONNECTION_STATUS.OFFLINE);
    }

    /**
     * Initialise Live Supabase Realtime Channel
     */
    async _initSupabaseChannel(roomCode) {
      const client = window.CartoraSupabase.getClient();
      if (!client) {
        this._initLocalDemoChannel(roomCode);
        return;
      }

      const channelName = `cartora_room:${roomCode}`;
      
      try {
        const channel = client.channel(channelName, {
          config: {
            presence: { key: this.tabId },
            broadcast: { ack: true, self: false }
          }
        });

        // 1. PostgreSQL CDC on cart_items
        channel.on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'cart_items',
          filter: `room_code=eq.${roomCode}`
        }, (payload) => {
          this._handleIncomingDbChange('cart_items', payload);
        });

        // 2. PostgreSQL CDC on rooms
        channel.on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'rooms',
          filter: `code=eq.${roomCode}`
        }, (payload) => {
          this._handleIncomingDbChange('rooms', payload);
        });

        // 3. PostgreSQL CDC on room_members
        channel.on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'room_members'
        }, (payload) => {
          this._handleIncomingDbChange('room_members', payload);
        });

        // 4. PostgreSQL CDC on room_activity_logs
        channel.on('postgres_changes', {
          event: 'INSERT',
          schema: 'public',
          table: 'room_activity_logs'
        }, (payload) => {
          this._handleIncomingDbChange('room_activity_logs', payload);
        });

        // 5. Broadcast channel for rapid optimistic synchronization
        channel.on('broadcast', { event: 'room_event' }, ({ payload }) => {
          this._handleIncomingBroadcast(payload);
        });

        // 6. Realtime Presence
        channel.on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState();
          this._handleSupabasePresenceSync(state);
        });

        channel.on('presence', { event: 'join' }, ({ key, newPresences }) => {
          this._emit(CHANNEL_EVENTS.PRESENCE_JOIN, { key, newPresences });
        });

        channel.on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
          this._emit(CHANNEL_EVENTS.PRESENCE_LEAVE, { key, leftPresences });
        });

        // Subscribe with status handlers
        channel.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            this._setStatus(CONNECTION_STATUS.CONNECTED);
            this.reconnectAttempts = 0;
            // Track user presence
            const currentUser = this._getCurrentUser();
            await channel.track({
              userId: currentUser.id,
              userName: currentUser.name,
              avatar: currentUser.avatar || 'AR',
              role: currentUser.role || 'member',
              tabId: this.tabId,
              onlineAt: new Date().toISOString()
            });
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            this._scheduleReconnect(roomCode);
          } else if (status === 'CLOSED') {
            this._setStatus(CONNECTION_STATUS.OFFLINE);
          }
        });

        this.supabaseChannel = channel;
      } catch (err) {
        console.error('[CartoraRealtime] Supabase channel initialization failed:', err);
        // Graceful fallback to local demo channel
        this._initLocalDemoChannel(roomCode);
      }
    }

    /**
     * Initialise Local Demo Synchronization Channel (BroadcastChannel + Storage)
     */
    _initLocalDemoChannel(roomCode) {
      if (typeof window.BroadcastChannel !== 'undefined') {
        try {
          if (this.localBroadcastChannel) {
            this.localBroadcastChannel.close();
          }
          const bc = new window.BroadcastChannel(`cartora_realtime_${roomCode}`);
          bc.onmessage = (event) => {
            const data = event.data;
            if (!data || data.senderTabId === this.tabId) return;
            this._handleLocalBroadcastMessage(data);
          };
          this.localBroadcastChannel = bc;
        } catch (e) {
          console.warn('[CartoraRealtime] BroadcastChannel unavailable; relying on storage events.');
        }
      }

      // Initialise local presence heartbeat
      this._startLocalPresenceHeartbeat(roomCode);
    }

    /**
     * Local Presence Heartbeat (for multi-tab tracking)
     */
    _startLocalPresenceHeartbeat(roomCode) {
      if (this.presenceHeartbeatTimer) clearInterval(this.presenceHeartbeatTimer);

      const sendHeartbeat = () => {
        const user = this._getCurrentUser();
        const presenceMsg = {
          type: 'presence_ping',
          roomCode,
          senderTabId: this.tabId,
          user: {
            id: user.id,
            name: user.name,
            avatar: user.avatar || 'AR',
            role: user.role || 'member'
          },
          timestamp: Date.now()
        };

        if (this.localBroadcastChannel) {
          try {
            this.localBroadcastChannel.postMessage(presenceMsg);
          } catch (e) {}
        }

        // Add self to online members map
        this.onlineMembers.set(this.tabId, {
          tabId: this.tabId,
          ...user,
          lastSeen: Date.now()
        });

        // Prune stale tabs (older than 15s)
        const now = Date.now();
        for (const [tId, mem] of this.onlineMembers.entries()) {
          if (now - mem.lastSeen > 15000) {
            this.onlineMembers.delete(tId);
          }
        }

        this._emit(CHANNEL_EVENTS.PRESENCE_SYNC, Array.from(this.onlineMembers.values()));
      };

      sendHeartbeat();
      this.presenceHeartbeatTimer = setInterval(sendHeartbeat, 5000);
    }

    /**
     * Event Deduplication: Check if event was already processed
     */
    _isDuplicateEvent(eventId) {
      if (!eventId) return false;
      if (this.recentEventIds.has(eventId)) return true;

      this.recentEventIds.add(eventId);
      this.eventTtlMap.set(eventId, Date.now());

      // Cleanup events older than 60 seconds
      if (this.recentEventIds.size > 200) {
        const cutoff = Date.now() - 60000;
        for (const [id, time] of this.eventTtlMap.entries()) {
          if (time < cutoff) {
            this.recentEventIds.delete(id);
            this.eventTtlMap.delete(id);
          }
        }
      }
      return false;
    }

    /**
     * Handle incoming Supabase DB changes
     */
    _handleIncomingDbChange(table, payload) {
      const eventId = `db_${table}_${payload.eventType}_${payload.commit_timestamp || Date.now()}_${payload.new?.id || payload.old?.id || ''}`;
      if (this._isDuplicateEvent(eventId)) return;

      this.lastSyncedAt = new Date().toISOString();

      if (table === 'cart_items') {
        const item = payload.new || payload.old;
        if (payload.eventType === 'INSERT') {
          this._emit(CHANNEL_EVENTS.CART_ITEM_ADDED, item);
        } else if (payload.eventType === 'UPDATE') {
          if (item.is_deleted) {
            this._emit(CHANNEL_EVENTS.CART_ITEM_REMOVED, item);
          } else {
            this._emit(CHANNEL_EVENTS.CART_ITEM_UPDATED, item);
          }
        } else if (payload.eventType === 'DELETE') {
          this._emit(CHANNEL_EVENTS.CART_ITEM_REMOVED, payload.old);
        }
        this._emit(CHANNEL_EVENTS.CART_UPDATED, { roomCode: this.currentRoomCode });
      } else if (table === 'rooms') {
        this._emit(CHANNEL_EVENTS.ROOM_UPDATED, payload.new);
        this._emit(CHANNEL_EVENTS.BUDGET_UPDATED, payload.new);
      } else if (table === 'room_members') {
        if (payload.eventType === 'INSERT') {
          this._emit(CHANNEL_EVENTS.MEMBER_JOINED, payload.new);
        } else if (payload.eventType === 'DELETE') {
          this._emit(CHANNEL_EVENTS.MEMBER_REMOVED, payload.old);
        }
      } else if (table === 'room_activity_logs') {
        this._emit(CHANNEL_EVENTS.ACTIVITY_LOGGED, payload.new);
      }
    }

    /**
     * Handle incoming Supabase Presence state sync
     */
    _handleSupabasePresenceSync(presenceState) {
      const members = [];
      for (const key of Object.keys(presenceState)) {
        const presences = presenceState[key];
        if (Array.isArray(presences) && presences.length) {
          members.push(presences[0]);
        }
      }
      this._emit(CHANNEL_EVENTS.PRESENCE_SYNC, members);
    }

    /**
     * Handle incoming local BroadcastChannel messages
     */
    _handleLocalBroadcastMessage(data) {
      if (!data || data.roomCode !== this.currentRoomCode) return;

      // Handle presence
      if (data.type === 'presence_ping') {
        this.onlineMembers.set(data.senderTabId, {
          tabId: data.senderTabId,
          ...data.user,
          lastSeen: Date.now()
        });
        this._emit(CHANNEL_EVENTS.PRESENCE_SYNC, Array.from(this.onlineMembers.values()));
        return;
      }

      if (data.type === 'presence_leave') {
        this.onlineMembers.delete(data.tabId);
        this._emit(CHANNEL_EVENTS.PRESENCE_SYNC, Array.from(this.onlineMembers.values()));
        return;
      }

      // Check event deduplication
      if (this._isDuplicateEvent(data.eventId)) return;

      this.lastSyncedAt = new Date().toISOString();

      // Emit matching event to listeners
      if (data.event) {
        this._emit(data.event, data.payload);
      }

      // Re-dispatch global DOM custom events for UI re-rendering
      this._dispatchGlobalDomEvent(data.event, data.payload);
    }

    /**
     * Cross-tab localStorage storage event listener
     */
    _handleStorageEvent(e) {
      if (!e.key || !this.currentRoomCode) return;

      if (e.key === 'cartora_cart_items' || e.key === 'cartora_rooms_data' || e.key.includes(this.currentRoomCode)) {
        this.lastSyncedAt = new Date().toISOString();
        this._emit(CHANNEL_EVENTS.CART_UPDATED, { roomCode: this.currentRoomCode });
        this._dispatchGlobalDomEvent(CHANNEL_EVENTS.CART_UPDATED, { roomCode: this.currentRoomCode });
      }
    }

    /**
     * Broadcast an event across all synchronized peers (Supabase broadcast + BroadcastChannel + DOM)
     */
    broadcast(eventType, payload = {}) {
      if (!this.currentRoomCode) return;

      const eventId = `evt_${eventType}_${Date.now()}_${Math.floor(Math.random() * 1000000)}`;
      this.recentEventIds.add(eventId);
      this.eventTtlMap.set(eventId, Date.now());

      const envelope = {
        eventId,
        event: eventType,
        roomCode: this.currentRoomCode,
        senderTabId: this.tabId,
        senderUser: this._getCurrentUser(),
        payload,
        timestamp: Date.now()
      };

      // 1. Supabase Broadcast
      if (this.supabaseChannel && this.status === CONNECTION_STATUS.CONNECTED) {
        try {
          this.supabaseChannel.send({
            type: 'broadcast',
            event: 'room_event',
            payload: envelope
          });
        } catch (e) {
          console.warn('[CartoraRealtime] Supabase broadcast failed:', e.message);
        }
      }

      // 2. Local BroadcastChannel
      if (this.localBroadcastChannel) {
        try {
          this.localBroadcastChannel.postMessage(envelope);
        } catch (e) {}
      }

      // 3. Local DOM custom event
      this._dispatchGlobalDomEvent(eventType, payload);
    }

    /**
     * Domain Action Broadcasters
     */
    broadcastCartChange(actionType, itemData) {
      this.broadcast(CHANNEL_EVENTS.CART_UPDATED, { actionType, item: itemData });
    }

    broadcastApprovalChange(actionType, itemData) {
      this.broadcast(CHANNEL_EVENTS.APPROVAL_UPDATED, { actionType, item: itemData });
    }

    broadcastBudgetChange(budgetMetrics) {
      this.broadcast(CHANNEL_EVENTS.BUDGET_UPDATED, budgetMetrics);
    }

    broadcastRoomChange(actionType, roomData) {
      this.broadcast(CHANNEL_EVENTS.ROOM_UPDATED, { actionType, room: roomData });
    }

    broadcastActivity(activityRecord) {
      this.broadcast(CHANNEL_EVENTS.ACTIVITY_LOGGED, activityRecord);
    }

    broadcastNotification(notificationData) {
      this.broadcast(CHANNEL_EVENTS.NOTIFICATION, notificationData);
    }

    /**
     * Optimistic UI Action Helper with Automatic Rollback
     * Executes local optimistic state change immediately, attempts remote/local persistence,
     * and cleanly rolls back state on network or concurrency failure.
     */
    async executeOptimistic({ actionKey, applyOptimistic, executeRemote, rollback, onSuccess, onError }) {
      const idempotencyKey = `idemp_${actionKey || 'action'}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      this._setStatus(CONNECTION_STATUS.SYNCHRONIZING);

      // 1. Apply immediate optimistic UI update
      let snapshot = null;
      try {
        if (typeof applyOptimistic === 'function') {
          snapshot = applyOptimistic(idempotencyKey);
        }
      } catch (err) {
        console.error('[CartoraRealtime] Optimistic application failed:', err);
      }

      // 2. Execute remote database / repository operation
      try {
        const result = await executeRemote(idempotencyKey);
        this.lastSyncedAt = new Date().toISOString();
        this._setStatus(CONNECTION_STATUS.CONNECTED);
        if (typeof onSuccess === 'function') {
          onSuccess(result);
        }
        return { success: true, result };
      } catch (err) {
        console.warn(`[CartoraRealtime] Operation "${actionKey}" failed, executing rollback:`, err.message);
        this._setStatus(CONNECTION_STATUS.SYNC_FAILED);

        // 3. Rollback local state
        if (typeof rollback === 'function') {
          try {
            rollback(snapshot, err);
          } catch (rErr) {
            console.error('[CartoraRealtime] Rollback execution failed:', rErr);
          }
        }

        if (typeof onError === 'function') {
          onError(err);
        }

        // Notify user via conflict toast
        this._showConflictToast(err.message || 'Operation failed. Changes rolled back.');
        return { success: false, error: err };
      }
    }

    /**
     * Automatic Reconnection with Exponential Backoff
     */
    _scheduleReconnect(roomCode) {
      if (this.reconnectTimer) return;
      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        this._setStatus(CONNECTION_STATUS.SYNC_FAILED);
        console.warn('[CartoraRealtime] Max reconnect attempts reached.');
        return;
      }

      this._setStatus(CONNECTION_STATUS.RECONNECTING);
      this.reconnectAttempts++;

      // Exponential backoff: 1s, 2s, 4s, 8s, 16s... + jitter
      const delay = Math.min(30000, Math.pow(2, this.reconnectAttempts) * 1000 + Math.random() * 1000);
      console.info(`[CartoraRealtime] Reconnecting in ${(delay / 1000).toFixed(1)}s (attempt ${this.reconnectAttempts})...`);

      this.reconnectTimer = setTimeout(async () => {
        this.reconnectTimer = null;
        try {
          await this.subscribeToRoom(roomCode);
        } catch (e) {
          this._scheduleReconnect(roomCode);
        }
      }, delay);
    }

    _handleNetworkOnline() {
      console.info('[CartoraRealtime] Network online detected.');
      if (this.currentRoomCode) {
        this.reconnectAttempts = 0;
        this.subscribeToRoom(this.currentRoomCode);
      }
    }

    _handleNetworkOffline() {
      console.warn('[CartoraRealtime] Network offline detected.');
      this._setStatus(CONNECTION_STATUS.OFFLINE);
    }

    /**
     * Event Subscription & Listener Registry
     */
    on(event, callback) {
      if (!this.eventListeners.has(event)) {
        this.eventListeners.set(event, new Set());
      }
      this.eventListeners.get(event).add(callback);
      return () => this.off(event, callback);
    }

    off(event, callback) {
      if (this.eventListeners.has(event)) {
        this.eventListeners.get(event).delete(callback);
      }
    }

    _emit(event, data) {
      if (this.eventListeners.has(event)) {
        for (const cb of this.eventListeners.get(event)) {
          try {
            cb(data);
          } catch (e) {
            console.error(`[CartoraRealtime] Listener error on "${event}":`, e);
          }
        }
      }
    }

    _registerCallbacks(callbacks = {}) {
      for (const [evt, fn] of Object.entries(callbacks)) {
        if (typeof fn === 'function') {
          this.on(evt, fn);
        }
      }
    }

    _setStatus(newStatus) {
      if (this.status === newStatus) return;
      this.status = newStatus;
      this._emit('status_changed', { status: newStatus, mode: this.getMode() });
      this._dispatchGlobalDomEvent('cartora:realtime-status', {
        status: newStatus,
        mode: this.getMode(),
        roomCode: this.currentRoomCode,
        lastSyncedAt: this.lastSyncedAt
      });
      this._updateDomIndicators();
    }

    _updateDomIndicators() {
      const indicators = document.querySelectorAll('.cartora-realtime-indicator');
      indicators.forEach(el => {
        let badgeClass = 'bg-secondary';
        let text = 'Offline';
        let dotClass = 'bg-secondary';

        if (this.status === CONNECTION_STATUS.CONNECTED) {
          badgeClass = this.isLiveMode() ? 'bg-success-subtle text-success border border-success-subtle' : 'bg-info-subtle text-info border border-info-subtle';
          text = this.isLiveMode() ? 'Live Sync' : 'Tab Sync';
          dotClass = this.isLiveMode() ? 'bg-success' : 'bg-info';
        } else if (this.status === CONNECTION_STATUS.SYNCHRONIZING) {
          badgeClass = 'bg-warning-subtle text-warning border border-warning-subtle';
          text = 'Syncing...';
          dotClass = 'bg-warning';
        } else if (this.status === CONNECTION_STATUS.RECONNECTING) {
          badgeClass = 'bg-warning-subtle text-warning border border-warning-subtle';
          text = 'Reconnecting...';
          dotClass = 'bg-warning';
        } else if (this.status === CONNECTION_STATUS.SYNC_FAILED) {
          badgeClass = 'bg-danger-subtle text-danger border border-danger-subtle';
          text = 'Sync Error';
          dotClass = 'bg-danger';
        }

        el.innerHTML = `
          <span class="badge ${badgeClass} d-inline-flex align-items-center gap-1 cursor-pointer" title="Mode: ${this.getMode().toUpperCase()} | Status: ${this.status}">
            <span class="status-dot ${dotClass}"></span> ${text}
          </span>
        `;
      });
    }

    _showConflictToast(message) {
      if (typeof window.Utils !== 'undefined' && typeof window.Utils.showToast === 'function') {
        window.Utils.showToast(message, 'warning');
      } else {
        console.warn('[CartoraRealtime Conflict]', message);
      }
    }

    _dispatchGlobalDomEvent(name, detail = {}) {
      if (typeof window.dispatchEvent === 'function') {
        try {
          window.dispatchEvent(new CustomEvent(name, { detail }));
        } catch (e) {}
      }
    }

    _broadcastLocal(name, detail = {}) {
      this._dispatchGlobalDomEvent(name, detail);
    }

    _getCurrentUser() {
      if (window.CartoraCartService && typeof window.CartoraCartService.getCurrentUser === 'function') {
        return window.CartoraCartService.getCurrentUser();
      }
      if (window.StorageManager && typeof window.StorageManager.getCurrentUser === 'function') {
        return window.StorageManager.getCurrentUser();
      }
      return { id: 'user-alex', name: 'Alex Rivera (You)', avatar: 'AR', role: 'owner' };
    }

    getOnlineMembers() {
      return Array.from(this.onlineMembers.values());
    }
  }

  // Export Singleton
  window.CartoraRealtimeService = new CartoraRealtimeService();
  window.CartoraRealtimeConstants = {
    CONNECTION_STATUS,
    CHANNEL_EVENTS
  };

})(typeof window !== 'undefined' ? window : global);
