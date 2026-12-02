/* ============================================================
   PERSYS — Shared Real-Time Live Sync Engine (liveSync.js)
   - Lightweight 3s change-token polling (/api/realtime/sync.php)
   - Instant cross-tab sync via BroadcastChannel('persys_live_sync')
   - Auto-pauses on hidden tab, catches up immediately on focus
   - Live account deactivation / session-end enforcement (HTTP 401)
   - Non-intrusive toast notifications + brief value highlight flash
   ============================================================ */
(function () {
  if (window.PERSYSLiveSync) return;

  const SYNC_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/realtime/sync.php`;
  const CHANNEL_NAME = 'persys_live_sync';
  const BASE_INTERVAL_MS = 3000;
  const MAX_BACKOFF_MS = 12000;

  const subscribers = new Set();
  let channel = null;
  let pollTimer = null;
  let isChecking = false;
  let started = false;
  let consecutiveErrors = 0;
  let sessionInvalidHandled = false;

  let prevView = null;
  let prevTokens = null;
  let prevSummary = null;

  // Track recent local mutations (in THIS tab) so we don't fire redundant toasts for our own clicks
  const localMutationUntil = Object.create(null);

  function markLocalDomains(domains) {
    const expiry = Date.now() + 3200;
    (Array.isArray(domains) ? domains : [domains]).forEach(function (d) {
      if (d) localMutationUntil[d] = expiry;
    });
  }

  function isLocalMutation(domain) {
    return (localMutationUntil[domain] || 0) > Date.now();
  }

  /* ── Toast Stack & Highlight Flash UI ───────────────────── */
  function ensureToastStack() {
    let stack = document.getElementById('persysLiveToastStack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'persysLiveToastStack';
      stack.className = 'persys-live-toast-stack';
      stack.setAttribute('aria-live', 'polite');
      stack.setAttribute('aria-atomic', 'false');
      document.body.appendChild(stack);
    }
    return stack;
  }

  function showToast(title, message, variant) {
    if (!document.body) return;
    const stack = ensureToastStack();
    const kind = variant || 'info';

    // Cap visible toasts to 3 so rapid updates stay tidy
    while (stack.children.length >= 3) {
      stack.removeChild(stack.firstElementChild);
    }

    const toast = document.createElement('div');
    toast.className = `persys-live-toast persys-live-toast--${kind}`;
    toast.setAttribute('role', 'status');

    const iconWrap = document.createElement('span');
    iconWrap.className = 'persys-live-toast-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    if (kind === 'success') {
      iconWrap.innerHTML =
        '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>';
    } else if (kind === 'warning') {
      iconWrap.innerHTML =
        '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    } else {
      iconWrap.innerHTML =
        '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    }

    const body = document.createElement('div');
    body.className = 'persys-live-toast-body';

    const titleEl = document.createElement('div');
    titleEl.className = 'persys-live-toast-title';
    titleEl.textContent = title || 'Live Update';

    const msgEl = document.createElement('div');
    msgEl.className = 'persys-live-toast-msg';
    msgEl.textContent = message || '';

    body.appendChild(titleEl);
    if (message) body.appendChild(msgEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'persys-live-toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '×';

    function dismiss() {
      if (toast.dataset.dismissed) return;
      toast.dataset.dismissed = '1';
      toast.classList.add('is-leaving');
      setTimeout(function () {
        toast.remove();
      }, 220);
    }

    closeBtn.addEventListener('click', dismiss);

    toast.append(iconWrap, body, closeBtn);
    stack.appendChild(toast);

    // Trigger entrance transition
    requestAnimationFrame(function () {
      toast.classList.add('is-visible');
    });

    setTimeout(dismiss, 4800);
  }

  function flashElement(elOrSelector) {
    const el =
      typeof elOrSelector === 'string'
        ? document.querySelector(elOrSelector)
        : elOrSelector;
    if (!el || !el.classList) return;
    el.classList.remove('persys-live-flash');
    // Force reflow so rapid consecutive updates re-trigger the animation
    void el.offsetWidth;
    el.classList.add('persys-live-flash');
    setTimeout(function () {
      el.classList.remove('persys-live-flash');
    }, 1500);
  }

  function flashElements(selectorsOrEls) {
    (selectorsOrEls || []).forEach(flashElement);
  }

  /* ── Delta Toast Messages ───────────────────────────────── */
  function formatNum(v) {
    const n = Number(v || 0);
    return Number.isFinite(n) ? n.toFixed(2) : '0.00';
  }

  function emitDeltaToasts(view, changed, summary, oldSummary) {
    if (!oldSummary || !summary) return;
    const isPersonalView = view === 'user' || view === 'principal';

    // 1. User / Principal Service Credit balance changes
    if (isPersonalView && changed.includes('service_credits') && !isLocalMutation('service_credits')) {
      const nb = summary.balances || {};
      const ob = oldSummary.balances || {};
      const pools = [
        { key: 'local', label: 'Local' },
        { key: 'national', label: 'National' },
        { key: 'wellness', label: 'Wellness' }
      ];
      const parts = [];
      let anyIncrease = false;
      pools.forEach(function (p) {
        const diff = Number(((nb[p.key] || 0) - (ob[p.key] || 0)).toFixed(2));
        if (Math.abs(diff) >= 0.005) {
          const sign = diff > 0 ? '+' : '';
          if (diff > 0) anyIncrease = true;
          parts.push(`${sign}${formatNum(diff)} ${p.label} (Balance: ${formatNum(nb[p.key])})`);
        }
      });
      if (parts.length > 0) {
        showToast(
          'Service Credits Updated',
          parts.join(' • '),
          anyIncrease ? 'success' : 'info'
        );
      }
    }

    // 2. Leave Request status changes
    if (changed.includes('leave_requests') && !isLocalMutation('leave_requests')) {
      const nl = summary.leave_requests || {};
      const ol = oldSummary.leave_requests || {};

      if (isPersonalView) {
        if ((nl.approved || 0) > (ol.approved || 0)) {
          const reqNum = nl.latest_reviewed?.request_number
            ? `${nl.latest_reviewed.request_number} `
            : '';
          showToast(
            'Leave Request Approved',
            `Your leave request ${reqNum}has been approved.`,
            'success'
          );
        } else if ((nl.rejected || 0) > (ol.rejected || 0)) {
          const reqNum = nl.latest_reviewed?.request_number
            ? `${nl.latest_reviewed.request_number} `
            : '';
          showToast(
            'Leave Request Disapproved',
            `Your leave request ${reqNum}was disapproved. Check details for notes.`,
            'warning'
          );
        }
      } else if (view === 'admin') {
        if ((nl.pending || 0) > (ol.pending || 0)) {
          const lp = nl.latest_pending || {};
          const detail = lp.employee_name
            ? `${lp.employee_name} filed ${lp.request_number || 'a leave request'}.`
            : 'A new pending leave request arrived.';
          showToast('New Leave Request', detail, 'info');
        }
      }
    }

    // 3. Profile Edit Requests changes
    if (changed.includes('profile_edit_requests') && !isLocalMutation('profile_edit_requests')) {
      const ne = summary.profile_edit_requests || {};
      const oe = oldSummary.profile_edit_requests || {};

      if (isPersonalView) {
        if ((ne.resolved || 0) > (oe.resolved || 0)) {
          showToast(
            'Profile Edit Request Resolved',
            'Your personal details update request was marked as Resolved.',
            'success'
          );
        } else if ((ne.declined || 0) > (oe.declined || 0)) {
          showToast(
            'Profile Edit Request Declined',
            'Your profile edit request was declined. Check details for admin notes.',
            'warning'
          );
        }
      } else if (view === 'admin') {
        if ((ne.pending || 0) > (oe.pending || 0)) {
          const latest = ne.latest || {};
          const detail = latest.employee_name
            ? `${latest.employee_name} requested a ${latest.category || 'profile'} update.`
            : 'A new profile edit request arrived.';
          showToast('New Profile Edit Request', detail, 'info');
        }
      }
    }

    // 4. User Profile details updated by Admin
    if (changed.includes('profile') && !isLocalMutation('profile')) {
      showToast(
        'Profile Updated',
        'Your personnel profile information was updated.',
        'info'
      );
    }
  }

  /* ── Handle Live Account Deactivation / Session Expiry ──── */
  function handleSessionInvalid(message) {
    if (sessionInvalidHandled) return;
    sessionInvalidHandled = true;
    stopPolling();

    showToast(
      'Session Ended',
      message || 'Your account was deactivated or your session expired. Redirecting to login...',
      'warning'
    );

    setTimeout(function () {
      try {
        window.location.replace('../../index.html');
      } catch (_) {
        window.location.href = '../../index.html';
      }
    }, 1800);
  }

  /* ── Core Poll Cycle ────────────────────────────────────── */
  function stopPolling() {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  }

  function scheduleNextPoll() {
    stopPolling();
    if (document.hidden || sessionInvalidHandled) return;
    const delay =
      consecutiveErrors === 0
        ? BASE_INTERVAL_MS
        : Math.min(MAX_BACKOFF_MS, BASE_INTERVAL_MS * Math.pow(2, consecutiveErrors));
    pollTimer = setTimeout(function () {
      checkNow();
    }, delay);
  }

  async function checkNow(opts) {
    if (sessionInvalidHandled) return;
    if (isChecking) return;
    if (document.hidden && !(opts && opts.force)) return;

    isChecking = true;
    try {
      const res = await fetch(SYNC_API, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });

      if (res.status === 401) {
        const body = await res.json().catch(function () { return null; });
        handleSessionInvalid(body?.message);
        return;
      }

      if (!res.ok) {
        consecutiveErrors++;
        return;
      }

      const json = await res.json().catch(function () { return null; });
      if (!json || !json.success || !json.data || !json.data.tokens) {
        consecutiveErrors++;
        return;
      }

      consecutiveErrors = 0;
      const { view, tokens, summary } = json.data;

      // Baseline initialization on first poll
      if (!prevTokens) {
        prevView = view;
        prevTokens = tokens;
        prevSummary = summary;
        return;
      }

      // If view switched in another tab (e.g. Admin <-> User), reset baseline & notify all
      const viewChanged = prevView && prevView !== view;
      const changedDomains = [];

      Object.keys(tokens).forEach(function (domain) {
        if (viewChanged || tokens[domain] !== prevTokens[domain]) {
          changedDomains.push(domain);
        }
      });

      const oldSummarySnapshot = prevSummary;
      prevView = view;
      prevTokens = tokens;
      prevSummary = summary;

      if (changedDomains.length === 0) {
        return;
      }

      if (!viewChanged) {
        emitDeltaToasts(view, changedDomains, summary, oldSummarySnapshot);
      }

      // Notify every subscribed page module whose watched domains changed
      subscribers.forEach(function (entry) {
        const matched = entry.domains.filter(function (d) {
          return changedDomains.includes(d);
        });
        if (matched.length === 0) return;

        try {
          entry.callback({
            changedDomains: matched,
            allChanged: changedDomains,
            view: view,
            summary: summary,
            prevSummary: oldSummarySnapshot,
            isLocalOrigin: matched.every(isLocalMutation)
          });
        } catch (err) {
          console.error('PERSYSLiveSync subscriber error:', err);
        }
      });
    } catch (_) {
      // Quietly back off on transient network interruptions
      consecutiveErrors++;
    } finally {
      isChecking = false;
      scheduleNextPoll();
    }
  }

  /* ── BroadcastChannel (Instant Same-Browser Cross-Tab Sync) */
  function initBroadcastChannel() {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = function (evt) {
        if (sessionInvalidHandled) return;
        const payload = evt && evt.data ? evt.data : null;
        if (!payload || payload.type !== 'domains_changed') return;
        // Another tab just wrote to the server — check immediately!
        checkNow({ force: true });
      };
    } catch (_) {
      channel = null;
    }
  }

  function notifyChange(domains) {
    const list = Array.isArray(domains) ? domains : [domains];
    markLocalDomains(list);

    if (channel) {
      try {
        channel.postMessage({
          type: 'domains_changed',
          domains: list,
          at: Date.now()
        });
      } catch (_) {
        // Ignore
      }
    }

    // Re-baseline this tab shortly after local mutation settles
    setTimeout(function () {
      checkNow();
    }, 350);
  }

  /* ── Lifecycle Bootstrap ────────────────────────────────── */
  async function start() {
    if (started) return;
    started = true;

    // Wait for whichever auth guard is present on this page
    try {
      if (window.PERSYSAdminGuard && window.PERSYSAdminGuard.ready) {
        const ok = await window.PERSYSAdminGuard.ready;
        if (!ok) return;
      } else if (window.PERSYSUserGuard && window.PERSYSUserGuard.ready) {
        const ok = await window.PERSYSUserGuard.ready;
        if (!ok) return;
      }
    } catch (_) {
      return;
    }

    initBroadcastChannel();

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopPolling();
      } else {
        checkNow({ force: true });
      }
    });

    window.addEventListener('focus', function () {
      if (!document.hidden) {
        checkNow({ force: true });
      }
    });

    // Establish initial baseline immediately
    await checkNow({ force: true });
  }

  function subscribe(domains, callback) {
    const list = (Array.isArray(domains) ? domains : [domains]).filter(Boolean);
    if (list.length === 0 || typeof callback !== 'function') {
      return function () {};
    }
    const entry = { domains: list, callback: callback };
    subscribers.add(entry);
    return function unsubscribe() {
      subscribers.delete(entry);
    };
  }

  window.PERSYSLiveSync = {
    subscribe: subscribe,
    notifyChange: notifyChange,
    showToast: showToast,
    flashElement: flashElement,
    flashElements: flashElements,
    checkNow: checkNow
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
