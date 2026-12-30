/**
 * PERSYS — Admin Dashboard · UI Interactions
 * -------------------------------------------------------
 * Scope: client-side UI only.
 *   - Active navigation link highlight
 *   - Mobile sidebar open / close toggle
 *   - Sidebar overlay click-to-close
 *   - Keyboard accessibility (Escape to close sidebar)
 * -------------------------------------------------------
 * NO mock data, NO fake fetches, NO fake alerts.
 * -------------------------------------------------------
 */

(function () {
  'use strict';

  // ── Element references ──────────────────────────────────
  const sidebar        = document.getElementById('sidebar');
  const overlay        = document.getElementById('sidebarOverlay');
  const hamburger      = document.getElementById('hamburger');
  const navItems       = document.querySelectorAll('.nav-item');

  // ── 1. ACTIVE NAVIGATION HIGHLIGHT ────────────────────
  // Marks the clicked nav item as active and removes the
  // class from all siblings. This is purely a visual state
  // toggle — routing / page loads are handled elsewhere.

  navItems.forEach(function (item) {
    item.addEventListener('click', function () {
      // Remove active from every item
      navItems.forEach(function (el) {
        el.classList.remove('active');
        el.removeAttribute('aria-current');
      });

      // Apply active to the clicked item
      this.classList.add('active');
      this.setAttribute('aria-current', 'page');

      // On mobile: close the sidebar after selecting a page
      if (window.innerWidth <= 768) {
        closeSidebar();
      }
    });
  });

  // ── 2. MOBILE SIDEBAR TOGGLE ──────────────────────────
  // The hamburger button shows/hides the off-canvas sidebar
  // on viewports ≤ 768px (controlled via CSS .is-open).

  if (hamburger) {
    hamburger.addEventListener('click', function () {
      const isOpen = sidebar.classList.contains('is-open');
      isOpen ? closeSidebar() : openSidebar();
    });
  }

  // ── 3. OVERLAY CLICK — CLOSE SIDEBAR ──────────────────
  // Tapping the darkened overlay dismisses the sidebar on
  // mobile without needing to click the hamburger again.

  if (overlay) {
    overlay.addEventListener('click', closeSidebar);
  }

  // ── 4. KEYBOARD — ESCAPE TO CLOSE ─────────────────────
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sidebar.classList.contains('is-open')) {
      closeSidebar();
      if (hamburger) hamburger.focus(); // return focus for a11y
    }
  });

  // ── 5. HELPERS ─────────────────────────────────────────

  /** Opens the mobile sidebar and shows the overlay. */
  function openSidebar() {
    sidebar.classList.add('is-open');
    overlay.classList.add('is-visible');
    hamburger.classList.add('is-open');
    hamburger.setAttribute('aria-expanded', 'true');
    // Trap scroll on body while sidebar is open
    document.body.style.overflow = 'hidden';
  }

  /** Closes the mobile sidebar and hides the overlay. */
  function closeSidebar() {
    sidebar.classList.remove('is-open');
    overlay.classList.remove('is-visible');
    if (hamburger) {
      hamburger.classList.remove('is-open');
      hamburger.setAttribute('aria-expanded', 'false');
    }
    document.body.style.overflow = '';
  }

  // ── 6. RESIZE GUARD ───────────────────────────────────
  // If the user resizes from mobile → desktop while the
  // sidebar is open, reset state so nothing is stuck.

  window.addEventListener('resize', function () {
    if (window.innerWidth > 768 && sidebar.classList.contains('is-open')) {
      closeSidebar();
    }
  });

  
})();



/* ============================================================
   GLOBAL LOGOUT — Shared by all migrated Admin pages
   ============================================================ */

(function () {
  'use strict';

  const logoutButtons = document.querySelectorAll('.btn-logout');
  const modal = document.getElementById('logoutModal');
  const cancelButton = document.getElementById('cancelLogoutBtn');
  const confirmButton = document.getElementById('confirmLogoutBtn');

  // Pages without a logout button or modal do not need this handler.
  if (
    !logoutButtons.length ||
    !modal ||
    !cancelButton ||
    !confirmButton
  ) {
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

  // Clicking the dark backdrop closes the modal.
  modal.addEventListener('click', function (event) {
    if (event.target === modal) {
      closeLogoutModal();
    }
  });

  // Escape closes the confirmation modal.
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
        headers: {
          Accept: 'application/json'
        }
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to log out. Please try again.'
        );
      }

      // Return to the new frontend login page.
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
   PROFILE PAGE — UI Interactions
   Guard: only runs when #profilePasswordToggle exists in DOM,
   so this block is a no-op on every other admin page.
   ============================================================ */
 
(function () {
  'use strict';

  // ── Element references ────────────────────────────────────
  const eyeBtn       = document.getElementById('profilePasswordToggle');
  const passwordVal  = document.getElementById('profilePasswordValue');

  // Exit immediately if we're not on the profile page
  if (!eyeBtn || !passwordVal) return;

  // The real password text is stored in a data attribute so the
  // masked display (dots) is the default shown state.
  const MASKED = '••••••';

  // Ensure the masked value is shown on load
  passwordVal.textContent = MASKED;

  // ── PASSWORD SHOW / HIDE TOGGLE ───────────────────────────
  eyeBtn.addEventListener('click', function () {
    const isHidden = !this.classList.contains('is-visible');

    if (isHidden) {
      // Reveal: swap dots → actual value from data attribute
      const actual = passwordVal.dataset.password;
      passwordVal.textContent = actual;
      passwordVal.style.letterSpacing = '0.02em';
      this.classList.add('is-visible');
      this.setAttribute('aria-pressed', 'true');
      this.setAttribute('aria-label', 'Hide password');
    } else {
      // Conceal: swap actual value → dots
      passwordVal.textContent = MASKED;
      passwordVal.style.letterSpacing = '0.12em';
      this.classList.remove('is-visible');
      this.setAttribute('aria-pressed', 'false');
      this.setAttribute('aria-label', 'Show password');
    }
  });

  
})();


/* ============================================================
   GLOBAL NOTIFICATION & CONFIRMATION MODAL (window.PERSYSModal)
   Uses the standard .modal-overlay / .modal-box design.
   ============================================================ */

(function () {
  'use strict';

  let activeResolver = null;

  function ensureModalElements() {
    let modal = document.getElementById('persysNotifyModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'persysNotifyModal';
      modal.style.display = 'none';
      modal.style.zIndex = '200';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'persysNotifyModalTitle');
      modal.innerHTML =
        '<div class="modal-box">' +
          '<div class="modal-header">' +
            '<h2 id="persysNotifyModalTitle">Notice</h2>' +
          '</div>' +
          '<div class="modal-body">' +
            '<p id="persysNotifyModalMessage"></p>' +
          '</div>' +
          '<div class="modal-footer">' +
            '<button type="button" id="persysNotifyCancelBtn" class="btn-secondary" style="display:none;">Cancel</button>' +
            '<button type="button" id="persysNotifyConfirmBtn" class="btn-yellow">OK</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);
    }

    const titleEl    = document.getElementById('persysNotifyModalTitle');
    const messageEl  = document.getElementById('persysNotifyModalMessage');
    const cancelBtn  = document.getElementById('persysNotifyCancelBtn');
    const confirmBtn = document.getElementById('persysNotifyConfirmBtn');

    if (!modal.dataset.wired) {
      modal.dataset.wired = '1';

      confirmBtn.addEventListener('click', function () {
        closeDialog(true);
      });

      cancelBtn.addEventListener('click', function () {
        closeDialog(false);
      });

      modal.addEventListener('click', function (e) {
        if (e.target === modal) {
          closeDialog(false);
        }
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal.style.display !== 'none') {
          closeDialog(false);
        }
      });
    }

    return { modal, titleEl, messageEl, cancelBtn, confirmBtn };
  }

  function closeDialog(result) {
    const modal = document.getElementById('persysNotifyModal');
    if (modal) {
      modal.style.display = 'none';
    }
    if (typeof activeResolver === 'function') {
      const resolve = activeResolver;
      activeResolver = null;
      resolve(Boolean(result));
    }
  }

  function openDialog(options) {
    const opts = options || {};
    const { modal, titleEl, messageEl, cancelBtn, confirmBtn } = ensureModalElements();

    if (activeResolver) {
      const prev = activeResolver;
      activeResolver = null;
      prev(false);
    }

    titleEl.textContent = opts.title || 'Notice';
    messageEl.textContent = opts.message || '';

    if (opts.isConfirm) {
      cancelBtn.style.display = 'inline-flex';
      cancelBtn.textContent = opts.cancelText || 'Cancel';
      confirmBtn.textContent = opts.confirmText || 'OK';
    } else {
      cancelBtn.style.display = 'none';
      confirmBtn.textContent = opts.confirmText || 'OK';
    }

    modal.style.display = 'flex';
    setTimeout(function () {
      confirmBtn.focus();
    }, 20);

    return new Promise(function (resolve) {
      activeResolver = resolve;
    });
  }

  window.PERSYSModal = {
    alert: function (message, title, confirmText) {
      return openDialog({
        isConfirm: false,
        title: title || 'Notice',
        message: message,
        confirmText: confirmText || 'OK'
      });
    },
    confirm: function (message, title, confirmText, cancelText) {
      return openDialog({
        isConfirm: true,
        title: title || 'Confirm Action',
        message: message,
        confirmText: confirmText || 'OK',
        cancelText: cancelText || 'Cancel'
      });
    }
  };
})();


/* ============================================================
   ADMIN-ONLY SILENT BACKGROUND EMAIL QUEUE PROCESSOR
   ------------------------------------------------------------
   The visible Email Queue drawer/pill UI has been removed.
   Queued emails continue processing automatically in the
   background (alongside the server cron worker), and after all
   affected users for a Service Credit upload finish sending,
   the backend automatically emails a summary digest to the
   uploading Administrator.
   ============================================================ */

(function () {
  'use strict';

  if (!window.PERSYS_CONFIG || typeof window.PERSYS_CONFIG.API_BASE_URL !== 'string') return;
  const API_BASE = window.PERSYS_CONFIG.API_BASE_URL;
  const QUEUE_API = `${API_BASE}/api/admin/emailQueue.php`;

  const state = {
    initialized: false,
    isProcessingLoop: false,
    pollTimer: null,
    dueNow: 0,
    channel: null,
  };

  function broadcastUpdate() {
    try {
      if (state.channel) {
        state.channel.postMessage({ type: 'queue_updated', ts: Date.now() });
      }
    } catch (_) {
      // Ignore BroadcastChannel errors
    }
  }

  function schedulePoll() {
    if (state.pollTimer) {
      clearTimeout(state.pollTimer);
      state.pollTimer = null;
    }
    if (document.hidden) return;

    const intervalMs = state.isProcessingLoop || state.dueNow > 0 ? 4000 : 20000;
    state.pollTimer = setTimeout(function () {
      checkAndProcessQueue();
    }, intervalMs);
  }

  async function checkAndProcessQueue() {
    try {
      const res = await fetch(`${QUEUE_API}?limit=20`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) return;
      const json = await res.json().catch(function () { return null; });
      if (json && json.success && json.data && json.data.stats) {
        state.dueNow = Number(json.data.stats.due_now || 0);
        if (state.dueNow > 0 && !state.isProcessingLoop) {
          startSilentProcessingLoop();
          return;
        }
      }
    } catch (_) {
      // Ignore transient network failures during background poll
    }
    schedulePoll();
  }

  async function startSilentProcessingLoop() {
    if (state.isProcessingLoop) return;
    state.isProcessingLoop = true;

    try {
      let safety = 0;
      while (safety < 40) {
        safety++;
        const res = await fetch(QUEUE_API, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ action: 'process_one' })
        });
        if (!res.ok) break;
        const json = await res.json().catch(function () { return null; });
        if (!json || !json.success || !json.data) break;

        state.dueNow = Number(json.data.stats?.due_now || 0);
        broadcastUpdate();

        if (!json.data.has_more_due) {
          break;
        }

        await new Promise(function (resolve) { setTimeout(resolve, 180); });
      }
    } catch (_) {
      // Ignore background errors; cron / next poll will retry
    } finally {
      state.isProcessingLoop = false;
      schedulePoll();
    }
  }

  async function initSilentEmailQueueWorker() {
    if (state.initialized) return;
    if (!window.PERSYSAdminGuard || !window.PERSYSAdminGuard.ready) return;

    const authorized = await window.PERSYSAdminGuard.ready;
    if (!authorized) return;

    const pFlags = window.PERSYSAdminGuard.getPrincipalFeatures
      ? window.PERSYSAdminGuard.getPrincipalFeatures()
      : {};
    if (pFlags && pFlags.is_principal) return;

    state.initialized = true;

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        state.channel = new BroadcastChannel('persys_email_queue');
        state.channel.onmessage = function () {
          if (!state.isProcessingLoop) {
            checkAndProcessQueue();
          }
        };
      }
    } catch (_) {
      // Ignore if unsupported
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        checkAndProcessQueue();
      } else if (state.pollTimer) {
        clearTimeout(state.pollTimer);
        state.pollTimer = null;
      }
    });

    await checkAndProcessQueue();
  }

  // Keep global hook compatible so pages calling notifyQueued() trigger silent background flushing
  window.PERSYSEmailQueue = {
    open: function () {},
    close: function () {},
    refresh: function () {
      if (!state.initialized) return;
      checkAndProcessQueue();
    },
    notifyQueued: function () {
      if (!state.initialized) return;
      checkAndProcessQueue();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSilentEmailQueueWorker);
  } else {
    initSilentEmailQueueWorker();
  }
})();

/* ============================================================
   UNIFIED ADMIN TOPBAR LIVE DATE & TIME (Dashboard to Reports)
   Matches User topbar design: Wed, Dec 2, 2026 / 10:36:29 PM
   Excluded on adminSettings.html
   ============================================================ */
(function () {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function initAdminTopbarClock() {
    if (/adminSettings\.html$/i.test(window.location.pathname || '')) {
      return;
    }

    const topbar = document.querySelector('header.topbar');
    if (!topbar) return;

    // Reuse existing clock block if page (e.g., adminDashboard.html) already has one
    let existing = topbar.querySelector('.topbar-datetime');
    if (existing) {
      return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'topbar-datetime';
    wrap.setAttribute('aria-live', 'off');

    const dateEl = document.createElement('span');
    dateEl.className = 'topbar-datetime-date';
    dateEl.id = 'topbarDate';
    dateEl.textContent = '—';

    const timeEl = document.createElement('span');
    timeEl.className = 'topbar-datetime-time';
    timeEl.id = 'topbarTime';
    timeEl.textContent = '—';

    wrap.append(dateEl, timeEl);

    const hamburger = topbar.querySelector('#hamburger, .hamburger');
    if (hamburger) {
      topbar.insertBefore(wrap, hamburger);
    } else {
      topbar.appendChild(wrap);
    }

    function tick() {
      const now = new Date();
      const day = DAYS[now.getDay()];
      const mon = MONTHS[now.getMonth()];
      const date = now.getDate();
      const yr = now.getFullYear();

      let h = now.getHours();
      const m = pad(now.getMinutes());
      const s = pad(now.getSeconds());
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;

      dateEl.textContent = `${day}, ${mon} ${date}, ${yr}`;
      timeEl.textContent = `${h}:${m}:${s} ${ampm}`;
    }

    tick();
    setInterval(tick, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAdminTopbarClock);
  } else {
    initAdminTopbarClock();
  }
})();

/* ============================================================
   UNIFIED CUSTOM FILTER DROPDOWN ENHANCER (ADMIN SIDE)
   Upgrades native filter <select> controls to rounded pill +
   floating popover panel while keeping <select> events intact.
   ============================================================ */
(function () {
  const FILTER_SELECT_SELECTOR = [
    'select.history-select',
    'select.job-logs-select',
    'select.report-select',
    'select.recent-edit-filter-select:not(#principalReqEditCategory)',
    '#pScCreditTypeFilter',
    '#pScStatusFilter',
    '#pLrStatusFilter'
  ].join(', ');

  function closeAllDropdowns(exceptWrap) {
    document.querySelectorAll('.persys-filter-dd.is-open').forEach(function (w) {
      if (w !== exceptWrap) {
        w.classList.remove('is-open');
        const b = w.querySelector('.persys-filter-dd-btn');
        if (b) b.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function enhanceSelect(selectEl) {
    if (!selectEl || selectEl.dataset.persysDdEnhanced === '1') return;
    selectEl.dataset.persysDdEnhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'persys-filter-dd';
    if (selectEl.classList.contains('report-select')) {
      wrap.classList.add('persys-filter-dd--full');
    }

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
      labelSpan.textContent = selectedOpt ? selectedOpt.textContent.trim() : 'Select';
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
      closeAllDropdowns(wrap);
      if (willOpen) {
        syncFromSelect();
        wrap.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');

        // Auto-flip right alignment if popover would overflow viewport right edge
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

    // Keep synced when options are dynamically populated (e.g. Holidays/Job Logs filters)
    const mo = new MutationObserver(syncFromSelect);
    mo.observe(selectEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });

    syncFromSelect();
  }

  function initAllFilterDropdowns() {
    document.querySelectorAll(FILTER_SELECT_SELECTOR).forEach(enhanceSelect);
  }

  document.addEventListener('click', function () {
    closeAllDropdowns(null);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeAllDropdowns(null);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllFilterDropdowns);
  } else {
    initAllFilterDropdowns();
  }
})();
