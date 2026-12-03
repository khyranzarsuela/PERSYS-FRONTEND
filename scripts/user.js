/**
 * PERSYS — User Pages · UI Interactions
 * -------------------------------------------------------
 * Scope: client-side UI only.
 *   - Active navigation link highlight
 *   - Mobile sidebar open / close toggle
 *   - Sidebar overlay click-to-close
 *   - Keyboard accessibility (Escape to close sidebar)
 *   - Profile page password show/hide
 *   - Logout modal (fetch-based, no jQuery)
 * -------------------------------------------------------
 * NO mock data, NO fake fetches, NO fake alerts.
 * -------------------------------------------------------
 */

/* ============================================================
   SIDEBAR — shared by all User pages
   ============================================================ */
(function () {
  'use strict';

  const sidebar   = document.getElementById('sidebar');
  const overlay   = document.getElementById('sidebarOverlay');
  const hamburger = document.getElementById('hamburger');
  const navItems  = document.querySelectorAll('.nav-item');

  // ── 1. ACTIVE NAVIGATION HIGHLIGHT ────────────────────────
  navItems.forEach(function (item) {
    item.addEventListener('click', function () {
      navItems.forEach(function (el) {
        el.classList.remove('active');
        el.removeAttribute('aria-current');
      });
      this.classList.add('active');
      this.setAttribute('aria-current', 'page');

      if (window.innerWidth <= 768) {
        closeSidebar();
      }
    });
  });

  // ── 2. MOBILE SIDEBAR TOGGLE ──────────────────────────────
  if (hamburger) {
    hamburger.addEventListener('click', function () {
      const isOpen = sidebar.classList.contains('is-open');
      isOpen ? closeSidebar() : openSidebar();
    });
  }

  // ── 3. OVERLAY CLICK — CLOSE SIDEBAR ──────────────────────
  if (overlay) {
    overlay.addEventListener('click', closeSidebar);
  }

  // ── 4. KEYBOARD — ESCAPE TO CLOSE ─────────────────────────
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sidebar.classList.contains('is-open')) {
      closeSidebar();
      if (hamburger) hamburger.focus();
    }
  });

  // ── 5. HELPERS ─────────────────────────────────────────────
  function openSidebar() {
    sidebar.classList.add('is-open');
    overlay.classList.add('is-visible');
    hamburger.classList.add('is-open');
    hamburger.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }

  function closeSidebar() {
    sidebar.classList.remove('is-open');
    overlay.classList.remove('is-visible');
    if (hamburger) {
      hamburger.classList.remove('is-open');
      hamburger.setAttribute('aria-expanded', 'false');
    }
    document.body.style.overflow = '';
  }

  // ── 6. RESIZE GUARD ───────────────────────────────────────
  window.addEventListener('resize', function () {
    if (window.innerWidth > 768 && sidebar.classList.contains('is-open')) {
      closeSidebar();
    }
  });

})();


/* ============================================================
   PROFILE PAGE — password show/hide
   Guard: only runs when #profilePasswordToggle exists in DOM.
   ============================================================ */
(function () {
  'use strict';

  const eyeBtn     = document.getElementById('profilePasswordToggle');
  const passwordVal = document.getElementById('profilePasswordValue');

  if (!eyeBtn || !passwordVal) return;

  const MASKED = '••••••';

  passwordVal.textContent = MASKED;

  eyeBtn.addEventListener('click', function () {
    const isHidden = !this.classList.contains('is-visible');

    if (isHidden) {
      const actual = passwordVal.dataset.password;
      passwordVal.textContent = actual;
      passwordVal.style.letterSpacing = '0.02em';
      this.classList.add('is-visible');
      this.setAttribute('aria-pressed', 'true');
      this.setAttribute('aria-label', 'Hide password');
    } else {
      passwordVal.textContent = MASKED;
      passwordVal.style.letterSpacing = '0.12em';
      this.classList.remove('is-visible');
      this.setAttribute('aria-pressed', 'false');
      this.setAttribute('aria-label', 'Show password');
    }
  });

})();


/* ============================================================
   LOGOUT MODAL — present on any page with .btn-logout
   Uses fetch-based pattern. No jQuery dependency.
   ============================================================ */
(function () {
  'use strict';

  const logoutButtons = document.querySelectorAll('.btn-logout');
  const modal         = document.getElementById('logoutModal');
  const cancelButton  = document.getElementById('cancelLogoutBtn');
  const confirmButton = document.getElementById('confirmLogoutBtn');

  if (!logoutButtons.length || !modal || !cancelButton || !confirmButton) {
    return;
  }

  const API_URL =
    `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/logout.php`;

  function openLogoutModal() {
    modal.style.display = 'flex';
    confirmButton.disabled = false;
    confirmButton.textContent = 'Log Out';
  }

  function closeLogoutModal() {
    modal.style.display = 'none';
  }

  logoutButtons.forEach(function (button) {
    button.addEventListener('click', openLogoutModal);
  });

  cancelButton.addEventListener('click', closeLogoutModal);

  modal.addEventListener('click', function (event) {
    if (event.target === modal) closeLogoutModal();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && modal.style.display !== 'none') {
      closeLogoutModal();
    }
  });

  confirmButton.addEventListener('click', async function () {
    confirmButton.disabled = true;
    confirmButton.textContent = 'Logging out...';

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' }
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to log out. Please try again.');
      }

      window.location.replace(
        `${window.PERSYS_CONFIG.FRONTEND_BASE_URL}/index.html`
      );

    } catch (error) {
      console.error('Logout error:', error);

      confirmButton.disabled = false;
      confirmButton.textContent = 'Log Out';

      alert(
        error.message === 'Failed to fetch'
          ? 'Unable to connect to the logout API. Check that XAMPP is running.'
          : error.message
      );
    }
  });

})();

/* ============================================================
   SHARED USER TOPBAR LIVE DATE & TIME
   Runs on any user page containing #topbarDate / #topbarTime
   (Dashboard, Profile, Service Credits, Leave Request — not Settings)
   ============================================================ */
(function () {
  if (window.__PERSYS_USER_CLOCK_STARTED) return;
  const dateEl = document.getElementById('topbarDate');
  const timeEl = document.getElementById('topbarTime');
  if (!dateEl && !timeEl) return;
  window.__PERSYS_USER_CLOCK_STARTED = true;

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function tick() {
    const now = new Date();
    const day = days[now.getDay()];
    const mon = months[now.getMonth()];
    const date = now.getDate();
    const yr = now.getFullYear();

    let h = now.getHours();
    const m = pad(now.getMinutes());
    const s = pad(now.getSeconds());
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;

    if (dateEl) dateEl.textContent = `${day}, ${mon} ${date}, ${yr}`;
    if (timeEl) timeEl.textContent = `${h}:${m}:${s} ${ampm}`;
  }

  tick();
  setInterval(tick, 1000);
})();

/* ============================================================
   UNIFIED CUSTOM FILTER DROPDOWN ENHANCER (USER SIDE)
   Upgrades User filter <select> controls (#uLrStatusFilter,
   #scHistoryTypeFilter, #scHistoryStatusFilter) to match the
   rounded pill + popover dropdown UI used across PERSYS.
   ============================================================ */
(function () {
  const USER_FILTER_SELECTORS = [
    '#uLrStatusFilter',
    '#scHistoryTypeFilter',
    '#scHistoryStatusFilter'
  ].join(', ');

  function closeAllUserDropdowns(exceptWrap) {
    document.querySelectorAll('.persys-filter-dd.is-open').forEach(function (w) {
      if (w !== exceptWrap) {
        w.classList.remove('is-open');
        const b = w.querySelector('.persys-filter-dd-btn');
        if (b) b.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function enhanceUserSelect(selectEl) {
    if (!selectEl || selectEl.dataset.persysDdEnhanced === '1') return;
    selectEl.dataset.persysDdEnhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'persys-filter-dd';

    const parent = selectEl.parentNode;
    if (!parent) return;
    parent.insertBefore(wrap, selectEl);
    wrap.appendChild(selectEl);
    selectEl.classList.add('persys-filter-dd-native');
    selectEl.setAttribute('tabindex', '-1');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'persys-filter-dd-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    if (selectEl.getAttribute('aria-label')) {
      btn.setAttribute('aria-label', selectEl.getAttribute('aria-label'));
    }

    const labelSpan = document.createElement('span');
    labelSpan.className = 'persys-filter-dd-label';

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('viewBox', '0 0 24 24');
    chevron.setAttribute('aria-hidden', 'true');
    chevron.setAttribute('class', 'persys-filter-dd-chevron');
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    poly.setAttribute('points', '6 9 12 15 18 9');
    chevron.appendChild(poly);

    btn.append(labelSpan, chevron);

    const panel = document.createElement('div');
    panel.className = 'persys-filter-dd-panel';
    panel.setAttribute('role', 'listbox');

    wrap.append(btn, panel);

    function syncFromSelect() {
      const options = Array.from(selectEl.options || []);
      const selectedOpt = options[selectEl.selectedIndex] || options[0];
      labelSpan.textContent = selectedOpt ? selectedOpt.textContent.trim() : 'All';
      btn.disabled = !!selectEl.disabled;

      panel.replaceChildren();
      options.forEach(function (opt) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'persys-filter-dd-item';
        item.setAttribute('role', 'option');
        item.textContent = opt.textContent.trim();
        item.disabled = !!opt.disabled;
        const isSel = opt.value === selectEl.value;
        item.setAttribute('aria-selected', isSel ? 'true' : 'false');
        if (isSel) item.classList.add('is-selected');

        item.addEventListener('click', function () {
          if (opt.disabled) return;
          const changed = selectEl.value !== opt.value;
          selectEl.value = opt.value;
          wrap.classList.remove('is-open');
          btn.setAttribute('aria-expanded', 'false');
          syncFromSelect();
          if (changed) {
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
          btn.focus();
        });

        panel.appendChild(item);
      });
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (btn.disabled) return;
      const willOpen = !wrap.classList.contains('is-open');
      closeAllUserDropdowns(wrap);
      if (willOpen) {
        syncFromSelect();
        wrap.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');

        wrap.classList.remove('is-align-right');
        const rect = panel.getBoundingClientRect();
        if (rect.right > window.innerWidth - 12) {
          wrap.classList.add('is-align-right');
        }
      } else {
        wrap.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    selectEl.addEventListener('change', syncFromSelect);

    const mo = new MutationObserver(syncFromSelect);
    mo.observe(selectEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });

    syncFromSelect();
  }

  function initUserFilterDropdowns() {
    document.querySelectorAll(USER_FILTER_SELECTORS).forEach(enhanceUserSelect);
  }

  document.addEventListener('click', function () {
    closeAllUserDropdowns(null);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeAllUserDropdowns(null);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUserFilterDropdowns);
  } else {
    initUserFilterDropdowns();
  }
})();
