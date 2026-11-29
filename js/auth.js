/**
 * Cartora Ã¢â‚¬â€ Authentication Service Module
 * Phase 2: Authentication & Database Foundation
 * 
 * Handles real Supabase authentication:
 * - Email & Password Sign Up (with profile metadata & default INR currency)
 * - Email & Password Sign In
 * - Anonymous Guest Authentication
 * - Guest-to-Permanent Account Upgrade
 * - Password Recovery & Reset
 * - Automatic Session Restoration & Persistence
 * - Route Protection & Auth Guards
 * - Clear Demo Mode vs. Production Separation
 */

(function (window) {
  'use strict';

  const DEMO_USER = {
    id: 'demo-user-alex-rivera',
    email: 'alex.rivera@cartora.demo',
    user_metadata: {
      full_name: 'Alex Rivera',
      avatar_initials: 'AR',
      preferred_currency: 'INR',
      theme_preference: 'light'
    },
    is_demo: true,
    created_at: '2026-01-15T08:00:00Z'
  };

  class CartoraAuthService {
    constructor() {
      this.currentSession = null;
      this.currentUser = null;
      this.currentProfile = null;
      this.isInitialized = false;
      this.authStateListeners = [];

      this._init();
    }

    async _init() {
      const mode = window.CartoraSupabase ? window.CartoraSupabase.getMode() : 'demo';

      if (mode === 'supabase' && window.CartoraSupabase.isConfigured()) {
        const client = window.CartoraSupabase.getClient();
        if (client) {
          try {
            // Restore existing session
            const { data: { session }, error } = await client.auth.getSession();
            if (session && !error) {
              this.currentSession = session;
              this.currentUser = session.user;
              await this._fetchUserProfile(session.user.id);
            }

            // Listen for Supabase auth state transitions
            client.auth.onAuthStateChange(async (event, session) => {
              console.info('[CartoraAuth] Auth state changed:', event);
              this.currentSession = session;
              this.currentUser = session ? session.user : null;

              if (session && session.user) {
                await this._fetchUserProfile(session.user.id);
              } else {
                this.currentProfile = null;
              }

              this._notifyListeners(event);
            });
          } catch (err) {
            console.error('[CartoraAuth] Session restoration failed:', err);
          }
        }
      } else if (this.isDemoMode()) {
        // In Demo Mode: check if user is in demo mode session
        this._initDemoSession();
      }

      this.isInitialized = true;
      this._notifyListeners('INITIALIZED');
    }

    _initDemoSession() {
      this.currentSession = null;
      this.currentUser = null;
      this.currentProfile = null;
      try {
        const email = sessionStorage.getItem('cartora_demo_current_email');
        const raw = email && localStorage.getItem('cartora_demo_user_' + email);
        const user = raw ? JSON.parse(raw) : JSON.parse(sessionStorage.getItem('cartora_demo_guest') || 'null');
        if (!user || !user.id) return;
        this.currentUser = user;
        this.currentProfile = { id: user.id, email: user.email, ...user.user_metadata, is_guest: !!user.is_guest, created_at: user.created_at };
      } catch (err) { console.warn('[CartoraAuth] Demo session restoration failed:', err); }
    }

    /**
     * Fetch user profile from public.profiles table
     */
    async _fetchUserProfile(userId) {
      const client = window.CartoraSupabase.getClient();
      if (!client) return null;

      try {
        const { data, error } = await client
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .single();

        if (error) {
          console.warn('[CartoraAuth] Could not fetch profile from public.profiles:', error.message);
          // Fallback to auth metadata
          if (this.currentUser) {
            this.currentProfile = {
              id: this.currentUser.id,
              full_name: this.currentUser.user_metadata?.full_name || this.currentUser.email?.split('@')[0] || 'User',
              email: this.currentUser.email,
              avatar_initials: (this.currentUser.user_metadata?.full_name || 'U').substring(0, 2).toUpperCase(),
              preferred_currency: this.currentUser.user_metadata?.preferred_currency || 'INR',
              theme_preference: this.currentUser.user_metadata?.theme_preference || 'light',
              is_guest: this.currentUser.is_anonymous || false,
              created_at: this.currentUser.created_at
            };
          }
          return this.currentProfile;
        }

        this.currentProfile = data;
        return data;
      } catch (err) {
        console.error('[CartoraAuth] Error fetching profile:', err);
        return null;
      }
    }

    /**
     * Check if currently in Demo Mode
     */
    getMode() {
      return this.isDemoMode() ? 'demo' : 'supabase';
    }

    isDemoMode() {
      // Allow local demo mode on hosted website.
      if (!window.CartoraSupabase) return true;
      return window.CartoraSupabase.getMode() === 'demo' || !window.CartoraSupabase.isConfigured();
    }


    /**
     * Check if a user is authenticated (either in Supabase or active in Demo)
     */
    isAuthenticated() {
      if (this.isDemoMode()) {
        return !!this.currentUser;
      }
      return !!(this.currentSession && this.currentUser);
    }

    /**
     * Get current authenticated user
     */
    getUser() {
      return this.currentUser;
    }

    /**
     * Get current profile data
     */
    getProfile() {
      return this.currentProfile;
    }

    /**
     * Get current auth session
     */
    getSession() {
      return this.currentSession;
    }

    /**
     * Sign Up with Email and Password
     */
    async signUp({ email, password, fullName, preferredCurrency = 'INR', theme = 'light' }) {
      if (this.isDemoMode()) {
        // Demo sign up simulation with per-email persistence
        const initials = fullName
          ? fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
          : 'US';

        const demoUser = {
          id: 'demo-user-' + (window.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)),
          email: email.trim(),
          user_metadata: {
            full_name: fullName.trim(),
            avatar_initials: initials,
            preferred_currency: preferredCurrency,
            theme_preference: theme
          },
          is_demo: true,
          created_at: new Date().toISOString()
        };

        this.currentUser = demoUser;
        this.currentProfile = {
          id: demoUser.id,
          full_name: fullName.trim(),
          email: email.trim(),
          avatar_initials: initials,
          preferred_currency: preferredCurrency,
          theme_preference: theme,
          is_guest: false,
          created_at: demoUser.created_at
        };

        // Persist demo user keyed by email for future logins (tabÃ¢â‚¬â€˜specific via localStorage)
        try {
          localStorage.setItem('cartora_demo_user_' + email.trim(), JSON.stringify(demoUser));
        } catch (e) { console.warn('[CartoraAuth] Demo user persistence failed:', e); }

        // Remember which email is active in this tab (sessionStorage for tabÃ¢â‚¬â€˜specific session)
        sessionStorage.removeItem('cartora_demo_guest');
        sessionStorage.setItem('cartora_demo_current_email', email.trim());
        localStorage.setItem('cartora_demo_logged_in', 'true');
        this._notifyListeners('SIGNED_IN');
        return { success: true, user: demoUser, session: null, message: 'Signed up in Demo Mode' };
      }

      const client = window.CartoraSupabase.getClient();
      if (!client) {
        throw new Error('Supabase client is not available. Please verify your configuration.');
      }

      const initials = fullName
        ? fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
        : 'US';

      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password: password,
        options: {
          data: {
            full_name: fullName.trim(),
            avatar_initials: initials,
            preferred_currency: preferredCurrency,
            theme_preference: theme
          },
          emailRedirectTo: window.location.origin + '/dashboard.html'
        }
      });

      if (error) {
        throw error;
      }

      this.currentUser = data.user;
      this.currentSession = data.session;

      const needsEmailVerification = data.user && !data.session;

      return {
        success: true,
        user: data.user,
        session: data.session,
        needsEmailVerification: needsEmailVerification,
        message: needsEmailVerification
          ? 'Registration successful! Please check your email to verify your account.'
          : 'Welcome to Cartora!'
      };
    }

    /**
     * Sign In with Email and Password
     */
    async signIn({ email, password, remember = true }) {
      if (this.isDemoMode()) {
        // Attempt to load persisted demo user for this email
        const stored = localStorage.getItem('cartora_demo_user_' + email.trim());
        if (stored) {
          const demoUser = JSON.parse(stored);
          this.currentUser = demoUser;
          // Optionally fetch profile (same as demoUser data)
          this.currentProfile = {
            id: demoUser.id,
            full_name: demoUser.user_metadata.full_name,
            email: demoUser.email,
            avatar_initials: demoUser.user_metadata.avatar_initials,
            preferred_currency: demoUser.user_metadata.preferred_currency,
            theme_preference: demoUser.user_metadata.theme_preference,
            is_guest: false,
            created_at: demoUser.created_at
          };
          // Save tabÃ¢â‚¬â€˜specific session info
          sessionStorage.removeItem('cartora_demo_guest');
        sessionStorage.setItem('cartora_demo_current_email', email.trim());
          localStorage.setItem('cartora_demo_logged_in', 'true');
          this._notifyListeners('SIGNED_IN');
          return { success: true, user: demoUser, isDemo: true };
        } else {
          // No stored user Ã¢â‚¬â€œ fall back to creating a new demo user (signUp behavior)
          const demoNames = {
  'alex.rivera@cartora.demo': 'Alex Rivera',
  'sarah.wilson@cartora.demo': 'Sarah Wilson'
};

const demoName = demoNames[email.trim().toLowerCase()] || email.split('@')[0];

return this.signUp({
  email,
  password: '',
  fullName: demoName
});
        }
      }

      const client = window.CartoraSupabase.getClient();
      if (!client) {
        throw new Error('Supabase is not configured. Please switch to Demo Mode or enter Supabase credentials.');
      }

      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password: password
      });

      if (error) {
        throw error;
      }

      this.currentUser = data.user;
      this.currentSession = data.session;
      await this._fetchUserProfile(data.user.id);
      this._notifyListeners('SIGNED_IN');

      return { success: true, user: data.user, session: data.session };
    }

    /**
     * Sign In as Anonymous Guest
     */
    async signInAsGuest() {
      if (this.isDemoMode()) {
        const guestUser = {
          id: 'demo-guest-' + Math.floor(Math.random() * 8999 + 1000),
          email: 'guest@cartora.demo',
          user_metadata: {
            full_name: 'Guest Shopper',
            avatar_initials: 'GS',
            preferred_currency: 'INR',
            theme_preference: 'light'
          },
          is_demo: true,
          is_guest: true,
          created_at: new Date().toISOString()
        };

        this.currentUser = guestUser;
        this.currentProfile = {
          id: guestUser.id,
          full_name: 'Guest Shopper',
          email: 'guest@cartora.demo',
          avatar_initials: 'GS',
          preferred_currency: 'INR',
          theme_preference: 'light',
          is_guest: true,
          created_at: guestUser.created_at
        };

        sessionStorage.removeItem('cartora_demo_current_email');
        sessionStorage.setItem('cartora_demo_guest', JSON.stringify(guestUser));
        this._notifyListeners('SIGNED_IN');
        return { success: true, user: guestUser, isGuest: true };
      }

      const client = window.CartoraSupabase.getClient();
      if (!client) {
        throw new Error('Supabase client unavailable');
      }

      const { data, error } = await client.auth.signInAnonymously();
      if (error) {
        throw error;
      }

      this.currentUser = data.user;
      this.currentSession = data.session;
      await this._fetchUserProfile(data.user.id);
      this._notifyListeners('SIGNED_IN');

      return { success: true, user: data.user, session: data.session, isGuest: true };
    }

    /**
     * Upgrade Anonymous Guest to full Permanent Email Account
     */
    async upgradeGuestAccount({ email, password, fullName }) {
      if (this.isDemoMode()) {
        return this.signUp({ email, password, fullName });
      }

      const client = window.CartoraSupabase.getClient();
      if (!client || !this.currentUser) {
        throw new Error('No active guest session to upgrade');
      }

      const initials = fullName
        ? fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
        : 'US';

      const { data, error } = await client.auth.updateUser({
        email: email.trim(),
        password: password,
        data: {
          full_name: fullName.trim(),
          avatar_initials: initials
        }
      });

      if (error) {
        throw error;
      }

      // Also update profiles table
      await client.from('profiles').update({
        full_name: fullName.trim(),
        avatar_initials: initials,
        email: email.trim(),
        is_guest: false,
        updated_at: new Date().toISOString()
      }).eq('id', this.currentUser.id);

      this.currentUser = data.user;
      await this._fetchUserProfile(this.currentUser.id);
      this._notifyListeners('USER_UPDATED');

      return { success: true, user: data.user };
    }

    /**
     * Send Password Reset Email
     */
    async resetPasswordForEmail(email) {
      if (this.isDemoMode()) {
        return {
          success: true,
          message: 'Demo Mode: Password reset email simulated for ' + email
        };
      }

      const client = window.CartoraSupabase.getClient();
      if (!client) {
        throw new Error('Supabase client unavailable');
      }

      const resetUrl = window.location.origin + '/reset-password.html';
      const { data, error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: resetUrl
      });

      if (error) {
        throw error;
      }

      return {
        success: true,
        message: 'Password reset link sent! Check your email inbox.'
      };
    }

    /**
     * Update Password with new password
     */
    async updatePassword(newPassword) {
      if (this.isDemoMode()) {
        return { success: true, message: 'Demo Mode: Password updated successfully.' };
      }

      const client = window.CartoraSupabase.getClient();
      if (!client) {
        throw new Error('Supabase client unavailable');
      }

      const { data, error } = await client.auth.updateUser({
        password: newPassword
      });

      if (error) {
        throw error;
      }

      return { success: true, user: data.user, message: 'Password updated successfully!' };
    }

    /**
     * Sign Out
     */
    async signOut() {
      if (this.isDemoMode()) {
        sessionStorage.removeItem('cartora_demo_current_email');
        sessionStorage.removeItem('cartora_demo_guest');
        this.currentSession = null;
        this.currentUser = null;
        this.currentProfile = null;
        this._notifyListeners('SIGNED_OUT');
        return { success: true };
      }

      const client = window.CartoraSupabase.getClient();
      if (client) {
        try {
          await client.auth.signOut();
        } catch (err) {
          console.warn('[CartoraAuth] SignOut error:', err);
        }
      }

      this.currentSession = null;
      this.currentUser = null;
      this.currentProfile = null;
      this._notifyListeners('SIGNED_OUT');

      return { success: true };
    }

    /**
     * Route Protection Guard
     * Call this at the start of protected pages (dashboard.html, room.html)
     */
    requireAuth(options = {}) {
      if (!this.isAuthenticated()) {
        const currentUrl = encodeURIComponent(window.location.pathname + window.location.search);
        const redirectTarget = options.redirectTo || `login.html?redirect=${currentUrl}`;
        console.warn('[CartoraAuth] Unauthorized access to protected route. Redirecting to:', redirectTarget);
        window.location.href = redirectTarget;
        return false;
      }

      return true;
    }

    onAuthStateChange(callback) {
      if (typeof callback === 'function') {
        this.authStateListeners.push(callback);
      }
    }

    _notifyListeners(event) {
      const state = {
        event: event,
        isAuthenticated: this.isAuthenticated(),
        user: this.currentUser,
        profile: this.currentProfile,
        isDemo: this.isDemoMode()
      };

      this.authStateListeners.forEach(cb => {
        try { cb(state); } catch (e) { console.error(e); }
      });

      window.dispatchEvent(new CustomEvent('cartora:auth-changed', { detail: state }));
    }
  }

  window.CartoraAuth = new CartoraAuthService();

})(window);
