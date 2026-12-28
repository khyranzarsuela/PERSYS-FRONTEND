/* ============================================================
   PERSYS — Admin Reference Data Management
   CRUD for Positions, Roles, Leave Types, Form 6 Signatories,
   Service Credit Types, and Activities.
   ============================================================ */

(function () {
  'use strict';

  const API_URL = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/referenceData.php`;

  const NUMBERED_POSITION_BASES = [
    'Teacher',
    'Master Teacher',
    'Administrative Assistant',
    'Administrative Officer',
    'Assistant Principal',
    'Guidance Counselor',
    'Registrar'
  ];

  const VALID_ROMANS = ['I', 'II', 'III', 'IV', 'V'];

  const ENTITY_CONFIG = {
    positions: {
      title: 'Positions',
      subtitle: 'Employee job titles and DepEd plantilla codes. Teacher, Master Teacher, Administrative Assistant, Administrative Officer, Assistant Principal, Guidance Counselor, and Registrar require Roman numerals I–V.',
      addLabel: '+ Add Position',
      idKey: 'position_id'
    },
    roles: {
      title: 'Roles',
      subtitle: 'System account roles assigned when creating or managing employee accounts.',
      addLabel: '+ Add Role',
      idKey: 'role_id'
    },
    leave_types: {
      title: 'Leave Types',
      subtitle: 'Available leave categories employees can choose when filing a leave request.',
      addLabel: '+ Add Leave Type',
      idKey: 'leave_type_id'
    },
    leave_signatories: {
      title: 'Form 6 Signatories',
      subtitle: 'Section 7 signatories printed on Regular and School Head Civil Service Form No. 6 (7.A Certifying, 7.B Recommending, 7.C Approving).',
      addLabel: '+ Add Signatory',
      idKey: 'signatory_id'
    },
    service_credit_types: {
      title: 'Service Credit Types',
      subtitle: 'Service credit pools used when awarding credits and approving leave deductions.',
      addLabel: '+ Add Credit Type',
      idKey: 'credit_type_id'
    },
    activities: {
      title: 'Activities',
      subtitle: 'Approved activities selectable when earning/uploading service credits.',
      addLabel: '+ Add Activity',
      idKey: 'activity_id'
    }
  };

  const SLOT_LABELS = {
    '7A': '7.A — Certification of Leave Credits',
    '7B': '7.B — Recommendation (Immediate Supervisor)',
    '7C': '7.C — Approving Officer'
  };

  const TEMPLATE_LABELS = {
    'REGULAR': 'Regular Form 6',
    'SCHOOL_HEAD': 'School Head Form 6'
  };

  let activeEntity = 'positions';
  let store = {};
  let modalState = null; // { entity, mode: 'create'|'update', row: object|null }

  // DOM refs
  const tabs = Array.from(document.querySelectorAll('.ref-tab'));
  const entityTitleEl = document.getElementById('refEntityTitle');
  const entitySubtitleEl = document.getElementById('refEntitySubtitle');
  const searchInput = document.getElementById('refSearchInput');
  const addNewBtn = document.getElementById('btnRefAddNew');
  const refreshBtn = document.getElementById('btnRefRefreshAll');
  const feedbackBanner = document.getElementById('refFeedbackBanner');
  const missingNotice = document.getElementById('refTableMissingNotice');
  const tableEl = document.getElementById('refDataTable');
  const theadEl = document.getElementById('refTableHead');
  const tbodyEl = document.getElementById('refTableBody');

  // Modal DOM refs
  const modalOverlay = document.getElementById('refModalOverlay');
  const modalTitle = document.getElementById('refModalTitle');
  const modalBody = document.getElementById('refModalBody');
  const modalError = document.getElementById('refModalError');
  const modalForm = document.getElementById('refModalForm');
  const modalCloseBtn = document.getElementById('refModalCloseBtn');
  const modalCancelBtn = document.getElementById('refModalCancelBtn');
  const modalSaveBtn = document.getElementById('refModalSaveBtn');

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showBanner(msg, type) {
    if (!feedbackBanner) return;
    if (!msg) {
      feedbackBanner.hidden = true;
      feedbackBanner.textContent = '';
      feedbackBanner.className = 'ref-banner';
      return;
    }
    feedbackBanner.hidden = false;
    feedbackBanner.textContent = msg;
    feedbackBanner.className = 'ref-banner ' + (type === 'success' ? 'is-success' : 'is-error');
  }

  function showModalError(msg) {
    if (!modalError) return;
    if (!msg) {
      modalError.hidden = true;
      modalError.textContent = '';
      return;
    }
    modalError.hidden = false;
    modalError.textContent = msg;
  }

  function updateTabCounts() {
    Object.keys(ENTITY_CONFIG).forEach((ent) => {
      const el = document.getElementById('count-' + ent);
      if (!el) return;
      const bucket = store[ent];
      if (!bucket) {
        el.textContent = '—';
      } else if (bucket.exists === false) {
        el.textContent = '!';
        el.title = 'Table not yet in MySQL';
      } else {
        el.textContent = String((bucket.rows || []).length);
        el.title = '';
      }
    });
  }

  async function loadAllReferenceData() {
    showBanner('', '');
    try {
      const res = await fetch(`${API_URL}?entity=all`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });

      const checked = window.PERSYSApiErrors
        ? await window.PERSYSApiErrors.handleResponse(res)
        : res;
      if (!checked) return;

      const json = await checked.json();
      if (!checked.ok || !json.success) {
        throw new Error(json.message || 'Unable to load reference data.');
      }

      store = json.data || {};
      updateTabCounts();
      renderActiveEntity();
    } catch (err) {
      console.error('Reference Data load error:', err);
      showBanner(err.message || 'Unable to load reference data.', 'error');
      tbodyEl.innerHTML = '<tr><td colspan="6" class="ref-empty-cell">Unable to load reference data. Please refresh.</td></tr>';
    }
  }

  function renderActiveEntity() {
    const cfg = ENTITY_CONFIG[activeEntity];
    const bucket = store[activeEntity] || { exists: false, rows: [] };

    entityTitleEl.textContent = cfg.title;
    entitySubtitleEl.textContent = cfg.subtitle;
    addNewBtn.textContent = cfg.addLabel;

    if (bucket.exists === false) {
      missingNotice.hidden = false;
      missingNotice.textContent =
        bucket.message || `Table \`${activeEntity}\` was not found in db_persys. Create or import it in MySQL first.`;
      tableEl.hidden = true;
      addNewBtn.disabled = true;
      return;
    }

    missingNotice.hidden = true;
    tableEl.hidden = false;
    addNewBtn.disabled = false;

    const query = (searchInput?.value || '').trim().toLowerCase();
    const rows = (bucket.rows || []).filter((r) => {
      if (!query) return true;
      return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(query));
    });

    renderTableHeader(activeEntity, bucket);
    renderTableRows(activeEntity, rows, bucket);
  }

  function renderTableHeader(entity, bucket) {
    let cols = [];
    if (entity === 'positions') {
      cols = ['ID', 'Position Name'];
      if (bucket.has_plantilla_code) cols.push('Plantilla Code');
      cols.push('Employees Using', 'Actions');
    } else if (entity === 'roles') {
      cols = ['ID', 'Role Name', 'Accounts Using', 'Actions'];
    } else if (entity === 'leave_types') {
      cols = ['ID', 'Leave Type Name', 'Description', 'Status', 'Requests Using', 'Actions'];
    } else if (entity === 'leave_signatories') {
      cols = ['Template', 'Section 7 Slot', 'Signatory Name', 'Position / Title', 'Status', 'Actions'];
    } else if (entity === 'service_credit_types') {
      cols = ['ID', 'Credit Type Name', 'Records Using', 'Actions'];
    } else if (entity === 'activities') {
      cols = ['ID', 'Activity Name', 'Description', 'Status', 'Transactions Using', 'Actions'];
    }

    theadEl.innerHTML = '<tr>' + cols.map((c) => `<th>${esc(c)}</th>`).join('') + '</tr>';
  }

  function renderTableRows(entity, rows, bucket) {
    tbodyEl.innerHTML = '';

    if (!rows.length) {
      const colSpan = theadEl.querySelectorAll('th').length || 6;
      tbodyEl.innerHTML = `<tr><td colspan="${colSpan}" class="ref-empty-cell">No records found.</td></tr>`;
      return;
    }

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      const id = row[ENTITY_CONFIG[entity].idKey];

      if (entity === 'positions') {
        const usage = Number(row.usage_count || 0);
        tr.innerHTML =
          `<td>#${id}</td>` +
          `<td><strong>${esc(row.position_name)}</strong></td>` +
          (bucket.has_plantilla_code
            ? `<td>${row.plantilla_code ? `<span class="ref-code-pill">${esc(row.plantilla_code)}</span>` : '<span style="color:#9ca3af;">—</span>'}</td>`
            : '') +
          `<td>${usage}</td>` +
          `<td><div class="ref-actions-cell">
            <button type="button" class="ref-row-btn" data-act="edit">Edit</button>
            <button type="button" class="ref-row-btn ref-row-btn--danger" data-act="delete" ${usage > 0 ? 'disabled title="In use by existing employees"' : ''}>Delete</button>
          </div></td>`;
      } else if (entity === 'roles') {
        const usage = Number(row.usage_count || 0);
        const isCore = Boolean(row.is_core);
        tr.innerHTML =
          `<td>#${id}</td>` +
          `<td><strong>${esc(row.role_name)}</strong> ${isCore ? '<span class="ref-badge ref-badge--core">Core</span>' : ''}</td>` +
          `<td>${usage}</td>` +
          `<td><div class="ref-actions-cell">
            <button type="button" class="ref-row-btn" data-act="edit">Edit</button>
            <button type="button" class="ref-row-btn ref-row-btn--danger" data-act="delete" ${(isCore || usage > 0) ? 'disabled title="Core role or currently assigned to accounts"' : ''}>Delete</button>
          </div></td>`;
      } else if (entity === 'leave_types') {
        const usage = Number(row.usage_count || 0);
        const active = Number(row.is_active) === 1;
        tr.innerHTML =
          `<td>#${id}</td>` +
          `<td><strong>${esc(row.leave_type_name)}</strong></td>` +
          `<td>${row.description ? esc(row.description) : '<span style="color:#9ca3af;">—</span>'}</td>` +
          `<td><span class="ref-badge ${active ? 'ref-badge--active' : 'ref-badge--inactive'}">${active ? 'Active' : 'Inactive'}</span></td>` +
          `<td>${usage}</td>` +
          `<td><div class="ref-actions-cell">
            <button type="button" class="ref-row-btn" data-act="edit">Edit</button>
            <button type="button" class="ref-row-btn" data-act="toggle">${active ? 'Deactivate' : 'Activate'}</button>
            <button type="button" class="ref-row-btn ref-row-btn--danger" data-act="delete" ${usage > 0 ? 'disabled title="In use by leave requests — deactivate instead"' : ''}>Delete</button>
          </div></td>`;
      } else if (entity === 'leave_signatories') {
        const active = Number(row.is_active) === 1;
        tr.innerHTML =
          `<td><strong>${esc(TEMPLATE_LABELS[row.template_type] || row.template_type)}</strong></td>` +
          `<td><span class="ref-badge ref-badge--slot">${esc(SLOT_LABELS[row.slot_code] || row.slot_code)}</span></td>` +
          `<td><strong>${esc(row.signatory_name)}</strong></td>` +
          `<td class="ref-multiline">${esc(row.signatory_position)}</td>` +
          `<td><span class="ref-badge ${active ? 'ref-badge--active' : 'ref-badge--inactive'}">${active ? 'Active' : 'Inactive'}</span></td>` +
          `<td><div class="ref-actions-cell">
            <button type="button" class="ref-row-btn" data-act="edit">Edit</button>
            <button type="button" class="ref-row-btn" data-act="toggle">${active ? 'Deactivate' : 'Set Active'}</button>
            <button type="button" class="ref-row-btn ref-row-btn--danger" data-act="delete">Delete</button>
          </div></td>`;
      } else if (entity === 'service_credit_types') {
        const usage = Number(row.usage_count || 0);
        const isCore = Boolean(row.is_core);
        tr.innerHTML =
          `<td>#${id}</td>` +
          `<td><strong>${esc(row.credit_type_name)}</strong> ${isCore ? '<span class="ref-badge ref-badge--core">Core</span>' : ''}</td>` +
          `<td>${usage}</td>` +
          `<td><div class="ref-actions-cell">
            <button type="button" class="ref-row-btn" data-act="edit">Edit</button>
            <button type="button" class="ref-row-btn ref-row-btn--danger" data-act="delete" ${(isCore || usage > 0) ? 'disabled title="Core credit type or currently referenced"' : ''}>Delete</button>
          </div></td>`;
      } else if (entity === 'activities') {
        const usage = Number(row.usage_count || 0);
        const active = Number(row.is_active) === 1;
        tr.innerHTML =
          `<td>#${id}</td>` +
          `<td><strong>${esc(row.activity_name)}</strong></td>` +
          `<td>${row.description ? esc(row.description) : '<span style="color:#9ca3af;">—</span>'}</td>` +
          `<td><span class="ref-badge ${active ? 'ref-badge--active' : 'ref-badge--inactive'}">${active ? 'Active' : 'Inactive'}</span></td>` +
          `<td>${usage}</td>` +
          `<td><div class="ref-actions-cell">
            <button type="button" class="ref-row-btn" data-act="edit">Edit</button>
            <button type="button" class="ref-row-btn" data-act="toggle">${active ? 'Deactivate' : 'Activate'}</button>
            <button type="button" class="ref-row-btn ref-row-btn--danger" data-act="delete" ${usage > 0 ? 'disabled title="In use by service credit transactions — deactivate instead"' : ''}>Delete</button>
          </div></td>`;
      }

      tr.querySelectorAll('[data-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.act;
          if (act === 'edit') openModal(entity, 'update', row);
          else if (act === 'toggle') handleToggle(entity, row);
          else if (act === 'delete') handleDelete(entity, row);
        });
      });

      tbodyEl.appendChild(tr);
    });
  }

  /* ── Position Roman Numeral Validation Helper ──────────── */
  function validatePositionNameLive(rawName) {
    const cleaned = String(rawName || '').trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return { state: 'empty', ok: false, message: '' };
    }

    const sorted = [...NUMBERED_POSITION_BASES].sort((a, b) => b.length - a.length);
    for (const base of sorted) {
      const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp('^' + escaped + '(?:\\s+(.*))?$', 'i');
      const match = cleaned.match(re);
      if (match) {
        const suffix = (match[1] || '').trim().toUpperCase();
        if (!VALID_ROMANS.includes(suffix)) {
          return {
            state: 'invalid',
            ok: false,
            message: `✕ ${base} requires a Roman numeral from I to V (e.g. ${base} I to ${base} V).`
          };
        }
        return {
          state: 'valid',
          ok: true,
          normalized: `${base} ${suffix}`,
          message: `✓ Valid position (${base} ${suffix})`
        };
      }
    }

    return {
      state: 'valid',
      ok: true,
      normalized: cleaned,
      message: `✓ Valid position (${cleaned})`
    };
  }

  function openModal(entity, mode, row) {
    modalState = { entity, mode, row: row || null };
    showModalError('');
    const bucket = store[entity] || {};
    const cfg = ENTITY_CONFIG[entity];
    modalTitle.textContent = (mode === 'create' ? 'Add ' : 'Edit ') + cfg.title.replace(/s$/, '');
    modalSaveBtn.textContent = mode === 'create' ? 'Add' : 'Save Changes';

    if (entity === 'positions') {
      modalBody.innerHTML = `
        <div class="ref-field">
          <label for="fPosName">Position Name</label>
          <input type="text" id="fPosName" maxlength="150" required value="${esc(row?.position_name || '')}" placeholder="e.g. Teacher II, Master Teacher I, Principal" />
          <div id="fPosLiveStatus" class="ref-live-status" aria-live="polite" hidden></div>
          <span class="ref-field-hint">
            Any position name is allowed. Only <strong>Teacher, Master Teacher, Administrative Assistant, Administrative Officer, Assistant Principal, Guidance Counselor,</strong> and <strong>Registrar</strong> require Roman numerals <strong>I–V</strong>.
          </span>
        </div>
        ${bucket.has_plantilla_code ? `
        <div class="ref-field">
          <label for="fPlantillaCode">Plantilla Position Code *</label>
          <input type="text" id="fPlantillaCode" maxlength="30" required value="${esc(row?.plantilla_code || '')}" placeholder="e.g. TCH1, MTCHR2, ADAS2, ADOF2, ASP2, GUIDC2, R1" style="text-transform:uppercase;" />
          <span class="ref-field-hint">Required. Used to strictly validate OSEC-DECSB-&lt;CODE&gt;-000000-&lt;YEAR&gt; plantilla numbers.</span>
        </div>` : ''}
      `;

      const posInput = document.getElementById('fPosName');
      const liveStatus = document.getElementById('fPosLiveStatus');
      const updatePosLive = () => {
        const res = validatePositionNameLive(posInput.value);
        posInput.classList.remove('is-field-valid', 'is-field-invalid');
        if (res.state === 'empty') {
          liveStatus.hidden = true;
          liveStatus.className = 'ref-live-status';
          liveStatus.textContent = '';
          return;
        }
        if (res.ok) {
          posInput.classList.add('is-field-valid');
          liveStatus.hidden = true;
          liveStatus.className = 'ref-live-status';
          liveStatus.textContent = '';
        } else {
          posInput.classList.add('is-field-invalid');
          liveStatus.hidden = false;
          liveStatus.className = 'ref-live-status is-invalid';
          liveStatus.textContent = res.message;
        }
      };
      posInput.addEventListener('input', updatePosLive);
      updatePosLive();
    } else if (entity === 'roles') {
      modalBody.innerHTML = `
        <div class="ref-field">
          <label for="fRoleName">Role Name</label>
          <input type="text" id="fRoleName" maxlength="50" required value="${esc(row?.role_name || '')}" placeholder="e.g. Teaching Personnel" />
        </div>
      `;
    } else if (entity === 'leave_types') {
      const checked = row ? Number(row.is_active) === 1 : true;
      modalBody.innerHTML = `
        <div class="ref-field">
          <label for="fLeaveTypeName">Leave Type Name</label>
          <input type="text" id="fLeaveTypeName" maxlength="150" required value="${esc(row?.leave_type_name || '')}" placeholder="e.g. Vacation Leave" />
        </div>
        <div class="ref-field">
          <label for="fLeaveTypeDesc">Description (Optional)</label>
          <textarea id="fLeaveTypeDesc" rows="3" placeholder="Optional details or legal basis">${esc(row?.description || '')}</textarea>
        </div>
        <label class="ref-checkbox-row">
          <input type="checkbox" id="fLeaveTypeActive" ${checked ? 'checked' : ''} />
          Active (available in Leave Application form)
        </label>
      `;
    } else if (entity === 'leave_signatories') {
      const checked = row ? Number(row.is_active) === 1 : true;
      modalBody.innerHTML = `
        <div class="ref-grid-2">
          <div class="ref-field">
            <label for="fSigTemplate">Form 6 Template</label>
            <select id="fSigTemplate">
              <option value="REGULAR" ${(row?.template_type || 'REGULAR') === 'REGULAR' ? 'selected' : ''}>Regular Form 6</option>
              <option value="SCHOOL_HEAD" ${row?.template_type === 'SCHOOL_HEAD' ? 'selected' : ''}>School Head Form 6</option>
            </select>
          </div>
          <div class="ref-field">
            <label for="fSigSlot">Section 7 Slot</label>
            <select id="fSigSlot">
              <option value="7A" ${(row?.slot_code || '7A') === '7A' ? 'selected' : ''}>7.A — Certification of Leave Credits</option>
              <option value="7B" ${row?.slot_code === '7B' ? 'selected' : ''}>7.B — Recommendation (Immediate Supervisor)</option>
              <option value="7C" ${row?.slot_code === '7C' ? 'selected' : ''}>7.C — Approving Officer</option>
            </select>
          </div>
        </div>
        <div class="ref-field">
          <label for="fSigName">Signatory Full Name</label>
          <input type="text" id="fSigName" maxlength="150" required value="${esc(row?.signatory_name || '')}" placeholder="e.g. ARIEL M. CABANTOG" />
        </div>
        <div class="ref-field">
          <label for="fSigPos">Signatory Position / Title</label>
          <textarea id="fSigPos" rows="3" maxlength="255" required placeholder="e.g. Administrative Officer V&#10;(Multiple lines allowed for OIC titles)">${esc(row?.signatory_position || '')}</textarea>
        </div>
        <label class="ref-checkbox-row">
          <input type="checkbox" id="fSigActive" ${checked ? 'checked' : ''} />
          Set as active signatory for this Form 6 slot
        </label>
      `;
    } else if (entity === 'service_credit_types') {
      modalBody.innerHTML = `
        <div class="ref-field">
          <label for="fCreditTypeName">Service Credit Type Name</label>
          <input type="text" id="fCreditTypeName" maxlength="50" required value="${esc(row?.credit_type_name || '')}" placeholder="e.g. Local" />
        </div>
      `;
    } else if (entity === 'activities') {
      const checked = row ? Number(row.is_active) === 1 : true;
      modalBody.innerHTML = `
        <div class="ref-field">
          <label for="fActivityName">Activity Name</label>
          <input type="text" id="fActivityName" maxlength="150" required value="${esc(row?.activity_name || '')}" placeholder="e.g. Astro Camp" />
        </div>
        <div class="ref-field">
          <label for="fActivityDesc">Description (Optional)</label>
          <textarea id="fActivityDesc" rows="3" placeholder="Optional notes about this activity">${esc(row?.description || '')}</textarea>
        </div>
        <label class="ref-checkbox-row">
          <input type="checkbox" id="fActivityActive" ${checked ? 'checked' : ''} />
          Active (selectable when awarding service credits)
        </label>
      `;
    }

    modalOverlay.hidden = false;
  }

  function closeModal() {
    modalOverlay.hidden = true;
    modalState = null;
    showModalError('');
  }

  async function sendMutation(payload) {
    const res = await fetch(API_URL, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || !json.success) {
      throw new Error((json && json.message) || 'Request failed.');
    }
    return json;
  }

  modalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!modalState) return;
    showModalError('');

    const { entity, mode, row } = modalState;
    const payload = { entity, action: mode };
    if (mode === 'update' && row) {
      payload.id = row[ENTITY_CONFIG[entity].idKey];
    }

    if (entity === 'positions') {
      const posInput = document.getElementById('fPosName');
      const check = validatePositionNameLive(posInput ? posInput.value : '');
      if (!check.ok) {
        showModalError(check.message ? check.message.replace(/^✕\s*/, '') : 'Position name is required.');
        if (posInput) posInput.focus();
        return;
      }
      payload.position_name = check.normalized;
      const codeInput = document.getElementById('fPlantillaCode');
      if (codeInput) {
        const codeVal = codeInput.value.trim().toUpperCase();
        if (!codeVal || !/^[A-Z0-9]{1,30}$/.test(codeVal)) {
          showModalError('Plantilla Position Code is required and must contain only uppercase letters and digits (e.g. TCH1, MTCHR2).');
          codeInput.focus();
          return;
        }
        payload.plantilla_code = codeVal;
      }
    } else if (entity === 'roles') {
      payload.role_name = (document.getElementById('fRoleName').value || '').trim();
    } else if (entity === 'leave_types') {
      payload.leave_type_name = (document.getElementById('fLeaveTypeName').value || '').trim();
      payload.description = (document.getElementById('fLeaveTypeDesc').value || '').trim();
      payload.is_active = document.getElementById('fLeaveTypeActive').checked ? 1 : 0;
    } else if (entity === 'leave_signatories') {
      payload.template_type = document.getElementById('fSigTemplate').value;
      payload.slot_code = document.getElementById('fSigSlot').value;
      payload.signatory_name = (document.getElementById('fSigName').value || '').trim();
      payload.signatory_position = (document.getElementById('fSigPos').value || '').trim();
      payload.is_active = document.getElementById('fSigActive').checked ? 1 : 0;
    } else if (entity === 'service_credit_types') {
      payload.credit_type_name = (document.getElementById('fCreditTypeName').value || '').trim();
    } else if (entity === 'activities') {
      payload.activity_name = (document.getElementById('fActivityName').value || '').trim();
      payload.description = (document.getElementById('fActivityDesc').value || '').trim();
      payload.is_active = document.getElementById('fActivityActive').checked ? 1 : 0;
    }

    modalSaveBtn.disabled = true;
    const origText = modalSaveBtn.textContent;
    modalSaveBtn.textContent = 'Saving...';

    try {
      const result = await sendMutation(payload);
      if (result.data) {
        store[entity] = result.data;
        updateTabCounts();
        renderActiveEntity();
      } else {
        await loadAllReferenceData();
      }
      closeModal();
      showBanner(result.message || 'Saved successfully.', 'success');
    } catch (err) {
      showModalError(err.message || 'Unable to save.');
    } finally {
      modalSaveBtn.disabled = false;
      modalSaveBtn.textContent = origText;
    }
  });

  async function handleToggle(entity, row) {
    showBanner('', '');
    const id = row[ENTITY_CONFIG[entity].idKey];
    const nextActive = Number(row.is_active) === 1 ? 0 : 1;
    try {
      const result = await sendMutation({
        entity,
        action: 'toggle',
        id,
        is_active: nextActive
      });
      if (result.data) {
        store[entity] = result.data;
        updateTabCounts();
        renderActiveEntity();
      }
      showBanner(result.message || 'Status updated.', 'success');
    } catch (err) {
      showBanner(err.message || 'Unable to update status.', 'error');
    }
  }

  async function handleDelete(entity, row) {
    showBanner('', '');
    const id = row[ENTITY_CONFIG[entity].idKey];
    const label =
      row.position_name ||
      row.role_name ||
      row.leave_type_name ||
      row.signatory_name ||
      row.credit_type_name ||
      row.activity_name ||
      `#${id}`;

    const confirmed = window.PERSYSDialog?.confirm
      ? await window.PERSYSDialog.confirm(
          `Delete "${label}"? This action cannot be undone.`,
          'Delete Reference Item',
          'Delete',
          'Cancel'
        )
      : window.confirm(`Delete "${label}"? This action cannot be undone.`);

    if (!confirmed) return;

    try {
      const result = await sendMutation({
        entity,
        action: 'delete',
        id
      });
      if (result.data) {
        store[entity] = result.data;
        updateTabCounts();
        renderActiveEntity();
      }
      showBanner(result.message || 'Deleted successfully.', 'success');
    } catch (err) {
      showBanner(err.message || 'Unable to delete item.', 'error');
    }
  }

  // Tab switching
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const ent = tab.dataset.entity;
      if (!ent || !ENTITY_CONFIG[ent]) return;
      activeEntity = ent;
      tabs.forEach((t) => {
        const isAct = t.dataset.entity === ent;
        t.classList.toggle('is-active', isAct);
        t.setAttribute('aria-selected', String(isAct));
      });
      if (searchInput) searchInput.value = '';
      showBanner('', '');
      renderActiveEntity();
    });
  });

  if (searchInput) searchInput.addEventListener('input', renderActiveEntity);
  if (addNewBtn) addNewBtn.addEventListener('click', () => openModal(activeEntity, 'create', null));
  if (refreshBtn) refreshBtn.addEventListener('click', loadAllReferenceData);
  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeModal);
  if (modalCancelBtn) modalCancelBtn.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalOverlay.hidden) closeModal();
  });

  // Bootstrap after adminGuard finishes
  document.addEventListener('DOMContentLoaded', async () => {
    const authorized = await window.PERSYSAdminGuard.ready;
    if (!authorized) return;

    const sess = window.PERSYSAdminGuard.getSession?.();
    if (sess) {
      const uEl = document.getElementById('adminUsername');
      const rEl = document.getElementById('adminRole');
      if (uEl && sess.username) uEl.textContent = sess.username;
      if (rEl && (sess.display_role_name || sess.role_name)) {
        rEl.textContent = sess.display_role_name || sess.role_name;
      }
    }

    await loadAllReferenceData();
  });
})();
