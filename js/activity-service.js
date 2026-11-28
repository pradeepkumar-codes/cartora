/**
 * CARTORA — ACTIVITY LOG SERVICE
 * Provides methods to record activity events, migrate legacy storage key,
 * and emit update events for UI refresh.
 */
(function (window) {
  'use strict';

  // Unified storage key (consistent with storage.js)
  const ACTIVITY_KEY = 'cartora_activity_log';
  const LEGACY_KEY = 'activity_log';

  // On load, migrate any legacy data to the new key.
  (function migrateLegacy() {
    try {
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        const existing = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]');
        const legacyData = JSON.parse(legacy);
        // Concatenate without duplicates (simple concat for now)
        const merged = existing.concat(legacyData);
        localStorage.setItem(ACTIVITY_KEY, JSON.stringify(merged));
        localStorage.removeItem(LEGACY_KEY);
      }
    } catch (e) {
      console.warn('ActivityService migration error:', e);
    }
  })();

  /**
   * Log an activity entry.
   * @param {string} action - Human‑readable action description.
   * @param {object} [details] - Additional payload (e.g., member name, item id).
   * @param {string} [roomId] - Room code the activity belongs to.
   */
  function log(action, details = {}, roomId = null) {
    try {
      const entry = {
        timestamp: new Date().toISOString(),
        action,
        details,
        roomId: roomId || (window.StorageManager && window.StorageManager.getCurrentRoomCode && window.StorageManager.getCurrentRoomCode()) || null,
      };
      const raw = localStorage.getItem(ACTIVITY_KEY);
      const logArray = raw ? JSON.parse(raw) : [];
      logArray.push(entry);
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(logArray));
      // Emit custom event for UI refresh and cross‑tab sync.
      const ev = new CustomEvent('cartora:activity-updated', { detail: entry });
      document.dispatchEvent(ev);
    } catch (e) {
      console.error('ActivityService log error:', e);
    }
  }

  /** Retrieve all activity entries (optionally filtered by room). */
  function getAll(roomId = null) {
    try {
      const raw = localStorage.getItem(ACTIVITY_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (roomId) {
        return arr.filter(e => e.roomId === roomId);
      }
      return arr;
    } catch (e) {
      console.error('ActivityService getAll error:', e);
      return [];
    }
  }

  // Expose globally for other modules.
  window.ActivityService = {
    log,
    getAll,
    STORAGE_KEY: ACTIVITY_KEY,
  };
})(window);
