/**
 * PERSYS — Shared Password Strength & Confirm Match Helper
 * ---------------------------------------------------------
 * Provides:
 *   - Unified minimum password length constant (6 characters)
 *   - Live 3-segment strength bar (Too short / Weak / Medium / Strong)
 *   - Live confirm-password match feedback while typing
 *
 * Informational only: does not block "Weak" passwords as long as
 * length >= MIN_LENGTH (6).
 */
(function () {
  'use strict';

  var MIN_LENGTH = 6;
  var REMEMBER_COOKIE_NAME = 'persys_saved_login';

  function injectStylesOnce() {
    if (document.getElementById('persys-pw-strength-styles')) return;
    var style = document.createElement('style');
    style.id = 'persys-pw-strength-styles';
    style.textContent = [
      '.pw-live-meter { margin-top: 8px; display: flex; flex-direction: column; gap: 5px; }',
      '.pw-live-meter[hidden] { display: none !important; }',
      '.pw-live-bars { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; height: 6px; }',
      '.pw-live-seg { border-radius: 999px; background: #E5E7EB; transition: background-color 0.2s ease, transform 0.2s ease; }',
      '[data-theme="dark"] .pw-live-seg { background: #374151; }',
      '.pw-live-meter[data-level="too-short"] .pw-live-seg:nth-child(1),',
      '.pw-live-meter[data-level="weak"] .pw-live-seg:nth-child(1) { background: #EF4444; }',
      '.pw-live-meter[data-level="medium"] .pw-live-seg:nth-child(1),',
      '.pw-live-meter[data-level="medium"] .pw-live-seg:nth-child(2) { background: #F59E0B; }',
      '.pw-live-meter[data-level="strong"] .pw-live-seg { background: #16A34A; }',
      '.pw-live-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 0.78rem; line-height: 1.35; }',
      '.pw-live-badge { font-weight: 700; padding: 1px 8px; border-radius: 999px; font-size: 0.72rem; letter-spacing: 0.01em; }',
      '.pw-live-meter[data-level="too-short"] .pw-live-badge,',
      '.pw-live-meter[data-level="weak"] .pw-live-badge { background: rgba(239, 68, 68, 0.12); color: #DC2626; }',
      '.pw-live-meter[data-level="medium"] .pw-live-badge { background: rgba(245, 158, 11, 0.15); color: #B45309; }',
      '.pw-live-meter[data-level="strong"] .pw-live-badge { background: rgba(22, 163, 74, 0.14); color: #15803D; }',
      '[data-theme="dark"] .pw-live-meter[data-level="too-short"] .pw-live-badge,',
      '[data-theme="dark"] .pw-live-meter[data-level="weak"] .pw-live-badge { color: #F87171; }',
      '[data-theme="dark"] .pw-live-meter[data-level="medium"] .pw-live-badge { color: #FBBF24; }',
      '[data-theme="dark"] .pw-live-meter[data-level="strong"] .pw-live-badge { color: #4ADE80; }',
      '.pw-live-hint { color: #6B7280; font-size: 0.76rem; }',
      '[data-theme="dark"] .pw-live-hint { color: #9CA3AF; }',
      '.pw-match-status { margin-top: 6px; font-size: 0.8rem; font-weight: 600; display: flex; align-items: center; gap: 6px; line-height: 1.35; }',
      '.pw-match-status[hidden] { display: none !important; }',
      '.pw-match-status.is-match { color: #15803D; }',
      '.pw-match-status.is-mismatch { color: #DC2626; }',
      '[data-theme="dark"] .pw-match-status.is-match { color: #4ADE80; }',
      '[data-theme="dark"] .pw-match-status.is-mismatch { color: #F87171; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function evaluate(password) {
    var val = typeof password === 'string' ? password : '';
    if (val.length === 0) {
      return { level: 'empty', label: '', hint: '' };
    }
    if (val.length < MIN_LENGTH) {
      return {
        level: 'too-short',
        label: 'Too short',
        hint: 'Minimum ' + MIN_LENGTH + ' characters required'
      };
    }

    var hasLower = /[a-z]/.test(val);
    var hasUpper = /[A-Z]/.test(val);
    var hasDigit = /\d/.test(val);
    var hasSymbol = /[^A-Za-z0-9]/.test(val);
    var types = (hasLower ? 1 : 0) + (hasUpper ? 1 : 0) + (hasDigit ? 1 : 0) + (hasSymbol ? 1 : 0);

    if ((val.length >= 10 && types >= 3) || (val.length >= 8 && types === 4)) {
      return {
        level: 'strong',
        label: 'Strong',
        hint: 'Strong password'
      };
    }

    if ((val.length >= MIN_LENGTH && types >= 2) || (val.length >= 10 && types === 1)) {
      return {
        level: 'medium',
        label: 'Medium',
        hint: 'Good — add uppercase, numbers, or symbols for a strong password'
      };
    }

    return {
      level: 'weak',
      label: 'Weak',
      hint: 'Add uppercase letters, numbers, or symbols to strengthen it'
    };
  }

  function findInsertAnchor(inputEl) {
    if (!inputEl) return null;
    var wrapper = inputEl.closest('.password-wrapper, .security-pw-wrap, .create-account-password-wrapper');
    return wrapper || inputEl;
  }

  function attach(options) {
    if (!options || !options.passwordInput) {
      return { refresh: function () {}, reset: function () {} };
    }

    injectStylesOnce();

    var pwInput = options.passwordInput;
    var confirmInput = options.confirmInput || null;

    // Avoid duplicating widgets if attach() is called twice on the same input
    if (pwInput.dataset.pwStrengthAttached === '1') {
      return {
        refresh: function () {
          pwInput.dispatchEvent(new Event('input'));
          if (confirmInput) confirmInput.dispatchEvent(new Event('input'));
        },
        reset: function () {
          pwInput.dispatchEvent(new Event('input'));
          if (confirmInput) confirmInput.dispatchEvent(new Event('input'));
        }
      };
    }
    pwInput.dataset.pwStrengthAttached = '1';

    // Build strength meter DOM
    var meter = document.createElement('div');
    meter.className = 'pw-live-meter';
    meter.setAttribute('aria-live', 'polite');
    meter.hidden = true;
    meter.innerHTML =
      '<div class="pw-live-bars" aria-hidden="true">' +
        '<span class="pw-live-seg"></span>' +
        '<span class="pw-live-seg"></span>' +
        '<span class="pw-live-seg"></span>' +
      '</div>' +
      '<div class="pw-live-meta">' +
        '<span class="pw-live-badge"></span>' +
        '<span class="pw-live-hint"></span>' +
      '</div>';

    var badgeEl = meter.querySelector('.pw-live-badge');
    var hintEl = meter.querySelector('.pw-live-hint');

    var pwAnchor = findInsertAnchor(pwInput);
    if (pwAnchor && pwAnchor.parentNode) {
      pwAnchor.parentNode.insertBefore(meter, pwAnchor.nextSibling);
    }

    // Build confirm match indicator DOM (when confirmInput is supplied)
    var matchEl = null;
    if (confirmInput) {
      matchEl = document.createElement('div');
      matchEl.className = 'pw-match-status';
      matchEl.setAttribute('aria-live', 'polite');
      matchEl.hidden = true;

      var confirmAnchor = findInsertAnchor(confirmInput);
      if (confirmAnchor && confirmAnchor.parentNode) {
        confirmAnchor.parentNode.insertBefore(matchEl, confirmAnchor.nextSibling);
      }
    }

    function updateStrength() {
      var res = evaluate(pwInput.value);
      if (res.level === 'empty') {
        meter.hidden = true;
        meter.removeAttribute('data-level');
        badgeEl.textContent = '';
        hintEl.textContent = '';
        return;
      }
      meter.hidden = false;
      meter.setAttribute('data-level', res.level);
      badgeEl.textContent = res.label;
      hintEl.textContent = res.hint;
    }

    function updateMatch() {
      if (!confirmInput || !matchEl) return;
      var pw = pwInput.value;
      var cf = confirmInput.value;

      if (cf.length === 0) {
        matchEl.hidden = true;
        matchEl.className = 'pw-match-status';
        matchEl.textContent = '';
        return;
      }

      matchEl.hidden = false;
      if (pw === cf) {
        matchEl.className = 'pw-match-status is-match';
        matchEl.textContent = '✓ Passwords match';
      } else {
        matchEl.className = 'pw-match-status is-mismatch';
        matchEl.textContent = '✕ Passwords do not match';
      }
    }

    function refresh() {
      updateStrength();
      updateMatch();
    }

    function reset() {
      meter.hidden = true;
      meter.removeAttribute('data-level');
      if (matchEl) {
        matchEl.hidden = true;
        matchEl.className = 'pw-match-status';
        matchEl.textContent = '';
      }
    }

    pwInput.addEventListener('input', refresh);
    if (confirmInput) {
      confirmInput.addEventListener('input', updateMatch);
    }

    if (pwInput.form) {
      pwInput.form.addEventListener('reset', function () {
        setTimeout(reset, 0);
      });
    }

    return { refresh: refresh, reset: reset };
  }

  function readCookie(name) {
    try {
      var cookies = (document.cookie || '').split(';');
      for (var i = 0; i < cookies.length; i++) {
        var part = cookies[i].trim();
        if (part.indexOf(name + '=') === 0) {
          return decodeURIComponent(part.slice(name.length + 1));
        }
      }
    } catch (e) {
      // Ignore cookie parse errors
    }
    return '';
  }

  window.PERSYSPasswordHelper = Object.freeze({
    MIN_LENGTH: MIN_LENGTH,
    REMEMBER_COOKIE_NAME: REMEMBER_COOKIE_NAME,
    evaluate: evaluate,
    attach: attach,
    readCookie: readCookie
  });
})();
