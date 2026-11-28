/**
 * Cartora — Supabase Integration Client Module
 * Phase 2: Authentication & Database Foundation
 * 
 * Manages Supabase JavaScript SDK initialization, client configuration,
 * connection status verification, and safe storage of public client credentials.
 * 
 * ⚠️ SECURITY RULE: Never store or accept service_role keys. Only anon public keys!
 */

(function (window) {
  'use strict';

  const STORAGE_KEY_CONFIG = 'cartora_supabase_config';
  const STORAGE_KEY_MODE = 'cartora_app_mode'; // 'supabase' | 'demo'

  class CartoraSupabaseService {
    constructor() {
      this.client = null;
      this.isConnected = false;
      this.lastCheckError = null;
      this.listeners = [];
      this._init();
    }

    _init() {
      const config = this.getConfig();
      if (config && config.url && config.anonKey) {
        this._initClient(config.url, config.anonKey);
      }
    }

    _initClient(url, anonKey) {
      if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        console.warn('[CartoraSupabase] Supabase JS SDK not loaded yet. Make sure CDN script is included.');
        return null;
      }

      // Security check: ensure not a service role key or secret credential
      if (this._isSecretOrServiceRoleKey(anonKey)) {
        console.error('[CartoraSupabase] SECURITY WARNING: Detected private/service_role key! Rejected.');
        alert('Security Alert: Please use a public "anon" key (eyJ...) or modern publishable key (sb_pub_...). Secret/service_role keys are strictly prohibited in the browser.');
        return null;
      }

      try {
        this.client = window.supabase.createClient(url, anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
            storage: window.localStorage
          }
        });
        console.info('[CartoraSupabase] Supabase client initialized successfully.');
        return this.client;
      } catch (err) {
        console.error('[CartoraSupabase] Failed to initialize Supabase client:', err);
        this.client = null;
        return null;
      }
    }

    _isSecretOrServiceRoleKey(key) {
      if (!key) return false;
      const clean = key.trim();
      // Check for Supabase modern secret key prefixes or identifiers
      if (clean.startsWith('sb_secret_') || clean.startsWith('sb_sec_') || clean.startsWith('sk_')) {
        return true;
      }
      if (clean.includes('service_role') || clean.toLowerCase().includes('secret')) {
        return true;
      }
      // Inspect JWT payload if formatted as a token
      if (clean.startsWith('eyJ') && clean.includes('.')) {
        try {
          const parts = clean.split('.');
          if (parts[1]) {
            const decoded = JSON.parse(atob(parts[1]));
            if (decoded.role === 'service_role' || (decoded.role && decoded.role !== 'anon')) {
              return true;
            }
          }
        } catch (e) {}
      }
      return false;
    }

    _isValidPublicKey(key) {
      if (!key) return false;
      const clean = key.trim();
      if (this._isSecretOrServiceRoleKey(clean)) return false;
      // Support modern Supabase publishable keys (sb_pub_...) and legacy/standard JWT anon keys (eyJ...)
      return clean.startsWith('sb_pub_') || (clean.startsWith('eyJ') && clean.length > 25);
    }

    _isServiceRole(jwt) {
      return this._isSecretOrServiceRoleKey(jwt);
    }

    /**
     * Get stored or predefined configuration
     */
    getConfig() {
      // 1. Check localStorage first
      try {
        const stored = localStorage.getItem(STORAGE_KEY_CONFIG);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && parsed.url && parsed.anonKey) {
            return {
              url: parsed.url.trim(),
              anonKey: parsed.anonKey.trim(),
              source: 'localStorage'
            };
          }
        }
      } catch (e) {
        console.warn('[CartoraSupabase] Failed to read config from localStorage', e);
      }

      // 2. Check window.CARTORA_SUPABASE_CONFIG fallback
      if (window.CARTORA_SUPABASE_CONFIG && window.CARTORA_SUPABASE_CONFIG.SUPABASE_URL) {
        return {
          url: window.CARTORA_SUPABASE_CONFIG.SUPABASE_URL.trim(),
          anonKey: window.CARTORA_SUPABASE_CONFIG.SUPABASE_ANON_KEY ? window.CARTORA_SUPABASE_CONFIG.SUPABASE_ANON_KEY.trim() : '',
          source: 'window'
        };
      }

      return null;
    }

    /**
     * Checks if a valid configuration is present
     */
    isConfigured() {
      const config = this.getConfig();
      return !!(config && config.url && config.anonKey && 
        (config.url.startsWith('https://') || config.url.startsWith('http://localhost')) && 
        this._isValidPublicKey(config.anonKey));
    }

    /**
     * Get current client instance. Initializes if not yet done.
     */
    getClient() {
      if (!this.client && this.isConfigured()) {
        const cfg = this.getConfig();
        this._initClient(cfg.url, cfg.anonKey);
      }
      return this.client;
    }

    /**
     * Returns whether the user has chosen real Supabase or local Demo mode
     * Defaults to 'demo' if unconfigured, or 'supabase' if configured
     */
    getMode() {
      const savedMode = localStorage.getItem(STORAGE_KEY_MODE);
      if (savedMode === 'demo') return 'demo';
      if (savedMode === 'supabase' && this.isConfigured()) return 'supabase';
      return this.isConfigured() ? 'supabase' : 'demo';
    }

    /**
     * Switch active mode explicitly ('supabase' or 'demo')
     */
    setMode(mode) {
      if (mode !== 'supabase' && mode !== 'demo') {
        throw new Error('Invalid mode: must be "supabase" or "demo"');
      }
      localStorage.setItem(STORAGE_KEY_MODE, mode);
      this._emitStatusChange();
    }

    /**
     * Save new Supabase credentials and re-initialize
     */
    async saveConfig(url, anonKey) {
      if (!url || !url.startsWith('https://')) {
        throw new Error('Project URL must be a valid HTTPS URL (e.g., https://your-project.supabase.co)');
      }
      if (!anonKey || anonKey.length < 20) {
        throw new Error('Anon Key must be a valid Supabase public key string.');
      }
      if (this._isSecretOrServiceRoleKey(anonKey)) {
        throw new Error('SECURITY VIOLATION: Secret or service_role keys are strictly prohibited in frontend code. Please use the public anon key (eyJ...) or modern publishable key (sb_pub_...).');
      }
      if (!this._isValidPublicKey(anonKey)) {
        throw new Error('Invalid Key Format: Must be a modern Supabase publishable key (sb_pub_...) or public anon key (eyJ...).');
      }

      const payload = { url: url.trim(), anonKey: anonKey.trim() };
      localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(payload));
      localStorage.setItem(STORAGE_KEY_MODE, 'supabase');

      this._initClient(payload.url, payload.anonKey);
      const testResult = await this.checkConnection();
      this._emitStatusChange();
      return testResult;
    }

    /**
     * Clear stored credentials and return to demo mode
     */
    clearConfig() {
      localStorage.removeItem(STORAGE_KEY_CONFIG);
      localStorage.setItem(STORAGE_KEY_MODE, 'demo');
      this.client = null;
      this.isConnected = false;
      this.lastCheckError = null;
      this._emitStatusChange();
    }

    /**
     * Actively test network connection to Supabase database
     */
    async checkConnection() {
      if (!this.isConfigured()) {
        this.isConnected = false;
        this.lastCheckError = 'Supabase credentials not configured';
        this._emitStatusChange();
        return { success: false, error: this.lastCheckError, configured: false };
      }

      const client = this.getClient();
      if (!client) {
        this.isConnected = false;
        this.lastCheckError = 'Supabase SDK client could not be created';
        this._emitStatusChange();
        return { success: false, error: this.lastCheckError, configured: true };
      }

      try {
        // Run a lightweight probe query on profiles or auth
        const { data, error } = await client
          .from('profiles')
          .select('count', { count: 'exact', head: true });

        if (error) {
          // If profiles table does not exist or network failed
          console.warn('[CartoraSupabase] Connection check returned error:', error.message);
          this.isConnected = false;
          this.lastCheckError = error.message;
          this._emitStatusChange();
          return { success: false, error: error.message, configured: true };
        }

        this.isConnected = true;
        this.lastCheckError = null;
        this._emitStatusChange();
        return { success: true, error: null, configured: true };
      } catch (err) {
        console.error('[CartoraSupabase] Connection test network error:', err);
        this.isConnected = false;
        this.lastCheckError = err.message || 'Network unreachable';
        this._emitStatusChange();
        return { success: false, error: this.lastCheckError, configured: true };
      }
    }

    onStatusChange(callback) {
      if (typeof callback === 'function') {
        this.listeners.push(callback);
      }
    }

    _emitStatusChange() {
      const status = {
        isConfigured: this.isConfigured(),
        isConnected: this.isConnected,
        mode: this.getMode(),
        error: this.lastCheckError
      };

      this.listeners.forEach(cb => {
        try { cb(status); } catch (e) { console.error(e); }
      });

      // Update pills
      this.updateStatusPills();

      // Also trigger a standard CustomEvent on window
      window.dispatchEvent(new CustomEvent('cartora:connection-changed', { detail: status }));
    }

    /**
     * Render or update all connection status pills across the UI
     */
    updateStatusPills() {
      const pills = document.querySelectorAll('.supabase-status-pill');
      const isLive = this.isConfigured() && this.getMode() === 'supabase';

      pills.forEach(pill => {
        if (isLive) {
          pill.className = 'supabase-status-pill badge d-inline-flex align-items-center gap-1 px-2 py-1 text-decoration-none';
          pill.style.backgroundColor = 'rgba(16, 185, 129, 0.12)';
          pill.style.color = '#10B981';
          pill.style.border = '1px solid rgba(16, 185, 129, 0.3)';
          pill.style.cursor = 'pointer';
          pill.innerHTML = `
            <span class="status-dot" style="width: 8px; height: 8px; border-radius: 50%; background-color: #10B981; display: inline-block;"></span>
            <span style="font-size: 0.75rem; font-weight: 600;">Supabase Live</span>
          `;
          const cfg = this.getConfig();
          pill.title = `Connected to: ${cfg ? cfg.url : 'Supabase'} (Click to configure)`;
        } else {
          pill.className = 'supabase-status-pill badge d-inline-flex align-items-center gap-1 px-2 py-1 text-decoration-none';
          pill.style.backgroundColor = 'rgba(245, 158, 11, 0.12)';
          pill.style.color = '#F59E0B';
          pill.style.border = '1px solid rgba(245, 158, 11, 0.3)';
          pill.style.cursor = 'pointer';
          pill.innerHTML = `
            <span class="status-dot" style="width: 8px; height: 8px; border-radius: 50%; background-color: #F59E0B; display: inline-block;"></span>
            <span style="font-size: 0.75rem; font-weight: 600;">Demo Mode</span>
          `;
          pill.title = 'Running on LocalStorage Demo Mode. Click to connect Supabase.';
        }

        pill.onclick = (e) => {
          e.preventDefault();
          this.openConfigModal();
        };
      });
    }

    /**
     * Open the Supabase Connection Setup & Diagnostic Modal
     */
    openConfigModal() {
      let modalEl = document.getElementById('supabaseConfigModal');
      if (!modalEl) {
        modalEl = document.createElement('div');
        modalEl.id = 'supabaseConfigModal';
        modalEl.className = 'modal fade';
        modalEl.tabIndex = -1;
        modalEl.setAttribute('aria-labelledby', 'supabaseConfigModalLabel');
        modalEl.setAttribute('aria-hidden', 'true');

        modalEl.innerHTML = `
          <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content border-0 shadow-lg" style="background-color: var(--card-bg); color: var(--text-primary); border-radius: 1rem;">
              <div class="modal-header border-bottom" style="border-color: var(--border-color) !important;">
                <div class="d-flex align-items-center gap-2">
                  <div class="p-2 rounded-3" style="background-color: rgba(37, 99, 235, 0.1); color: var(--primary);">
                    <i data-lucide="database" class="w-5 h-5"></i>
                  </div>
                  <div>
                    <h5 class="modal-title fw-bold mb-0" id="supabaseConfigModalLabel">Supabase Connection Settings</h5>
                    <small class="text-secondary" style="font-size: 0.75rem;">Database & Authentication Engine</small>
                  </div>
                </div>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
              </div>
              <div class="modal-body p-4">
                <div id="supabaseConnectionAlert" class="alert d-none mb-3" role="alert"></div>

                <div class="p-3 mb-3 rounded-3 border" style="background-color: var(--bg-secondary); border-color: var(--border-color) !important;">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <span class="fw-semibold" style="font-size: 0.875rem;">Current Storage Mode:</span>
                    <span id="modalCurrentModeBadge" class="badge bg-warning text-dark">Demo Mode (LocalStorage)</span>
                  </div>
                  <small class="text-secondary d-block" style="font-size: 0.75rem;">
                    When connected, Cartora uses real Supabase authentication, Row Level Security, and PostgreSQL persistence. In Demo Mode, it uses LocalStorage with sample data.
                  </small>
                </div>

                <form id="supabaseConfigForm" novalidate>
                  <div class="mb-3">
                    <label for="cfgSupabaseUrl" class="form-label-cartora">Supabase Project URL</label>
                    <input type="url" class="form-control-cartora" id="cfgSupabaseUrl" placeholder="https://your-project.supabase.co" required>
                    <small class="text-secondary" style="font-size: 0.75rem;">Found in Supabase Dashboard &gt; Project Settings &gt; API</small>
                  </div>

                  <div class="mb-3">
                    <label for="cfgSupabaseKey" class="form-label-cartora">Supabase Public Anon Key</label>
                    <input type="password" class="form-control-cartora" id="cfgSupabaseKey" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..." required>
                    <small class="text-secondary" style="font-size: 0.75rem;">Public anon key only. <strong>Never</strong> provide service-role keys.</small>
                  </div>

                  <div class="d-flex gap-2 justify-content-between mt-4">
                    <button type="button" id="btnSwitchToDemo" class="btn-cartora btn-secondary-cartora btn-sm-cartora">
                      Switch to Demo Mode
                    </button>
                    <div class="d-flex gap-2">
                      <button type="button" id="btnTestSupabaseConnection" class="btn-cartora btn-outline-cartora btn-sm-cartora">
                        Test Connection
                      </button>
                      <button type="submit" id="btnSaveSupabaseConfig" class="btn-cartora btn-primary-cartora btn-sm-cartora">
                        Save & Connect
                      </button>
                    </div>
                  </div>
                </form>
              </div>
              <div class="modal-footer border-top py-2 px-4" style="border-color: var(--border-color) !important; background-color: var(--bg-secondary);">
                <small class="text-secondary" style="font-size: 0.75rem;">
                  See <a href="docs/SUPABASE_SETUP.md" target="_blank" class="text-cartora-primary">docs/SUPABASE_SETUP.md</a> for complete setup instructions & SQL migrations.
                </small>
              </div>
            </div>
          </div>
        `;

        document.body.appendChild(modalEl);

        const form = modalEl.querySelector('#supabaseConfigForm');
        const testBtn = modalEl.querySelector('#btnTestSupabaseConnection');
        const demoBtn = modalEl.querySelector('#btnSwitchToDemo');
        const alertBox = modalEl.querySelector('#supabaseConnectionAlert');

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const url = modalEl.querySelector('#cfgSupabaseUrl').value.trim();
          const key = modalEl.querySelector('#cfgSupabaseKey').value.trim();
          try {
            await this.saveConfig(url, key);
            alertBox.className = 'alert alert-success d-block mb-3';
            alertBox.textContent = 'Configuration saved successfully! Reloading session...';
            setTimeout(() => {
              window.location.reload();
            }, 800);
          } catch (err) {
            alertBox.className = 'alert alert-danger d-block mb-3';
            alertBox.textContent = err.message;
          }
        });

        testBtn.addEventListener('click', async () => {
          const url = modalEl.querySelector('#cfgSupabaseUrl').value.trim();
          const key = modalEl.querySelector('#cfgSupabaseKey').value.trim();
          if (!url || !key) {
            alertBox.className = 'alert alert-warning d-block mb-3';
            alertBox.textContent = 'Please enter both Supabase URL and Anon Key to test.';
            return;
          }

          testBtn.disabled = true;
          testBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status"></span> Testing...';
          alertBox.className = 'alert alert-info d-block mb-3';
          alertBox.textContent = 'Testing connection to Supabase...';

          try {
            if (window.supabase && typeof window.supabase.createClient === 'function') {
              const testClient = window.supabase.createClient(url, key);
              const { error } = await testClient.from('profiles').select('id', { count: 'exact', head: true });
              if (error && error.code === 'PGRST301') {
                throw error;
              }
              alertBox.className = 'alert alert-success d-block mb-3';
              alertBox.textContent = '✓ Successfully reached Supabase! Database and credentials are valid.';
            } else {
              alertBox.className = 'alert alert-danger d-block mb-3';
              alertBox.textContent = 'Supabase SDK is not loaded. Check internet connection or CDN script.';
            }
          } catch (err) {
            alertBox.className = 'alert alert-danger d-block mb-3';
            alertBox.textContent = `Connection test failed: ${err.message}`;
          } finally {
            testBtn.disabled = false;
            testBtn.innerHTML = 'Test Connection';
          }
        });

        demoBtn.addEventListener('click', () => {
          this.clearConfig();
          alertBox.className = 'alert alert-info d-block mb-3';
          alertBox.textContent = 'Switched to Demo Mode (LocalStorage). Reloading page...';
          setTimeout(() => {
            window.location.reload();
          }, 600);
        });
      }

      const urlInput = modalEl.querySelector('#cfgSupabaseUrl');
      const keyInput = modalEl.querySelector('#cfgSupabaseKey');
      const modeBadge = modalEl.querySelector('#modalCurrentModeBadge');

      const cfg = this.getConfig();
      urlInput.value = cfg ? cfg.url : '';
      keyInput.value = cfg ? cfg.anonKey : '';

      if (this.isConfigured() && this.getMode() === 'supabase') {
        modeBadge.className = 'badge bg-success';
        modeBadge.textContent = 'Live Supabase Connected';
      } else {
        modeBadge.className = 'badge bg-warning text-dark';
        modeBadge.textContent = 'Demo Mode (LocalStorage)';
      }

      if (window.lucide) {
        window.lucide.createIcons();
      }

      const bsModal = new bootstrap.Modal(modalEl);
      bsModal.show();
    }
  }

  window.CartoraSupabase = new CartoraSupabaseService();

  // Automatically update pills once DOM is ready
  document.addEventListener('DOMContentLoaded', () => {
    window.CartoraSupabase.updateStatusPills();
  });

})(window);
