/**
 * CARTORA — THEME ENGINE
 * Light/Dark theme switching with LocalStorage persistence & system preference support
 */

const THEME_STORAGE_KEY = 'cartora_theme';

const ThemeManager = {
  init() {
    const urlTheme = new URLSearchParams(window.location.search).get('theme');
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    const systemPrefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initialTheme = urlTheme || savedTheme || (systemPrefersDark ? 'dark' : 'light');

    this.applyTheme(initialTheme);

    // Listen for OS theme changes if user has not set a preference
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        if (!localStorage.getItem(THEME_STORAGE_KEY)) {
          this.applyTheme(e.matches ? 'dark' : 'light');
        }
      });
    }

    // Bind all theme toggles on page
    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        this.toggle();
      });
    });
  },

  getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'light';
  },

  applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    this.updateToggleButtons(theme);
    
    // Dispatch custom event for chart/component listeners
    window.dispatchEvent(new CustomEvent('cartora:theme-changed', { detail: { theme } }));
  },

  toggle() {
    const current = this.getCurrentTheme();
    const next = current === 'dark' ? 'light' : 'dark';
    this.applyTheme(next);
  },

  updateToggleButtons(theme) {
    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
      const iconContainer = btn.querySelector('.theme-icon-container') || btn;
      if (theme === 'dark') {
        btn.setAttribute('title', 'Switch to Light Mode');
        btn.setAttribute('aria-label', 'Switch to Light Mode');
        iconContainer.innerHTML = '<i data-lucide="sun" class="w-5 h-5"></i>';
      } else {
        btn.setAttribute('title', 'Switch to Dark Mode');
        btn.setAttribute('aria-label', 'Switch to Dark Mode');
        iconContainer.innerHTML = '<i data-lucide="moon" class="w-5 h-5"></i>';
      }
    });

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }
};

// Auto-run on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => ThemeManager.init());
} else {
  ThemeManager.init();
}

window.ThemeManager = ThemeManager;
