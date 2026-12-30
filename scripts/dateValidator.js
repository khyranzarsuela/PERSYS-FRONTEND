/**
 * PERSYS — Centralized Server-Driven Date Validator
 * -------------------------------------------------
 * Single reusable module that:
 *   1. Fetches the authoritative server date (Asia/Manila) from
 *      GET /api/system/server-date.php (never hardcodes any year).
 *   2. Dynamically applies HTML `min` and `max` attributes to every
 *      `<input type="date" data-date-rule="...">` (static and dynamic).
 *   3. Validates on `input`, `change`, `blur`, and form `submit` (capture phase),
 *      rejecting impossible years (e.g. 1000, 3000), invalid calendar dates
 *      (e.g. Feb 30), and cross-field violations (end < start, appointment < dob + 18y).
 *   4. Toggles visual green (valid) / red (invalid) classes and inline guidance.
 */
(function () {
  'use strict';

  const GLOBAL_MIN_DATE = '1950-01-01';
  const GLOBAL_MAX_FUTURE_YEARS = 5;

  // Fallback uses runtime Manila clock only until server-date.php responds
  function getManilaClockToday() {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(new Date());
      const y = parts.find(p => p.type === 'year')?.value;
      const m = parts.find(p => p.type === 'month')?.value;
      const d = parts.find(p => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch (_) { /* fallback below */ }
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  let serverDate = getManilaClockToday();
  let serverYear = Number(serverDate.slice(0, 4));
  let isServerSynced = false;

  function applyServerDate(ymd) {
    if (typeof ymd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ymd.trim())) {
      serverDate = ymd.trim();
      serverYear = Number(serverDate.slice(0, 4));
      isServerSynced = true;
      initAllDateInputs(document);
    }
  }

  function isStrictCalendarDate(val) {
    if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
    const [y, m, d] = val.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }

  function shiftYearsYmd(ymd, deltaYears) {
    const [y, m, d] = ymd.split('-').map(Number);
    const targetYear = y + deltaYears;
    // Handle Feb 29 -> Feb 28 in non-leap years
    const maxDay = new Date(Date.UTC(targetYear, m, 0)).getUTCDate();
    const clampedDay = Math.min(d, maxDay);
    return `${String(targetYear).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  }

  function getBounds(rule) {
    const today = serverDate;
    const year = serverYear;
    const globalMin = GLOBAL_MIN_DATE;
    const globalMax = `${year + GLOBAL_MAX_FUTURE_YEARS}-12-31`;

    let min = globalMin;
    let max = globalMax;

    switch (String(rule || 'filter').trim().toLowerCase()) {
      case 'appointment':
        min = `${Math.max(1950, year - 65)}-01-01`;
        max = today;
        break;
      case 'appointment_edit':
        min = globalMin;
        max = today;
        break;
      case 'dob':
        min = `${Math.max(1950, year - 100)}-01-01`;
        max = shiftYearsYmd(today, -18);
        break;
      case 'leave':
        min = `${year - 1}-01-01`;
        max = `${year + 2}-12-31`;
        break;
      case 'past_event':
        min = `${Math.max(1950, year - 65)}-01-01`;
        max = today;
        break;
      case 'filter':
        min = globalMin;
        max = `${year + 2}-12-31`;
        break;
      case 'holiday':
      default:
        min = globalMin;
        max = globalMax;
        break;
    }

    if (min < globalMin) min = globalMin;
    if (max > globalMax) max = globalMax;

    return { min, max, globalMin, globalMax };
  }

  /**
   * Validate a raw YYYY-MM-DD string against global guardrails and rule preset.
   */
  function validateValue(rawValue, rule = 'filter', options = {}) {
    const required = Boolean(options.required);
    const label = options.label || 'Date';
    const val = String(rawValue ?? '').trim();
    const bounds = getBounds(rule);

    if (options.badInput) {
      return {
        valid: false,
        state: 'invalid',
        message: `${label} is not a valid calendar date.`,
        min: bounds.min,
        max: bounds.max
      };
    }

    if (!val) {
      if (required) {
        return {
          valid: false,
          state: 'invalid',
          message: `${label} is required.`,
          min: bounds.min,
          max: bounds.max
        };
      }
      return { valid: true, state: 'neutral', message: '', min: bounds.min, max: bounds.max };
    }

    if (!isStrictCalendarDate(val)) {
      return {
        valid: false,
        state: 'invalid',
        message: `${label} must be a valid calendar date (YYYY-MM-DD).`,
        min: bounds.min,
        max: bounds.max
      };
    }

    if (val < bounds.globalMin || val > bounds.globalMax) {
      return {
        valid: false,
        state: 'invalid',
        message: `${label} must be between ${bounds.globalMin} and ${bounds.globalMax}.`,
        min: bounds.min,
        max: bounds.max
      };
    }

    const effectiveRule = (
      rule === 'appointment' &&
      options.unchangedFrom &&
      val === options.unchangedFrom
    ) ? 'appointment_edit' : rule;

    const effBounds = getBounds(effectiveRule);

    if (val < effBounds.min) {
      return {
        valid: false,
        state: 'invalid',
        message: `${label} cannot be earlier than ${effBounds.min}.`,
        min: effBounds.min,
        max: effBounds.max
      };
    }

    if (val > effBounds.max) {
      const futureRules = ['appointment', 'appointment_edit', 'past_event'];
      const suffix = futureRules.includes(effectiveRule)
        ? `cannot be in the future (latest: ${effBounds.max}).`
        : `cannot be later than ${effBounds.max}.`;
      return {
        valid: false,
        state: 'invalid',
        message: `${label} ${suffix}`,
        min: effBounds.min,
        max: effBounds.max
      };
    }

    // Cross-field: appointment >= dob + 18 years
    if ((rule === 'appointment' || rule === 'appointment_edit') && options.dob && isStrictCalendarDate(options.dob)) {
      const minFromDob = shiftYearsYmd(options.dob, 18);
      if (val < minFromDob) {
        return {
          valid: false,
          state: 'invalid',
          message: `${label} must be at least 18 years after Date of Birth (${minFromDob}).`,
          min: effBounds.min,
          max: effBounds.max
        };
      }
    }

    // Cross-field: date >= startDate (e.g., end_date >= start_date, promotion >= original appointment)
    if (options.afterDate && isStrictCalendarDate(options.afterDate) && val < options.afterDate) {
      const afterLabel = options.afterLabel || 'the start date';
      return {
        valid: false,
        state: 'invalid',
        message: `${label} cannot be earlier than ${afterLabel}.`,
        min: effBounds.min,
        max: effBounds.max
      };
    }

    return { valid: true, state: 'valid', message: 'Looks good', min: effBounds.min, max: effBounds.max };
  }

  function injectStyles() {
    if (document.getElementById('persys-date-validator-styles')) return;
    const style = document.createElement('style');
    style.id = 'persys-date-validator-styles';
    style.textContent = `
      input[type="date"].persys-date-valid {
        border-color: #16a34a !important;
        background-color: #f0fdf4 !important;
        box-shadow: 0 0 0 2px rgba(22, 163, 74, 0.14) !important;
      }
      input[type="date"].persys-date-invalid {
        border-color: #dc2626 !important;
        background-color: #fef2f2 !important;
        box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.16) !important;
      }
      .persys-date-feedback {
        display: block;
        margin-top: 4px;
        font-size: 0.72rem;
        font-weight: 600;
        line-height: 1.35;
      }
      .persys-date-feedback.is-invalid {
        color: #dc2626;
      }
      .persys-date-feedback.is-valid {
        color: #15803d;
      }
      html[data-theme="dark"] input[type="date"].persys-date-valid {
        border-color: #22c55e !important;
        background-color: rgba(22, 163, 74, 0.14) !important;
        box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.2) !important;
      }
      html[data-theme="dark"] input[type="date"].persys-date-invalid {
        border-color: #f87171 !important;
        background-color: rgba(220, 38, 38, 0.16) !important;
        box-shadow: 0 0 0 2px rgba(248, 113, 113, 0.22) !important;
      }
      html[data-theme="dark"] .persys-date-feedback.is-invalid {
        color: #fca5a5;
      }
      html[data-theme="dark"] .persys-date-feedback.is-valid {
        color: #4ade80;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function inferLabel(el) {
    if (el.dataset.dateLabel) return el.dataset.dateLabel;
    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl && lbl.textContent) {
        return lbl.textContent.replace(/\*/g, '').trim();
      }
    }
    return el.getAttribute('aria-label') || 'Date';
  }

  function applyHtmlBounds(el) {
    if (!el || el.tagName !== 'INPUT' || el.type !== 'date') return;
    const rule = el.dataset.dateRule || 'filter';
    const bounds = getBounds(rule);
    el.setAttribute('min', bounds.min);
    el.setAttribute('max', bounds.max);
  }

  function findFeedbackSlot(el) {
    const fieldWrap = el.closest('.add-emp-field, .form-group, .ph-holiday-field, .lr-field, .report-date-field, .modal-field, .p-leave-field');
    return fieldWrap || el.parentElement;
  }

  function validateInput(el, options = {}) {
    if (!el || el.tagName !== 'INPUT' || el.type !== 'date' || el.disabled) {
      return { valid: true, state: 'neutral', message: '' };
    }

    const rule = el.dataset.dateRule || 'filter';
    const isCustomManaged = el.dataset.dateManaged === 'custom';
    const afterSelector = el.dataset.dateAfter || '';
    const dobSelector = el.dataset.dateDob || '';

    let afterDate = '';
    let afterLabel = '';
    if (afterSelector) {
      const afterEl = document.querySelector(afterSelector);
      if (afterEl) {
        afterDate = String(afterEl.value || '').trim();
        afterLabel = inferLabel(afterEl);
      }
    }

    let dobVal = '';
    if (dobSelector) {
      const dobEl = document.querySelector(dobSelector);
      if (dobEl) dobVal = String(dobEl.value || '').trim();
    }

    const res = validateValue(el.value, rule, {
      required: options.forceRequired ? true : el.required,
      label: inferLabel(el),
      badInput: Boolean(el.validity && el.validity.badInput),
      afterDate,
      afterLabel,
      dob: dobVal,
      unchangedFrom: el.dataset.dateOriginalValue || ''
    });

    // Always keep native customValidity synchronized so reportValidity() works too
    try {
      el.setCustomValidity(res.valid ? '' : res.message);
    } catch (_) { /* ignore */ }

    // If a custom table/form validator manages its own visual feedback, only set classes on invalid
    if (isCustomManaged) {
      if (!res.valid) {
        el.classList.remove('is-field-valid', 'persys-date-valid');
        el.classList.add('is-field-invalid', 'persys-date-invalid');
      } else {
        el.classList.remove('persys-date-invalid');
      }
      return res;
    }

    el.classList.remove('persys-date-valid', 'persys-date-invalid', 'is-field-valid', 'is-field-invalid');
    const slot = findFeedbackSlot(el);
    let fb = slot ? slot.querySelector(`.persys-date-feedback[data-for="${CSS.escape(el.id || el.name || '')}"]`) : null;
    if (!fb && slot && !el.id && !el.name) {
      fb = slot.querySelector('.persys-date-feedback');
    }

    if (res.state === 'invalid') {
      el.classList.add('persys-date-invalid', 'is-field-invalid');
      if (slot && el.dataset.dateInline !== 'none') {
        if (!fb) {
          fb = document.createElement('span');
          fb.className = 'persys-date-feedback';
          if (el.id || el.name) fb.dataset.for = el.id || el.name;
          slot.appendChild(fb);
        }
        fb.className = 'persys-date-feedback is-invalid';
        fb.textContent = '✕ ' + res.message;
      }
    } else if (res.state === 'valid' && el.value.trim() !== '') {
      el.classList.add('persys-date-valid', 'is-field-valid');
      if (fb) fb.remove();
    } else {
      if (fb) fb.remove();
    }

    return res;
  }

  function bindDateInput(el) {
    if (!el || el.tagName !== 'INPUT' || el.type !== 'date') return;
    applyHtmlBounds(el);

    if (el.dataset.persysDateBound === '1') return;
    el.dataset.persysDateBound = '1';

    const onEvent = () => {
      validateInput(el);
      // Re-validate any dependent input whose data-date-after or data-date-dob points to this element
      if (el.id) {
        document.querySelectorAll(`input[type="date"][data-date-after="#${CSS.escape(el.id)}"], input[type="date"][data-date-dob="#${CSS.escape(el.id)}"]`)
          .forEach(dep => {
            if (dep.value.trim() !== '' || (dep.validity && dep.validity.badInput)) {
              validateInput(dep);
            }
          });
      }
    };

    el.addEventListener('change', onEvent);
    el.addEventListener('blur', onEvent);
    el.addEventListener('input', () => {
      if (el.value.trim() !== '' || (el.validity && el.validity.badInput)) {
        onEvent();
      }
    });
  }

  function initAllDateInputs(root = document) {
    injectStyles();
    const scope = root && root.querySelectorAll ? root : document;
    if (scope.tagName === 'INPUT' && scope.type === 'date') {
      bindDateInput(scope);
      return;
    }
    scope.querySelectorAll('input[type="date"]').forEach(bindDateInput);
  }

  function validateContainer(root) {
    if (!root || !root.querySelectorAll) return true;
    let firstInvalid = null;
    root.querySelectorAll('input[type="date"]').forEach(el => {
      if (el.disabled || el.offsetParent === null) return;
      const res = validateInput(el);
      if (!res.valid && !firstInvalid) {
        firstInvalid = el;
      }
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return false;
    }
    return true;
  }

  // Global form submit guard (capture phase) so no form can submit an out-of-range date
  document.addEventListener('submit', function (event) {
    const form = event.target;
    if (!form || form.tagName !== 'FORM') return;
    const dateInputs = form.querySelectorAll('input[type="date"]');
    if (!dateInputs.length) return;

    let firstInvalid = null;
    dateInputs.forEach(el => {
      if (el.disabled) return;
      const res = validateInput(el);
      if (!res.valid && !firstInvalid) {
        firstInvalid = el;
      }
    });

    if (firstInvalid) {
      event.preventDefault();
      event.stopImmediatePropagation();
      firstInvalid.focus();
    }
  }, true);

  // Fetch authoritative server date from PHP backend (Asia/Manila)
  const readyPromise = (async function fetchServerDate() {
    try {
      // Reuse session server_date immediately if guard already fetched me.php
      if (window.PERSYSSession && window.PERSYSSession.ready) {
        window.PERSYSSession.ready.then(session => {
          if (session && session.server_date && !isServerSynced) {
            applyServerDate(session.server_date);
          }
        }).catch(() => {});
      }

      const base = (window.PERSYS_CONFIG && window.PERSYS_CONFIG.API_BASE_URL) || '';
      const resp = await fetch(`${base}/api/system/server-date.php`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json && json.success && json.server_date) {
          applyServerDate(json.server_date);
        }
      }
    } catch (_) {
      // Keep Manila clock fallback if offline
    }
    return { serverDate, serverYear, isServerSynced };
  })();

  // Initialize on DOM ready + observe dynamically added inputs
  function startObserver() {
    initAllDateInputs(document);
    if (!document.body || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(mutations => {
      for (const m of mutations) {
        m.addedNodes.forEach(node => {
          if (node.nodeType === 1) {
            initAllDateInputs(node);
          }
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }

  window.PERSYSDateValidator = Object.freeze({
    ready: readyPromise,
    getServerDate: () => serverDate,
    getServerYear: () => serverYear,
    getBounds,
    validateValue,
    validateInput,
    validateContainer,
    init: initAllDateInputs,
    applyServerDate
  });
})();
