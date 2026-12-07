/* ============================================================
   PERSYS — User Request Page
   Handles leave request form, review, submission, and table.
   No jQuery — pure vanilla JS fetch().
   ============================================================ */

const REQUEST_API =
  `${window.PERSYS_CONFIG.API_BASE_URL}/api/user/request.php`;
const HOLIDAYS_API =
  `${window.PERSYS_CONFIG.API_BASE_URL}/api/holidays/`;
const HOLIDAYS_CALC_API =
  `${window.PERSYS_CONFIG.API_BASE_URL}/api/holidays/calculate-leave-days`;

// ── Pending submit data passed between modals ────────────────
let _pendingSubmit = {};
let allLeaveTypes = [];
let allMyRequests = [];
let filteredMyRequests = [];
let myReqCurrentPage = 1;
let myReqPerPage = 5;

function isFemaleOnlyLeaveType(name) {
  const n = String(name || '').trim().toLowerCase();
  return (
    n.includes('maternity') ||
    n.includes('vawc') ||
    n.includes('special leave benefits for women')
  );
}

function isMaleOnlyLeaveType(name) {
  const n = String(name || '').trim().toLowerCase();
  return n.includes('paternity');
}

const MATERNITY_MAX_DAYS = 105;
const PATERNITY_MAX_WORKING_DAYS = 7;

function isMaternityLeaveType(name) {
  return String(name || '').trim().toLowerCase().includes('maternity');
}

function isPaternityLeaveType(name) {
  return String(name || '').trim().toLowerCase().includes('paternity');
}

function isOptionalDateLeaveType(_name) {
  return false;
}

function addDaysToYMD(ymd, deltaDays) {
  const parts = String(ymd || '').trim().slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return '';
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
  if (isNaN(dt.getTime())) return '';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function findEndDateForWorkingDaysLocal(startStr, targetWorkingDays) {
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

function countCalendarDaysInclusive(startStr, endStr) {
  const sp = String(startStr || '').trim().slice(0, 10).split('-').map(Number);
  const ep = String(endStr || '').trim().slice(0, 10).split('-').map(Number);
  if (sp.length !== 3 || ep.length !== 3 || sp.some(isNaN) || ep.some(isNaN)) return 0;
  const sUtc = Date.UTC(sp[0], sp[1] - 1, sp[2]);
  const eUtc = Date.UTC(ep[0], ep[1] - 1, ep[2]);
  if (eUtc < sUtc) return 0;
  return Math.round((eUtc - sUtc) / 86400000) + 1;
}

function populateLeaveTypeDropdown(sexCode) {
  const select = document.getElementById('leaveTypeSelect');
  if (!select) return;

  const previousVal = select.value;
  const sex = String(sexCode || '').trim().toUpperCase();

  const filtered = allLeaveTypes.filter(lt => {
    const name = lt.leave_type_name || '';
    if (sex === 'M' && isFemaleOnlyLeaveType(name)) return false;
    if (sex === 'F' && isMaleOnlyLeaveType(name)) return false;
    return true;
  });

  select.innerHTML = '<option value="">Select Leave Type</option>';
  filtered.forEach(lt => {
    const opt = document.createElement('option');
    opt.value = String(lt.leave_type_id);
    opt.textContent = lt.leave_type_name;
    select.appendChild(opt);
  });

  if (previousVal && filtered.some(lt => String(lt.leave_type_id) === String(previousVal))) {
    select.value = previousVal;
  } else {
    select.value = '';
  }
}

// ── Cached Philippine & School Holidays ──────────────────────
let cachedHolidaysList = [];
let cachedHolidayMap = new Map();
let latestLeaveCalc = null;
let calcRequestSeq = 0;

document.addEventListener('DOMContentLoaded', async () => {
  const authorized = await window.PERSYSUserGuard.ready;
  if (!authorized) return;

  wireTableFilters();
  await Promise.all([
    loadRequestPage(),
    loadCachedHolidays()
  ]);
  wireModals();
});

async function loadCachedHolidays() {
  try {
    const nowYear = new Date().getFullYear();
    const startYmd = `${nowYear}-01-01`;
    const endYmd   = `${nowYear + 1}-12-31`;
    const res = await fetch(
      `${HOLIDAYS_API}?start=${encodeURIComponent(startYmd)}&end=${encodeURIComponent(endYmd)}`,
      {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      }
    );
    const result = await res.json().catch(() => null);
    if (res.ok && result && result.success && Array.isArray(result.data?.holidays)) {
      cachedHolidaysList = result.data.holidays;
      cachedHolidayMap = new Map();
      cachedHolidaysList.forEach(h => {
        const d = String(h.holiday_date || h.date || '').slice(0, 10);
        if (d) cachedHolidayMap.set(d, h);
      });
      renderUpcomingHolidaysHint();
    }
  } catch (err) {
    console.warn('Unable to preload cached holidays:', err);
  }
}

function formatShortHolidayDate(ymd) {
  if (!ymd) return '';
  const parts = String(ymd).slice(0, 10).split('-');
  if (parts.length !== 3) return ymd;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(dt.getTime())) return ymd;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatShortMonthDay(ymd) {
  if (!ymd) return '';
  const parts = String(ymd).slice(0, 10).split('-');
  if (parts.length !== 3) return ymd;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(dt.getTime())) return ymd;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function renderUpcomingHolidaysHint(referenceYmd) {
  const hintEl = document.getElementById('leaveUpcomingHolidaysHint');
  if (!hintEl) return;

  if (!cachedHolidaysList.length) {
    hintEl.hidden = true;
    return;
  }

  const refDate = referenceYmd || new Date().toISOString().slice(0, 10);
  const refMonth = refDate.slice(0, 7);

  // Prefer holidays in the selected start month, otherwise show next 4 upcoming holidays
  let items = cachedHolidaysList.filter(h => String(h.holiday_date || '').slice(0, 7) === refMonth);
  let label = `Holidays in ${formatShortHolidayDate(refMonth + '-01').replace(/ \d+,/, '')}`;

  if (!items.length) {
    items = cachedHolidaysList.filter(h => String(h.holiday_date || '') >= refDate).slice(0, 4);
    label = 'Upcoming Non-Working Holidays';
  }

  if (!items.length) {
    hintEl.hidden = true;
    return;
  }

  const listText = items
    .map(h => `${h.name} (${formatShortMonthDay(h.holiday_date)})`)
    .join(' • ');

  hintEl.innerHTML = '';
  const strong = document.createElement('strong');
  strong.textContent = `${label}: `;
  hintEl.append(strong, document.createTextNode(listText));
  hintEl.hidden = false;
}

function computeLocalLeaveCalc(startStr, endStr) {
  const parseLocal = str => {
    const parts = String(str || '').trim().slice(0, 10).split('-');
    if (parts.length !== 3) return null;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return isNaN(d.getTime()) ? null : d;
  };
  const start = parseLocal(startStr);
  const end   = parseLocal(endStr);
  if (!start || !end || end < start) return null;

  let totalCalendarDays = 0;
  const excludedWeekends = [];
  const excludedHolidays = [];
  const validLeaveDates  = [];

  const cur = new Date(start);
  let safety = 0;
  while (cur <= end && safety < 370) {
    safety++;
    totalCalendarDays++;
    const ymd = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    const day = cur.getDay();
    const h = cachedHolidayMap.get(ymd);

    if (day === 0 || day === 6) {
      excludedWeekends.push(ymd);
      if (h) excludedHolidays.push({ date: ymd, name: h.name, source: h.source });
    } else if (h) {
      excludedHolidays.push({ date: ymd, name: h.name, source: h.source });
    } else {
      validLeaveDates.push(ymd);
    }
    cur.setDate(cur.getDate() + 1);
  }

  let zeroMsg = null;
  if (validLeaveDates.length === 0) {
    if (excludedHolidays.length === 1 && startStr === endStr) {
      const h = excludedHolidays[0];
      const kind = String(h.source || '').toUpperCase() === 'MANUAL' ? 'school / local holiday' : 'public holiday';
      zeroMsg = `${formatShortHolidayDate(h.date)} is a ${kind} (${h.name}). You cannot file a leave on a non-working holiday.`;
    } else if (excludedHolidays.length > 0) {
      const names = excludedHolidays.map(h => `${h.name} (${formatShortHolidayDate(h.date)})`).join(', ');
      zeroMsg = `The selected dates contain 0 working days (weekends/holidays only: ${names}).`;
    } else {
      zeroMsg = 'The selected date range contains 0 working days (weekends only). Please choose at least 1 working day.';
    }
  }

  return {
    start_date: startStr,
    end_date: endStr,
    total_calendar_days: totalCalendarDays,
    net_working_days: validLeaveDates.length,
    excluded_weekends: excludedWeekends,
    excluded_holidays: excludedHolidays,
    valid_leave_dates: validLeaveDates,
    zero_working_days_message: zeroMsg
  };
}

function renderLeaveHolidayPreview(calc) {
  const previewEl = document.getElementById('leaveHolidayPreview');
  const daysEl    = document.getElementById('totalLeaveDays');
  const submitBtn = document.getElementById('reviewLeaveBtn');

  latestLeaveCalc = calc;

  if (!previewEl) return;
  previewEl.replaceChildren();

  if (!calc) {
    previewEl.hidden = true;
    if (submitBtn) submitBtn.disabled = false;
    return;
  }

  if (daysEl) {
    daysEl.value = String(calc.net_working_days);
  }

  previewEl.hidden = false;

  // Maternity Leave: counts ALL calendar days (working days, weekends & holidays), max 105 days
  if (calc.is_maternity) {
    if (calc.max_exceeded) {
      const errDiv = document.createElement('div');
      errDiv.className = 'leave-holiday-error';
      errDiv.textContent =
        `Maternity Leave cannot exceed ${MATERNITY_MAX_DAYS} calendar days (selected: ${calc.total_calendar_days} days; max end date: ${formatShortHolidayDate(calc.max_end_date)}).`;
      previewEl.appendChild(errDiv);
      if (submitBtn) submitBtn.disabled = true;
      return;
    }

    if (submitBtn) submitBtn.disabled = false;
    const summaryBadge = document.createElement('div');
    summaryBadge.className = 'leave-working-summary';
    summaryBadge.textContent =
      `${calc.total_calendar_days} calendar day${calc.total_calendar_days === 1 ? '' : 's'} (includes weekends & holidays • max ${MATERNITY_MAX_DAYS} days • no service credits deducted)`;
    previewEl.appendChild(summaryBadge);
    return;
  }

  if (calc.net_working_days <= 0) {
    const errDiv = document.createElement('div');
    errDiv.className = 'leave-holiday-error';
    errDiv.textContent =
      calc.zero_working_days_message ||
      'Selected dates contain 0 working days. You cannot file a leave on a non-working holiday or weekend.';
    previewEl.appendChild(errDiv);
    if (submitBtn) submitBtn.disabled = true;
    return;
  }

  const selectedTypeText = document.getElementById('leaveTypeSelect')?.selectedOptions?.[0]?.text ?? '';
  const isPaternity = isPaternityLeaveType(selectedTypeText);

  if (isPaternity && calc.net_working_days > PATERNITY_MAX_WORKING_DAYS) {
    const errDiv = document.createElement('div');
    errDiv.className = 'leave-holiday-error';
    errDiv.textContent =
      `Paternity Leave cannot exceed ${PATERNITY_MAX_WORKING_DAYS} working days (selected: ${calc.net_working_days} working days; weekends & holidays are excluded).`;
    previewEl.appendChild(errDiv);
    if (submitBtn) submitBtn.disabled = true;
    return;
  }

  if (submitBtn) submitBtn.disabled = false;

  const summaryBadge = document.createElement('div');
  summaryBadge.className = 'leave-working-summary';
  summaryBadge.textContent = isPaternity
    ? `${calc.net_working_days} working day${calc.net_working_days === 1 ? '' : 's'} (excludes weekends & holidays • max ${PATERNITY_MAX_WORKING_DAYS} working days • no service credits deducted)`
    : `${calc.net_working_days} working day${calc.net_working_days === 1 ? '' : 's'} to be deducted`;
  previewEl.appendChild(summaryBadge);

  if (Array.isArray(calc.excluded_holidays) && calc.excluded_holidays.length > 0) {
    const noticeDiv = document.createElement('div');
    noticeDiv.className = 'leave-holiday-notice';
    const label = calc.excluded_holidays.length === 1 ? 'Excluded holiday: ' : 'Excluded holidays: ';
    const listStr = calc.excluded_holidays
      .map(h => `${h.name} (${formatShortMonthDay(h.date)})`)
      .join(', ');
    noticeDiv.textContent = label + listStr;
    previewEl.appendChild(noticeDiv);
  }
}

async function recalculateLeaveDaysWithHolidays(startStr, endStr) {
  renderUpcomingHolidaysHint(startStr);

  if (!startStr || !endStr || endStr < startStr) {
    renderLeaveHolidayPreview(null);
    return null;
  }

  // Maternity Leave counts ALL calendar days (including weekends & holidays), up to 105 days max
  const selectedTypeText = document.getElementById('leaveTypeSelect')?.selectedOptions?.[0]?.text ?? '';
  if (isMaternityLeaveType(selectedTypeText)) {
    calcRequestSeq++;
    const calDays = countCalendarDaysInclusive(startStr, endStr);
    const maternityCalc = {
      is_maternity: true,
      start_date: startStr,
      end_date: endStr,
      total_calendar_days: calDays,
      net_working_days: calDays,
      max_exceeded: calDays > MATERNITY_MAX_DAYS,
      max_end_date: addDaysToYMD(startStr, MATERNITY_MAX_DAYS - 1),
      excluded_weekends: [],
      excluded_holidays: [],
      valid_leave_dates: [],
      zero_working_days_message: null
    };
    renderLeaveHolidayPreview(maternityCalc);
    return maternityCalc;
  }

  // Instant local preview from cached holidays
  const localCalc = computeLocalLeaveCalc(startStr, endStr);
  renderLeaveHolidayPreview(localCalc);

  // Confirm authoritatively with backend /api/holidays/calculate-leave-days
  const seq = ++calcRequestSeq;
  try {
    const res = await fetch(
      `${HOLIDAYS_CALC_API}?start=${encodeURIComponent(startStr)}&end=${encodeURIComponent(endStr)}`,
      {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      }
    );
    const result = await res.json().catch(() => null);
    if (seq !== calcRequestSeq) return latestLeaveCalc;
    if (res.ok && result && result.success && result.data) {
      renderLeaveHolidayPreview(result.data);
      return result.data;
    }
  } catch (err) {
    // Keep instant local preview on transient error
  }

  return localCalc;
}

function wireTableFilters() {
  const searchInput = document.getElementById('uLrSearchInput');
  const statusSelect = document.getElementById('uLrStatusFilter');

  searchInput?.addEventListener('input', () => applyMyRequestFilters(false));
  statusSelect?.addEventListener('change', () => applyMyRequestFilters(false));

  // Real-time live sync for leave request status changes & holidays
  window.PERSYSLiveSync?.subscribe(['leave_requests', 'holidays'], async ({ changedDomains }) => {
    if (changedDomains.includes('holidays')) {
      await loadCachedHolidays();
    }
    if (changedDomains.includes('leave_requests')) {
      const before = {
        pending: document.getElementById('uLrPendingCount')?.textContent,
        approved: document.getElementById('uLrApprovedCount')?.textContent,
        disapproved: document.getElementById('uLrDisapprovedCount')?.textContent
      };

      await refreshTable(true);

      [
        ['pending', 'uLrPendingCount'],
        ['approved', 'uLrApprovedCount'],
        ['disapproved', 'uLrDisapprovedCount']
      ].forEach(([key, id]) => {
        const el = document.getElementById(id);
        if (el && el.textContent !== before[key]) {
          window.PERSYSLiveSync.flashElement(el.closest('.u-lr-stat-card') || el);
        }
      });
    }
  });
}

/* ── Main loader ────────────────────────────────────────────── */

async function loadRequestPage() {
  const tbody = document.getElementById('requestTableBody');

  try {
    let response;

    try {
      response = await fetch(REQUEST_API, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
    } catch (networkError) {
      window.PERSYSApiErrors.handleNetworkError(networkError);
      return;
    }

    const checked = await window.PERSYSApiErrors.handleResponse(response);
    if (!checked) return;

    const result = await checked.json();
    if (!result.success) throw new Error(result.message || 'Unable to load request data.');

    const { user, leave_types, requests } = result.data;

    // ── Sidebar ────────────────────────────────────────────
    document.getElementById('userUsername').textContent = user.username;
    document.getElementById('userRole').textContent     = user.role_name;

    // ── Populate leave type dropdown ───────────────────────
    allLeaveTypes = Array.isArray(leave_types) ? leave_types : [];
    const sexVal = document.getElementById('leaveSexSelect')?.value || '';
    populateLeaveTypeDropdown(sexVal);

    // ── Store requests, update 3 stat cards, and render table ──
    allMyRequests = Array.isArray(requests) ? requests : [];
    updateLeaveCountCards(allMyRequests);
    applyMyRequestFilters();

  } catch (error) {
    console.error('Request page load error:', error);
    if (tbody) {
      tbody.innerHTML =
        `<tr class="empty-row">
           <td colspan="6" style="text-align:center;padding:24px;color:#9ca3af;">Unable to load requests. Please refresh.</td>
         </tr>`;
    }
  }
}

function updateLeaveCountCards(requests) {
  let pending = 0;
  let approved = 0;
  let disapproved = 0;

  (requests || []).forEach(r => {
    const st = String(r.status || '').toLowerCase();
    if (st === 'pending') pending++;
    else if (st === 'approved') approved++;
    else if (st === 'rejected' || st === 'disapproved') disapproved++;
  });

  const setTxt = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setTxt('uLrPendingCount', String(pending));
  setTxt('uLrPendingSub', pending > 0 ? `${pending} pending` : 'No pending requests');

  setTxt('uLrApprovedCount', String(approved));
  setTxt('uLrApprovedSub', approved > 0 ? `${approved} approved` : 'No approved requests');

  setTxt('uLrDisapprovedCount', String(disapproved));
  setTxt('uLrDisapprovedSub', disapproved > 0 ? `${disapproved} disapproved` : 'No disapproved requests');
}

function applyMyRequestFilters(preservePage = false) {
  const q = (document.getElementById('uLrSearchInput')?.value ?? '').trim().toLowerCase();
  const statusVal = (document.getElementById('uLrStatusFilter')?.value ?? 'all').toLowerCase();

  filteredMyRequests = allMyRequests.filter(r => {
    const rawSt = String(r.status || '').toLowerCase();
    const dispSt = rawSt === 'rejected' ? 'disapproved' : rawSt;
    const reqNo = String(r.request_number || '').toLowerCase();
    const lType = String(r.leave_type_name || '').toLowerCase();
    const filed = formatSlashDate(r.date_filed).toLowerCase();

    if (statusVal !== 'all' && dispSt !== statusVal) return false;
    if (q && !reqNo.includes(q) && !lType.includes(q) && !dispSt.includes(q) && !filed.includes(q)) {
      return false;
    }
    return true;
  });

  if (!preservePage) {
    myReqCurrentPage = 1;
  }
  renderRequestsTable();
}

function formatSlashDate(val) {
  if (!val) return '—';
  const ymd = String(val).trim().slice(0, 10);
  const parts = ymd.split('-');
  if (parts.length === 3) {
    return `${parts[1]}/${parts[2]}/${parts[0]}`;
  }
  return formatDate(val);
}

/* ── Table renderer ─────────────────────────────────────────── */

function renderRequestsTable() {
  const tbody = document.getElementById('requestTableBody');
  const pagEl = document.getElementById('uLrPagination');
  if (!tbody) return;
  tbody.replaceChildren();

  const total = filteredMyRequests.length;
  const showAll = myReqPerPage === 'all';
  const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / myReqPerPage));
  myReqCurrentPage = showAll ? 1 : Math.min(Math.max(1, myReqCurrentPage), totalPages);

  if (total === 0) {
    const tr = document.createElement('tr');
    tr.className = 'empty-row';
    const td = document.createElement('td');
    td.colSpan = 6;
    td.style.cssText = 'text-align:center;padding:28px;color:#9ca3af;font-style:italic;';
    td.textContent = allMyRequests.length > 0
      ? 'No requests match your search or filter.'
      : 'No leave requests found.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    if (pagEl) pagEl.hidden = true;
    return;
  }

  const start = showAll ? 0 : (myReqCurrentPage - 1) * myReqPerPage;
  const slice = showAll ? filteredMyRequests : filteredMyRequests.slice(start, start + myReqPerPage);

  slice.forEach(r => {
    const tr = document.createElement('tr');

    // Store row data for the detail modal
    tr.dataset.reqNumber        = r.request_number;
    tr.dataset.leaveType        = r.leave_type_name;
    tr.dataset.start            = r.start_datetime ? r.start_datetime.slice(0, 10) : '';
    tr.dataset.end              = r.end_datetime   ? r.end_datetime.slice(0, 10)   : '';
    tr.dataset.days             = r.total_leave_days;
    tr.dataset.status           = r.status;
    tr.dataset.disapprovalNotes = r.disapproval_notes || '';

    // 1. Request No.
    const tdNum = document.createElement('td');
    tdNum.textContent = r.request_number || '—';

    // 2. Date Filed (MM/DD/YYYY)
    const tdFiled = document.createElement('td');
    tdFiled.textContent = formatSlashDate(r.date_filed);

    // 3. Leave Type
    const tdType = document.createElement('td');
    tdType.textContent = r.leave_type_name || '—';

    // 4. Leave Dates (MM/DD/YYYY - MM/DD/YYYY or TBD)
    const tdDates = document.createElement('td');
    if (!r.start_datetime && !r.end_datetime) {
      tdDates.textContent = 'TBD';
    } else {
      const startFmt = formatSlashDate(r.start_datetime);
      const endFmt   = formatSlashDate(r.end_datetime);
      tdDates.textContent = startFmt === endFmt ? startFmt : `${startFmt} - ${endFmt}`;
    }

    // 5. Total Days (2 decimals, e.g. 15.00)
    const tdDays = document.createElement('td');
    tdDays.textContent = Number(r.total_leave_days ?? 0).toFixed(2);

    // 6. Status badge pill with dot
    const tdStatus = document.createElement('td');
    const rawSt = String(r.status || 'Pending').toLowerCase();
    const isApproved = rawSt === 'approved';
    const isPending = rawSt === 'pending';
    const pillClass = isPending ? 'is-pending' : (isApproved ? 'is-approved' : 'is-disapproved');
    const pillLabel = isPending ? 'Pending' : (isApproved ? 'Approved' : 'Disapproved');

    const pill = document.createElement('span');
    pill.className = `u-lr-status-pill ${pillClass}`;
    const dot = document.createElement('span');
    dot.className = 'u-lr-status-dot';
    dot.setAttribute('aria-hidden', 'true');
    pill.append(dot, document.createTextNode(pillLabel));
    tdStatus.appendChild(pill);

    tr.append(tdNum, tdFiled, tdType, tdDates, tdDays, tdStatus);
    tbody.appendChild(tr);
  });

  if (pagEl) {
    pagEl.hidden = false;
    pagEl.replaceChildren();

    const dispStart = showAll ? 1 : start + 1;
    const dispEnd = showAll ? total : Math.min(start + myReqPerPage, total);

    const info = document.createElement('span');
    info.className = 'u-lr-pag-info';
    info.textContent = `Showing ${dispStart}–${dispEnd} of ${total} record${total === 1 ? '' : 's'}`;

    const btns = document.createElement('div');
    btns.className = 'u-lr-pag-btns';

    const sizeLabel = document.createElement('label');
    sizeLabel.className = 'u-lr-pag-label';
    sizeLabel.textContent = 'Rows per page: ';
    const sizeSelect = document.createElement('select');
    sizeSelect.className = 'u-lr-pag-select';
    sizeSelect.setAttribute('aria-label', 'Rows per page');
    [5, 10, 20, 'all'].forEach(n => {
      const opt = document.createElement('option');
      opt.value = String(n);
      opt.textContent = n === 'all' ? 'All' : String(n);
      if (n === myReqPerPage) opt.selected = true;
      sizeSelect.appendChild(opt);
    });
    sizeSelect.addEventListener('change', () => {
      myReqPerPage = sizeSelect.value === 'all' ? 'all' : (Number(sizeSelect.value) || 5);
      myReqCurrentPage = 1;
      renderRequestsTable();
    });
    sizeLabel.appendChild(sizeSelect);
    btns.appendChild(sizeLabel);

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'u-lr-page-btn';
    prevBtn.textContent = '‹';
    prevBtn.disabled = myReqCurrentPage <= 1;
    prevBtn.addEventListener('click', () => {
      myReqCurrentPage--;
      renderRequestsTable();
    });
    btns.appendChild(prevBtn);

    for (let i = 1; i <= totalPages; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'u-lr-page-btn' + (i === myReqCurrentPage ? ' is-active' : '');
      b.textContent = String(i);
      b.addEventListener('click', () => {
        myReqCurrentPage = i;
        renderRequestsTable();
      });
      btns.appendChild(b);
    }

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'u-lr-page-btn';
    nextBtn.textContent = '›';
    nextBtn.disabled = myReqCurrentPage >= totalPages;
    nextBtn.addEventListener('click', () => {
      myReqCurrentPage++;
      renderRequestsTable();
    });
    btns.appendChild(nextBtn);

    pagEl.append(info, btns);
  }
}

/* ── Modal wiring ───────────────────────────────────────────── */

function wireModals() {
  const $ = id => document.getElementById(id);

  // ── Helpers ──────────────────────────────────────────────
  function showModal(id)  { $(id).style.display = 'flex'; }
  function hideModal(id)  { $(id).style.display = 'none'; }

  // Close any modal when clicking the backdrop
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) overlay.style.display = 'none';
    });
  });

  function updateDateRequirements(leaveTypeName) {
    const isMaternity = isMaternityLeaveType(leaveTypeName);
    const isPaternity = isPaternityLeaveType(leaveTypeName);
    const isOptional  = isOptionalDateLeaveType(leaveTypeName);
    const startEl = $('leaveStartDate');
    const endEl = $('leaveEndDate');
    const startHint = $('leaveStartDateOptionalHint');
    const endHint = $('leaveEndDateOptionalHint');

    if (startEl) startEl.required = !isOptional;
    if (endEl) {
      endEl.required = !isOptional;
      if (isMaternity && startEl?.value) {
        const maxEnd = addDaysToYMD(startEl.value, MATERNITY_MAX_DAYS - 1);
        endEl.min = startEl.value;
        endEl.max = maxEnd;
        if (!endEl.value || endEl.value < startEl.value || endEl.value > maxEnd) {
          endEl.value = maxEnd;
        }
      } else if (isPaternity && startEl?.value) {
        const maxEnd = findEndDateForWorkingDaysLocal(startEl.value, PATERNITY_MAX_WORKING_DAYS);
        endEl.min = startEl.value;
        endEl.max = maxEnd;
        if (!endEl.value || endEl.value < startEl.value || endEl.value > maxEnd) {
          endEl.value = maxEnd;
        }
      } else if (!isMaternity && !isPaternity) {
        endEl.removeAttribute('max');
        if (startEl?.value) {
          endEl.min = startEl.value;
        } else {
          endEl.removeAttribute('min');
        }
      }
    }
    if (startHint) startHint.style.display = isOptional ? 'inline' : 'none';
    if (endHint) endHint.style.display = isOptional ? 'inline' : 'none';

    if (startEl?.value && endEl?.value && endEl.value >= startEl.value) {
      recalculateLeaveDaysWithHolidays(startEl.value, endEl.value);
    } else if (!isOptional && (!startEl?.value || !endEl?.value)) {
      $('totalLeaveDays').value = isMaternity
        ? String(MATERNITY_MAX_DAYS)
        : (isPaternity ? String(PATERNITY_MAX_WORKING_DAYS) : '1');
      latestLeaveCalc = null;
      renderLeaveHolidayPreview(null);
    }
  }

  // ── Open leave form ───────────────────────────────────────
  $('openLeaveFormBtn').addEventListener('click', () => {
    // Reset form fields
    const sexSel = $('leaveSexSelect');
    if (sexSel) sexSel.value = '';
    populateLeaveTypeDropdown('');
    $('leaveTypeSelect').value = '';
    $('leaveStartDate').value  = '';
    $('leaveEndDate').value    = '';
    $('totalLeaveDays').value  = '1';
    $('leaveReason').value     = '';
    latestLeaveCalc = null;
    clearFormErrors();
    updateReasonRequirement('');  // reset hint to optional
    updateDateRequirements('');   // reset dates to required
    renderLeaveHolidayPreview(null);
    renderUpcomingHolidaysHint();
    showModal('leaveFormModal');
  });

  // ── Sex filter change (UI only) → filter Leave Type options ──
  $('leaveSexSelect')?.addEventListener('change', () => {
    const sexCode = $('leaveSexSelect').value;
    populateLeaveTypeDropdown(sexCode);
    const selectedText = $('leaveTypeSelect').selectedOptions[0]?.text ?? '';
    updateReasonRequirement(selectedText);
    updateDateRequirements(selectedText);
  });

  // ── Close (X) & Cancel leave form ─────────────────────────
  $('closeLeaveFormBtn')?.addEventListener('click', () => hideModal('leaveFormModal'));
  $('cancelLeaveFormBtn').addEventListener('click', () => hideModal('leaveFormModal'));

  // ── Leave type change → update reason & date requirement hints ────
  $('leaveTypeSelect').addEventListener('change', () => {
    const selectedText = $('leaveTypeSelect').selectedOptions[0]?.text ?? '';
    updateReasonRequirement(selectedText);
    updateDateRequirements(selectedText);
    // Clear any existing reason/date errors when type changes
    ['leaveReason', 'leaveStartDate', 'leaveEndDate', 'totalLeaveDays'].forEach(fid => {
      const f = $(fid);
      if (f) {
        f.classList.remove('field-input-error');
        const errEl = f.parentElement.querySelector('.field-error-msg');
        if (errEl) errEl.remove();
      }
    });
  });

  // ── Date inputs → recalculate days (Maternity = 105 calendar days; Paternity = 7 working days; others = working days) ──
  $('leaveStartDate').addEventListener('change', () => {
    const s = $('leaveStartDate').value;
    const eInput = $('leaveEndDate');
    const selectedText = $('leaveTypeSelect').selectedOptions[0]?.text ?? '';
    const isMaternity = isMaternityLeaveType(selectedText);
    const isPaternity = isPaternityLeaveType(selectedText);

    if (s) {
      eInput.min = s;
      if (isMaternity) {
        const autoEnd = addDaysToYMD(s, MATERNITY_MAX_DAYS - 1);
        eInput.max = autoEnd;
        eInput.value = autoEnd;
      } else if (isPaternity) {
        const autoEnd = findEndDateForWorkingDaysLocal(s, PATERNITY_MAX_WORKING_DAYS);
        eInput.max = autoEnd;
        eInput.value = autoEnd;
      } else {
        eInput.removeAttribute('max');
        if (!eInput.value || eInput.value < s) {
          eInput.value = s;
        }
      }
    } else {
      eInput.removeAttribute('min');
      eInput.removeAttribute('max');
    }

    const e = eInput.value;
    if (s && e) {
      recalculateLeaveDaysWithHolidays(s, e);
    } else {
      $('totalLeaveDays').value = isMaternity
        ? String(MATERNITY_MAX_DAYS)
        : (isPaternity ? String(PATERNITY_MAX_WORKING_DAYS) : '1');
      latestLeaveCalc = null;
      renderLeaveHolidayPreview(null);
      renderUpcomingHolidaysHint(s);
    }
  });

  $('leaveEndDate').addEventListener('change', () => {
    const s = $('leaveStartDate').value;
    const e = $('leaveEndDate').value;
    const selectedText = $('leaveTypeSelect').selectedOptions[0]?.text ?? '';
    if (s && e) {
      recalculateLeaveDaysWithHolidays(s, e);
    } else {
      $('totalLeaveDays').value = isOptionalDateLeaveType(selectedText) ? '0' : '1';
      latestLeaveCalc = null;
      renderLeaveHolidayPreview(null);
    }
  });

  // ── Submit Application (validates and submits directly) ───
  $('reviewLeaveBtn').addEventListener('click', async () => {
    clearFormErrors();

    const leaveTypeId     = $('leaveTypeSelect').value;
    const leaveTypeName   = $('leaveTypeSelect').selectedOptions[0]?.text ?? '';
    const startDate       = $('leaveStartDate').value;
    const endDate         = $('leaveEndDate').value;
    const reason          = $('leaveReason').value.trim();
    const isMaternity     = isMaternityLeaveType(leaveTypeName);
    const isPaternity     = isPaternityLeaveType(leaveTypeName);
    const isOptionalDates = isOptionalDateLeaveType(leaveTypeName);

    let calcResult = latestLeaveCalc;
    if (
      startDate &&
      endDate &&
      endDate >= startDate &&
      (!calcResult || calcResult.start_date !== startDate || calcResult.end_date !== endDate || Boolean(calcResult.is_maternity) !== isMaternity)
    ) {
      calcResult = await recalculateLeaveDaysWithHolidays(startDate, endDate);
    }

    const totalDays = (startDate && endDate)
      ? (isMaternity
          ? countCalendarDaysInclusive(startDate, endDate)
          : (calcResult ? Number(calcResult.net_working_days) : countWeekdays(startDate, endDate)))
      : (isOptionalDates ? 0 : parseInt($('totalLeaveDays').value, 10));

    if (startDate && endDate) {
      $('totalLeaveDays').value = String(totalDays);
    } else if (isOptionalDates && !startDate && !endDate) {
      $('totalLeaveDays').value = '0';
    }

    let valid = true;

    if (!leaveTypeId) {
      showFieldError('leaveTypeSelect', 'Please select a leave type.');
      valid = false;
    }

    if (isOptionalDates) {
      if ((startDate && !endDate) || (!startDate && endDate)) {
        showFieldError(
          !startDate ? 'leaveStartDate' : 'leaveEndDate',
          'Provide both Start and End dates, or leave both blank.'
        );
        valid = false;
      }
    } else {
      if (!startDate) {
        showFieldError('leaveStartDate', 'Start date is required.');
        valid = false;
      }
      if (!endDate) {
        showFieldError('leaveEndDate', 'End date is required.');
        valid = false;
      }
    }

    if (startDate && endDate && endDate < startDate) {
      showFieldError('leaveEndDate', 'End date cannot be before start date.');
      valid = false;
    }
    if (isMaternity && startDate && endDate && endDate >= startDate && totalDays > MATERNITY_MAX_DAYS) {
      showFieldError(
        'leaveEndDate',
        `Maternity Leave cannot exceed ${MATERNITY_MAX_DAYS} calendar days (selected: ${totalDays} days).`
      );
      valid = false;
    }
    if (isPaternity && startDate && endDate && endDate >= startDate && totalDays > PATERNITY_MAX_WORKING_DAYS) {
      showFieldError(
        'leaveEndDate',
        `Paternity Leave cannot exceed ${PATERNITY_MAX_WORKING_DAYS} working days (selected: ${totalDays} working days; weekends & holidays excluded).`
      );
      valid = false;
    }
    if (!isMaternity && startDate && endDate && endDate >= startDate && (!totalDays || totalDays <= 0)) {
      const zeroMsg =
        (calcResult && calcResult.zero_working_days_message) ||
        'Selected dates contain 0 working days (weekend or holiday only).';
      showFieldError('totalLeaveDays', zeroMsg);
      valid = false;
    }

    // Reason is required only when leave type is "Others"
    const isOthers = leaveTypeName.trim().toLowerCase() === 'others';
    if (isOthers && !reason) {
      showFieldError('leaveReason', 'Please provide a reason for "Others" leave type.');
      valid = false;
    }

    // Wellness cap — when leave type is "Others" and reason contains
    // the word "wellness" (case-insensitive), max 3 days allowed.
    if (isOthers && reason && /wellness/i.test(reason) && totalDays > 3) {
      showFieldError('leaveReason',
        'Wellness leave is limited to a maximum of 3 days. ' +
        `You entered ${totalDays} day(s).`
      );
      showFieldError('totalLeaveDays',
        'Maximum 3 days allowed for Wellness leave.'
      );
      valid = false;
    }

    if (!valid) return;

    _pendingSubmit = { leaveTypeId, leaveTypeName, startDate, endDate, totalDays, reason };

    const btn = $('reviewLeaveBtn');
    btn.disabled    = true;
    btn.textContent = 'Submitting...';

    try {
      let response;
      try {
        response = await fetch(REQUEST_API, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({
            leave_type_id:    _pendingSubmit.leaveTypeId,
            start_date:       _pendingSubmit.startDate,
            end_date:         _pendingSubmit.endDate,
            total_leave_days: _pendingSubmit.totalDays,
            reason_details:   _pendingSubmit.reason,
          })
        });
      } catch (networkError) {
        window.PERSYSApiErrors.handleNetworkError(networkError);
        return;
      }

      const checked = await window.PERSYSApiErrors.handleResponse(response);
      if (!checked) return;

      const result = await checked.json();
      if (!result.success) {
        throw new Error(result.message || 'Could not submit request.');
      }

      $('sentRequestNumber').textContent = result.request_number;
      hideModal('leaveFormModal');
      showModal('requestSentModal');

      refreshTable();
      window.PERSYSLiveSync?.notifyChange(['leave_requests']);
    } catch (error) {
      console.error('Submit leave error:', error);
      hideModal('leaveFormModal');
      showSubmitError(error.message || 'An error occurred. Please try again.');
    } finally {
      btn.disabled    = false;
      btn.textContent = 'Submit Application';
    }
  });

  // ── Back to edit ──────────────────────────────────────────
  $('backToEditBtn').addEventListener('click', () => {
    hideModal('reviewLeaveModal');
    showModal('leaveFormModal');
  });

  // ── Submit leave request ──────────────────────────────────
  $('submitLeaveBtn').addEventListener('click', async () => {
    const btn = $('submitLeaveBtn');
    btn.disabled    = true;
    btn.textContent = 'Sending…';

    try {
      let response;

      try {
        response = await fetch(REQUEST_API, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({
            leave_type_id:    _pendingSubmit.leaveTypeId,
            start_date:       _pendingSubmit.startDate,
            end_date:         _pendingSubmit.endDate,
            total_leave_days: _pendingSubmit.totalDays,
            reason_details:   _pendingSubmit.reason,
          })
        });
      } catch (networkError) {
        window.PERSYSApiErrors.handleNetworkError(networkError);
        return;
      }

      const checked = await window.PERSYSApiErrors.handleResponse(response);
      if (!checked) return;

      const result = await checked.json();

      if (!result.success) {
        throw new Error(result.message || 'Could not submit request.');
      }

      // Show success modal
      $('sentRequestNumber').textContent = result.request_number;
      hideModal('reviewLeaveModal');
      showModal('requestSentModal');

      // Silently refresh the table in the background
      refreshTable();
      window.PERSYSLiveSync?.notifyChange(['leave_requests']);

    } catch (error) {
      console.error('Submit leave error:', error);
      hideModal('reviewLeaveModal');
      showSubmitError(error.message || 'An error occurred. Please try again.');
    } finally {
      btn.disabled    = false;
      btn.textContent = 'Request and Send';
    }
  });

  // ── View Request after send ───────────────────────────────
  $('viewRequestAfterSend').addEventListener('click', () => {
    hideModal('requestSentModal');
  });

  // ── View details from table (clicking any row) ────────────
  document.getElementById('requestTableBody')
    .addEventListener('click', e => {
      const tr = e.target.closest('tr[data-req-number]');
      if (!tr) return;

      const status = tr.dataset.status;
      const leaveTypeLower = String(tr.dataset.leaveType || '').toLowerCase();
      const isNoDeduct = leaveTypeLower.includes('maternity') || leaveTypeLower.includes('paternity');
      const noteMap = {
        Pending:  'Waiting for administrator approval.',
        Approved: isNoDeduct
          ? 'Your leave has been approved with no service credit deduction.'
          : 'Your leave has been approved.',
        Rejected: 'Your leave request was disapproved.',
      };

      $('detailRequestNumber').textContent = tr.dataset.reqNumber;
      $('detailLeaveType').textContent     = tr.dataset.leaveType;
      $('detailStartDate').textContent     = tr.dataset.start ? formatDate(tr.dataset.start) : 'TBD';
      $('detailEndDate').textContent       = tr.dataset.end ? formatDate(tr.dataset.end) : 'TBD';
      $('detailTotalDays').textContent     = tr.dataset.days;
      $('detailStatus').textContent        = status === 'Rejected' ? 'Disapproved' : status;
      $('detailStatusNote').textContent    = noteMap[status] ?? '';

      const notesBox = document.getElementById('detailDisapprovalNotesBox');
      const notesTxt = document.getElementById('detailDisapprovalNotesText');
      const cleanNotes = String(tr.dataset.disapprovalNotes || '').trim();
      if (notesBox && notesTxt) {
        if ((status === 'Rejected' || status === 'Disapproved') && cleanNotes !== '') {
          notesTxt.textContent = cleanNotes;
          notesBox.style.display = 'block';
        } else {
          notesTxt.textContent = '';
          notesBox.style.display = 'none';
        }
      }

      const infoNote = document.getElementById('detailInfoNote');
      if (infoNote) {
        infoNote.textContent = isNoDeduct
          ? 'ℹ️ Maternity and Paternity leaves are statutory leaves and do not deduct from your service credit balance.'
          : 'ℹ️ Approved leave requests may deduct from your service credit balance if applicable.';
      }

      showModal('requestDetailsModal');
    });

  // ── Close details modal ───────────────────────────────────
  $('closeDetailsBtn').addEventListener('click', () => hideModal('requestDetailsModal'));

  // ── Submit error modal close ──────────────────────────────
  const closeErrBtn = $('closeSubmitErrorBtn');
  if (closeErrBtn) {
    closeErrBtn.addEventListener('click', () => hideModal('submitErrorModal'));
  }
}

/* ── Reason requirement toggle ──────────────────────────────── */

/**
 * Shows "(optional)" or "*required" next to the Reason label
 * depending on whether "Others" is selected.
 */
function updateReasonRequirement(leaveTypeName) {
  const isOthers    = leaveTypeName.trim().toLowerCase() === 'others';
  const requiredEl  = document.getElementById('leaveReasonRequiredBadge');
  const optionalEl  = document.getElementById('leaveReasonOptionalHint');
  const textarea    = document.getElementById('leaveReason');

  if (requiredEl) requiredEl.style.display = isOthers ? 'inline' : 'none';
  if (optionalEl) optionalEl.style.display = isOthers ? 'none'   : 'inline';
  if (textarea)   textarea.placeholder     = isOthers
    ? 'Required — provide additional details for your leave request...'
    : 'Provide additional details for your leave request...';
}

/* ── Silently refresh the table after a successful submit ───── */

async function refreshTable(preservePage = false) {
  try {
    const response = await fetch(REQUEST_API, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });

    if (!response.ok) return;

    const result = await response.json();
    if (!result.success) return;

    allMyRequests = Array.isArray(result.data.requests) ? result.data.requests : [];
    updateLeaveCountCards(allMyRequests);
    applyMyRequestFilters(preservePage);

    // If Request Details modal is currently open, update its status & notes live
    const detailsModal = document.getElementById('requestDetailsModal');
    if (detailsModal && detailsModal.style.display === 'flex') {
      const openReqNo = (document.getElementById('detailRequestNumber')?.textContent || '').trim();
      const matched = allMyRequests.find(r => String(r.request_number || '').trim() === openReqNo);
      if (matched) {
        const st = String(matched.status || 'Pending');
        const dispStatus = st === 'Rejected' ? 'Disapproved' : st;
        const leaveTypeLower = String(matched.leave_type_name || '').toLowerCase();
        const isNoDeduct = leaveTypeLower.includes('maternity') || leaveTypeLower.includes('paternity');
        const noteMap = {
          Pending: 'Waiting for administrator approval.',
          Approved: isNoDeduct
            ? 'Your leave has been approved with no service credit deduction.'
            : 'Your leave has been approved.',
          Rejected: 'Your leave request was disapproved.'
        };
        const statusEl = document.getElementById('detailStatus');
        const prevStatus = statusEl?.textContent;
        if (statusEl) statusEl.textContent = dispStatus;
        const statusNoteEl = document.getElementById('detailStatusNote');
        if (statusNoteEl) statusNoteEl.textContent = noteMap[st] ?? '';

        const notesBox = document.getElementById('detailDisapprovalNotesBox');
        const notesTxt = document.getElementById('detailDisapprovalNotesText');
        const cleanNotes = String(matched.disapproval_notes || '').trim();
        if (notesBox && notesTxt) {
          if ((st === 'Rejected' || st === 'Disapproved') && cleanNotes !== '') {
            notesTxt.textContent = cleanNotes;
            notesBox.style.display = 'block';
          } else {
            notesTxt.textContent = '';
            notesBox.style.display = 'none';
          }
        }
        if (statusEl && prevStatus !== dispStatus) {
          window.PERSYSLiveSync?.flashElement(statusEl);
        }
      }
    }
  } catch {
    // Silent failure — table will refresh on next page load
  }
}

/* ── Inline form field error helpers ────────────────────────── */

function showFieldError(fieldId, message) {
  const field = document.getElementById(fieldId);
  if (!field) return;

  field.classList.add('field-input-error');

  let errEl = field.parentElement.querySelector('.field-error-msg');
  if (!errEl) {
    errEl = document.createElement('span');
    errEl.className = 'field-error-msg';
    field.after(errEl);
  }

  errEl.textContent = message;
}

function clearFormErrors() {
  document.querySelectorAll('.field-input-error').forEach(el => {
    el.classList.remove('field-input-error');
  });
  document.querySelectorAll('.field-error-msg').forEach(el => el.remove());
}

/* ── Show inline submit error ───────────────────────────────── */

function showSubmitError(message) {
  const modal = document.getElementById('submitErrorModal');
  const msg   = document.getElementById('submitErrorMessage');

  if (modal && msg) {
    msg.textContent      = message;
    modal.style.display  = 'flex';
  } else {
    alert(message);
  }
}

/* ── Formatting helpers ─────────────────────────────────────── */

function countWeekdays(startStr, endStr) {
  const parseLocal = str => {
    const parts = String(str || '').trim().slice(0, 10).split('-');
    if (parts.length !== 3) return new Date(NaN);
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  };
  const start = parseLocal(startStr);
  const end   = parseLocal(endStr);
  if (isNaN(start) || isNaN(end) || end < start) return 0;

  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(String(value).replace(' ', 'T'));
  if (isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', {
    month: '2-digit', day: '2-digit', year: 'numeric'
  });
}
