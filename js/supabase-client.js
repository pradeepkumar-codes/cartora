/**
 * CARTORA — SUPABASE CLIENT INITIALIZATION & STATUS ENGINE
 * Safe client instantiation, connection diagnostics, and state broadcasting
 */

(function () {
  'use strict';

  let client = null;
  let connectionState = {
    isConfigured: false,
    isConnected: false,
    status: 'unconfigured', // 'unconfigured' | 'connecting' | 'connected' | 'error'
    error: null,
    url: null,
    checkedAt: null
  };

  function initClient() {
    const config = window.CartoraConfig ? window.CartoraConfig.getCredentials() : { isConfigured: false };

    if (!config.isConfigured) {
      connectionState.isConfigured = false;
      connectionState.isConnected = false;
      connectionState.status = 'unconfigured';
      connectionState.error = 'Supabase credentials not configured. Running in Local Demonstration Mode.';
      broadcastStatus();
      return null;
    }

    if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
      connectionState.isConfigured = true;
      connectionState.isConnected = false;
      connectionState.status = 'error';
      connectionState.error = 'Supabase JS SDK (@supabase/supabase-js) not loaded in window scope.';
      console.warn('[Cartora Supabase]', connectionState.error);
      broadcastStatus();
      return null;
    }

    try {
      client = window.supabase.createClient(config.url, config.anonKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
          storage: window.localStorage
        }
      });

      connectionState.isConfigured = true;
      connectionState.status = 'connecting';
      connectionState.url = config.url;
      broadcastStatus();

      // Test connection asynchronously
      testConnection();

      return client;
    } catch (err) {
      connectionState.isConfigured = true;
      connectionState.isConnected = false;
      connectionState.status = 'error';
      connectionState.error = err.message || 'Failed to initialize Supabase client.';
      console.error('[Cartora Supabase] Client initialization failed:', err);
      broadcastStatus();
      return null;
    }
  }

  async function testConnection() {
    if (!client) return false;

    try {
      // Light ping query to public table or auth
      const { data, error } = await client.from('profiles').select('id').limit(1);

      if (error && error.code !== 'PGRST116' && error.code !== '42501') {
        // Network or bad URL error
        if (error.message && (error.message.includes('fetch') || error.message.includes('Failed to fetch'))) {
          throw new Error('Network error: Unable to reach Supabase endpoint.');
        }
      }

      connectionState.isConnected = true;
      connectionState.status = 'connected';
      connectionState.error = null;
      connectionState.checkedAt = new Date().toISOString();
      broadcastStatus();
      console.log('%c[Cartora Supabase] Connected successfully to ' + connectionState.url, 'color: #10B981; font-weight: bold;');
      return true;
    } catch (err) {
      connectionState.isConnected = false;
      connectionState.status = 'error';
      connectionState.error = err.message || 'Connection test failed.';
      broadcastStatus();
      console.warn('[Cartora Supabase] Connection test warning:', connectionState.error);
      return false;
    }
  }

  function broadcastStatus() {
    window.dispatchEvent(new CustomEvent('cartora:supabase-status', {
      detail: { ...connectionState }
    }));
    updateStatusIndicators();
  }

  function updateStatusIndicators() {
    const indicators = document.querySelectorAll('.supabase-connection-indicator');
    indicators.forEach(el => {
      let badgeHtml = '';
      if (connectionState.status === 'connected') {
        badgeHtml = `
          <span class="badge bg-success-subtle text-success border border-success-subtle d-inline-flex align-items-center gap-1 cursor-pointer" title="Supabase Database Connected" data-bs-toggle="modal" data-bs-target="#supabaseSetupModal">
            <span class="status-dot bg-success"></span> Supabase Connected
          </span>
        `;
      } else if (connectionState.status === 'unconfigured') {
        badgeHtml = `
          <span class="badge bg-warning-subtle text-warning border border-warning-subtle d-inline-flex align-items-center gap-1 cursor-pointer" title="Running in Local Demo Mode. Click to configure Supabase." data-bs-toggle="modal" data-bs-target="#supabaseSetupModal">
            <span class="status-dot bg-warning"></span> Local Demo Mode
          </span>
        `;
      } else if (connectionState.status === 'connecting') {
        badgeHtml = `
          <span class="badge bg-info-subtle text-info border border-info-subtle d-inline-flex align-items-center gap-1">
            <span class="spinner-border spinner-border-sm" style="width: 10px; height: 10px;"></span> Connecting...
          </span>
        `;
      } else {
        badgeHtml = `
          <span class="badge bg-danger-subtle text-danger border border-danger-subtle d-inline-flex align-items-center gap-1 cursor-pointer" title="Supabase Connection Error: ${connectionState.error || ''}" data-bs-toggle="modal" data-bs-target="#supabaseSetupModal">
            <span class="status-dot bg-danger"></span> Supabase Offline
          </span>
        `;
      }
      el.innerHTML = badgeHtml;
    });
  }

  // Listen for config changes
  window.addEventListener('cartora:config-changed', () => {
    initClient();
  });

  document.addEventListener('DOMContentLoaded', () => {
    initClient();
  });

  window.CartoraSupabase = {
  getClient: () => client,
  getStatus: () => ({ ...connectionState }),
  testConnection: testConnection,
  reconnect: initClient,
  /**
   * Returns the current mode: 'supabase' if configured, otherwise 'demo'.
   */
  getMode: () => connectionState.isConfigured ? 'supabase' : 'demo',
  /**
   * Returns true if Supabase is configured (credentials present).
   */
  isConfigured: () => connectionState.isConfigured
};
    getClient: () => client,
    getStatus: () => ({ ...connectionState }),
    testConnection: testConnection,
    reconnect: initClient
  };
})();
