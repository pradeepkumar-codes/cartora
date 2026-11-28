/**
 * CARTORA — FORM VALIDATION ENGINE
 * Client-side validation with accessible feedback, regex checks, and clean error states
 */

const Validation = {
  /**
   * Validate standard email address
   */
  isEmail(value) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(String(value).trim());
  },

  /**
   * Validate non-empty string
   */
  isRequired(value) {
    return value !== null && value !== undefined && String(value).trim().length > 0;
  },

  /**
   * Validate number greater than or equal to minimum
   */
  isMinNumber(value, min = 0) {
    const num = Number(value);
    return !isNaN(num) && num >= min;
  },

  /**
   * Validate Room Code format (e.g. CART-XXXX)
   */
  isRoomCode(value) {
    const codeRegex = /^CART-[A-Z0-9]{4}$/i;
    return codeRegex.test(String(value).trim());
  },

  /**
   * Mark input valid or invalid visually
   */
  setFieldState(inputEl, isValid, errorMessage = '') {
    if (!inputEl) return;
    
    let feedbackEl = inputEl.parentNode.querySelector('.invalid-feedback-custom');
    
    if (isValid) {
      inputEl.classList.remove('is-invalid');
      inputEl.classList.add('is-valid');
      if (feedbackEl) feedbackEl.textContent = '';
    } else {
      inputEl.classList.remove('is-valid');
      inputEl.classList.add('is-invalid');
      
      if (!feedbackEl) {
        feedbackEl = document.createElement('div');
        feedbackEl.className = 'invalid-feedback-custom';
        inputEl.parentNode.appendChild(feedbackEl);
      }
      feedbackEl.innerHTML = `<i data-lucide="alert-circle" class="w-4 h-4" style="vertical-align:middle;"></i> ${Utils.sanitize(errorMessage)}`;
      
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons({ root: feedbackEl });
      }
    }
  },

  /**
   * Clear all validations from a form
   */
  resetForm(formEl) {
    if (!formEl) return;
    formEl.querySelectorAll('.is-invalid, .is-valid').forEach(el => {
      el.classList.remove('is-invalid', 'is-valid');
    });
    formEl.querySelectorAll('.invalid-feedback-custom').forEach(el => el.remove());
  },

  /**
   * Validate Create Room Form
   */
  validateCreateRoom(form) {
    let isValid = true;
    const roomName = form.querySelector('#roomName');
    const category = form.querySelector('#roomCategory');
    const budget = form.querySelector('#roomBudgetAmount');
    const budgetEnabled = form.querySelector('#budgetEnabled') ? form.querySelector('#budgetEnabled').checked : true;

    if (!this.isRequired(roomName.value) || roomName.value.trim().length < 3) {
      this.setFieldState(roomName, false, 'Room name must be at least 3 characters.');
      isValid = false;
    } else {
      this.setFieldState(roomName, true);
    }

    if (!this.isRequired(category.value)) {
      this.setFieldState(category, false, 'Please select a room category.');
      isValid = false;
    } else {
      this.setFieldState(category, true);
    }

    if (budgetEnabled && (!this.isMinNumber(budget.value, 1) || Number(budget.value) > 100000)) {
      const sym = window.Utils ? Utils.getCurrencySymbol() : '₹';
      this.setFieldState(budget, false, `Enter a valid budget between ${sym}1 and ${sym}100,000.`);
      isValid = false;
    } else if (budgetEnabled) {
      this.setFieldState(budget, true);
    }

    return isValid;
  },

  /**
   * Validate Join Room Form
   */
  validateJoinRoom(form) {
    let isValid = true;
    const roomCodeInput = form.querySelector('#joinRoomCode');

    if (!this.isRequired(roomCodeInput.value)) {
      this.setFieldState(roomCodeInput, false, 'Please enter a 4-character room code.');
      isValid = false;
    } else if (!this.isRoomCode(roomCodeInput.value)) {
      this.setFieldState(roomCodeInput, false, 'Format must match CART-XXXX (e.g., CART-4092).');
      isValid = false;
    } else {
      this.setFieldState(roomCodeInput, true);
    }

    return isValid;
  },

  /**
   * Validate Add Item Form
   */
  validateAddItem(form) {
    let isValid = true;
    const itemName = form.querySelector('#addItemName');
    const itemPrice = form.querySelector('#addItemPrice');
    const itemQty = form.querySelector('#addItemQty');

    if (!this.isRequired(itemName.value) || itemName.value.trim().length < 2) {
      this.setFieldState(itemName, false, 'Item name must be at least 2 characters.');
      isValid = false;
    } else {
      this.setFieldState(itemName, true);
    }

    if (!this.isMinNumber(itemPrice.value, 0.01)) {
      const sym = window.Utils ? Utils.getCurrencySymbol() : '₹';
      this.setFieldState(itemPrice, false, `Price must be greater than ${sym}0.00.`);
      isValid = false;
    } else {
      this.setFieldState(itemPrice, true);
    }

    if (!this.isMinNumber(itemQty.value, 1)) {
      this.setFieldState(itemQty, false, 'Quantity must be at least 1.');
      isValid = false;
    } else {
      this.setFieldState(itemQty, true);
    }

    return isValid;
  }
};

window.Validation = Validation;
window.CartoraValidation = Validation;
