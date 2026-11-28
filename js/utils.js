/**
 * CARTORA — UTILITIES ENGINE
 * Helper methods for formatting, toasts, clipboard, debounce, and sanitation
 */

const Utils = {
  /**
   * Currency management - Default INR (₹), with support for future customization
   */
  getPreferredCurrency() {
    return localStorage.getItem('cartora_preferred_currency') || 'INR';
  },

  setPreferredCurrency(curr) {
    localStorage.setItem('cartora_preferred_currency', curr);
    window.dispatchEvent(new CustomEvent('cartora:currency-changed', { detail: { currency: curr } }));
  },

  getCurrencySymbol(curr = null) {
    const c = curr || this.getPreferredCurrency();
    const symbols = {
      INR: '₹',
      USD: '$',
      EUR: '€',
      GBP: '£'
    };
    return symbols[c] || '₹';
  },

  /**
   * Format numeric value to preferred currency (Default: INR ₹)
   */
  formatCurrency(value, currency = null) {
    const num = Number(value) || 0;
    const selectedCurrency = currency || this.getPreferredCurrency();
    const localeMap = {
      INR: 'en-IN',
      USD: 'en-US',
      EUR: 'de-DE',
      GBP: 'en-GB'
    };
    const locale = localeMap[selectedCurrency] || 'en-IN';

    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: selectedCurrency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(num);
    } catch {
      return `₹${num.toFixed(2)}`;
    }
  },

  /**
   * Relative or formatted date string
   */
  formatDate(dateInput) {
    if (!dateInput) return 'N/A';
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return dateInput;
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  },

  /**
   * Format time ago relative string
   */
  formatTimeAgo(dateInput) {
    if (!dateInput) return 'just now';
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return 'recently';
    const seconds = Math.floor((new Date() - date) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  },

  /**
   * Generate friendly room code: CART-XXXX
   */
  generateRoomCode() {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `CART-${code}`;
  },

  /**
   * Copy text to clipboard and trigger feedback toast
   */
  async copyToClipboard(text, customMessage = 'Copied to clipboard!') {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      this.showToast('Success', customMessage, 'success');
      return true;
    } catch (err) {
      console.warn('Clipboard copy failed:', err);
      this.showToast('Notice', `Code: ${text}`, 'info');
      return false;
    }
  },

  /**
   * Floating Toast Notifications
   */
  showToast(title, message, type = 'info', duration = 3800) {
    let container = document.getElementById('cartora-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'cartora-toast-container';
      container.setAttribute('aria-live', 'polite');
      container.setAttribute('aria-atomic', 'true');
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `cartora-toast border-${type}`;

    let iconName = 'info';
    let iconColor = 'var(--info)';
    if (type === 'success') {
      iconName = 'check-circle-2';
      iconColor = 'var(--success)';
    } else if (type === 'warning') {
      iconName = 'alert-triangle';
      iconColor = 'var(--warning)';
    } else if (type === 'error' || type === 'danger') {
      iconName = 'alert-circle';
      iconColor = 'var(--error)';
    }

    toast.innerHTML = `
      <div style="color: ${iconColor}; margin-top: 2px;">
        <i data-lucide="${iconName}" class="w-5 h-5"></i>
      </div>
      <div style="flex: 1;">
        <div style="font-weight: 700; font-size: 0.875rem; margin-bottom: 2px;">${this.sanitize(title)}</div>
        <div style="font-size: 0.8125rem; color: var(--text-secondary); line-height: 1.35;">${this.sanitize(message)}</div>
      </div>
      <button type="button" class="btn-close-toast" aria-label="Close" style="background:none; border:none; color:var(--text-muted); cursor:pointer; padding:2px;">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    `;

    container.appendChild(toast);

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons({ root: toast });
    }

    const removeToast = () => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'opacity 0.2s, transform 0.2s';
      setTimeout(() => {
        if (toast.parentNode) {
          toast.parentNode.removeChild(toast);
        }
      }, 200);
    };

    toast.querySelector('.btn-close-toast').addEventListener('click', removeToast);
    setTimeout(removeToast, duration);
  },

  /**
   * Standard Debounce
   */
  debounce(func, wait = 250) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  },

  /**
   * Extract 2-letter uppercase initials
   */
  getInitials(name) {
    if (!name) return '??';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  },

  /**
   * Basic HTML Sanitizer
   */
  sanitize(str) {
    if (typeof str !== 'string') return str;
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },

  escapeHTML(str) {
    return this.sanitize(str);
  },

  /**
   * Trigger Lucide SVG Icon Rendering
   */
  renderLucide() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }
};

window.Utils = Utils;
window.CartoraUtils = Utils;
