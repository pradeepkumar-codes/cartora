/**
 * CARTORA — APPLICATION BOOTSTRAP & GLOBAL EVENT HANDLER
 * Coordinates theme, routing, sidebar, notifications, and future-feature dialogs
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initialize Lucide icons
  CartoraUtils.renderLucide();

  // 2. Global Theme Toggle buttons
  document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      CartoraTheme.toggleTheme();
    });
  });

  // 3. Desktop Sidebar Collapse Toggle
  const sidebar = document.querySelector('.cartora-sidebar');
  const sidebarCollapseBtn = document.getElementById('sidebarCollapseBtn');
  if (sidebar && sidebarCollapseBtn) {
    sidebarCollapseBtn.addEventListener('click', () => {
      sidebar.classList.toggle('collapsed');
      const isCollapsed = sidebar.classList.contains('collapsed');
      sidebarCollapseBtn.setAttribute('title', isCollapsed ? 'Expand sidebar' : 'Collapse sidebar');
      const icon = sidebarCollapseBtn.querySelector('i');
      if (icon) {
        icon.setAttribute('data-lucide', isCollapsed ? 'chevron-right' : 'chevron-left');
      }
      CartoraUtils.renderLucide();
    });
  }

  // 4. Mobile Sidebar Drawer & Backdrop
  const mobileToggleBtn = document.getElementById('sidebarToggle');
  const backdrop = document.querySelector('.sidebar-backdrop');
  if (sidebar && mobileToggleBtn) {
    const toggleMobileSidebar = () => {
      sidebar.classList.toggle('mobile-open');
      if (backdrop) backdrop.classList.toggle('active');
    };

    mobileToggleBtn.addEventListener('click', toggleMobileSidebar);
    if (backdrop) backdrop.addEventListener('click', toggleMobileSidebar);

    const closeBtn = document.getElementById('sidebarCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', toggleMobileSidebar);
  }

  // 5. Notification Panel Dropdown
  const notifBtn = document.getElementById('notificationBtn');
  const notifPanel = document.getElementById('notificationPanel');
  const markAllReadBtn = document.getElementById('markAllReadBtn');

  if (notifBtn && notifPanel) {
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      notifPanel.classList.toggle('show');
    });

    // Close when clicking outside
    document.addEventListener('click', (e) => {
      if (!notifPanel.contains(e.target) && !notifBtn.contains(e.target)) {
        notifPanel.classList.remove('show');
      }
    });

    if (markAllReadBtn) {
      markAllReadBtn.addEventListener('click', () => {
        CartoraStorage.markNotificationsAsRead();
        CartoraUtils.showToast('Notifications Cleared', 'All notifications marked as read', 'info');
        if (window.CartoraDashboard) CartoraDashboard.renderNotifications();
      });
    }
  }

  // 6. Page-Specific Dispatcher
  const page = document.body.dataset.page;
  if (page === 'dashboard' && window.CartoraDashboard) {
    CartoraDashboard.init();
  } else if (page === 'room' && window.CartoraRoom) {
    CartoraRoom.init();
  }

  // 7. Global Future Feature Buttons (AI Assistant, Voice, Export, etc.)
  document.querySelectorAll('[data-feature-preview]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const featureName = el.getAttribute('data-feature-preview') || 'This Feature';
      const phase = el.getAttribute('data-feature-phase') || 'Coming Soon';
      CartoraUtils.showToast(
        `${featureName} (Preview)`,
        `Scheduled for ${phase}. Backend & AI API integration will connect in upcoming milestones.`,
        'info'
      );
    });
  });
});
