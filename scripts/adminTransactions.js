/* ============================================================
   PERSYS — Admin Transactions
   Inline approve / reject per row + read-only View modal.
   ============================================================ */

const TX_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/transactions.php`;
const PROCESS_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/processTransaction.php`;
const FORM6_BASE = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/generateForm6.php`;
const USER_REQUEST_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/user/request.php`;
const CALENDAR_OVERLAPS_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/calendarOverlaps.php`;
const HOLIDAYS_LIST_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/holidays/?year=all`;

let rowsPerPage = 5;

// ── Module state ─────────────────────────────────────────────────
let allRequests = [];
let availableCreditTypes = [
  { credit_type_id: 1, credit_type_name: 'Local' },
  { credit_type_id: 2, credit_type_name: 'National' },
  { credit_type_id: 3, credit_type_name: 'Wellness' }
];
let filteredRows = [];
let currentPage = 1;
let filterDate = 'all';
let filterLeaveType = 'all';
const exitingRequestIds = new Set();

// ── Leave Reports state ──────────────────────────────────────────
let leaveReportRows = [];
let reportCurrentPage = 1;
let reportRowsPerPage = 5;
let cachedHolidayMap = new Map();

// Per-row pool selection state: { [requestId]: '1' | '2' | '' }
const rowPoolState = {};

// ── Bootstrap ────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  const authorized = await window.PERSYSAdminGuard.ready;
  if (!authorized) return;

  const pFlags = window.PERSYSAdminGuard.getPrincipalFeatures?.() || {};
  if (pFlags.is_principal && pFlags.personal_leave_request_mode) {
    await activatePrincipalLeaveRequestMode();
    return;
  }

  await loadTransactions();
  wireFilters();
  wireModal();

  // Real-time live sync for Admin Leave Requests & Leave Reports
  window.PERSYSLiveSync?.subscribe(['leave_requests', 'holidays'], async ({ changedDomains }) => {
    if (changedDomains.includes('holidays')) {
      await loadCachedHolidaysMap();
    }
    if (changedDomains.includes('leave_requests')) {
      // Skip live re-render while a row is mid-exit animation so the 1s fade-out finishes smoothly
      if (exitingRequestIds.size > 0) return;
      const savedPage = typeof currentPage === 'number' ? currentPage : 1;
      const savedRepPage = typeof reportCurrentPage === 'number' ? reportCurrentPage : 1;
      await loadTransactions();
      if (typeof currentPage === 'number') {
        currentPage = savedPage;
        renderPage();
      }
      if (typeof reportCurrentPage === 'number') {
        reportCurrentPage = savedRepPage;
        renderLeaveReportsPage();
      }
      window.PERSYSLiveSync.flashElement('#txTableBody');
    } else if (changedDomains.includes('holidays')) {
      rebuildAndRenderLeaveReports();
    }
  });
});

/* ═══════════════════════════════════════════════════════════════
   PRINCIPAL ("SUPER ADMIN") PERSONAL LEAVE REQUESTS MODE
═══════════════════════════════════════════════════════════════ */

async function activatePrincipalLeaveRequestMode() {
  loadCachedHolidaysMap();
  document.querySelectorAll('.tx-card, .tx-reports-card').forEach(el => {
    el.style.display = 'none';
  });

  const pView = document.getElementById('principalLeaveRequestsView');
  if (pView) {
    pView.hidden = false;
    pView.style.display = 'flex';
  }

  let myRequests = [];
  let filteredMyReqs = [];
  let pLrPage = 1;
  let pLrPerPage = 5;

  const searchInput = document.getElementById('pLrSearchInput');
  const statusSelect = document.getElementById('pLrStatusFilter');
  const openModalBtn = document.getElementById('btnOpenPrincipalLeaveModal');
  const modalOverlay = document.getElementById('principalLeaveAppModalOverlay');
  const closeModalBtn = document.getElementById('pLeaveAppCloseBtn');
  const cancelModalBtn = document.getElementById('pLeaveAppCancelBtn');
  const form = document.getElementById('principalLeaveAppForm');
  const typeSelect = document.getElementById('pLeaveTypeSelect');
  const startInput = document.getElementById('pLeaveStartDate');
  const endInput = document.getElementById('pLeaveEndDate');
  const startOptHint = document.getElementById('pLeaveStartDateOptionalHint');
  const endOptHint = document.getElementById('pLeaveEndDateOptionalHint');
  const daysInput = document.getElementById('pLeaveTotalDays');
  const reasonInput = document.getElementById('pLeaveReason');
  const feedbackEl = document.getElementById('pLeaveAppFeedback');
  const submitBtn = document.getElementById('pLeaveAppSubmitBtn');
  let pAllLeaveTypes = [];

  function populatePrincipalLeaveTypes() {
    if (!typeSelect) return;
    const prev = typeSelect.value;
    typeSelect.innerHTML = '<option value="">Select Leave Type</option>';
    pAllLeaveTypes.forEach(lt => {
      const opt = document.createElement('option');
      opt.value = String(lt.leave_type_id);
      opt.textContent = lt.leave_type_name;
      typeSelect.appendChild(opt);
    });
    if (prev && pAllLeaveTypes.some(lt => String(lt.leave_type_id) === String(prev))) {
      typeSelect.value = prev;
    } else {
      typeSelect.value = '';
    }
    syncPrincipalDateRequirements();
  }
  const P_MATERNITY_MAX_DAYS = 105;
  const P_PATERNITY_MAX_WORKING_DAYS = 7;
  function isPrincipalMaternity(name) {
    return String(name || '').trim().toLowerCase().includes('maternity');
  }
  function isPrincipalPaternity(name) {
    return String(name || '').trim().toLowerCase().includes('paternity');
  }
  function isPrincipalOptionalDate(_name) {
    return false;
  }
  function addDaysToYMDLocal(ymd, delta) {
    const parts = String(ymd || '').trim().slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return '';
    const dt = new Date(parts[0], parts[1] - 1, parts[2] + delta);
    if (isNaN(dt.getTime())) return '';
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  function findEndDateForWorkingDaysPrincipal(startStr, targetWorkingDays) {
    const parts = String(startStr || '').trim().slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return '';
    const cur = new Date(parts[0], parts[1] - 1, parts[2]);
    if (isNaN(cur.getTime())) return '';
    const target = Math.max(1, Number(targetWorkingDays) || 1);
    let counted = 0;
    let safety = 0;
    while (safety < 366) {
      safety++;
      const ymd = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6 && !cachedHolidayMap.has(ymd)) {
        counted++;
        if (counted >= target) return ymd;
      }
      cur.setDate(cur.getDate() + 1);
    }
    return `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
  }
  function countCalendarDaysLocal(startStr, endStr) {
    const sp = String(startStr || '').trim().slice(0, 10).split('-').map(Number);
    const ep = String(endStr || '').trim().slice(0, 10).split('-').map(Number);
    if (sp.length !== 3 || ep.length !== 3 || sp.some(isNaN) || ep.some(isNaN)) return 0;
    const sUtc = Date.UTC(sp[0], sp[1] - 1, sp[2]);
    const eUtc = Date.UTC(ep[0], ep[1] - 1, ep[2]);
    if (eUtc < sUtc) return 0;
    return Math.round((eUtc - sUtc) / 86400000) + 1;
  }

  function syncPrincipalDateRequirements() {
    const selectedText = typeSelect?.selectedOptions?.[0]?.text || '';
    const isMat = isPrincipalMaternity(selectedText);
    const isPat = isPrincipalPaternity(selectedText);
    const isOpt = isPrincipalOptionalDate(selectedText);
    if (startInput) startInput.required = !isOpt;
    if (endInput) {
      endInput.required = !isOpt;
      if (isMat && startInput?.value) {
        const maxEnd = addDaysToYMDLocal(startInput.value, P_MATERNITY_MAX_DAYS - 1);
        endInput.min = startInput.value;
        endInput.max = maxEnd;
        if (!endInput.value || endInput.value < startInput.value || endInput.value > maxEnd) {
          endInput.value = maxEnd;
        }
      } else if (isPat && startInput?.value) {
        const maxEnd = findEndDateForWorkingDaysPrincipal(startInput.value, P_PATERNITY_MAX_WORKING_DAYS);
        endInput.min = startInput.value;
        endInput.max = maxEnd;
        if (!endInput.value || endInput.value < startInput.value || endInput.value > maxEnd) {
          endInput.value = maxEnd;
        }
      } else if (!isMat && !isPat) {
        endInput.removeAttribute('max');
        if (startInput?.value) {
          endInput.min = startInput.value;
        } else {
          endInput.removeAttribute('min');
        }
      }
    }
    if (startOptHint) startOptHint.style.display = isOpt ? 'inline' : 'none';
    if (endOptHint) endOptHint.style.display = isOpt ? 'inline' : 'none';
    if (startInput?.value && endInput?.value && endInput.value >= startInput.value) {
      syncTotalDays();
    } else if (isMat && !startInput?.value) {
      if (daysInput) daysInput.value = String(P_MATERNITY_MAX_DAYS);
      if (holidayPreviewEl) {
        holidayPreviewEl.style.display = 'none';
        holidayPreviewEl.textContent = '';
      }
      if (submitBtn) submitBtn.disabled = false;
    } else if (isPat && !startInput?.value) {
      if (daysInput) daysInput.value = String(P_PATERNITY_MAX_WORKING_DAYS);
      if (holidayPreviewEl) {
        holidayPreviewEl.style.display = 'none';
        holidayPreviewEl.textContent = '';
      }
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  typeSelect?.addEventListener('change', syncPrincipalDateRequirements);

  searchInput?.addEventListener('input', applyPrincipalLeaveFilters);
  statusSelect?.addEventListener('change', applyPrincipalLeaveFilters);

  const HOLIDAYS_CALC_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/holidays/calculate-leave-days`;
  const holidayPreviewEl = document.getElementById('pLeaveHolidayPreview');
  let pLatestCalc = null;

  async function syncTotalDays() {
    if (!startInput?.value || !endInput?.value) {
      pLatestCalc = null;
      if (holidayPreviewEl) {
        holidayPreviewEl.style.display = 'none';
        holidayPreviewEl.textContent = '';
      }
      if (submitBtn) submitBtn.disabled = false;
      return;
    }
    const s = parseLocalDateYMD(startInput.value);
    const e = parseLocalDateYMD(endInput.value);
    if (!s || !e || e < s) return;

    // Maternity Leave: counts ALL calendar days (working days, weekends & holidays), max 105 days
    const selectedText = typeSelect?.selectedOptions?.[0]?.text || '';
    if (isPrincipalMaternity(selectedText)) {
      const calDays = countCalendarDaysLocal(startInput.value, endInput.value);
      const maxEnd = addDaysToYMDLocal(startInput.value, P_MATERNITY_MAX_DAYS - 1);
      if (daysInput) daysInput.value = String(calDays);
      if (holidayPreviewEl) {
        if (calDays > P_MATERNITY_MAX_DAYS) {
          holidayPreviewEl.style.display = 'block';
          holidayPreviewEl.style.background = '#FEF2F2';
          holidayPreviewEl.style.color = '#B91C1C';
          holidayPreviewEl.style.border = '1px solid #FCA5A5';
          holidayPreviewEl.textContent =
            `Maternity Leave cannot exceed ${P_MATERNITY_MAX_DAYS} calendar days (selected: ${calDays} days; max end date: ${maxEnd}).`;
          if (submitBtn) submitBtn.disabled = true;
        } else {
          holidayPreviewEl.style.display = 'block';
          holidayPreviewEl.style.background = '#F3EEFF';
          holidayPreviewEl.style.color = '#4A0E8F';
          holidayPreviewEl.style.border = '1px solid #D8C6F5';
          holidayPreviewEl.textContent =
            `${calDays} calendar day${calDays === 1 ? '' : 's'} (includes weekends & holidays • max ${P_MATERNITY_MAX_DAYS} days • no service credits deducted)`;
          if (submitBtn) submitBtn.disabled = false;
        }
      }
      return;
    }

    // Fallback weekday count first
    let weekdays = 0;
    const cur = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const end = new Date(e.getFullYear(), e.getMonth(), e.getDate());
    while (cur <= end) {
      const day = cur.getDay();
      if (day !== 0 && day !== 6) weekdays++;
      cur.setDate(cur.getDate() + 1);
    }
    if (daysInput) daysInput.value = String(weekdays);

    try {
      const res = await fetch(
        `${HOLIDAYS_CALC_API}?start=${encodeURIComponent(startInput.value)}&end=${encodeURIComponent(endInput.value)}`,
        { method: 'GET', credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }
      );
      const result = await res.json().catch(() => null);
      if (res.ok && result && result.success && result.data) {
        pLatestCalc = result.data;
        const netDays = Number(result.data.net_working_days || 0);
        if (daysInput) daysInput.value = String(netDays);

        if (holidayPreviewEl) {
          const isPat = isPrincipalPaternity(selectedText);
          if (netDays <= 0) {
            holidayPreviewEl.style.display = 'block';
            holidayPreviewEl.style.background = '#FEF2F2';
            holidayPreviewEl.style.color = '#B91C1C';
            holidayPreviewEl.style.border = '1px solid #FCA5A5';
            holidayPreviewEl.textContent =
              result.data.zero_working_days_message ||
              'Selected dates contain 0 working days (weekend or holiday only).';
            if (submitBtn) submitBtn.disabled = true;
          } else if (isPat && netDays > P_PATERNITY_MAX_WORKING_DAYS) {
            holidayPreviewEl.style.display = 'block';
            holidayPreviewEl.style.background = '#FEF2F2';
            holidayPreviewEl.style.color = '#B91C1C';
            holidayPreviewEl.style.border = '1px solid #FCA5A5';
            holidayPreviewEl.textContent =
              `Paternity Leave cannot exceed ${P_PATERNITY_MAX_WORKING_DAYS} working days (selected: ${netDays} working days; weekends & holidays excluded).`;
            if (submitBtn) submitBtn.disabled = true;
          } else if (Array.isArray(result.data.excluded_holidays) && result.data.excluded_holidays.length > 0) {
            const listStr = result.data.excluded_holidays.map(h => `${h.name} (${h.date})`).join(', ');
            holidayPreviewEl.style.display = 'block';
            holidayPreviewEl.style.background = '#FFF1F2';
            holidayPreviewEl.style.color = '#9F1239';
            holidayPreviewEl.style.border = '1px solid #FECDD3';
            holidayPreviewEl.textContent = isPat
              ? `${netDays} working day(s) (max ${P_PATERNITY_MAX_WORKING_DAYS} working days • no service credits deducted) • Excluded holiday(s): ${listStr}`
              : `${netDays} working day(s) to be deducted • Excluded holiday(s): ${listStr}`;
            if (submitBtn) submitBtn.disabled = false;
          } else {
            holidayPreviewEl.style.display = 'block';
            holidayPreviewEl.style.background = '#F3EEFF';
            holidayPreviewEl.style.color = '#4A0E8F';
            holidayPreviewEl.style.border = '1px solid #D8C6F5';
            holidayPreviewEl.textContent = isPat
              ? `${netDays} working day(s) (excludes weekends & holidays • max ${P_PATERNITY_MAX_WORKING_DAYS} working days • no service credits deducted)`
              : `${netDays} working day(s) to be deducted`;
            if (submitBtn) submitBtn.disabled = false;
          }
        }
      }
    } catch {
      // Keep local weekday fallback
    }
  }

  startInput?.addEventListener('change', () => {
    const selectedText = typeSelect?.selectedOptions?.[0]?.text || '';
    const isMat = isPrincipalMaternity(selectedText);
    const isPat = isPrincipalPaternity(selectedText);
    if (endInput && startInput.value) {
      endInput.min = startInput.value;
      if (isMat) {
        const autoEnd = addDaysToYMDLocal(startInput.value, P_MATERNITY_MAX_DAYS - 1);
        endInput.max = autoEnd;
        endInput.value = autoEnd;
      } else if (isPat) {
        const autoEnd = findEndDateForWorkingDaysPrincipal(startInput.value, P_PATERNITY_MAX_WORKING_DAYS);
        endInput.max = autoEnd;
        endInput.value = autoEnd;
      } else {
        endInput.removeAttribute('max');
        if (!endInput.value || endInput.value < startInput.value) {
          endInput.value = startInput.value;
        }
      }
    }
    syncTotalDays();
  });
  endInput?.addEventListener('change', syncTotalDays);

  function openLeaveModal() {
    if (feedbackEl) {
      feedbackEl.style.display = 'none';
      feedbackEl.textContent = '';
    }
    if (pAllLeaveTypes.length) populatePrincipalLeaveTypes();
    syncPrincipalDateRequirements();
    modalOverlay?.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function closeLeaveModal() {
    modalOverlay?.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  openModalBtn?.addEventListener('click', openLeaveModal);
  closeModalBtn?.addEventListener('click', closeLeaveModal);
  cancelModalBtn?.addEventListener('click', closeLeaveModal);
  modalOverlay?.addEventListener('click', e => {
    if (e.target === modalOverlay) closeLeaveModal();
  });

  form?.addEventListener('submit', async e => {
    e.preventDefault();
    const selectedText = typeSelect?.selectedOptions?.[0]?.text || '';
    const isMat = isPrincipalMaternity(selectedText);
    const isPat = isPrincipalPaternity(selectedText);
    const isOptDates = isPrincipalOptionalDate(selectedText);
    if (!typeSelect?.value) return;

    const sVal = startInput?.value || '';
    const eVal = endInput?.value || '';
    if (isOptDates) {
      if ((sVal && !eVal) || (!sVal && eVal)) {
        if (feedbackEl) {
          feedbackEl.style.display = 'block';
          feedbackEl.style.background = '#FEF2F2';
          feedbackEl.style.color = '#991B1B';
          feedbackEl.style.border = '1px solid #FECACA';
          feedbackEl.textContent = 'Please provide both Start Date and End Date, or leave both blank.';
        }
        return;
      }
    } else if (!sVal || !eVal) {
      return;
    }

    if (isMat) {
      const calDays = countCalendarDaysLocal(sVal, eVal);
      if (calDays <= 0 || calDays > P_MATERNITY_MAX_DAYS) {
        if (feedbackEl) {
          feedbackEl.style.display = 'block';
          feedbackEl.style.background = '#FEF2F2';
          feedbackEl.style.color = '#991B1B';
          feedbackEl.style.border = '1px solid #FECACA';
          feedbackEl.textContent = `Maternity Leave must be between 1 and ${P_MATERNITY_MAX_DAYS} calendar days.`;
        }
        return;
      }
      if (daysInput) daysInput.value = String(calDays);
    } else if (isPat) {
      const workingDays = Number(pLatestCalc?.net_working_days ?? daysInput?.value ?? 0);
      if (workingDays <= 0 || workingDays > P_PATERNITY_MAX_WORKING_DAYS) {
        if (feedbackEl) {
          feedbackEl.style.display = 'block';
          feedbackEl.style.background = '#FEF2F2';
          feedbackEl.style.color = '#991B1B';
          feedbackEl.style.border = '1px solid #FECACA';
          feedbackEl.textContent = `Paternity Leave must be between 1 and ${P_PATERNITY_MAX_WORKING_DAYS} working days (weekends and holidays excluded).`;
        }
        return;
      }
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
    }

    try {
      const res = await fetch(USER_REQUEST_API, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          leave_type_id: Number(typeSelect.value),
          start_date: sVal,
          end_date: eVal,
          total_leave_days: (sVal && eVal) ? Number(daysInput?.value || 1) : 0,
          reason_details: (reasonInput?.value || '').trim()
        })
      });

      const result = await res.json().catch(() => null);
      if (!res.ok || !result || !result.success) {
        throw new Error(result?.message || 'Unable to submit leave request.');
      }

      if (feedbackEl) {
        feedbackEl.style.display = 'block';
        feedbackEl.style.background = '#F0FDF4';
        feedbackEl.style.color = '#166534';
        feedbackEl.style.border = '1px solid #BBF7D0';
        feedbackEl.textContent = result.message || 'Leave request submitted successfully.';
      }

      form.reset();
      await fetchPrincipalLeaveData();
      window.PERSYSLiveSync?.notifyChange(['leave_requests']);
      setTimeout(closeLeaveModal, 800);
    } catch (err) {
      if (feedbackEl) {
        feedbackEl.style.display = 'block';
        feedbackEl.style.background = '#FEF2F2';
        feedbackEl.style.color = '#991B1B';
        feedbackEl.style.border = '1px solid #FECACA';
        feedbackEl.textContent = err.message || 'Unable to submit leave request.';
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Application';
      }
    }
  });

  async function fetchPrincipalLeaveData() {
    try {
      const res = await fetch(USER_REQUEST_API, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      const result = await res.json();
      if (!res.ok || !result || !result.success) return;

      const data = result.data || {};
      if (data.user) {
        setText('adminUsername', data.user.username);
        setText('adminRole', data.user.role_name);
      }

      const leaveTypes = Array.isArray(data.leave_types) ? data.leave_types : [];
      pAllLeaveTypes = leaveTypes;
      populatePrincipalLeaveTypes();

      myRequests = Array.isArray(data.requests) ? data.requests : [];

      let pending = 0, approved = 0, disapproved = 0;
      myRequests.forEach(r => {
        const st = String(r.status || '').toLowerCase();
        if (st === 'pending') pending++;
        else if (st === 'approved') approved++;
        else if (st === 'rejected' || st === 'disapproved') disapproved++;
      });

      setText('pLrPendingCount', String(pending));
      setText('pLrPendingSub', pending > 0 ? `${pending} pending` : 'No pending requests');

      setText('pLrApprovedCount', String(approved));
      setText('pLrApprovedSub', approved > 0 ? `${approved} approved` : 'No approved requests');

      setText('pLrDisapprovedCount', String(disapproved));
      setText('pLrDisapprovedSub', disapproved > 0 ? `${disapproved} disapproved` : 'No disapproved requests');

      applyPrincipalLeaveFilters();
    } catch (err) {
      console.error('Principal leave requests load error:', err);
    }
  }

  function applyPrincipalLeaveFilters() {
    const q = (searchInput?.value || '').trim().toLowerCase();
    const stVal = (statusSelect?.value || 'all').toLowerCase();

    filteredMyReqs = myRequests.filter(r => {
      const rawSt = String(r.status || '').toLowerCase();
      const dispSt = rawSt === 'rejected' ? 'disapproved' : rawSt;
      const reqNo = String(r.request_number || '').toLowerCase();
      const lType = String(r.leave_type_name || '').toLowerCase();

      if (stVal !== 'all' && dispSt !== stVal) return false;
      if (q && !reqNo.includes(q) && !lType.includes(q) && !dispSt.includes(q)) return false;
      return true;
    });

    pLrPage = 1;
    renderPrincipalLeaveTable();
  }

  function formatSlashYMD(val) {
    const ymd = String(val || '').slice(0, 10);
    const parts = ymd.split('-');
    return parts.length === 3 ? `${parts[1]}/${parts[2]}/${parts[0]}` : ymd;
  }

  function renderPrincipalLeaveTable() {
    const tbody = document.getElementById('pLrTableBody');
    const pagEl = document.getElementById('pLrPagination');
    if (!tbody) return;

    tbody.replaceChildren();
    const total = filteredMyReqs.length;
    const showAll = pLrPerPage === 'all';
    const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / pLrPerPage));
    pLrPage = showAll ? 1 : Math.min(Math.max(1, pLrPage), totalPages);

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:26px;color:#9ca3af;font-style:italic;">No leave requests found.</td></tr>`;
      if (pagEl) pagEl.hidden = true;
      return;
    }

    const start = showAll ? 0 : (pLrPage - 1) * pLrPerPage;
    const slice = showAll ? filteredMyReqs : filteredMyReqs.slice(start, start + pLrPerPage);

    slice.forEach(r => {
      const tr = document.createElement('tr');
      const rawSt = String(r.status || 'Pending').toLowerCase();
      const isApproved = rawSt === 'approved';
      const isPending = rawSt === 'pending';
      const badgeClass = isPending ? 'tx-status-pending' : (isApproved ? 'tx-status-approved' : 'tx-status-rejected');
      const badgeText = isPending ? 'Pending' : (isApproved ? 'Approved' : 'Disapproved');

      const startFmt = r.start_datetime ? formatSlashYMD(r.start_datetime) : '';
      const endFmt = r.end_datetime ? formatSlashYMD(r.end_datetime) : '';
      const datesText = (!startFmt && !endFmt)
        ? 'TBD'
        : (startFmt === endFmt ? startFmt : `${startFmt} - ${endFmt}`);

      const tdNo = document.createElement('td');
      tdNo.textContent = r.request_number || `#${r.leave_request_id}`;

      const tdFiled = document.createElement('td');
      tdFiled.textContent = formatSlashYMD(r.date_filed);

      const tdType = document.createElement('td');
      tdType.textContent = r.leave_type_name || '—';

      const tdDates = document.createElement('td');
      tdDates.textContent = datesText;

      const tdDays = document.createElement('td');
      tdDays.textContent = Number(r.total_leave_days ?? 0).toFixed(2);

      const tdStatus = document.createElement('td');
      tdStatus.innerHTML = `<span class="tx-status-badge ${badgeClass}"><span class="tx-status-dot-inline"></span>${badgeText}</span>`;

      tr.style.cursor = 'pointer';
      tr.title = 'Click to view request details';
      tr.addEventListener('click', () => openPrincipalRequestDetailsModal(r));

      tr.append(tdNo, tdFiled, tdType, tdDates, tdDays, tdStatus);
      tbody.appendChild(tr);
    });

    if (pagEl) {
      pagEl.hidden = false;
      pagEl.replaceChildren();
      const dispStart = showAll ? 1 : start + 1;
      const dispEnd = showAll ? total : Math.min(start + pLrPerPage, total);
      const info = document.createElement('div');
      info.className = 'pagination-info';
      info.textContent = `Showing ${dispStart}–${dispEnd} of ${total} record(s)`;
      const controls = document.createElement('div');
      controls.className = 'pagination-controls';

      const sizeLabel = document.createElement('label');
      sizeLabel.textContent = 'Rows per page: ';
      const sizeSelect = document.createElement('select');
      sizeSelect.className = 'pagination-select';
      sizeSelect.setAttribute('aria-label', 'Rows per page');
      [5, 10, 20, 'all'].forEach(n => {
        const opt = document.createElement('option');
        opt.value = String(n);
        opt.textContent = n === 'all' ? 'All' : String(n);
        if (n === pLrPerPage) opt.selected = true;
        sizeSelect.appendChild(opt);
      });
      sizeSelect.addEventListener('change', () => {
        pLrPerPage = sizeSelect.value === 'all' ? 'all' : (Number(sizeSelect.value) || 5);
        pLrPage = 1;
        renderPrincipalLeaveTable();
      });
      sizeLabel.appendChild(sizeSelect);
      controls.appendChild(sizeLabel);

      controls.appendChild(makePagBtn('‹', pLrPage <= 1, () => { pLrPage--; renderPrincipalLeaveTable(); }));
      for (const p of buildPageRange(pLrPage, totalPages)) {
        if (p === '…') {
          const span = document.createElement('span');
          span.style.padding = '0 4px';
          span.style.color = '#6B5E50';
          span.textContent = '…';
          controls.appendChild(span);
        } else {
          controls.appendChild(makePagBtn(String(p), false, () => { pLrPage = p; renderPrincipalLeaveTable(); }, p === pLrPage));
        }
      }
      controls.appendChild(makePagBtn('›', pLrPage >= totalPages, () => { pLrPage++; renderPrincipalLeaveTable(); }));
      pagEl.append(info, controls);
    }
  }

  function openPrincipalRequestDetailsModal(r) {
    const modal = document.getElementById('pLrDetailsModal');
    if (!modal) return;

    const rawSt = String(r.status || 'Pending').toLowerCase();
    const dispSt = rawSt === 'rejected' || rawSt === 'disapproved'
      ? 'Disapproved'
      : (rawSt === 'approved' ? 'Approved' : 'Pending');

    setText('pDetailReqNumber', r.request_number || `#${r.leave_request_id}`);
    setText('pDetailStatus', dispSt);
    setText('pDetailLeaveType', r.leave_type_name || '—');
    setText('pDetailStartDate', r.start_datetime ? formatSlashYMD(r.start_datetime) : 'TBD');
    setText('pDetailEndDate', r.end_datetime ? formatSlashYMD(r.end_datetime) : 'TBD');
    setText('pDetailTotalDays', Number(r.total_leave_days ?? 0).toFixed(2));

    const noteEl = document.getElementById('pDetailStatusNote');
    if (noteEl) {
      noteEl.textContent = dispSt === 'Approved'
        ? 'Your leave has been approved.'
        : (dispSt === 'Disapproved'
          ? 'Your leave request was disapproved.'
          : 'Waiting for administrator approval.');
    }

    const notesBox = document.getElementById('pDetailDisapprovalNotesBox');
    const notesTxt = document.getElementById('pDetailDisapprovalNotesText');
    const cleanNotes = String(r.disapproval_notes || '').trim();
    if (notesBox && notesTxt) {
      if (dispSt === 'Disapproved' && cleanNotes !== '') {
        notesTxt.textContent = cleanNotes;
        notesBox.style.display = 'block';
      } else {
        notesTxt.textContent = '';
        notesBox.style.display = 'none';
      }
    }

    modal.style.display = 'flex';
  }

  const pDetailModal = document.getElementById('pLrDetailsModal');
  const pDetailCloseBtn = document.getElementById('pDetailCloseBtn');
  pDetailCloseBtn?.addEventListener('click', () => {
    if (pDetailModal) pDetailModal.style.display = 'none';
  });
  pDetailModal?.addEventListener('click', e => {
    if (e.target === pDetailModal) pDetailModal.style.display = 'none';
  });

  await fetchPrincipalLeaveData();

  // Real-time live sync for Principal personal Leave Requests
  window.PERSYSLiveSync?.subscribe(['leave_requests', 'holidays'], async () => {
    const before = {
      pending: document.getElementById('pLrPendingCount')?.textContent,
      approved: document.getElementById('pLrApprovedCount')?.textContent,
      disapproved: document.getElementById('pLrDisapprovedCount')?.textContent
    };
    const savedPage = pLrPage;
    await fetchPrincipalLeaveData();
    pLrPage = savedPage;
    if (typeof renderPrincipalLeavePage === 'function') renderPrincipalLeavePage();

    [
      ['pending', 'pLrPendingCount'],
      ['approved', 'pLrApprovedCount'],
      ['disapproved', 'pLrDisapprovedCount']
    ].forEach(([key, id]) => {
      const el = document.getElementById(id);
      if (el && el.textContent !== before[key]) {
        window.PERSYSLiveSync.flashElement(el.closest('.p-lr-stat-card') || el);
      }
    });

    // Live-update open Principal Request Details modal if visible
    if (pDetailModal && pDetailModal.style.display === 'flex') {
      const openReqNo = (document.getElementById('pDetailRequestNumber')?.textContent || '').trim();
      const matched = myRequests.find(r => String(r.request_number || '').trim() === openReqNo);
      if (matched) openPrincipalRequestDetailsModal(matched);
    }
  });

  if (new URLSearchParams(window.location.search).get('openLeaveModal') === '1') {
    openLeaveModal();
  }
}

/* ═══════════════════════════════════════════════════════════════
   DATA LOADING
═══════════════════════════════════════════════════════════════ */

async function loadCachedHolidaysMap() {
  try {
    const res = await fetch(HOLIDAYS_LIST_API, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return;
    const json = await res.json().catch(() => null);
    const list = Array.isArray(json?.data?.holidays) ? json.data.holidays : [];
    const map = new Map();
    for (const h of list) {
      const ymd = String(h.holiday_date || h.date || '').trim().slice(0, 10);
      if (ymd && h.name) {
        map.set(ymd, { name: String(h.name).trim(), source: h.source || 'API' });
      }
    }
    cachedHolidayMap = map;
  } catch (_) {
    // Non-fatal: table still renders normally without holiday annotations
  }
}

async function loadTransactions() {
  try {
    let response;
    const holidaysPromise = loadCachedHolidaysMap();
    try {
      response = await fetch(TX_API, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
    } catch (networkErr) {
      window.PERSYSApiErrors.handleNetworkError(networkErr);
      return;
    }

    const checked = await window.PERSYSApiErrors.handleResponse(response);
    if (!checked) return;

    const result = await checked.json();
    if (!result.success) throw new Error(result.message || 'Unable to load transactions.');

    await holidaysPromise;

    const { admin, requests, service_credit_types } = result.data;
    if (Array.isArray(service_credit_types) && service_credit_types.length > 0) {
      availableCreditTypes = service_credit_types;
    }

    const usernameEl = document.getElementById('adminUsername');
    const roleEl = document.getElementById('adminRole');
    if (usernameEl) usernameEl.textContent = admin.username;
    if (roleEl) roleEl.textContent = admin.role_name;

    allRequests = requests || [];
    currentPage = 1;
    reportCurrentPage = 1;
    populateLeaveTypeFilterOptions();
    applyFilters();
    rebuildAndRenderLeaveReports();

  } catch (err) {
    console.error('TX load error:', err);
    const tbody = document.getElementById('txTableBody');
    if (tbody) {
      tbody.innerHTML =
        `<tr><td colspan="7" style="text-align:center;padding:28px;
           color:#9ca3af;font-style:italic;">
           Unable to load transactions. Please refresh.
         </td></tr>`;
    }
    const pg = document.getElementById('txPagination');
    if (pg) pg.hidden = true;

    const repTbody = document.getElementById('leaveReportsTableBody');
    if (repTbody) {
      repTbody.innerHTML =
        `<tr><td colspan="5" style="text-align:center;padding:28px;
           color:#9ca3af;font-style:italic;">
           Unable to load leave reports. Please refresh.
         </td></tr>`;
    }
    const repPg = document.getElementById('leaveReportsPagination');
    if (repPg) repPg.hidden = true;
  }
}

/* ═══════════════════════════════════════════════════════════════
   FILTERS (Pending requests only — Date + Leave Type + Search)
═══════════════════════════════════════════════════════════════ */

function populateLeaveTypeFilterOptions() {
  const panel = document.getElementById('typeDropPanel');
  const btn = document.getElementById('typeDropBtn');
  if (!panel) return;

  const pendingTypes = Array.from(
    new Set(
      allRequests
        .filter(r => String(r.status || '').toLowerCase() === 'pending')
        .map(r => String(r.leave_type_name || '').trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  // Reset filter if previously chosen type no longer has pending requests
  if (
    filterLeaveType !== 'all' &&
    !pendingTypes.some(t => t.toLowerCase() === filterLeaveType)
  ) {
    filterLeaveType = 'all';
    if (btn && btn.childNodes[0]) {
      btn.childNodes[0].textContent = 'Leave Type: All ';
    }
  }

  panel.replaceChildren();

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.setAttribute('role', 'option');
  allBtn.dataset.value = 'all';
  allBtn.textContent = 'All Leave Types';
  panel.appendChild(allBtn);

  pendingTypes.forEach(typeName => {
    const opt = document.createElement('button');
    opt.type = 'button';
    opt.setAttribute('role', 'option');
    opt.dataset.value = typeName.toLowerCase();
    opt.textContent = typeName;
    panel.appendChild(opt);
  });
}

function matchesDateFilter(dateStr, rangeKey) {
  if (!rangeKey || rangeKey === 'all') return true;
  const filed = parseLocalDateYMD(dateStr);
  if (!filed) return false;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((today.getTime() - filed.getTime()) / 86400000);

  if (rangeKey === 'today') {
    return diffDays === 0;
  }
  if (rangeKey === 'last7') {
    return diffDays >= 0 && diffDays <= 7;
  }
  if (rangeKey === 'month') {
    return filed.getFullYear() === today.getFullYear() && filed.getMonth() === today.getMonth();
  }
  if (rangeKey === 'last30') {
    return diffDays >= 0 && diffDays <= 30;
  }
  return true;
}

function applyFilters() {
  const term = (document.getElementById('txSearch')?.value ?? '').trim().toLowerCase();

  filteredRows = allRequests.filter(r => {
    const status = (r.status ?? '').toLowerCase();
    // Leave Request Transactions displays only Pending requests (Approved/Disapproved live in History & Leave Reports)
    if (status !== 'pending') return false;

    const name = buildName(r).toLowerCase();
    const leaveType = (r.leave_type_name ?? '').trim().toLowerCase();
    const reqNum = (r.request_number ?? '').toLowerCase();
    const dateFiled = formatDate(r.date_filed).toLowerCase();

    const matchSearch = !term ||
      [name, leaveType, reqNum, dateFiled].some(v => v.includes(term));
    const matchDate = matchesDateFilter(r.date_filed, filterDate);
    const matchLeaveType = filterLeaveType === 'all' || leaveType === filterLeaveType;

    return matchSearch && matchDate && matchLeaveType;
  });

  currentPage = 1;
  renderPage();
}

/* ═══════════════════════════════════════════════════════════════
   TABLE RENDER
═══════════════════════════════════════════════════════════════ */

function renderPage() {
  const tbody = document.getElementById('txTableBody');
  const pagination = document.getElementById('txPagination');

  const total = filteredRows.length;
  const showAll = rowsPerPage === 'all';
  const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / rowsPerPage));
  currentPage = showAll ? 1 : Math.min(Math.max(1, currentPage), totalPages);

  const start = showAll ? 0 : (currentPage - 1) * rowsPerPage;
  renderTableRows(showAll ? filteredRows : filteredRows.slice(start, start + rowsPerPage), tbody, total);
  renderPagination(currentPage, totalPages, pagination);
}

function renderTableRows(rows, tbody, totalCount) {
  tbody.replaceChildren();

  if (totalCount === 0) {
    const hasAnyPending = allRequests.some(r => String(r.status || '').toLowerCase() === 'pending');
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.style.cssText = 'text-align:center;padding:32px;color:#9ca3af;font-style:italic;';
    td.textContent = hasAnyPending
      ? 'No pending leave requests match the current filter.'
      : 'All caught up! No pending leave requests.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  rows.forEach(r => tbody.appendChild(buildRow(r)));
}

function isNoDeductionLeaveType(leaveTypeName) {
  const norm = String(leaveTypeName ?? '').trim().toLowerCase();
  return norm.includes('maternity') || norm.includes('paternity');
}

/* ── Build a single <tr> ────────────────────────────────────────── */

function buildRow(r) {
  const rid = r.leave_request_id;
  const statusLow = (r.status ?? 'pending').toLowerCase();
  const isPending = statusLow === 'pending';
  const leaveDays = Number(r.total_leave_days ?? 0);
  const noDeduction = isNoDeductionLeaveType(r.leave_type_name);

  const tr = document.createElement('tr');
  tr.dataset.requestId = rid;
  tr.dataset.status = statusLow;

  /* ── Col 1: Request ID ───────────────────────────────────────── */
  const tdReqId = document.createElement('td');
  tdReqId.textContent = r.request_number || rid || '—';

  /* ── Col 2: Date filed ───────────────────────────────────────── */
  const tdDateFiled = document.createElement('td');
  tdDateFiled.textContent = formatDate(r.date_filed);

  /* ── Col 3: Employee ─────────────────────────────────────────── */
  const tdEmp = document.createElement('td');
  const empName = document.createElement('div');
  empName.className = 'tx-emp-name';
  empName.textContent = buildName(r);
  tdEmp.appendChild(empName);

  /* ── Col 2: Leave Details ────────────────────────────────────── */
  const tdLeave = document.createElement('td');
  const leaveType = document.createElement('div');
  leaveType.className = 'tx-leave-type';
  leaveType.textContent = r.leave_type_name ?? '—';

  const leaveSub = document.createElement('div');
  leaveSub.className = 'tx-leave-sub';
  if (!r.start_datetime && !r.end_datetime) {
    leaveSub.textContent = `${leaveDays} Days (Dates TBD)`;
  } else {
    const startFmt = formatDate(r.start_datetime ? r.start_datetime.slice(0, 10) : '');
    const endFmt = formatDate(r.end_datetime ? r.end_datetime.slice(0, 10) : '');
    leaveSub.textContent = `${leaveDays} Days (${startFmt}–${endFmt})`;
  }

  tdLeave.append(leaveType, leaveSub);

  /* ── Col 3: Deduct From ─────────────────────────────────────── */
  const tdDeduct = document.createElement('td');
  tdDeduct.className = 'tx-deduct-cell';

  if (isPending && noDeduction) {
    const nd = document.createElement('span');
    nd.className = 'tx-deduct-static tx-deduct-approved';
    nd.textContent = 'No credit deduction';
    tdDeduct.appendChild(nd);

  } else if (isPending) {
    // Inline pool select
    const sel = document.createElement('select');
    sel.className = 'tx-pool-select';
    sel.dataset.requestId = rid;
    sel.setAttribute('aria-label', 'Select credit pool');

    const isNonTeaching =
      String(r.personnel_type || '').trim().toLowerCase() === 'non-teaching' ||
      String(r.personnel_type || '').trim().toLowerCase() === 'non teaching';

    const poolOptions = [['', 'Credit Types', false]];
    availableCreditTypes.forEach((ct) => {
      const cid = String(ct.credit_type_id);
      const cname = String(ct.credit_type_name || '').trim() || `Type #${cid}`;
      const isNational = cid === '2' || cname.toLowerCase() === 'national';
      poolOptions.push([
        cid,
        isNational && isNonTeaching ? `${cname} (N/A for Non-Teaching)` : cname,
        isNational && isNonTeaching
      ]);
    });

    poolOptions.forEach(([val, label, disabled]) => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      if (disabled) {
        opt.disabled = true;
      }
      sel.appendChild(opt);
    });

    // Restore previously chosen pool for this row
    sel.value = rowPoolState[rid] ?? '';

    // Balance hint below the select
    const hint = document.createElement('div');
    hint.className = 'tx-balance-hint';
    hint.dataset.rid = rid;

    // Render balance hint on load if pool already chosen
    renderBalanceHint(hint, sel.value, r, leaveDays);

    sel.addEventListener('change', () => {
      rowPoolState[rid] = sel.value;
      renderBalanceHint(hint, sel.value, r, leaveDays);

      // Enable / disable Approve button for this row
      const approveBtn = document.querySelector(
        `.tx-inline-approve[data-request-id="${rid}"]`
      );
      if (approveBtn) approveBtn.disabled = !sel.value;
    });

    tdDeduct.append(sel, hint);

  } else if (statusLow === 'approved') {
    const deductSpan = document.createElement('span');
    deductSpan.className = 'tx-deduct-static tx-deduct-approved';
    if (noDeduction || (!r.credit_type_id && !r.credit_type_name)) {
      deductSpan.textContent = 'No deduction';
    } else {
      const creditName = r.credit_type_name ?? 'Unknown pool';
      deductSpan.textContent = `${creditName} (-${leaveDays.toFixed(2)} Days)`;
    }
    tdDeduct.appendChild(deductSpan);

  } else {
    // Rejected
    const nd = document.createElement('span');
    nd.className = 'tx-deduct-static tx-deduct-rejected';
    nd.textContent = 'Not deducted';
    tdDeduct.appendChild(nd);
  }

  /* ── Col 4: Status ──────────────────────────────────────────── */
  const tdStatus = document.createElement('td');
  const badge = document.createElement('span');
  badge.className = `tx-status-badge tx-status-${statusLow}`;

  const dot = document.createElement('span');
  dot.className = 'tx-status-dot-inline';
  dot.setAttribute('aria-hidden', 'true');
  badge.appendChild(dot);
  badge.appendChild(document.createTextNode(r.status ?? '—'));
  tdStatus.appendChild(badge);

  /* ── Col 5: Actions ─────────────────────────────────────────── */
  const tdActions = document.createElement('td');
  tdActions.className = 'tx-actions-cell';

  if (isPending) {
    // Approve button
    const approveBtn = document.createElement('button');
    approveBtn.type = 'button';
    approveBtn.className = 'tx-inline-approve';
    approveBtn.dataset.requestId = rid;
    approveBtn.disabled = noDeduction ? false : !(rowPoolState[rid]);
    approveBtn.innerHTML =
      `<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
       Approve`;
    approveBtn.addEventListener('click', () => inlineDecision(r, 'Approved'));

    // Reject button
    const rejectBtn = document.createElement('button');
    rejectBtn.type = 'button';
    rejectBtn.className = 'tx-inline-reject';
    rejectBtn.dataset.requestId = rid;
    rejectBtn.innerHTML =
      `<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
       Disapproved`;
    rejectBtn.addEventListener('click', () => inlineDecision(r, 'Rejected'));

    // Form 6 button
    const form6Btn = makeForm6Btn(rid);

    // View (details) link
    const viewBtn = makeViewBtn(r);

    tdActions.append(approveBtn, rejectBtn, form6Btn, viewBtn);

  } else {
    // Approved or Rejected — View + Form 6 only
    const viewBtn = makeViewBtn(r);
    const form6Btn = makeForm6Btn(rid);
    tdActions.append(viewBtn, form6Btn);
  }

  tr.append(tdReqId, tdDateFiled, tdEmp, tdLeave, tdDeduct, tdStatus, tdActions);
  return tr;
}

/* ── Balance hint renderer ─────────────────────────────────────── */

function renderBalanceHint(hintEl, poolId, r, leaveDays) {
  if (!poolId) {
    hintEl.textContent = '';
    hintEl.className = 'tx-balance-hint';
    return;
  }

  let balance = NaN;
  if (r.credit_balances && Object.prototype.hasOwnProperty.call(r.credit_balances, String(poolId))) {
    balance = Number(r.credit_balances[String(poolId)]);
  } else {
    balance =
      poolId === '1' ? Number(r.local_balance) :
        poolId === '2' ? Number(r.national_balance) :
          poolId === '3' ? Number(r.wellness_balance) : NaN;
  }

  if (!Number.isFinite(balance)) {
    hintEl.textContent = 'Balance unavailable';
    hintEl.className = 'tx-balance-hint';
    return;
  }

  const sufficient = balance >= leaveDays;
  hintEl.textContent = `Bal: ${balance.toFixed(2)} Days`;
  hintEl.className = `tx-balance-hint ${sufficient ? 'tx-bal-ok' : 'tx-bal-low'}`;
}

/* ── Shared button helpers ─────────────────────────────────────── */

function makeForm6Btn(rid) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tx-inline-form6';
  btn.title = 'Generate / Print Form 6';
  btn.innerHTML =
    `<svg viewBox="0 0 24 24" aria-hidden="true">
       <polyline points="6 9 6 2 18 2 18 9"/>
       <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
       <rect x="6" y="14" width="12" height="8"/>
     </svg>
     Form 6`;
  btn.addEventListener('click', () => openForm6(rid, btn));
  return btn;
}

function makeViewBtn(r) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tx-inline-view';
  btn.textContent = 'View';
  btn.addEventListener('click', () => openModal(r));
  return btn;
}

/* ═══════════════════════════════════════════════════════════════
   INLINE DECISION (Approve / Reject from table row)
═══════════════════════════════════════════════════════════════ */

function openDisapproveNotesPrompt(r) {
  return new Promise(resolve => {
    const modal = document.getElementById('txDisapproveModal');
    const subtitle = document.getElementById('txDisapproveModalSubtitle');
    const textarea = document.getElementById('txDisapproveNotesInput');
    const cancelBtn = document.getElementById('txDisapproveCancelBtn');
    const confirmBtn = document.getElementById('txDisapproveConfirmBtn');

    if (!modal || !textarea || !cancelBtn || !confirmBtn) {
      resolve({ confirmed: true, notes: '' });
      return;
    }

    const reqLabel = r.request_number ? `${r.request_number} (${buildName(r)})` : buildName(r);
    if (subtitle) {
      subtitle.textContent = `Disapprove leave request ${reqLabel}? No service credits will be deducted.`;
    }
    textarea.value = '';
    modal.style.display = 'flex';
    setTimeout(() => textarea.focus(), 20);

    function cleanup(result) {
      modal.style.display = 'none';
      cancelBtn.removeEventListener('click', onCancel);
      confirmBtn.removeEventListener('click', onConfirm);
      modal.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    }

    function onCancel() { cleanup({ confirmed: false, notes: '' }); }
    function onConfirm() { cleanup({ confirmed: true, notes: textarea.value.trim() }); }
    function onBackdrop(e) { if (e.target === modal) cleanup({ confirmed: false, notes: '' }); }
    function onKey(e) { if (e.key === 'Escape') cleanup({ confirmed: false, notes: '' }); }

    cancelBtn.addEventListener('click', onCancel);
    confirmBtn.addEventListener('click', onConfirm);
    modal.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
  });
}

async function inlineDecision(r, targetStatus) {
  const rid = r.leave_request_id;
  const noDeduction = isNoDeductionLeaveType(r.leave_type_name);
  const creditTypeId = noDeduction ? '' : (rowPoolState[rid] ?? '');

  if (targetStatus === 'Approved' && !noDeduction && !creditTypeId) {
    if (window.PERSYSModal) {
      await window.PERSYSModal.alert(
        'Please select a credit pool before approving.',
        'Credit Pool Required'
      );
    } else {
      alert('Please select a credit pool before approving.');
    }
    return;
  }

  const isApprove = targetStatus === 'Approved';
  let disapprovalNotes = '';

  if (isApprove) {
    const confirmMsg = noDeduction
      ? `Approve this ${r.leave_type_name} request (${r.total_leave_days} days)? No service credits will be deducted.`
      : `Approve this request and deduct ${r.total_leave_days} days from the selected credit pool?`;

    const confirmed = window.PERSYSModal
      ? await window.PERSYSModal.confirm(
          confirmMsg,
          'Approve Leave Request',
          'Approve',
          'Cancel'
        )
      : window.confirm(confirmMsg);

    if (!confirmed) return;
  } else {
    const promptRes = await openDisapproveNotesPrompt(r);
    if (!promptRes.confirmed) return;
    disapprovalNotes = promptRes.notes;
  }

  // Disable all action buttons on this row while processing
  const tr = document.querySelector(`tr[data-request-id="${rid}"]`);
  const btns = tr ? tr.querySelectorAll('button') : [];
  btns.forEach(b => { b.disabled = true; });

  try {
    let response;
    try {
      response = await fetch(PROCESS_API, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          request_id: rid,
          target_status: targetStatus,
          credit_type_id: (!noDeduction && creditTypeId) ? creditTypeId : undefined,
          disapproval_notes: !isApprove ? disapprovalNotes : undefined,
        })
      });
    } catch (networkErr) {
      window.PERSYSApiErrors.handleNetworkError(networkErr);
      btns.forEach(b => { b.disabled = false; });
      return;
    }

    const checked = await window.PERSYSApiErrors.handleResponse(response);
    if (!checked) {
      btns.forEach(b => { b.disabled = false; });
      return;
    }

    const result = await checked.json();

    if (!result.success) {
      const failMsg = result.message || 'Unable to save the decision.';
      if (window.PERSYSModal) {
        await window.PERSYSModal.alert(failMsg, 'Action Failed');
      } else {
        alert(failMsg);
      }
      btns.forEach(b => { b.disabled = false; });
      return;
    }

    // Update the in-memory record so the row re-renders correctly
    // without a full network reload
    const idx = allRequests.findIndex(x => x.leave_request_id === rid);
    if (idx !== -1) {
      allRequests[idx].status = targetStatus;

      if (targetStatus === 'Approved') {
        if (noDeduction || result.no_deduction) {
          allRequests[idx].credit_type_id = null;
          allRequests[idx].credit_type_name = null;
        } else {
          allRequests[idx].credit_type_id = creditTypeId;
          const matchedCt = availableCreditTypes.find(ct => String(ct.credit_type_id) === String(creditTypeId));
          allRequests[idx].credit_type_name =
            matchedCt ? matchedCt.credit_type_name :
            creditTypeId === '1' ? 'Local' :
            creditTypeId === '2' ? 'National' :
            creditTypeId === '3' ? 'Wellness' : 'Service Credit';
        }
      } else {
        allRequests[idx].disapproval_notes = result.disapproval_notes || disapprovalNotes || null;
      }

      // Clear the pool choice for this row (it's finalised now)
      delete rowPoolState[rid];
    }

    // Immediately refresh Leave Reports below & queue email notifications
    rebuildAndRenderLeaveReports();

    if (window.PERSYSEmailQueue && typeof window.PERSYSEmailQueue.notifyQueued === 'function') {
      window.PERSYSEmailQueue.notifyQueued();
    }

    // Animate the decided row out smoothly (~1s) before removing it from Pending table
    if (tr) {
      exitingRequestIds.add(rid);

      const statusBadge = tr.querySelector('.tx-status-badge');
      if (statusBadge) {
        statusBadge.className = `tx-status-badge ${isApprove ? 'tx-status-approved' : 'tx-status-rejected'}`;
        statusBadge.innerHTML =
          `<span class="tx-status-dot-inline" aria-hidden="true"></span>${isApprove ? 'Approved' : 'Disapproved'}`;
      }

      tr.classList.add(isApprove ? 'tx-row-exit--approved' : 'tx-row-exit--rejected');

      setTimeout(() => {
        exitingRequestIds.delete(rid);
        populateLeaveTypeFilterOptions();
        applyFilters();
        window.PERSYSLiveSync?.notifyChange(['leave_requests', 'service_credits']);
      }, 1000);
    } else {
      populateLeaveTypeFilterOptions();
      applyFilters();
      window.PERSYSLiveSync?.notifyChange(['leave_requests', 'service_credits']);
    }

  } catch (err) {
    console.error('inlineDecision error:', err);
    if (window.PERSYSModal) {
      await window.PERSYSModal.alert('A server error occurred. Please try again.', 'Server Error');
    } else {
      alert('A server error occurred. Please try again.');
    }
    btns.forEach(b => { b.disabled = false; });
  }
}

/* ═══════════════════════════════════════════════════════════════
   FORM 6 (Ad-blocker & Popup-blocker resilient Fetch + Blob PDF)
═══════════════════════════════════════════════════════════════ */

async function openForm6(rid, triggerBtn = null) {
  const r = allRequests.find(x => String(x.leave_request_id) === String(rid));
  const statusLow = String(r?.status ?? '').toLowerCase();
  if (statusLow === 'rejected' || statusLow === 'disapproved') {
    if (window.PERSYSModal) {
      await window.PERSYSModal.alert(
        'Form 6 is unavailable for disapproved requests.',
        'Form 6 Unavailable'
      );
    } else {
      alert('Form 6 is unavailable for disapproved requests.');
    }
    return;
  }

  const originalHtml = triggerBtn ? triggerBtn.innerHTML : '';
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.classList.add('is-processing');
    triggerBtn.textContent = 'Generating...';
  }
  window.PERSYSLoader?.showTopBar();

  try {
    const url = `${FORM6_BASE}?request_id=${encodeURIComponent(rid)}`;
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/pdf' }
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(errText.trim() || `Unable to generate Form 6 (HTTP ${response.status}).`);
    }

    const rawBlob = await response.blob();
    const pdfBlob = new Blob([rawBlob], { type: 'application/pdf' });
    const blobUrl = URL.createObjectURL(pdfBlob);

    const safeReqNum = String(r?.request_number || rid).replace(/[^A-Za-z0-9_-]/g, '_');
    const filename = `Form6_${safeReqNum}.pdf`;

    // Try opening the Blob URL in a new tab for preview/printing
    const newWin = window.open(blobUrl, '_blank');

    // If an ad blocker or popup blocker blocked window.open, trigger direct download
    if (!newWin || newWin.closed || typeof newWin.closed === 'undefined') {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    // Revoke the temporary Blob URL after 60 seconds
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);

  } catch (err) {
    console.error('Form 6 generation error:', err);
    const errMsg = err.message || 'Unable to generate Form 6. Please try again.';
    if (window.PERSYSModal) {
      await window.PERSYSModal.alert(errMsg, 'Form 6 Unavailable');
    } else {
      alert(errMsg);
    }
  } finally {
    window.PERSYSLoader?.hideTopBar();
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.classList.remove('is-processing');
      triggerBtn.innerHTML = originalHtml;
    }
  }
}

/* ═══════════════════════════════════════════════════════════════
   READ-ONLY VIEW MODAL
═══════════════════════════════════════════════════════════════ */

function wireModal() {
  const overlay = document.getElementById('txModalOverlay');
  const closeBtn = document.getElementById('txModalClose');
  const modalCloseFooter = document.getElementById('txModalCloseFooter');
  const modalForm6Btn = document.getElementById('txModalForm6');

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (modalCloseFooter) modalCloseFooter.addEventListener('click', closeModal);
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('is-open')) closeModal();
  });

  if (modalForm6Btn) {
    modalForm6Btn.addEventListener('click', () => {
      const ridEl = document.getElementById('txModalRequestId');
      if (ridEl && ridEl.value) openForm6(ridEl.value, modalForm6Btn);
    });
  }
}

function openModal(r) {
  const overlay = document.getElementById('txModalOverlay');
  const modal = document.getElementById('txModal');
  const statusLow = (r.status ?? 'pending').toLowerCase();

  modal.dataset.status = statusLow;

  // Store request id for Form 6 button
  const ridEl = document.getElementById('txModalRequestId');
  if (ridEl) ridEl.value = r.leave_request_id;

  // Populate read-only fields
  const dispStatus = statusLow === 'rejected' ? 'Disapproved' : (r.status || 'Pending');
  setText('txRequestNumber', r.request_number || `#${r.leave_request_id}`);
  setText('txStatusText', dispStatus);
  setText('txEmployeeName', buildName(r));
  setText('txEmployeeNumber', r.employee_number || '—');
  setText('txPosition', r.position || '—');
  setText('txLeaveType', r.leave_type_name || '—');
  setText('txReason', r.reason_details || 'Not provided');
  setText('txStartDate', r.start_datetime ? formatDateLong(r.start_datetime) : 'TBD');
  setText('txEndDate', r.end_datetime ? formatDateLong(r.end_datetime) : 'TBD');
  setText('txTotalDays', r.total_leave_days !== undefined && r.total_leave_days !== null ? `${r.total_leave_days} Days` : '—');

  // Disapproval notes (only shown when disapproved/rejected and notes were provided)
  const disBox = document.getElementById('txDisapprovalNotesBox');
  const disTxt = document.getElementById('txDisapprovalNotesText');
  const cleanNotes = String(r.disapproval_notes || '').trim();
  if (disBox && disTxt) {
    if ((statusLow === 'rejected' || statusLow === 'disapproved') && cleanNotes !== '') {
      disTxt.textContent = cleanNotes;
      disBox.style.display = 'block';
    } else {
      disTxt.textContent = '';
      disBox.style.display = 'none';
    }
  }

  checkLeaveOverlapsForModal(r);

  overlay.classList.add('is-open');
  document.body.style.overflow = 'hidden';
  modal.focus();
}

async function checkLeaveOverlapsForModal(r) {
  const banner = document.getElementById('txOverlapWarningBanner');
  if (!banner) return;
  banner.style.display = 'none';
  banner.textContent = '';

  const startYmd = String(r.start_datetime || '').slice(0, 10);
  const endYmd   = String(r.end_datetime || startYmd).slice(0, 10);
  const leaveId  = r.leave_request_id || '';
  if (!startYmd) return;

  try {
    const params = new URLSearchParams({
      start: startYmd,
      end: endYmd || startYmd,
      leave_id: String(leaveId)
    });
    const res = await fetch(`${CALENDAR_OVERLAPS_API}?${params.toString()}`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const result = await res.json().catch(() => null);
    if (!res.ok || !result || !result.success || !result.data) return;

    const overlaps = Array.isArray(result.data.overlaps) ? result.data.overlaps : [];
    if (overlaps.length === 0) return;

    const itemsText = overlaps
      .slice(0, 4)
      .map(o => `${o.employee_name} (${o.leave_type_name}, ${o.start_date} to ${o.end_date})`)
      .join('; ');
    const extra = overlaps.length > 4 ? ` and ${overlaps.length - 4} more` : '';

    banner.style.display = 'block';
    banner.textContent = `Schedule Overlap Notice: ${overlaps.length} other personnel already on approved leave during these dates — ${itemsText}${extra}.`;
  } catch {
    // Non-blocking overlap check
  }
}

function closeModal() {
  document.getElementById('txModalOverlay').classList.remove('is-open');
  document.body.style.overflow = '';
}

/* ═══════════════════════════════════════════════════════════════
   PAGINATION
═══════════════════════════════════════════════════════════════ */

function renderPagination(page, totalPages, container) {
  if (!container) return;
  container.replaceChildren();

  const total = filteredRows.length;
  if (total === 0) {
    container.hidden = true;
    return;
  }
  container.hidden = false;

  const showAll = rowsPerPage === 'all';
  const start = showAll ? 1 : (page - 1) * rowsPerPage + 1;
  const end = showAll ? total : Math.min(page * rowsPerPage, total);

  const info = document.createElement('div');
  info.className = 'pagination-info';
  info.textContent = `Showing ${start}–${end} of ${total} records`;

  const controls = document.createElement('div');
  controls.className = 'pagination-controls';

  const sizeLabel = document.createElement('label');
  sizeLabel.textContent = 'Rows per page: ';
  const sizeSelect = document.createElement('select');
  sizeSelect.className = 'pagination-select';
  sizeSelect.setAttribute('aria-label', 'Rows per page');
  [5, 10, 20, 'all'].forEach(n => {
    const opt = document.createElement('option');
    opt.value = String(n);
    opt.textContent = n === 'all' ? 'All' : String(n);
    if (n === rowsPerPage) opt.selected = true;
    sizeSelect.appendChild(opt);
  });
  sizeSelect.addEventListener('change', () => {
    rowsPerPage = sizeSelect.value === 'all' ? 'all' : (Number(sizeSelect.value) || 5);
    currentPage = 1;
    renderPage();
  });
  sizeLabel.appendChild(sizeSelect);
  controls.appendChild(sizeLabel);

  controls.appendChild(
    makePagBtn('‹', page <= 1, () => { currentPage--; renderPage(); })
  );

  for (const p of buildPageRange(page, totalPages)) {
    if (p === '…') {
      const span = document.createElement('span');
      span.style.padding = '0 4px';
      span.style.color = '#6B5E50';
      span.textContent = '…';
      controls.appendChild(span);
    } else {
      controls.appendChild(
        makePagBtn(String(p), false, () => { currentPage = p; renderPage(); }, p === page)
      );
    }
  }

  controls.appendChild(
    makePagBtn('›', page >= totalPages, () => { currentPage++; renderPage(); })
  );

  container.append(info, controls);
}

function buildPageRange(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  pages.push(1);
  if (left > 2) pages.push('…');
  for (let i = left; i <= right; i++) pages.push(i);
  if (right < total - 1) pages.push('…');
  pages.push(total);
  return pages;
}

function makePagBtn(label, disabled, onClick, isActive = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.disabled = disabled;
  btn.className = 'pagination-button' + (isActive ? ' is-active' : '');
  if (!disabled) btn.addEventListener('click', onClick);
  return btn;
}

/* ═══════════════════════════════════════════════════════════════
   FILTER WIRING
═══════════════════════════════════════════════════════════════ */

function wireFilters() {
  const searchInput = document.getElementById('txSearch');
  if (searchInput) searchInput.addEventListener('input', applyFilters);

  const filterWraps = document.querySelectorAll('.tx-filter-wrap');

  filterWraps.forEach(wrap => {
    const btn = wrap.querySelector('.tx-filter-btn');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const wasOpen = wrap.classList.contains('is-open');
      filterWraps.forEach(w => {
        w.classList.remove('is-open');
        w.querySelector('.tx-filter-btn').setAttribute('aria-expanded', 'false');
      });
      if (!wasOpen) {
        wrap.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  // Delegate option clicks so dynamically populated Leave Type options work seamlessly
  filterWraps.forEach(wrap => {
    const panel = wrap.querySelector('.tx-dropdown-panel');
    if (!panel) return;

    panel.addEventListener('click', e => {
      const opt = e.target.closest('button[role="option"]');
      if (!opt) return;
      e.stopPropagation();

      const rawVal = (opt.dataset.value || opt.textContent.trim()).toLowerCase();
      const labelText = opt.textContent.trim();

      if (wrap.id === 'dateDropWrap') {
        filterDate = rawVal;
        const btn = document.getElementById('dateDropBtn');
        if (btn && btn.childNodes[0]) {
          btn.childNodes[0].textContent =
            rawVal === 'all' ? 'Date: All ' : `Date: ${labelText} `;
        }
      }
      if (wrap.id === 'typeDropWrap') {
        filterLeaveType = rawVal;
        const btn = document.getElementById('typeDropBtn');
        if (btn && btn.childNodes[0]) {
          btn.childNodes[0].textContent =
            rawVal === 'all' ? 'Leave Type: All ' : `Leave Type: ${labelText} `;
        }
      }

      wrap.classList.remove('is-open');
      wrap.querySelector('.tx-filter-btn')?.setAttribute('aria-expanded', 'false');
      applyFilters();
    });
  });

  document.addEventListener('click', () => {
    filterWraps.forEach(w => {
      w.classList.remove('is-open');
      w.querySelector('.tx-filter-btn').setAttribute('aria-expanded', 'false');
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   LEAVE REPORTS (Daily breakdown of Approved leave requests)
═══════════════════════════════════════════════════════════════ */

function rebuildAndRenderLeaveReports() {
  leaveReportRows = expandApprovedLeaveReports(allRequests);
  renderLeaveReportsPage();
}

function parseLocalDateYMD(dateStr) {
  if (!dateStr) return null;
  const ymd = String(dateStr).trim().slice(0, 10);
  const parts = ymd.split('-');
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  const dt = new Date(year, month, day);
  return isNaN(dt.getTime()) ? null : dt;
}

function formatReportSingleDate(dt) {
  if (!(dt instanceof Date) || isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function resolveReportCreditPool(r) {
  if (r.credit_type_name) {
    return String(r.credit_type_name).trim().toUpperCase();
  }
  const cid = String(r.credit_type_id ?? '');
  if (cid === '1') return 'LOCAL';
  if (cid === '2') return 'NATIONAL';
  if (cid === '3') return 'WELLNESS';
  const lt = String(r.leave_type_name ?? '').trim().toLowerCase();
  if (lt.includes('maternity')) return 'MATERNITY';
  if (lt.includes('paternity')) return 'PATERNITY';
  return '—';
}

function toLocalYMD(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function expandApprovedLeaveReports(requests) {
  const rows = [];
  const approved = (requests || []).filter(
    r => String(r.status ?? '').toLowerCase() === 'approved'
  );

  for (const r of approved) {
    const empNumber = r.employee_number || '—';
    const empName = buildName(r);
    const dateApplied = r.date_filed ? formatDate(r.date_filed) : '-';
    const typeOfLeave = resolveReportCreditPool(r);

    const startDt = parseLocalDateYMD(r.start_datetime);
    const endDt = parseLocalDateYMD(r.end_datetime) || startDt;

    if (!startDt) {
      rows.push({
        employee_number: empNumber,
        employee_name: empName,
        date_applied: dateApplied,
        inclusive_date: '—',
        holiday_name: null,
        type_of_leave: typeOfLeave,
      });
      continue;
    }

    const cursor = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
    const finalDt = endDt && endDt >= cursor
      ? new Date(endDt.getFullYear(), endDt.getMonth(), endDt.getDate())
      : new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());

    // Maternity & Paternity Leave are compressed into a single date range row (e.g. December 7, 2026 - March 21, 2027)
    const ltNorm = String(r.leave_type_name ?? '').trim().toLowerCase();
    const isMaternityReport = typeOfLeave === 'MATERNITY' || ltNorm.includes('maternity');
    const isPaternityReport = typeOfLeave === 'PATERNITY' || ltNorm.includes('paternity');
    if (isMaternityReport || isPaternityReport) {
      const fmtOpts = { month: 'long', day: 'numeric', year: 'numeric' };
      const startLong = cursor.toLocaleDateString('en-US', fmtOpts);
      const endLong = finalDt.toLocaleDateString('en-US', fmtOpts);
      rows.push({
        employee_number: empNumber,
        employee_name: empName,
        date_applied: dateApplied,
        inclusive_date: startLong === endLong ? startLong : `${startLong} - ${endLong}`,
        holiday_name: null,
        type_of_leave: isMaternityReport ? 'MATERNITY' : 'PATERNITY',
      });
      continue;
    }

    // Cap at 366 days per request as a safety guard against malformed dates
    let safety = 0;
    while (cursor <= finalDt && safety < 366) {
      const ymd = toLocalYMD(cursor);
      const holiday = cachedHolidayMap.get(ymd) || null;
      rows.push({
        employee_number: empNumber,
        employee_name: empName,
        date_applied: dateApplied,
        inclusive_date: formatReportSingleDate(cursor),
        holiday_name: holiday ? holiday.name : null,
        type_of_leave: typeOfLeave,
      });
      cursor.setDate(cursor.getDate() + 1);
      safety++;
    }
  }

  return rows;
}

function renderLeaveReportsPage() {
  const tbody = document.getElementById('leaveReportsTableBody');
  const pagination = document.getElementById('leaveReportsPagination');
  if (!tbody) return;

  const total = leaveReportRows.length;
  const showAll = reportRowsPerPage === 'all';
  const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / reportRowsPerPage));
  reportCurrentPage = showAll ? 1 : Math.min(Math.max(1, reportCurrentPage), totalPages);

  tbody.replaceChildren();

  if (total === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.style.cssText = 'text-align:center;padding:28px;color:#9ca3af;font-style:italic;';
    td.textContent = 'No approved leave reports found.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    if (pagination) pagination.hidden = true;
    return;
  }

  const start = showAll ? 0 : (reportCurrentPage - 1) * reportRowsPerPage;
  const pageSlice = showAll ? leaveReportRows : leaveReportRows.slice(start, start + reportRowsPerPage);

  for (const item of pageSlice) {
    const tr = document.createElement('tr');

    const tdNum = document.createElement('td');
    tdNum.textContent = item.employee_number;

    const tdName = document.createElement('td');
    tdName.textContent = item.employee_name;

    const tdApplied = document.createElement('td');
    tdApplied.textContent = item.date_applied;

    const tdInclusive = document.createElement('td');
    if (item.holiday_name) {
      const wrap = document.createElement('div');
      wrap.className = 'tx-report-inclusive-cell';

      const dateSpan = document.createElement('span');
      dateSpan.className = 'tx-report-date-text';
      dateSpan.textContent = item.inclusive_date;

      const noteSpan = document.createElement('span');
      noteSpan.className = 'tx-report-holiday-note';
      noteSpan.textContent = `${item.holiday_name} (Holiday — Excluded from leave count)`;

      wrap.append(dateSpan, noteSpan);
      tdInclusive.appendChild(wrap);
    } else {
      tdInclusive.textContent = item.inclusive_date;
    }

    const tdType = document.createElement('td');
    tdType.textContent = item.type_of_leave;

    tr.append(tdNum, tdName, tdApplied, tdInclusive, tdType);
    tbody.appendChild(tr);
  }

  renderLeaveReportsPagination(reportCurrentPage, totalPages, pagination);
}

function renderLeaveReportsPagination(page, totalPages, container) {
  if (!container) return;
  container.replaceChildren();

  const total = leaveReportRows.length;
  if (total === 0) {
    container.hidden = true;
    return;
  }
  container.hidden = false;

  const showAll = reportRowsPerPage === 'all';
  const start = showAll ? 1 : (page - 1) * reportRowsPerPage + 1;
  const end = showAll ? total : Math.min(page * reportRowsPerPage, total);

  const info = document.createElement('div');
  info.className = 'pagination-info';
  info.textContent = `Showing ${start}–${end} of ${total} records`;

  const controls = document.createElement('div');
  controls.className = 'pagination-controls';

  const sizeLabel = document.createElement('label');
  sizeLabel.textContent = 'Rows per page: ';
  const sizeSelect = document.createElement('select');
  sizeSelect.className = 'pagination-select';
  sizeSelect.setAttribute('aria-label', 'Leave reports rows per page');
  [5, 10, 20, 'all'].forEach(n => {
    const opt = document.createElement('option');
    opt.value = String(n);
    opt.textContent = n === 'all' ? 'All' : String(n);
    if (n === reportRowsPerPage) opt.selected = true;
    sizeSelect.appendChild(opt);
  });
  sizeSelect.addEventListener('change', () => {
    reportRowsPerPage = sizeSelect.value === 'all' ? 'all' : (Number(sizeSelect.value) || 5);
    reportCurrentPage = 1;
    renderLeaveReportsPage();
  });
  sizeLabel.appendChild(sizeSelect);
  controls.appendChild(sizeLabel);

  controls.appendChild(
    makePagBtn('‹', page <= 1, () => { reportCurrentPage--; renderLeaveReportsPage(); })
  );

  for (const p of buildPageRange(page, totalPages)) {
    if (p === '…') {
      const span = document.createElement('span');
      span.style.padding = '0 4px';
      span.style.color = '#6B5E50';
      span.textContent = '…';
      controls.appendChild(span);
    } else {
      controls.appendChild(
        makePagBtn(String(p), false, () => { reportCurrentPage = p; renderLeaveReportsPage(); }, p === page)
      );
    }
  }

  controls.appendChild(
    makePagBtn('›', page >= totalPages, () => { reportCurrentPage++; renderLeaveReportsPage(); })
  );

  container.append(info, controls);
}

/* ═══════════════════════════════════════════════════════════════
   UTILITIES
═══════════════════════════════════════════════════════════════ */

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value ?? '—';
}

function buildName(r) {
  return [r.first_name, r.middle_name, r.last_name]
    .filter(Boolean).join(' ').trim() || '—';
}

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(String(value).replace(' ', 'T'));
  if (isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateLong(value) {
  if (!value) return '—';
  const d = new Date(String(value).replace(' ', 'T'));
  if (isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}
