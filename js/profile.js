/**
 * Cartora — User Profile Management Service
 * Phase 2: Authentication & Database Foundation
 * 
 * Manages user profile data, preferred currency, theme preference,
 * notification settings, avatar initials, and secure updates via Supabase RLS.
 */

(function (window) {
  'use strict';

  class CartoraProfileService {
    constructor() {
      this.currentProfile = null;
    }

    /**
     * Get current user profile (from Supabase or local Demo state)
     */
    async getProfile() {
      if (window.CartoraAuth) {
        const profile = window.CartoraAuth.getProfile();
        if (profile) return profile;
      }

      const user = window.CartoraAuth ? window.CartoraAuth.getUser() : null;
      if (!user) return null;

      if (!window.CartoraAuth.isDemoMode()) {
        const client = window.CartoraSupabase.getClient();
        if (client) {
          const { data, error } = await client
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .single();

          if (!error && data) {
            this.currentProfile = data;
            return data;
          }
        }
      }

      // Demo fallback
      return {
        id: user.id,
        full_name: user.user_metadata?.full_name || 'User',
        email: user.email || '',
        avatar_initials: user.user_metadata?.avatar_initials || 'US',
        preferred_currency: user.user_metadata?.preferred_currency || 'INR',
        theme_preference: user.user_metadata?.theme_preference || 'light',
        notification_preferences: {
          email_item_added: true,
          email_budget_warning: true,
          email_approvals: true,
          browser_push: false
        },
        is_guest: user.is_guest || false,
        created_at: user.created_at || new Date().toISOString()
      };
    }

    /**
     * Update user profile information securely
     */
    async updateProfile({ fullName, preferredCurrency, themePreference, notificationPreferences }) {
      const user = window.CartoraAuth ? window.CartoraAuth.getUser() : null;
      if (!user) {
        throw new Error('No active user session to update.');
      }

      const initials = fullName
        ? fullName.trim().split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
        : 'US';

      // 1. Update in Supabase if in real mode
      if (!window.CartoraAuth.isDemoMode()) {
        const client = window.CartoraSupabase.getClient();
        if (!client) {
          throw new Error('Supabase client unavailable.');
        }

        const updatePayload = {
          full_name: fullName.trim(),
          avatar_initials: initials,
          preferred_currency: preferredCurrency || 'INR',
          theme_preference: themePreference || 'light',
          updated_at: new Date().toISOString()
        };

        if (notificationPreferences) {
          updatePayload.notification_preferences = notificationPreferences;
        }

        const { data, error } = await client
          .from('profiles')
          .update(updatePayload)
          .eq('id', user.id)
          .select()
          .single();

        if (error) {
          console.error('[CartoraProfile] Failed to update profile:', error);
          throw error;
        }

        // Also update Auth user metadata
        await client.auth.updateUser({
          data: {
            full_name: fullName.trim(),
            avatar_initials: initials,
            preferred_currency: preferredCurrency || 'INR',
            theme_preference: themePreference || 'light'
          }
        });

        this.currentProfile = data;
      } else {
        // Demo Mode update
        user.user_metadata = user.user_metadata || {};
        user.user_metadata.full_name = fullName.trim();
        user.user_metadata.avatar_initials = initials;
        user.user_metadata.preferred_currency = preferredCurrency || 'INR';
        user.user_metadata.theme_preference = themePreference || 'light';

        this.currentProfile = {
          id: user.id,
          full_name: fullName.trim(),
          email: user.email,
          avatar_initials: initials,
          preferred_currency: preferredCurrency || 'INR',
          theme_preference: themePreference || 'light',
          notification_preferences: notificationPreferences || {},
          is_guest: user.is_guest || false,
          created_at: user.created_at
        };
      }

      // Update global currency setting in window.setPreferredCurrency
      if (window.setPreferredCurrency && preferredCurrency) {
        window.setPreferredCurrency(preferredCurrency);
      }

      // Update theme if function exists
      if (window.setTheme && themePreference) {
        window.setTheme(themePreference);
      }

      // Trigger UI updates
      this.syncUI();
      window.dispatchEvent(new CustomEvent('cartora:profile-updated', { detail: this.currentProfile }));

      return { success: true, profile: this.currentProfile };
    }

    /**
     * Synchronize profile information across DOM elements
     */
    syncUI() {
      const user = window.CartoraAuth ? window.CartoraAuth.getUser() : null;
      const profile = (user && this.currentProfile?.id === user.id ? this.currentProfile : null) || (user ? {
        full_name: user.user_metadata?.full_name || 'User',
        email: user.email || '',
        avatar_initials: user.user_metadata?.avatar_initials || 'US'
      } : null);

      if (!profile) return;

      // Update avatars
      document.querySelectorAll('.user-avatar-initials, .user-avatar, .nav-user-avatar').forEach(el => {
        el.textContent = profile.avatar_initials || 'US';
      });

      // Update user names
      document.querySelectorAll('.user-display-name, .nav-user-name').forEach(el => {
        el.textContent = profile.full_name || 'User';
      });

      // Update user emails
      document.querySelectorAll('.user-display-email, .nav-user-email').forEach(el => {
        el.textContent = profile.email || '';
      });
    }

    /**
     * Render the Profile Management Modal into the DOM if not present
     */
    ensureProfileModal() {
      let modalEl = document.getElementById('userProfileModal');
      if (modalEl) return modalEl;

      modalEl = document.createElement('div');
      modalEl.id = 'userProfileModal';
      modalEl.className = 'modal fade';
      modalEl.tabIndex = -1;
      modalEl.setAttribute('aria-labelledby', 'userProfileModalLabel');
      modalEl.setAttribute('aria-hidden', 'true');

      modalEl.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content" style="background-color: var(--card-bg); border: 1px solid var(--border-color); border-radius: var(--radius-lg); box-shadow: var(--shadow-xl);">
            <div class="modal-header border-bottom pb-3" style="border-color: var(--border-color) !important;">
              <div class="d-flex align-items-center gap-2">
                <div class="avatar avatar-sm" style="background: var(--primary); color: #fff; font-weight: 700; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                  <span id="profileModalAvatarInitials">AR</span>
                </div>
                <div>
                  <h5 class="modal-title fw-bold mb-0" id="userProfileModalLabel" style="font-size: 1.125rem;">User Profile Settings</h5>
                  <span class="text-secondary small" id="profileModalSubtitle">Manage your personal settings and currency preference</span>
                </div>
              </div>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>

            <form id="userProfileForm" novalidate>
              <div class="modal-body py-4">
                <div id="profileAlertPlaceholder"></div>

                <!-- Account Status Banner -->
                <div class="p-3 mb-3 rounded-3 d-flex align-items-center justify-content-between" style="background-color: var(--bg-secondary); border: 1px solid var(--border-color);">
                  <div>
                    <span class="fw-semibold d-block" style="font-size: 0.875rem;">Account Type</span>
                    <span class="text-secondary small" id="profileAccountTypeBadge">Active User</span>
                  </div>
                  <span class="badge" id="profileModePill" style="background: rgba(37,99,235,0.15); color: var(--primary); border: 1px solid rgba(37,99,235,0.3); font-size: 0.75rem;">
                    Demo Mode
                  </span>
                </div>

                <!-- Unique User ID -->
                <div class="mb-3">
                  <label class="form-label-cartora">User ID (UUID)</label>
                  <input type="text" class="form-control-cartora" id="profileUserId" readonly style="opacity: 0.75; font-family: 'JetBrains Mono', monospace; font-size: 0.8125rem;">
                </div>

                <!-- Full Name -->
                <div class="mb-3">
                  <label for="profileFullName" class="form-label-cartora">Full Name *</label>
                  <input type="text" class="form-control-cartora" id="profileFullName" required placeholder="Alex Rivera">
                  <div class="invalid-feedback">Please enter your full name.</div>
                </div>

                <!-- Email (Read-only) -->
                <div class="mb-3">
                  <label for="profileEmail" class="form-label-cartora">Email Address</label>
                  <input type="email" class="form-control-cartora" id="profileEmail" readonly style="opacity: 0.75;">
                  <small class="text-secondary" style="font-size: 0.75rem;">Primary email associated with your authentication account.</small>
                </div>

                <!-- Preferred Currency -->
                <div class="mb-3">
                  <label for="profileCurrency" class="form-label-cartora">Preferred Currency *</label>
                  <select class="form-select-cartora" id="profileCurrency" required>
                    <option value="INR" selected>INR (₹) — Indian Rupee (Default)</option>
                    <option value="USD">USD ($) — United States Dollar</option>
                    <option value="EUR">EUR (€) — Euro</option>
                    <option value="GBP">GBP (£) — British Pound</option>
                  </select>
                  <small class="text-secondary" style="font-size: 0.75rem;">All shared cart prices, budgets, and expense splits will automatically display in this currency.</small>
                </div>

                <!-- Theme Preference -->
                <div class="mb-3">
                  <label for="profileThemePref" class="form-label-cartora">Theme Preference</label>
                  <select class="form-select-cartora" id="profileThemePref">
                    <option value="light">Light Theme</option>
                    <option value="dark">Dark Theme</option>
                  </select>
                </div>

                <!-- Notification Preferences -->
                <div class="pt-2">
                  <label class="form-label-cartora mb-2">Notification Preferences</label>
                  <div class="d-flex flex-column gap-2 p-3 rounded-3" style="background-color: var(--bg-secondary); border: 1px solid var(--border-color);">
                    <div class="form-check form-switch">
                      <input class="form-check-input" type="checkbox" id="prefItemAdded" checked>
                      <label class="form-check-label small" for="prefItemAdded">Notify when members add items to shared cart</label>
                    </div>
                    <div class="form-check form-switch">
                      <input class="form-check-input" type="checkbox" id="prefBudgetWarning" checked>
                      <label class="form-check-label small" for="prefBudgetWarning">Budget threshold warnings</label>
                    </div>
                    <div class="form-check form-switch">
                      <input class="form-check-input" type="checkbox" id="prefApprovals" checked>
                      <label class="form-check-label small" for="prefApprovals">Approval requests and decisions</label>
                    </div>
                  </div>
                </div>

              </div>

              <div class="modal-footer border-top pt-3" style="border-color: var(--border-color) !important;">
                <button type="button" class="btn-cartora btn-secondary-cartora" data-bs-dismiss="modal">Cancel</button>
                <button type="submit" class="btn-cartora btn-primary-cartora" id="btnSaveProfile">
                  <span class="btn-text">Save Changes</span>
                  <span class="spinner-border spinner-border-sm d-none" role="status" aria-hidden="true"></span>
                </button>
              </div>
            </form>
          </div>
        </div>
      `;

      document.body.appendChild(modalEl);

      // Bind form submission
      const form = modalEl.querySelector('#userProfileForm');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this._handleProfileSave(modalEl);
      });

      return modalEl;
    }

    /**
     * Open and populate the profile modal
     */
    async openProfileModal() {
      const modalEl = this.ensureProfileModal();
      const profile = await this.getProfile();
      if (!profile) return;

      const user = window.CartoraAuth ? window.CartoraAuth.getUser() : null;
      const isDemo = window.CartoraAuth ? window.CartoraAuth.isDemoMode() : true;

      // Populate fields
      modalEl.querySelector('#profileModalAvatarInitials').textContent = profile.avatar_initials || 'US';
      modalEl.querySelector('#profileUserId').value = profile.id || user?.id || '';
      modalEl.querySelector('#profileFullName').value = profile.full_name || '';
      modalEl.querySelector('#profileEmail').value = profile.email || '';
      modalEl.querySelector('#profileCurrency').value = profile.preferred_currency || (window.getPreferredCurrency ? window.getPreferredCurrency() : 'INR');
      modalEl.querySelector('#profileThemePref').value = profile.theme_preference || (document.documentElement.getAttribute('data-theme') || 'light');

      // Badges
      const modePill = modalEl.querySelector('#profileModePill');
      const accountBadge = modalEl.querySelector('#profileAccountTypeBadge');
      if (isDemo) {
        modePill.textContent = 'Demo Mode';
        modePill.style.background = 'rgba(245, 158, 11, 0.15)';
        modePill.style.color = '#F59E0B';
        modePill.style.borderColor = 'rgba(245, 158, 11, 0.3)';
        accountBadge.textContent = 'Demo Session (LocalStorage)';
      } else {
        modePill.textContent = 'Supabase Connected';
        modePill.style.background = 'rgba(16, 185, 129, 0.15)';
        modePill.style.color = '#10B981';
        modePill.style.borderColor = 'rgba(16, 185, 129, 0.3)';
        accountBadge.textContent = profile.is_guest ? 'Anonymous Guest' : 'Verified Supabase User';
      }

      // Notifications
      const notifs = profile.notification_preferences || {};
      modalEl.querySelector('#prefItemAdded').checked = notifs.email_item_added !== false;
      modalEl.querySelector('#prefBudgetWarning').checked = notifs.email_budget_warning !== false;
      modalEl.querySelector('#prefApprovals').checked = notifs.email_approvals !== false;

      // Clear alert
      const alertPlaceholder = modalEl.querySelector('#profileAlertPlaceholder');
      alertPlaceholder.innerHTML = '';

      // Initialize Bootstrap Modal and show
      const bsModal = new bootstrap.Modal(modalEl);
      bsModal.show();
    }

    async _handleProfileSave(modalEl) {
      const saveBtn = modalEl.querySelector('#btnSaveProfile');
      const btnText = saveBtn.querySelector('.btn-text');
      const spinner = saveBtn.querySelector('.spinner-border');
      const alertPlaceholder = modalEl.querySelector('#profileAlertPlaceholder');

      const fullName = modalEl.querySelector('#profileFullName').value.trim();
      const preferredCurrency = modalEl.querySelector('#profileCurrency').value;
      const themePreference = modalEl.querySelector('#profileThemePref').value;

      if (!fullName) {
        modalEl.querySelector('#profileFullName').classList.add('is-invalid');
        return;
      }
      modalEl.querySelector('#profileFullName').classList.remove('is-invalid');

      const notificationPreferences = {
        email_item_added: modalEl.querySelector('#prefItemAdded').checked,
        email_budget_warning: modalEl.querySelector('#prefBudgetWarning').checked,
        email_approvals: modalEl.querySelector('#prefApprovals').checked
      };

      try {
        btnText.textContent = 'Saving...';
        spinner.classList.remove('d-none');
        saveBtn.disabled = true;

        await this.updateProfile({
          fullName,
          preferredCurrency,
          themePreference,
          notificationPreferences
        });

        alertPlaceholder.innerHTML = `
          <div class="alert alert-success d-flex align-items-center gap-2 py-2 px-3 mb-3" role="alert">
            <i data-lucide="check-circle" class="w-4 h-4 text-success flex-shrink-0"></i>
            <span class="small">Profile settings saved successfully! Currency updated to ${preferredCurrency}.</span>
          </div>
        `;
        if (window.lucide) window.lucide.createIcons();

        setTimeout(() => {
          const bsModalInstance = bootstrap.Modal.getInstance(modalEl);
          if (bsModalInstance) bsModalInstance.hide();
        }, 1200);

      } catch (err) {
        alertPlaceholder.innerHTML = `
          <div class="alert alert-danger d-flex align-items-center gap-2 py-2 px-3 mb-3" role="alert">
            <i data-lucide="alert-circle" class="w-4 h-4 text-danger flex-shrink-0"></i>
            <span class="small">${err.message || 'Failed to update profile.'}</span>
          </div>
        `;
        if (window.lucide) window.lucide.createIcons();
      } finally {
        btnText.textContent = 'Save Changes';
        spinner.classList.add('d-none');
        saveBtn.disabled = false;
      }
    }
  }

  window.CartoraProfile = new CartoraProfileService();

  window.addEventListener('cartora:auth-changed', () => {
    window.CartoraProfile.currentProfile = null;
    window.CartoraProfile.syncUI();
  });

  // Attach auto-sync on load
  document.addEventListener('DOMContentLoaded', () => {
    window.CartoraProfile.syncUI();
  });

})(window);
