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
   ADMIN-ONLY REAL-TIME EMAIL QUEUE STATUS DRAWER
   ------------------------------------------------------------
   Floating bottom-right live drawer visible ONLY to Admins
   (never Principal or User). Dynamically reflects:
     1. Sending (spinner)  — live per-item SMTP progress
     2. Sent (green badge) — delivered confirmation
     3. Failed (red badge) — error message + instant Retry
   ============================================================ */

(function () {
  'use strict';

  if (!window.PERSYS_CONFIG || typeof window.PERSYS_CONFIG.API_BASE_URL !== 'string') return;
  const API_BASE = window.PERSYS_CONFIG.API_BASE_URL;

  const QUEUE_API = `${API_BASE}/api/admin/emailQueue.php`;
  const SETTINGS_HREF = 'adminSettings.html#systemJobsSection';

  const state = {
    initialized: false,
    isOpen: false,
    userMinimized: false,
    activeFilter: 'all', // 'all' | 'sending' | 'sent' | 'failed'
    items: [],
    stats: { pending: 0, processing: 0, sent: 0, failed: 0, due_now: 0, sending_ui: 0, failed_ui: 0 },
    activeSendingId: null,
    retryingIds: new Set(),
    isProcessingLoop: false,
    pollTimer: null,
    lastKnownMaxId: 0,
    channel: null,
  };

  let els = {};

  function createDrawerDom() {
    if (document.getElementById('persysEmailQueueRoot')) return;

    const root = document.createElement('div');
    root.id = 'persysEmailQueueRoot';
    root.className = 'peq-root';
    root.setAttribute('aria-live', 'polite');

    const session = window.PERSYSAdminGuard && typeof window.PERSYSAdminGuard.getSession === 'function'
      ? window.PERSYSAdminGuard.getSession()
      : null;
    const showSystemJobsLink = Boolean(session && session.show_system_jobs_ui);

    root.innerHTML =
      '<div class="peq-drawer" id="peqDrawer" role="region" aria-label="Email Queue Status" hidden>' +
        '<div class="peq-header">' +
          '<div class="peq-header-left">' +
            '<h3 class="peq-title">Email Queue</h3>' +
            '<span class="peq-live-tag"><span class="peq-live-dot"></span>Live</span>' +
          '</div>' +
          '<div class="peq-header-actions">' +
            '<button type="button" class="peq-hdr-btn peq-hdr-btn--retry" id="peqRetryAllBtn" hidden>↻ Retry Failed</button>' +
            '<button type="button" class="peq-hdr-btn" id="peqRefreshBtn" title="Refresh queue">↻</button>' +
            '<button type="button" class="peq-hdr-btn" id="peqMinimizeBtn" title="Minimize">−</button>' +
          '</div>' +
        '</div>' +
        '<div class="peq-tabs" role="tablist">' +
          '<button type="button" class="peq-tab is-active" data-filter="all" role="tab" aria-selected="true">All <span class="peq-tab-num" id="peqCntAll">0</span></button>' +
          '<button type="button" class="peq-tab" data-filter="sending" role="tab" aria-selected="false">Sending <span class="peq-tab-num" id="peqCntSending">0</span></button>' +
          '<button type="button" class="peq-tab" data-filter="sent" role="tab" aria-selected="false">Sent <span class="peq-tab-num" id="peqCntSent">0</span></button>' +
          '<button type="button" class="peq-tab" data-filter="failed" role="tab" aria-selected="false">Failed <span class="peq-tab-num" id="peqCntFailed">0</span></button>' +
        '</div>' +
        '<div class="peq-list" id="peqList">' +
          '<div class="peq-empty">Loading email queue...</div>' +
        '</div>' +
        '<div class="peq-footer">' +
          '<span id="peqFooterSummary">Checking queue...</span>' +
          (showSystemJobsLink ? '<a href="' + SETTINGS_HREF + '">System Jobs &amp; Logs</a>' : '') +
        '</div>' +
      '</div>' +
      '<button type="button" class="peq-pill-btn" id="peqPillBtn" aria-expanded="false" aria-controls="peqDrawer">' +
        '<span class="peq-pill-icon" id="peqPillIcon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>' +
        '</span>' +
        '<span id="peqPillLabel">Email Queue</span>' +
        '<span class="peq-pill-count" id="peqPillCount" hidden>0</span>' +
      '</button>';

    document.body.appendChild(root);

    els = {
      root,
      drawer: document.getElementById('peqDrawer'),
      pillBtn: document.getElementById('peqPillBtn'),
      pillIcon: document.getElementById('peqPillIcon'),
      pillLabel: document.getElementById('peqPillLabel'),
      pillCount: document.getElementById('peqPillCount'),
      retryAllBtn: document.getElementById('peqRetryAllBtn'),
      refreshBtn: document.getElementById('peqRefreshBtn'),
      minimizeBtn: document.getElementById('peqMinimizeBtn'),
      list: document.getElementById('peqList'),
      footerSummary: document.getElementById('peqFooterSummary'),
      cntAll: document.getElementById('peqCntAll'),
      cntSending: document.getElementById('peqCntSending'),
      cntSent: document.getElementById('peqCntSent'),
      cntFailed: document.getElementById('peqCntFailed'),
      tabs: root.querySelectorAll('.peq-tab'),
    };

    els.pillBtn.addEventListener('click', function () {
      if (state.isOpen) {
        closeDrawer(true);
      } else {
        openDrawer();
      }
    });

    els.minimizeBtn.addEventListener('click', function () {
      closeDrawer(true);
    });

    els.refreshBtn.addEventListener('click', function () {
      fetchSnapshot({ autoProcess: true });
    });

    els.retryAllBtn.addEventListener('click', handleRetryAllFailed);

    els.tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        state.activeFilter = tab.dataset.filter || 'all';
        els.tabs.forEach(function (t) {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderList();
      });
    });
  }

  function openDrawer() {
    if (!els.drawer) return;
    state.isOpen = true;
    state.userMinimized = false;
    els.drawer.hidden = false;
    els.pillBtn.setAttribute('aria-expanded', 'true');
    renderAll();
    schedulePoll();
  }

  function closeDrawer(byUser) {
    if (!els.drawer) return;
    state.isOpen = false;
    if (byUser) state.userMinimized = true;
    els.drawer.hidden = true;
    els.pillBtn.setAttribute('aria-expanded', 'false');
    schedulePoll();
  }

  function broadcastUpdate() {
    try {
      if (state.channel) {
        state.channel.postMessage({ type: 'queue_updated', ts: Date.now() });
      }
    } catch (_) {
      // Ignore BroadcastChannel errors
    }
  }

  function syncSettingsSummaryPill() {
    const eqPill = document.getElementById('emailQueueSummaryPill');
    if (!eqPill) return;
    const s = state.stats || {};
    eqPill.textContent =
      'Email Queue: ' + (s.pending || 0) + ' Pending • ' + (s.sent || 0) + ' Sent • ' + (s.failed || 0) + ' Failed';
  }

  function formatShortTime(raw) {
    if (!raw) return '';
    const d = new Date(String(raw).replace(' ', 'T'));
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }

  function renderPill() {
    if (!els.pillBtn) return;
    const sendingCnt = Number(state.stats.sending_ui || 0) + (state.retryingIds.size > 0 ? 1 : 0);
    const failedCnt = Number(state.stats.failed_ui || 0);

    els.pillBtn.classList.remove('is-sending', 'has-failed');

    if (sendingCnt > 0 || state.isProcessingLoop) {
      const displaySending = Math.max(1, Number(state.stats.sending_ui || 0));
      els.pillBtn.classList.add('is-sending');
      els.pillIcon.innerHTML = '<span class="peq-spinner peq-spinner--light"></span>';
      els.pillLabel.textContent = 'Sending Emails';
      els.pillCount.textContent = String(displaySending);
      els.pillCount.hidden = false;
    } else if (failedCnt > 0) {
      els.pillBtn.classList.add('has-failed');
      els.pillIcon.innerHTML = '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>';
      els.pillLabel.textContent = 'Email Queue';
      els.pillCount.textContent = failedCnt + ' Failed';
      els.pillCount.hidden = false;
    } else {
      els.pillIcon.innerHTML = '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>';
      els.pillLabel.textContent = 'Email Queue';
      const sentCnt = Number(state.stats.sent || 0);
      if (sentCnt > 0) {
        els.pillCount.textContent = String(sentCnt);
        els.pillCount.hidden = false;
      } else {
        els.pillCount.hidden = true;
      }
    }
  }

  function renderCountsAndHeader() {
    if (!els.cntAll) return;
    let sending = 0;
    let sent = 0;
    let failed = 0;

    state.items.forEach(function (item) {
      const effective = getEffectiveUiState(item);
      if (effective === 'sending') sending++;
      else if (effective === 'sent') sent++;
      else if (effective === 'failed') failed++;
    });

    els.cntAll.textContent = String(state.items.length);
    els.cntSending.textContent = String(sending);
    els.cntSent.textContent = String(sent);
    els.cntFailed.textContent = String(failed);

    if (els.retryAllBtn) {
      els.retryAllBtn.hidden = failed === 0;
    }

    if (els.footerSummary) {
      if (sending > 0) {
        els.footerSummary.textContent = sending + ' sending • ' + sent + ' sent' + (failed > 0 ? ' • ' + failed + ' failed' : '');
      } else if (failed > 0) {
        els.footerSummary.textContent = failed + ' failed • ' + sent + ' sent (click Retry to resend)';
      } else if (sent > 0) {
        els.footerSummary.textContent = 'All ' + sent + ' recent email(s) delivered';
      } else {
        els.footerSummary.textContent = 'Queue is idle';
      }
    }
  }

  function getEffectiveUiState(item) {
    if (state.retryingIds.has(item.id) || state.activeSendingId === item.id) {
      return 'sending';
    }
    return item.ui_state || 'sending';
  }

  function renderList() {
    if (!els.list) return;
    els.list.replaceChildren();

    const filtered = state.items.filter(function (item) {
      if (state.activeFilter === 'all') return true;
      return getEffectiveUiState(item) === state.activeFilter;
    });

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'peq-empty';
      empty.textContent = state.activeFilter === 'all'
        ? 'No emails in the queue yet.'
        : 'No ' + state.activeFilter + ' emails.';
      els.list.appendChild(empty);
      return;
    }

    filtered.forEach(function (item) {
      const uiState = getEffectiveUiState(item);
      const isActivelySending =
        state.activeSendingId === item.id ||
        state.retryingIds.has(item.id) ||
        Boolean(item.is_processing);

      const card = document.createElement('div');
      card.className = 'peq-item is-' + uiState;
      card.dataset.eqId = String(item.id);

      // Top row: recipient + state badge
      const top = document.createElement('div');
      top.className = 'peq-item-top';

      const recWrap = document.createElement('div');
      recWrap.className = 'peq-recipient-wrap';

      const recName = document.createElement('div');
      recName.className = 'peq-recipient-name';
      recName.textContent = item.recipient_name || item.recipient_email;
      recName.title = item.recipient_name ? (item.recipient_name + ' <' + item.recipient_email + '>') : item.recipient_email;
      recWrap.appendChild(recName);

      if (item.recipient_name) {
        const recEmail = document.createElement('div');
        recEmail.className = 'peq-recipient-email';
        recEmail.textContent = item.recipient_email;
        recWrap.appendChild(recEmail);
      }

      const badge = document.createElement('span');
      badge.className = 'peq-badge peq-badge--' + uiState;
      if (uiState === 'sending') {
        const spin = document.createElement('span');
        spin.className = 'peq-spinner';
        const lbl = document.createTextNode(isActivelySending ? 'Sending...' : 'Sending');
        badge.append(spin, lbl);
      } else if (uiState === 'sent') {
        badge.textContent = '✓ Sent';
      } else {
        badge.textContent = '✕ Failed';
      }

      top.append(recWrap, badge);
      card.appendChild(top);

      // Meta row: subject (+ attachment chip) + timestamp
      const meta = document.createElement('div');
      meta.className = 'peq-item-meta';

      const subj = document.createElement('span');
      subj.className = 'peq-subject';
      subj.textContent = item.subject || 'PERSYS Notification';
      subj.title = item.subject || '';

      meta.appendChild(subj);

      if (Number(item.attachment_count || 0) > 0) {
        const chip = document.createElement('span');
        chip.className = 'peq-att-chip';
        chip.textContent = '📎 ' + item.attachment_count + (item.attachment_count === 1 ? ' file' : ' files');
        meta.appendChild(chip);
      }

      const timeEl = document.createElement('span');
      timeEl.className = 'peq-time';
      timeEl.textContent = formatShortTime(uiState === 'sent' ? (item.sent_at || item.created_at) : item.created_at);

      meta.appendChild(timeEl);
      card.appendChild(meta);

      // Error message + Retry button for failed items
      if (uiState === 'failed') {
        const errRow = document.createElement('div');
        errRow.className = 'peq-error-row';

        const errText = document.createElement('span');
        errText.className = 'peq-error-text';
        const attemptInfo = item.is_retry_backoff
          ? ' (Attempt ' + item.attempts + '/' + item.max_attempts + ', auto-retry queued)'
          : ' (Attempt ' + item.attempts + '/' + item.max_attempts + ')';
        errText.textContent = (item.last_error || 'Delivery failed.') + attemptInfo;

        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'peq-retry-btn';
        retryBtn.textContent = '↻ Retry';
        retryBtn.disabled = state.retryingIds.has(item.id);
        retryBtn.addEventListener('click', function () {
          handleRetryOne(item.id);
        });

        errRow.append(errText, retryBtn);
        card.appendChild(errRow);
      }

      els.list.appendChild(card);
    });
  }

  function renderAll() {
    renderPill();
    renderCountsAndHeader();
    if (state.isOpen) {
      renderList();
    }
    syncSettingsSummaryPill();
  }

  function applySnapshot(data, opts) {
    const options = opts || {};
    const prevMaxId = state.lastKnownMaxId;

    state.stats = data.stats || state.stats;
    state.items = Array.isArray(data.items) ? data.items : [];

    let newestId = prevMaxId;
    state.items.forEach(function (it) {
      if (it.id > newestId) newestId = it.id;
    });
    const hasBrandNewItems = prevMaxId > 0 && newestId > prevMaxId;
    state.lastKnownMaxId = newestId;

    const sendingCount = Number(state.stats.sending_ui || 0);
    if ((options.forceOpen || hasBrandNewItems) && sendingCount > 0) {
      state.userMinimized = false;
      openDrawer();
    } else if (sendingCount > 0 && !state.userMinimized && !state.isOpen && prevMaxId === 0) {
      openDrawer();
    }

    renderAll();

    if (options.autoProcess !== false && Number(state.stats.due_now || 0) > 0) {
      startRealtimeProcessingLoop();
    }

    schedulePoll();
  }

  async function fetchSnapshot(opts) {
    try {
      const res = await fetch(`${QUEUE_API}?limit=40`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) return;
      const json = await res.json().catch(function () { return null; });
      if (json && json.success && json.data) {
        applySnapshot(json.data, opts);
      }
    } catch (_) {
      // Ignore transient network failures during background poll
    }
  }

  async function startRealtimeProcessingLoop() {
    if (state.isProcessingLoop) return;
    state.isProcessingLoop = true;
    renderPill();

    try {
      let safety = 0;
      while (safety < 30) {
        safety++;
        // Pick the oldest due pending item to visually show spinner on that exact row
        const nextDue = state.items
          .filter(function (it) { return it.ui_state === 'sending' && !it.is_retry_backoff; })
          .sort(function (a, b) { return a.id - b.id; })[0];

        if (nextDue) {
          state.activeSendingId = nextDue.id;
          renderAll();
        }

        const res = await fetch(QUEUE_API, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            action: 'process_one',
            id: nextDue ? nextDue.id : undefined
          })
        });

        state.activeSendingId = null;

        if (!res.ok) break;
        const json = await res.json().catch(function () { return null; });
        if (!json || !json.success || !json.data) break;

        applySnapshot(json.data, { autoProcess: false });
        broadcastUpdate();

        if (!json.data.has_more_due || !json.data.processed_item) {
          break;
        }

        // Brief yield so the UI visibly animates each item's transition cleanly
        await new Promise(function (resolve) { setTimeout(resolve, 180); });
      }
    } catch (_) {
      state.activeSendingId = null;
    } finally {
      state.isProcessingLoop = false;
      state.activeSendingId = null;
      renderAll();
      schedulePoll();
    }
  }

  async function handleRetryOne(id) {
    if (state.retryingIds.has(id)) return;
    state.retryingIds.add(id);
    renderAll();

    try {
      const res = await fetch(QUEUE_API, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ action: 'retry', id: id })
      });
      const json = await res.json().catch(function () { return null; });
      if (json && json.success && json.data) {
        state.retryingIds.delete(id);
        applySnapshot(json.data, { autoProcess: false });
        broadcastUpdate();
      }
    } catch (_) {
      // Fall through to cleanup
    } finally {
      state.retryingIds.delete(id);
      renderAll();
    }
  }

  async function handleRetryAllFailed() {
    if (els.retryAllBtn) {
      els.retryAllBtn.disabled = true;
      els.retryAllBtn.textContent = 'Retrying...';
    }

    try {
      const res = await fetch(QUEUE_API, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ action: 'retry_all_failed' })
      });
      const json = await res.json().catch(function () { return null; });
      if (json && json.success && json.data) {
        applySnapshot(json.data, { forceOpen: true, autoProcess: true });
        broadcastUpdate();
      }
    } catch (_) {
      // Ignore
    } finally {
      if (els.retryAllBtn) {
        els.retryAllBtn.disabled = false;
        els.retryAllBtn.textContent = '↻ Retry Failed';
      }
    }
  }

  function schedulePoll() {
    if (state.pollTimer) {
      clearTimeout(state.pollTimer);
      state.pollTimer = null;
    }
    if (document.hidden) return;

    const isActive =
      state.isOpen ||
      state.isProcessingLoop ||
      Number(state.stats.sending_ui || 0) > 0;
    const intervalMs = isActive ? 3000 : 12000;

    state.pollTimer = setTimeout(function () {
      fetchSnapshot({ autoProcess: !state.isProcessingLoop });
    }, intervalMs);
  }

  async function initEmailQueueWidget() {
    if (state.initialized) return;
    if (!window.PERSYSAdminGuard || !window.PERSYSAdminGuard.ready) return;

    const authorized = await window.PERSYSAdminGuard.ready;
    if (!authorized) return;

    // Strictly Admin-only: never render for Principal or User accounts
    const pFlags = window.PERSYSAdminGuard.getPrincipalFeatures
      ? window.PERSYSAdminGuard.getPrincipalFeatures()
      : {};
    if (pFlags && pFlags.is_principal) return;

    state.initialized = true;
    createDrawerDom();

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        state.channel = new BroadcastChannel('persys_email_queue');
        state.channel.onmessage = function () {
          if (!state.isProcessingLoop) {
            fetchSnapshot({ autoProcess: false });
          }
        };
      }
    } catch (_) {
      // Ignore if unsupported
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        fetchSnapshot({ autoProcess: true });
      } else if (state.pollTimer) {
        clearTimeout(state.pollTimer);
        state.pollTimer = null;
      }
    });

    await fetchSnapshot({ autoProcess: true });
  }

  window.PERSYSEmailQueue = {
    open: function () {
      if (!state.initialized) return;
      openDrawer();
      fetchSnapshot({ autoProcess: true });
    },
    close: function () {
      if (!state.initialized) return;
      closeDrawer(true);
    },
    refresh: function () {
      if (!state.initialized) return;
      fetchSnapshot({ autoProcess: true });
    },
    notifyQueued: function () {
      if (!state.initialized) return;
      state.userMinimized = false;
      openDrawer();
      fetchSnapshot({ forceOpen: true, autoProcess: true });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEmailQueueWidget);
  } else {
    initEmailQueueWidget();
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
