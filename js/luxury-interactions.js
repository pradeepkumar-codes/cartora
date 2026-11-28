/**
 * Cartora — Luxury Reference Interactions (Phase 3.5)
 * Handles wishlist toggles, cart badges, search shortcuts, and concierge modals
 */

const LuxuryUI = {
  wishlist: new Set(JSON.parse(localStorage.getItem('cartora_wishlist') || '["prod-1", "prod-3"]')),
  cartCount: parseInt(localStorage.getItem('cartora_cart_count') || '3', 10),

  init() {
    this.syncTrendingWithCatalog();
    this.bindWishlistButtons();
    this.bindAddToCartButtons();
    this.bindQuickActionCards();
    this.bindServiceNavCards();
    this.bindSearchShortcuts();
    this.updateCounters();
  },

  syncTrendingWithCatalog() {
    if (typeof CARTORA_PRODUCTS === 'undefined' || !Array.isArray(CARTORA_PRODUCTS)) return;

    const cards = document.querySelectorAll('#trending-products .luxury-product-card');
    cards.forEach(card => {
      const prodId = card.getAttribute('data-product-id');
      const item = CARTORA_PRODUCTS.find(p => p.id === prodId);
      if (!item) return;

      // Ensure photograph is connected to live catalog asset with anti-caching
      const img = card.querySelector('.product-img-wrapper img');
      if (img && item.image) {
        img.src = `${item.image}?v=3.6`;
        img.alt = item.name;
      }

      // Sync verified pricing & discount
      const curPrice = card.querySelector('.product-current-price');
      if (curPrice) curPrice.textContent = `₹${Number(item.price).toLocaleString('en-IN')}`;

      const oldPrice = card.querySelector('.product-old-price');
      if (oldPrice && item.originalPrice) oldPrice.textContent = `₹${Number(item.originalPrice).toLocaleString('en-IN')}`;

      const discountTag = card.querySelector('.product-discount-tag');
      if (discountTag && item.discountPercent) discountTag.textContent = `${item.discountPercent}% OFF (Demo Discount)`;
    });
  },

  updateCounters() {
    // Update Wishlist Badges
    document.querySelectorAll('.luxury-wishlist-count').forEach(el => {
      el.textContent = this.wishlist.size;
    });

    // Update Cart Badges
    document.querySelectorAll('.luxury-cart-count').forEach(el => {
      el.textContent = this.cartCount;
    });
  },

  bindWishlistButtons() {
    document.querySelectorAll('.product-wishlist-btn').forEach(btn => {
      const prodId = btn.getAttribute('data-product-id');
      if (this.wishlist.has(prodId)) {
        btn.classList.add('active');
        const icon = btn.querySelector('i');
        if (icon) icon.setAttribute('data-lucide', 'heart-fill');
      }

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (this.wishlist.has(prodId)) {
          this.wishlist.delete(prodId);
          btn.classList.remove('active');
          if (window.Utils) Utils.showToast('Wishlist', 'Item removed from your curations', 'info');
        } else {
          this.wishlist.add(prodId);
          btn.classList.add('active');
          if (window.Utils) Utils.showToast('Wishlist', 'Item added to your curations', 'success');
        }

        localStorage.setItem('cartora_wishlist', JSON.stringify(Array.from(this.wishlist)));
        this.updateCounters();
        if (window.lucide) lucide.createIcons();
      });
    });
  },

  bindAddToCartButtons() {
    document.querySelectorAll('#trending-products .btn-add-to-cart-luxury').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const card = btn.closest('.luxury-product-card');
        const prodId = btn.getAttribute('data-product-id') || card?.querySelector('.product-wishlist-btn')?.getAttribute('data-product-id');
        const title = card ? card.querySelector('.product-card-title').textContent : 'Luxury item';

        if (window.CartoraSearch && prodId) {
          window.CartoraSearch.addToRoomCart(prodId);
        } else {
          this.cartCount += 1;
          localStorage.setItem('cartora_cart_count', this.cartCount.toString());
          this.updateCounters();
          if (window.Utils) {
            Utils.showToast('Added to Cart', `${title} added to your collaborative room cart.`, 'success');
          }
        }

        // Button feedback
        const origText = btn.innerHTML;
        btn.innerHTML = `<i data-lucide="check" class="w-4 h-4"></i> Added`;
        btn.style.background = 'linear-gradient(135deg, #10B981 0%, #059669 100%)';
        btn.style.color = '#FFFFFF';
        if (window.lucide) lucide.createIcons();

        setTimeout(() => {
          btn.innerHTML = origText;
          btn.style.background = '';
          btn.style.color = '';
          if (window.lucide) lucide.createIcons();
        }, 1800);
      });
    });
  },

  bindQuickActionCards() {
    // Flash deals
    const flashBtn = document.getElementById('quickActionFlashDeals');
    if (flashBtn) {
      flashBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (window.Utils) Utils.showToast('Flash Deals (Demo)', 'Simulated promotional offer: Up to 50% off select horology and leather goods. (Demo Data)', 'warning');
      });
    }

    // Coupons
    const couponBtn = document.getElementById('quickActionCoupons');
    if (couponBtn) {
      couponBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (window.Utils) Utils.showToast('VIP Coupon (Demo)', 'Simulated voucher CARTORA500 applied: ₹500 off checkout over ₹5,000. (Demo Data)', 'success');
      });
    }

    // Rewards
    const rewardsBtn = document.getElementById('quickActionRewards');
    if (rewardsBtn) {
      rewardsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (window.Utils) Utils.showToast('Noir Rewards (Demo)', 'Simulated loyalty balance: 2,450 Gold Points available for testing group orders. (Demo Data)', 'info');
      });
    }

    // Group Buy
    const groupBuyBtn = document.getElementById('quickActionGroupBuy');
    if (groupBuyBtn) {
      groupBuyBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const createModal = new bootstrap.Modal(document.getElementById('createRoomModal'));
        createModal.show();
      });
    }
  },

  bindServiceNavCards() {
    const showServiceModal = (title, badge, desc) => {
      const modalEl = document.getElementById('futureFeatureModal');
      if (modalEl) {
        document.getElementById('futureFeatureTitle').textContent = title;
        document.getElementById('futureFeaturePhaseBadge').textContent = badge;
        document.getElementById('futureFeatureDesc').textContent = desc;
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
      }
    };

    const ordersCard = document.getElementById('serviceCardOrders');
    if (ordersCard) {
      ordersCard.addEventListener('click', (e) => {
        e.preventDefault();
        showServiceModal('Active Orders & Tracking', 'Live Delivery Integration', 'Track real-time dispatch, courier updates, and group delivery batches.');
      });
    }

    const returnsCard = document.getElementById('serviceCardReturns');
    if (returnsCard) {
      returnsCard.addEventListener('click', (e) => {
        e.preventDefault();
        showServiceModal('White-Glove Returns', 'Concierge Guarantee', 'Enjoy complimentary 30-day doorstep return pickup and instant refund processing.');
      });
    }

    const supportCard = document.getElementById('serviceCardSupport');
    if (supportCard) {
      supportCard.addEventListener('click', (e) => {
        e.preventDefault();
        showServiceModal('24/7 Priority Concierge', 'VIP Room Support', 'Dedicated shopping concierge available round-the-clock for group budget assistance.');
      });
    }

    const wishlistCard = document.getElementById('serviceCardWishlist');
    if (wishlistCard) {
      wishlistCard.addEventListener('click', (e) => {
        e.preventDefault();
        if (window.Utils) {
          Utils.showToast('Saved Curations', `You have ${LuxuryUI.wishlist.size} items in your personal luxury wishlist.`, 'info');
        }
      });
    }
  },

  bindSearchShortcuts() {
    const searchInput = document.getElementById('luxurySearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase().trim();
        const cards = document.querySelectorAll('#trending-products .luxury-product-card');
        cards.forEach(card => {
          const title = card.querySelector('.product-card-title').textContent.toLowerCase();
          const cat = card.querySelector('.product-category-subhead').textContent.toLowerCase();
          if (!query || title.includes(query) || cat.includes(query)) {
            card.closest('.col-12, .col-md-4').style.display = '';
          } else {
            card.closest('.col-12, .col-md-4').style.display = 'none';
          }
        });
      });
    }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  LuxuryUI.init();
});
