/**
 * CARTORA — SUPABASE CONFIGURATION LOADER
 * Manages runtime credentials, storage persistence, and connection detection
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'cartora_custom_supabase_config';

  // Check if credentials are saved in localStorage
  function getStoredConfig() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }

  // Pre-configured window config (from supabase-config.js if populated by developer)
  const windowConfig = window.CARTORA_SUPABASE_CONFIG || {};
  const storedConfig = getStoredConfig() || {};

  const effectiveUrl = (storedConfig.url || windowConfig.url || '').trim();
  const effectiveKey = (storedConfig.anonKey || windowConfig.anonKey || '').trim();

  // Validate if provided credentials are real rather than placeholders
  const isPlaceholder = (val) => {
    if (!val) return true;
    return val.includes('YOUR_PROJECT_ID') || 
           val.includes('YOUR_SUPABASE_ANON') || 
           val === 'placeholder' ||
           val.length < 15;
  };

  const isConfigured = !isPlaceholder(effectiveUrl) && !isPlaceholder(effectiveKey);

  window.CartoraConfig = {
    url: effectiveUrl,
    anonKey: effectiveKey,
    isConfigured: isConfigured,

    getCredentials() {
      return {
        url: this.url,
        anonKey: this.anonKey,
        isConfigured: this.isConfigured
      };
    },

    saveCredentials(url, anonKey) {
      if (!url || !anonKey) {
        throw new Error('Both Supabase Project URL and Anon Public Key are required.');
      }
      const cleanUrl = url.trim().replace(/\/+$/, '');
      const cleanKey = anonKey.trim();

      const config = { url: cleanUrl, anonKey: cleanKey };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      this.url = cleanUrl;
      this.anonKey = cleanKey;
      this.isConfigured = true;

      window.dispatchEvent(new CustomEvent('cartora:config-changed', { detail: config }));
      return true;
    },

    clearCredentials() {
      localStorage.removeItem(STORAGE_KEY);
      this.url = '';
      this.anonKey = '';
      this.isConfigured = false;
      window.dispatchEvent(new CustomEvent('cartora:config-changed', { detail: { isConfigured: false } }));
    }
  };
})();
