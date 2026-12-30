/* ============================================================
   PERSYS — Admin Reports (Manual Excel Exports & Principal Tables)
   1. Manual Export: Summary of Avail. Leave (.xlsx)
   2. Manual Export: Leave Reports (.xlsx)
   3. Principal Records Tables (when enabled)
   ============================================================ */

const AUTH_ME_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/me.php`;
const EXPORT_REPORTS_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/exportReports.php`;
const SC_SUMMARY_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/serviceCredits/summary.php`;
const SC_EMP_ACTIVITIES_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/serviceCredits/employeeActivities.php`;
const TX_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/transactions.php`;
const HOLIDAYS_LIST_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/holidays/?year=all`;

document.addEventListener('DOMContentLoaded', async () => {
  const authorized = await window.PERSYSAdminGuard.ready;
  if (!authorized) return;

  loadAdminSidebarProfile();

  wireReportCard({
    monthSelectId: 'availLeaveMonth',
    startDateId: 'availLeaveStartDate',
    endDateId: 'availLeaveEndDate',
    exportBtnId: 'btnExportAvailLeave',
    reportType: 'summary_available_leave',
    defaultFilePrefix: 'Summary_of_Available_Leave_Report'
  });

  wireReportCard({
    monthSelectId: 'leaveReportMonth',
    startDateId: 'leaveReportStartDate',
    endDateId: 'leaveReportEndDate',
    exportBtnId: 'btnExportLeaveReports',
    reportType: 'leave_reports',
    defaultFilePrefix: 'Leave_Reports'
  });

  const pFlags = window.PERSYSAdminGuard.getPrincipalFeatures?.() || {};
  if (pFlags.is_principal && pFlags.show_records_in_reports) {
    initPrincipalReportsTables();
  }
});

async function loadAdminSidebarProfile() {
  const cachedUser = window.PERSYSSession?.user;
  if (cachedUser) {
    const usernameEl = document.getElementById('adminUsername');
    const roleEl = document.getElementById('adminRole');
    if (usernameEl && cachedUser.username) usernameEl.textContent = cachedUser.username;
    if (roleEl && cachedUser.role_name) roleEl.textContent = cachedUser.role_name;
  }

  try {
    const response = await fetch(AUTH_ME_API, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) return;
    const result = await response.json();
    if (result?.success && result.data) {
      const usernameEl = document.getElementById('adminUsername');
      const roleEl = document.getElementById('adminRole');
      if (usernameEl) usernameEl.textContent = result.data.username || 'Admin';
      if (roleEl) roleEl.textContent = result.data.role_name || 'Admin';
    }
  } catch (err) {
    console.error('Admin sidebar load error:', err);
  }
}

/* ═══════════════════════════════════════════════════════════════
   MANUAL CARD WIRING (Month <-> Start Date / End Date + Export)
═══════════════════════════════════════════════════════════════ */

function wireReportCard({
  monthSelectId,
  startDateId,
  endDateId,
  exportBtnId,
  reportType,
  defaultFilePrefix
}) {
  const monthEl = document.getElementById(monthSelectId);
  const startEl = document.getElementById(startDateId);
  const endEl = document.getElementById(endDateId);
  const exportBtn = document.getElementById(exportBtnId);

  if (!monthEl || !startEl || !endEl || !exportBtn) return;

  // When Month changes -> auto-fill Start Date (1st of month) & End Date (last day of month)
  monthEl.addEventListener('change', () => {
    const monthVal = Number(monthEl.value);
    if (!monthVal || monthVal < 1 || monthVal > 12) {
      startEl.removeAttribute('min');
      startEl.removeAttribute('max');
      endEl.removeAttribute('min');
      endEl.removeAttribute('max');
      return;
    }

    let year = new Date().getFullYear();
    if (startEl.value && /^\d{4}-\d{2}-\d{2}$/.test(startEl.value)) {
      year = Number(startEl.value.slice(0, 4)) || year;
    }

    const { firstDayYMD, lastDayYMD } = getMonthBoundsYMD(year, monthVal);

    startEl.min = firstDayYMD;
    startEl.max = lastDayYMD;
    endEl.min = firstDayYMD;
    endEl.max = lastDayYMD;

    startEl.value = firstDayYMD;
    endEl.value = lastDayYMD;
  });

  startEl.addEventListener('change', () => {
    if (!startEl.value) return;
    const parts = startEl.value.split('-');
    if (parts.length === 3) {
      const year = Number(parts[0]);
      const monthNum = Number(parts[1]);
      if (monthNum >= 1 && monthNum <= 12 && String(monthEl.value) !== String(monthNum)) {
        monthEl.value = String(monthNum);
        const { firstDayYMD, lastDayYMD } = getMonthBoundsYMD(year, monthNum);
        startEl.min = firstDayYMD;
        startEl.max = lastDayYMD;
        endEl.min = firstDayYMD;
        endEl.max = lastDayYMD;
      }
      if (!endEl.value || endEl.value < startEl.value) {
        const { lastDayYMD } = getMonthBoundsYMD(year, monthNum);
        endEl.value = lastDayYMD;
      }
    }
  });

  endEl.addEventListener('change', () => {
    if (!endEl.value) return;
    const parts = endEl.value.split('-');
    if (parts.length === 3 && !monthEl.value) {
      const year = Number(parts[0]);
      const monthNum = Number(parts[1]);
      if (monthNum >= 1 && monthNum <= 12) {
        monthEl.value = String(monthNum);
        const { firstDayYMD, lastDayYMD } = getMonthBoundsYMD(year, monthNum);
        startEl.min = firstDayYMD;
        startEl.max = lastDayYMD;
        endEl.min = firstDayYMD;
        endEl.max = lastDayYMD;
        if (!startEl.value) startEl.value = firstDayYMD;
      }
    }
  });

  exportBtn.addEventListener('click', () =>
    handleManualExportExcel({
      monthEl,
      startEl,
      endEl,
      exportBtn,
      reportType,
      defaultFilePrefix
    })
  );
}

function getMonthBoundsYMD(year, month1to12) {
  const mm = String(month1to12).padStart(2, '0');
  const lastDay = new Date(year, month1to12, 0).getDate();
  const dd = String(lastDay).padStart(2, '0');
  return {
    firstDayYMD: `${year}-${mm}-01`,
    lastDayYMD: `${year}-${mm}-${dd}`,
    lastDayNumber: lastDay
  };
}

async function showReportModal(message, title = 'Notice') {
  if (window.PERSYSModal && typeof window.PERSYSModal.alert === 'function') {
    await window.PERSYSModal.alert(message, title);
    return;
  }
  alert(message);
}

async function handleManualExportExcel({
  monthEl,
  startEl,
  endEl,
  exportBtn,
  reportType,
  defaultFilePrefix
}) {
  const monthVal = monthEl.value.trim();
  const startDate = startEl.value.trim();
  const endDate = endEl.value.trim();

  if (!monthVal) {
    await showReportModal('Please select a Month first.', 'Month Required');
    monthEl.focus();
    return;
  }

  if (!startDate) {
    await showReportModal('Please select a Start Date.', 'Start Date Required');
    startEl.focus();
    return;
  }

  if (!endDate) {
    await showReportModal('Please select an End Date.', 'End Date Required');
    endEl.focus();
    return;
  }

  if (window.PERSYSDateValidator) {
    const startRes = window.PERSYSDateValidator.validateInput(startEl, { forceRequired: true });
    if (!startRes.valid) {
      await showReportModal(startRes.message, 'Invalid Start Date');
      startEl.focus();
      return;
    }
    const endRes = window.PERSYSDateValidator.validateInput(endEl, { forceRequired: true });
    if (!endRes.valid) {
      await showReportModal(endRes.message, 'Invalid End Date');
      endEl.focus();
      return;
    }
  }

  if (endDate < startDate) {
    await showReportModal('End Date cannot be earlier than Start Date.', 'Invalid Date Range');
    endEl.focus();
    return;
  }

  const startMonth = Number(startDate.split('-')[1]);
  const endMonth = Number(endDate.split('-')[1]);
  if (startMonth !== Number(monthVal) || endMonth !== Number(monthVal)) {
    await showReportModal('Start Date and End Date must be within the selected Month.', 'Invalid Date Range');
    return;
  }

  downloadReportFile({
    reportType,
    monthVal,
    startDate,
    endDate,
    defaultFilePrefix: `${defaultFilePrefix}_${startDate}_to_${endDate}`,
    triggerBtn: exportBtn
  });
}

async function downloadReportFile({
  reportType,
  monthVal,
  startDate,
  endDate,
  defaultFilePrefix,
  triggerBtn
}) {
  const originalHtml = triggerBtn ? triggerBtn.innerHTML : '';
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.classList.add('is-processing');
    triggerBtn.textContent = 'Exporting...';
  }
  window.PERSYSLoader?.showTopBar();

  try {
    const params = new URLSearchParams({
      type: reportType,
      month: monthVal,
      start_date: startDate,
      end_date: endDate
    });

    const response = await fetch(`${EXPORT_REPORTS_API}?${params.toString()}`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store'
    });

    if (!response.ok) {
      let errMsg = `Unable to export Excel report (HTTP ${response.status}).`;
      try {
        const errJson = await response.json();
        if (errJson?.message) errMsg = errJson.message;
      } catch (_) {
        // Ignore JSON parse error
      }
      throw new Error(errMsg);
    }

    const blob = await response.blob();
    const excelBlob = new Blob([blob], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });

    const filename = `${defaultFilePrefix}.xlsx`;
    const blobUrl = URL.createObjectURL(excelBlob);

    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
  } catch (err) {
    console.error('Report export error:', err);
    await showReportModal(
      err.message || 'Unable to export Excel report. Please try again.',
      'Export Failed'
    );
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
   PRINCIPAL ("SUPER ADMIN") REPORTS TABLES:
   1. Personnel Service Credits Records (+ Activities View Modal)
   2. Leave Reports (Daily breakdown of Approved leave requests)
═══════════════════════════════════════════════════════════════ */

async function initPrincipalReportsTables() {
  const container = document.getElementById('principalReportsTablesContainer');
  if (!container) return;
  container.hidden = false;
  container.style.display = 'flex';

  let scRecords = [];
  let scFiltered = [];
  let scPage = 1;
  let scPerPage = 5;

  let lrRows = [];
  let lrFiltered = [];
  let lrPage = 1;
  let lrPerPage = 5;

  const scSearchEl = document.getElementById('repScPersonnelSearch');
  const lrSearchEl = document.getElementById('repLeaveReportsSearch');
  const actOverlay = document.getElementById('repActivitiesModalOverlay');
  const actCloseBtn = document.getElementById('repActivitiesCloseBtn');

  actCloseBtn?.addEventListener('click', () => {
    if (actOverlay) actOverlay.style.display = 'none';
  });
  actOverlay?.addEventListener('click', e => {
    if (e.target === actOverlay) actOverlay.style.display = 'none';
  });

  scSearchEl?.addEventListener('input', () => {
    const q = (scSearchEl.value || '').trim().toLowerCase();
    scFiltered = scRecords.filter(r =>
      !q ||
      String(r.employee_number || '').toLowerCase().includes(q) ||
      String(r.employee_name || '').toLowerCase().includes(q) ||
      String(r.role || '').toLowerCase().includes(q)
    );
    scPage = 1;
    renderPrincipalScRecordsTable();
  });

  lrSearchEl?.addEventListener('input', () => {
    const q = (lrSearchEl.value || '').trim().toLowerCase();
    lrFiltered = lrRows.filter(r =>
      !q ||
      String(r.employee_number || '').toLowerCase().includes(q) ||
      String(r.employee_name || '').toLowerCase().includes(q) ||
      String(r.type_of_leave || '').toLowerCase().includes(q) ||
      String(r.inclusive_date || '').toLowerCase().includes(q) ||
      String(r.holiday_name || '').toLowerCase().includes(q)
    );
    lrPage = 1;
    renderPrincipalLeaveReportsTable();
  });

  async function loadPrincipalReportsData(preserveFilters = false) {
    try {
      const [scRes, txRes, holRes] = await Promise.all([
        fetch(SC_SUMMARY_API, { method: 'GET', credentials: 'include', cache: 'no-store' }),
        fetch(TX_API, { method: 'GET', credentials: 'include', cache: 'no-store' }),
        fetch(HOLIDAYS_LIST_API, { method: 'GET', credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }).catch(() => null)
      ]);

      const holidayMap = new Map();
      if (holRes && holRes.ok) {
        const holJson = await holRes.json().catch(() => null);
        const list = Array.isArray(holJson?.data?.holidays) ? holJson.data.holidays : [];
        list.forEach(h => {
          const ymd = String(h.holiday_date || h.date || '').trim().slice(0, 10);
          if (ymd && h.name) {
            holidayMap.set(ymd, { name: String(h.name).trim(), source: h.source || 'API' });
          }
        });
      }

      const scJson = await scRes.json().catch(() => null);
      if (scJson?.success && Array.isArray(scJson.data?.personnel_records)) {
        scRecords = scJson.data.personnel_records;
        const sq = (scSearchEl?.value || '').trim().toLowerCase();
        scFiltered = scRecords.filter(r =>
          !sq ||
          String(r.employee_number || '').toLowerCase().includes(sq) ||
          String(r.employee_name || '').toLowerCase().includes(sq) ||
          String(r.role || '').toLowerCase().includes(sq)
        );
        if (!preserveFilters) scPage = 1;
        renderPrincipalScRecordsTable();
      }

      const txJson = await txRes.json().catch(() => null);
      if (txJson?.success && Array.isArray(txJson.data?.requests)) {
        lrRows = expandApprovedLeavesForReport(txJson.data.requests, holidayMap);
        const lq = (lrSearchEl?.value || '').trim().toLowerCase();
        lrFiltered = lrRows.filter(r =>
          !lq ||
          String(r.employee_number || '').toLowerCase().includes(lq) ||
          String(r.employee_name || '').toLowerCase().includes(lq) ||
          String(r.type_of_leave || '').toLowerCase().includes(lq) ||
          String(r.inclusive_date || '').toLowerCase().includes(lq) ||
          String(r.holiday_name || '').toLowerCase().includes(lq)
        );
        if (!preserveFilters) lrPage = 1;
        renderPrincipalLeaveReportsTable();
      }
    } catch (err) {
      console.error('Principal reports tables load error:', err);
    }
  }

  await loadPrincipalReportsData(false);

  // Real-time live sync for Principal Reports tables (Service Credits, Leave Reports, Holidays)
  window.PERSYSLiveSync?.subscribe(['service_credits', 'leave_requests', 'holidays'], async () => {
    await loadPrincipalReportsData(true);
    window.PERSYSLiveSync.flashElement('#principalReportsTablesContainer');
  });

  function fmtNum(v) {
    const n = Number(v ?? 0);
    return Number.isFinite(n) ? n.toFixed(2) : '0.00';
  }

  function renderPrincipalScRecordsTable() {
    const tbody = document.getElementById('repScPersonnelTableBody');
    const pagBar = document.getElementById('repScPersonnelPagination');
    if (!tbody) return;
    tbody.replaceChildren();

    const total = scFiltered.length;
    const showAll = scPerPage === 'all';
    const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / scPerPage));
    scPage = showAll ? 1 : Math.min(Math.max(1, scPage), totalPages);

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="13" style="text-align:center;padding:24px;color:#9ca3af;font-style:italic;">No personnel service credit records found.</td></tr>`;
      if (pagBar) pagBar.innerHTML = '';
      return;
    }

    const start = showAll ? 0 : (scPage - 1) * scPerPage;
    const slice = showAll ? scFiltered : scFiltered.slice(start, start + scPerPage);

    slice.forEach(r => {
      const tr = document.createElement('tr');
      const cells = [
        r.employee_number || '—',
        r.employee_name || '—',
        r.role || '—',
        fmtNum(r.balance_national),
        fmtNum(r.balance_wellness),
        fmtNum(r.balance_local),
        fmtNum(r.earned_national),
        fmtNum(r.earned_wellness),
        fmtNum(r.earned_local),
        fmtNum(r.used_national),
        fmtNum(r.used_wellness),
        fmtNum(r.used_local)
      ];
      cells.forEach((val, idx) => {
        const td = document.createElement('td');
        td.textContent = val;
        if (idx >= 3) td.style.fontWeight = idx < 6 ? '800' : '600';
        tr.appendChild(td);
      });

      const tdAct = document.createElement('td');
      tdAct.style.textAlign = 'center';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rep-view-btn';
      btn.textContent = 'View';
      btn.addEventListener('click', () => openEmployeeActivitiesModal(r));
      tdAct.appendChild(btn);
      tr.appendChild(tdAct);

      tbody.appendChild(tr);
    });

    renderSimplePagination(pagBar, scPage, totalPages, total, scPerPage, nextP => {
      scPage = nextP;
      renderPrincipalScRecordsTable();
    }, nextSize => {
      scPerPage = nextSize;
      scPage = 1;
      renderPrincipalScRecordsTable();
    });
  }

  function setRepActivitiesTab(tabKey) {
    const isDed = tabKey === 'deducted';
    const tabE = document.getElementById('repActTabEarned');
    const tabD = document.getElementById('repActTabDeducted');
    const panE = document.getElementById('repActPanelEarned');
    const panD = document.getElementById('repActPanelDeducted');

    tabE?.classList.toggle('is-active', !isDed);
    tabE?.setAttribute('aria-selected', !isDed ? 'true' : 'false');
    tabD?.classList.toggle('is-active', isDed);
    tabD?.setAttribute('aria-selected', isDed ? 'true' : 'false');
    if (panE) panE.hidden = isDed;
    if (panD) panD.hidden = !isDed;
  }

  document.getElementById('repActTabEarned')?.addEventListener('click', () => setRepActivitiesTab('earned'));
  document.getElementById('repActTabDeducted')?.addEventListener('click', () => setRepActivitiesTab('deducted'));

  async function openEmployeeActivitiesModal(empRecord) {
    const nameEl = document.getElementById('repActivitiesEmpName');
    const tbody = document.getElementById('repActivitiesTableBody');
    const dedBody = document.getElementById('repDeductionsTableBody');
    const earnedCnt = document.getElementById('repActEarnedCount');
    const dedCnt = document.getElementById('repActDeductedCount');

    setRepActivitiesTab('earned');
    if (nameEl) nameEl.textContent = empRecord.employee_name || 'Employee';
    if (earnedCnt) earnedCnt.textContent = '0';
    if (dedCnt) dedCnt.textContent = '0';
    if (tbody) tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:18px;color:#9ca3af;">Loading activities...</td></tr>`;
    if (dedBody) dedBody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:18px;color:#9ca3af;">Loading deduction history...</td></tr>`;
    if (actOverlay) actOverlay.style.display = 'flex';

    try {
      const res = await fetch(`${SC_EMP_ACTIVITIES_API}?employee_id=${encodeURIComponent(empRecord.employee_id)}`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      const json = await res.json();
      const activities = Array.isArray(json?.data?.activities) ? json.data.activities : [];
      const deductions = Array.isArray(json?.data?.deductions) ? json.data.deductions : [];

      if (earnedCnt) earnedCnt.textContent = String(activities.length);
      if (dedCnt) dedCnt.textContent = String(deductions.length);

      if (tbody) {
        tbody.replaceChildren();
        if (!activities.length) {
          tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:18px;color:#9ca3af;font-style:italic;">No service credit activities found for this employee.</td></tr>`;
        } else {
          activities.forEach(a => {
            const tr = document.createElement('tr');
            const tdAct = document.createElement('td');
            tdAct.textContent = a.activity_name || '—';
            const tdDt = document.createElement('td');
            tdDt.textContent = a.date_display || a.activity_dates || a.activity_start_date || '—';
            const tdPts = document.createElement('td');
            tdPts.textContent = fmtNum(a.credit_amount);
            const tdType = document.createElement('td');
            tdType.textContent = a.credit_type_name || a.credit_type || '—';
            tr.append(tdAct, tdDt, tdPts, tdType);
            tbody.appendChild(tr);
          });
        }
      }

      if (dedBody) {
        dedBody.replaceChildren();
        if (!deductions.length) {
          dedBody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:18px;color:#9ca3af;font-style:italic;">No approved leave deductions recorded yet.</td></tr>`;
        } else {
          deductions.forEach(d => {
            const tr = document.createElement('tr');

            const tdAct = document.createElement('td');
            tdAct.textContent = d.activity_name || 'Leave deduction';
            if (d.leave_type_name) {
              const sub = document.createElement('div');
              sub.style.cssText = 'font-size:0.75rem;color:#6b7280;margin-top:2px;';
              sub.textContent = d.leave_type_name;
              tdAct.appendChild(sub);
            }

            const tdDt = document.createElement('td');
            tdDt.textContent = d.date_display || '—';

            const tdStat = document.createElement('td');
            const badge = document.createElement('span');
            badge.style.cssText = 'display:inline-block;padding:3px 9px;border-radius:6px;background:#fee2e2;color:#b91c1c;font-size:0.72rem;font-weight:800;';
            badge.textContent = d.status || 'DEDUCTED';
            tdStat.appendChild(badge);

            const tdPts = document.createElement('td');
            tdPts.style.cssText = 'font-weight:800;color:#b91c1c;';
            tdPts.textContent = `-${fmtNum(d.credit_amount)}`;

            const tdType = document.createElement('td');
            tdType.textContent = d.credit_type || '—';

            tr.append(tdAct, tdDt, tdStat, tdPts, tdType);
            dedBody.appendChild(tr);
          });
        }
      }
    } catch (err) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:18px;color:#DC2626;">Unable to load activities.</td></tr>`;
      if (dedBody) dedBody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:18px;color:#DC2626;">Unable to load deduction history.</td></tr>`;
    }
  }

  function renderPrincipalLeaveReportsTable() {
    const tbody = document.getElementById('repLeaveReportsTableBody');
    const pagBar = document.getElementById('repLeaveReportsPagination');
    if (!tbody) return;
    tbody.replaceChildren();

    const total = lrFiltered.length;
    const showAll = lrPerPage === 'all';
    const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / lrPerPage));
    lrPage = showAll ? 1 : Math.min(Math.max(1, lrPage), totalPages);

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px;color:#9ca3af;font-style:italic;">No approved leave reports found.</td></tr>`;
      if (pagBar) pagBar.innerHTML = '';
      return;
    }

    const start = showAll ? 0 : (lrPage - 1) * lrPerPage;
    const slice = showAll ? lrFiltered : lrFiltered.slice(start, start + lrPerPage);

    slice.forEach(item => {
      const tr = document.createElement('tr');

      const tdNum = document.createElement('td');
      tdNum.textContent = item.employee_number || '—';

      const tdName = document.createElement('td');
      tdName.textContent = item.employee_name || '—';

      const tdApplied = document.createElement('td');
      tdApplied.textContent = item.date_applied || '—';

      const tdInclusive = document.createElement('td');
      if (item.holiday_name) {
        const wrap = document.createElement('div');
        wrap.className = 'rep-inclusive-cell';

        const dateSpan = document.createElement('span');
        dateSpan.className = 'rep-date-text';
        dateSpan.textContent = item.inclusive_date || '—';

        const noteSpan = document.createElement('span');
        noteSpan.className = 'rep-holiday-note';
        noteSpan.textContent = `${item.holiday_name} (Holiday — Excluded from leave count)`;

        wrap.append(dateSpan, noteSpan);
        tdInclusive.appendChild(wrap);
      } else {
        tdInclusive.textContent = item.inclusive_date || '—';
      }

      const tdType = document.createElement('td');
      tdType.textContent = item.type_of_leave || '—';

      tr.append(tdNum, tdName, tdApplied, tdInclusive, tdType);
      tbody.appendChild(tr);
    });

    renderSimplePagination(pagBar, lrPage, totalPages, total, lrPerPage, nextP => {
      lrPage = nextP;
      renderPrincipalLeaveReportsTable();
    }, nextSize => {
      lrPerPage = nextSize;
      lrPage = 1;
      renderPrincipalLeaveReportsTable();
    });
  }

  function renderSimplePagination(bar, page, totalPages, total, perPage, onPageChange, onPerPageChange) {
    if (!bar) return;
    bar.replaceChildren();
    const showAll = perPage === 'all';
    const start = showAll ? 1 : (page - 1) * perPage + 1;
    const end = showAll ? total : Math.min(page * perPage, total);

    const info = document.createElement('span');
    info.className = 'rep-pag-info';
    info.textContent = `Showing ${start}–${end} of ${total} records`;

    const controls = document.createElement('div');
    controls.className = 'rep-pag-controls';

    if (typeof onPerPageChange === 'function') {
      const sizeLabel = document.createElement('label');
      sizeLabel.className = 'rep-pag-label';
      sizeLabel.textContent = 'Rows per page: ';
      const sizeSelect = document.createElement('select');
      sizeSelect.className = 'rep-pag-select';
      sizeSelect.setAttribute('aria-label', 'Rows per page');
      [5, 10, 20, 'all'].forEach(n => {
        const opt = document.createElement('option');
        opt.value = String(n);
        opt.textContent = n === 'all' ? 'All' : String(n);
        if (n === perPage) opt.selected = true;
        sizeSelect.appendChild(opt);
      });
      sizeSelect.addEventListener('change', () => {
        onPerPageChange(sizeSelect.value === 'all' ? 'all' : (Number(sizeSelect.value) || 5));
      });
      sizeLabel.appendChild(sizeSelect);
      controls.appendChild(sizeLabel);
    }

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'rep-pag-btn';
    prev.textContent = '‹';
    prev.disabled = page <= 1;
    prev.addEventListener('click', () => onPageChange(page - 1));
    controls.appendChild(prev);

    for (let i = 1; i <= totalPages; i++) {
      if (totalPages > 7 && i > 2 && i < totalPages - 1 && Math.abs(i - page) > 1) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rep-pag-btn' + (i === page ? ' is-active' : '');
      b.textContent = String(i);
      b.addEventListener('click', () => onPageChange(i));
      controls.appendChild(b);
    }

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'rep-pag-btn';
    next.textContent = '›';
    next.disabled = page >= totalPages;
    next.addEventListener('click', () => onPageChange(page + 1));
    controls.appendChild(next);

    bar.append(info, controls);
  }

  function expandApprovedLeavesForReport(requests, holidayMap = new Map()) {
    const rows = [];
    const approved = (requests || []).filter(r => String(r.status || '').toLowerCase() === 'approved');
    approved.forEach(r => {
      const empNumber = r.employee_number || '—';
      const empName = [r.first_name, r.middle_name, r.last_name].filter(Boolean).join(' ').trim() || '—';
      const dateApplied = r.date_filed
        ? new Date(String(r.date_filed).replace(' ', 'T')).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '—';
      const cid = String(r.credit_type_id ?? '');
      const ltLow = String(r.leave_type_name ?? '').trim().toLowerCase();
      const typeOfLeave = r.credit_type_name
        ? String(r.credit_type_name).toUpperCase()
        : (cid === '1'
          ? 'LOCAL'
          : cid === '2'
            ? 'NATIONAL'
            : cid === '3'
              ? 'WELLNESS'
              : ltLow.includes('maternity')
                ? 'MATERNITY'
                : ltLow.includes('paternity')
                  ? 'PATERNITY'
                  : '—');

      const sParts = String(r.start_datetime || '').slice(0, 10).split('-').map(Number);
      const eParts = String(r.end_datetime || r.start_datetime || '').slice(0, 10).split('-').map(Number);
      if (sParts.length !== 3) return;
      const cur = new Date(sParts[0], sParts[1] - 1, sParts[2]);
      const endDt = eParts.length === 3 ? new Date(eParts[0], eParts[1] - 1, eParts[2]) : new Date(cur);

      // Maternity & Paternity Leave are compressed into a single date range row (e.g. December 7, 2026 - March 21, 2027)
      const isMatRep = typeOfLeave === 'MATERNITY' || ltLow.includes('maternity');
      const isPatRep = typeOfLeave === 'PATERNITY' || ltLow.includes('paternity');
      if (isMatRep || isPatRep) {
        const fmtOpts = { month: 'long', day: 'numeric', year: 'numeric' };
        const startLong = cur.toLocaleDateString('en-US', fmtOpts);
        const endLong = endDt.toLocaleDateString('en-US', fmtOpts);
        rows.push({
          employee_number: empNumber,
          employee_name: empName,
          date_applied: dateApplied,
          inclusive_date: startLong === endLong ? startLong : `${startLong} - ${endLong}`,
          holiday_name: null,
          type_of_leave: isMatRep ? 'MATERNITY' : 'PATERNITY'
        });
        return;
      }

      let safety = 0;
      while (cur <= endDt && safety < 366) {
        const ymd = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
        const holiday = holidayMap.get(ymd) || null;
        rows.push({
          employee_number: empNumber,
          employee_name: empName,
          date_applied: dateApplied,
          inclusive_date: cur.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          holiday_name: holiday ? holiday.name : null,
          type_of_leave: typeOfLeave
        });
        cur.setDate(cur.getDate() + 1);
        safety++;
      }
    });
    return rows;
  }
}
