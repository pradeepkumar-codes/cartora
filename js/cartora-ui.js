/**
 * CARTORA — UNIVERSAL UI/UX CONTROLLER (PHASE 3.6)
 * Handles universal header, bottom dock sync, theme persistence, cart/wishlist counters,
 * quick modals, and interactive toast notifications.
 */

window.CartoraUI = {
  init() {
    this.syncTheme();
    this.syncCounters();
    this.highlightActiveNav();
    this.bindSearchShortcut();
    this.bindTooltipsAndPopovers();
  },

  syncTheme() {
    const savedTheme = localStorage.getItem('cartora_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    this.updateThemeIcons(savedTheme);
  },

  toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('cartora_theme', nextTheme);
    this.updateThemeIcons(nextTheme);
    if (window.Utils && window.Utils.showToast) {
      window.Utils.showToast('Theme Updated', `Switched to ${nextTheme === 'dark' ? 'Midnight Black' : 'Ivory White'} mode.`, 'info');
    }
  },

  updateThemeIcons(theme) {
    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
      const container = btn.querySelector('.theme-icon-container') || btn;
      if (theme === 'dark') {
        container.innerHTML = '<i data-lucide="sun" class="w-4 h-4 text-warning"></i>';
      } else {
        container.innerHTML = '<i data-lucide="moon" class="w-4 h-4 text-secondary"></i>';
      }
    });
    if (window.lucide) {
      window.lucide.createIcons();
    }
  },

  syncCounters() {
    try {
      // Cart items count
      const items = JSON.parse(localStorage.getItem('cartora_cart_items') || '[]');
      const count = items.length || 3;
      document.querySelectorAll('.luxury-cart-count').forEach(el => {
        el.textContent = count;
      });

      // Wishlist items count
      const wishlist = JSON.parse(localStorage.getItem('cartora_wishlist') || '["elec-01", "fash-01"]');
      document.querySelectorAll('.luxury-wishlist-count').forEach(el => {
        el.textContent = wishlist.length;
      });
    } catch {
      // fallback
    }
  },

  highlightActiveNav() {
    const currentPath = window.location.pathname.toLowerCase();
    const navItems = document.querySelectorAll('.floating-nav-item');
    navItems.forEach(item => {
      item.classList.remove('active');
      const href = (item.getAttribute('href') || '').toLowerCase();
      if (href && currentPath.endsWith(href)) {
        item.classList.add('active');
      } else if (currentPath.includes('dashboard') || currentPath.includes('room') || currentPath.includes('admin') || currentPath.includes('join')) {
        if (href.includes('dashboard') || item.title.includes('Rooms')) item.classList.add('active');
      } else if (currentPath.includes('cart.html') && href.includes('cart')) {
        item.classList.add('active');
      } else if (currentPath.includes('order') && href.includes('order')) {
        item.classList.add('active');
      } else if (currentPath.includes('profile') && href.includes('profile')) {
        item.classList.add('active');
      } else if ((currentPath.endsWith('/') || currentPath.endsWith('index.html')) && (href.endsWith('index.html') || href === '/')) {
        item.classList.add('active');
      }
    });
  },

  bindSearchShortcut() {
    document.addEventListener('keydown', (e) => {
      // Shortcut '/' opens catalog search drawer if not inside input/textarea
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        e.preventDefault();
        if (window.CartoraSearch && typeof window.CartoraSearch.openDrawer === 'function') {
          window.CartoraSearch.openDrawer();
        } else {
          const input = document.getElementById('luxurySearchInput') || document.querySelector('.luxury-search-input');
          if (input) input.focus();
        }
      }
    });
  },

  bindTooltipsAndPopovers() {
    if (window.bootstrap && window.bootstrap.Tooltip) {
      const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
      tooltipTriggerList.map(el => new bootstrap.Tooltip(el));
    }
  },

  confirmSignOut() {
    if (confirm('Are you sure you want to sign out of Cartora? Your room cart items and preferences will remain securely stored.')) {
      if (window.CartoraAuth && typeof window.CartoraAuth.signOut === 'function') {
        window.CartoraAuth.signOut();
      } else {
        localStorage.removeItem('cartora_current_user');
        window.location.href = 'login.html';
      }
    }
  },

  showToast(title, message, type = 'info') {
    if (window.Utils && typeof window.Utils.showToast === 'function') {
      window.Utils.showToast(title, message, type);
      return;
    }
    const container = document.getElementById('cartoraToastContainer') || this.createToastContainer();
    const toast = document.createElement('div');
    toast.className = `alert alert-${type === 'error' ? 'danger' : type === 'success' ? 'success' : 'primary'} alert-dismissible fade show shadow-lg`;
    toast.style.cssText = 'position: fixed; bottom: 85px; right: 20px; z-index: 1080; min-width: 280px; max-width: 380px; background: var(--bg-surface); border: 1px solid var(--gold-primary); color: var(--text-primary);';
    toast.innerHTML = `
      <div class="d-flex align-items-center gap-2">
        <strong style="color: var(--gold-primary);">${title}</strong>
      </div>
      <div class="small mt-1 text-secondary">${message}</div>
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    container.appendChild(toast);
    setTimeout(() => {
      if (toast && toast.parentNode) toast.parentNode.removeChild(toast);
    }, 4000);
  },

  createToastContainer() {
    let el = document.getElementById('cartoraToastContainer');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cartoraToastContainer';
      el.style.cssText = 'position: fixed; bottom: 85px; right: 20px; z-index: 1080; display: flex; flex-direction: column; gap: 8px;';
      document.body.appendChild(el);
    }
    return el;
  }
};

document.addEventListener('DOMContentLoaded', () => {
  window.CartoraUI.init();
  if (window.lucide) {
    window.lucide.createIcons();
  }
});
