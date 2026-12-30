  (function () {
    'use strict';

    /* -- Element refs ------------------------------------ */
    var toggle   = document.getElementById('employeesToggle');
    var submenu  = document.getElementById('employeesSubmenu');
    var caret    = document.getElementById('employeesCaret');
    var subBtns  = document.querySelectorAll('.submenu-item');
    var panels   = document.querySelectorAll('.emp-panel');

    /* -- 1. EMPLOYEES SUB-MENU TOGGLE -------------------- */
    // Open the sub-menu immediately on page load (Employees is active)
    openSubmenu();

    if (toggle) {
      toggle.addEventListener('click', function () {
        var isOpen = submenu.classList.contains('is-open');
        isOpen ? closeSubmenu() : openSubmenu();
      });
    }

    function openSubmenu() {
      if (!submenu) return;
      submenu.classList.add('is-open');
      if (caret) caret.classList.add('is-open');
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
    }

    function closeSubmenu() {
      if (!submenu) return;
      submenu.classList.remove('is-open');
      if (caret) caret.classList.remove('is-open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }

    /* -- 2. TEACHING / NON-TEACHING PANEL SWAP ----------- */
    subBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var targetPanel = this.dataset.panel;

        // Update sub-button active states
        subBtns.forEach(function (b) {
          b.classList.remove('is-active');
          b.setAttribute('aria-pressed', 'false');
        });
        this.classList.add('is-active');
        this.setAttribute('aria-pressed', 'true');

        // Show matching panel, hide others
        panels.forEach(function (panel) {
          if (panel.id === 'panel-' + targetPanel) {
            panel.classList.add('is-active');
          } else {
            panel.classList.remove('is-active');
          }
        });

        if (typeof window.syncPersonnelFilterToolbarForPanel === 'function') {
          window.syncPersonnelFilterToolbarForPanel(targetPanel);
        }
      });
    });

    /* Search is handled by the pagination system below. */
  

  })();

  const dialog = document.getElementById('myDialog');
const openBtn = document.getElementById('openBtn');
const closeBtn = document.getElementById('closeBtn');

// Open the dialog when trigger is clicked

openBtn.addEventListener('click', function () {

    // Reset the previous upload session.
    resetMasterFileUpload();

    // Open a fresh Master File Upload dialog.
    myDialog.showModal();

});


// Close the dialog when close button is clicked
closeBtn.addEventListener('click', () => {
  dialog.close();
});


//   const createAccountDialog = document.getElementById('createAccountDialog');
// const openCreateAccountBtn = document.getElementById('openCreateAccount');
// const closeCreateAccountBtn = document.getElementById('closeCreateAccount');

// // Open the dialog when trigger is clicked
// openCreateAccountBtn.addEventListener('click', () => {
//   createAccountDialog.showModal(); 
// });

// // Close the dialog when close button is clicked
// closeCreateAccountBtn.addEventListener('click', () => {
//   createAccountDialog.close();
// });

/* =========================================================
   MASTER FILE — RESET UPLOAD FORM
   ========================================================= */

function resetMasterFileUpload() {

    const form = document.getElementById('masterFileForm');
    const preview = document.getElementById('masterFilePreview');
    const status = document.getElementById('masterFileStatus');

    // Clear the previously selected Excel file.
    if (form) {
        form.reset();
    }

    // Remove the previous Excel preview, including
    // validation results and the Save & Import button.
    if (preview) {
        preview.replaceChildren();
    }

    // Remove previous upload status messages.
    if (status) {
        status.textContent = '';
    }
}


    const selectedFile = document.getElementById('masterSelectedFile');
    const uploadButton = document.getElementById('btnUploadMaster');

    if (selectedFile) {
        selectedFile.textContent = 'No file selected';
    }

    if (uploadButton) {
        uploadButton.disabled = true;
    }


const createAccountDialog = document.getElementById('createAccountDialog');
const closeCreateAccountBtn = document.getElementById('closeCreateAccount');

// 1. Listen for clicks on ALL "Create Account" buttons across the table

/* =========================================================
   CREATE ACCOUNT — CREDENTIAL SUGGESTION HELPERS
   ========================================================= */

let currentCreateAccountEmpName = "";

function extractNameTokensForSuggestion(fullName) {
    const raw = String(fullName || "").trim();
    if (!raw) return { first: "user", last: "persys" };

    // Support both "LAST, FIRST MIDDLE" and "FIRST MIDDLE LAST"
    let first = "";
    let last = "";
    if (raw.includes(",")) {
        const parts = raw.split(",");
        last = (parts[0] || "").trim().split(/\s+/)[0] || "";
        first = (parts[1] || "").trim().split(/\s+/)[0] || "";
    } else {
        const words = raw.split(/\s+/).filter(Boolean);
        first = words[0] || "";
        last = words.length > 1 ? words[words.length - 1] : words[0] || "";
    }

    const cleanFirst = first.replace(/[^a-zA-Z]/g, "");
    const cleanLast  = last.replace(/[^a-zA-Z]/g, "");
    return {
        first: cleanFirst || "user",
        last: cleanLast || cleanFirst || "persys"
    };
}

function getExistingAccountUsernamesSet() {
    return new Set(
        (employeeTableState?.accounts?.records || [])
            .map((rec) => String(rec?.username || "").trim().toLowerCase())
            .filter(Boolean)
    );
}

function generateSuggestedUsername(fullName) {
    const { first, last } = extractNameTokensForSuggestion(fullName);
    const baseFirst = first.toLowerCase().slice(0, 12);
    const baseLast  = last.toLowerCase().slice(0, 14);
    const existing  = getExistingAccountUsernamesSet();

    for (let attempt = 0; attempt < 25; attempt++) {
        const randNum = Math.floor(100 + Math.random() * 900); // 3-digit random number (100-999)
        const candidate = `${baseFirst}.${baseLast}${randNum}`;
        if (!existing.has(candidate.toLowerCase())) {
            return candidate;
        }
    }

    const fallbackNum = Math.floor(1000 + Math.random() * 9000);
    return `${baseFirst}.${baseLast}${fallbackNum}`;
}

function generateSuggestedTempPassword(fullName) {
    const { first, last } = extractNameTokensForSuggestion(fullName);
    const rawPrefix = (last.length >= 3 ? last : first).slice(0, 6);
    const capPrefix = rawPrefix.charAt(0).toUpperCase() + rawPrefix.slice(1).toLowerCase();
    const symbols = ["@", "#", "$", "!"];
    const sym = symbols[Math.floor(Math.random() * symbols.length)];
    const digits = String(Math.floor(1000 + Math.random() * 9000)); // 4 random digits
    return `${capPrefix}${sym}${digits}`;
}

function applySuggestedUsername(fullName) {
    const uInput = document.getElementById("username");
    if (!uInput) return;
    uInput.value = generateSuggestedUsername(fullName);
    if (typeof validateCreateAccountUsernameLive === "function") {
        validateCreateAccountUsernameLive();
    }
}

function applySuggestedTempPassword(fullName) {
    const pInput = document.getElementById("password");
    if (!pInput) return;
    pInput.value = generateSuggestedTempPassword(fullName);
    // Dispatch input so password strength meter & live checks update immediately
    pInput.dispatchEvent(new Event("input", { bubbles: true }));
}

document.getElementById("btnSuggestCredentials")?.addEventListener("click", function () {
    const empName = currentCreateAccountEmpName || document.getElementById("employee_name")?.value || "";
    applySuggestedUsername(empName);
    applySuggestedTempPassword(empName);
});

document.getElementById("btnSuggestUsername")?.addEventListener("click", function () {
    const empName = currentCreateAccountEmpName || document.getElementById("employee_name")?.value || "";
    applySuggestedUsername(empName);
});

document.getElementById("btnSuggestPassword")?.addEventListener("click", function () {
    const empName = currentCreateAccountEmpName || document.getElementById("employee_name")?.value || "";
    applySuggestedTempPassword(empName);
});

/* =========================================================
   CREATE ACCOUNT — OPEN MODAL
   ========================================================= */

document.getElementById("accountsTableBody")
    ?.addEventListener("click", function (event) {

        const button = event.target.closest(".openCreateAccountBtn");

        if (!button || button.disabled) {
            return;
        }

        const empId = button.dataset.id;
        const empNumber = button.dataset.number;
        const empName = button.dataset.name;
        const empEmail = button.dataset.email;
        const empType = button.dataset.type;

        currentCreateAccountEmpName = empName || "";

        document.getElementById("modal_employee_id").value = empId;
        document.getElementById("employee_number").value = empNumber;
        document.getElementById("employee_name").value = empName;
        document.getElementById("deped_email").value = empEmail;

        if (typeof resetCreateAccountUsernameValidation === "function") {
            resetCreateAccountUsernameValidation();
        }
        if (createAccountPasswordMeter) createAccountPasswordMeter.reset();

        const roleSelect = document.getElementById("role_id");
        populateRoleSelect(roleSelect, empType);
        if (roleSelect && empType) {
            const defaultRoleVal = empType === "Teaching" ? "2" : (empType === "Non-Teaching" ? "3" : "");
            if (defaultRoleVal && roleSelect.querySelector(`option[value="${defaultRoleVal}"]`)) {
                roleSelect.value = defaultRoleVal;
            }
        }

        // Auto-suggest username & temporary password immediately (admin can edit or regenerate)
        applySuggestedUsername(empName);
        applySuggestedTempPassword(empName);

        createAccountDialog.showModal();
    });


// 6. Close dialog handler
closeCreateAccountBtn.addEventListener('click', () => {
    createAccountDialog.close();
});


//FILE UPLOAD
const masterFileForm = document.getElementById('masterFileForm');
const masterFileStatus = document.getElementById('masterFileStatus');
const masterFilePreview = document.getElementById('masterFilePreview');
const uploadMasterButton = document.getElementById('btnUploadMaster');


const masterFileInput = document.getElementById('fileUpload');
const masterSelectedFile = document.getElementById('masterSelectedFile');

masterFileInput.addEventListener('change', function () {
    const file = this.files?.[0];

    if (!file) {
        masterSelectedFile.textContent = 'No file selected';
        uploadMasterButton.disabled = true;
        return;
    }

    masterSelectedFile.textContent = 'Selected: ' + file.name;

    const validExtension = /\.(xlsx|xls)$/i.test(file.name);

    uploadMasterButton.disabled = !validExtension;

    if (!validExtension) {
        masterSelectedFile.textContent =
            'Unsupported file format. Please select an Excel file.';
    }
});



masterFileForm.addEventListener('submit', function (event) {

    event.preventDefault();

    const formData = new FormData(masterFileForm);

    masterFileStatus.textContent = 'Reading Excel file...';
    masterFilePreview.innerHTML = '';

    uploadMasterButton.disabled = true;


    fetch(`${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/uploadMasterFile.php`, {
        method: 'POST',
        body: formData,
        credentials: 'include'
    })

    .then(function (response) {

        return response.json();

    })

    .then(function (data) {

        if (!data.success) {

            masterFileStatus.textContent =
                data.message || 'The Excel file could not be processed.';

            return;
        }


        masterFileStatus.textContent =
            'Excel file successfully read: ' + data.file_name;


        renderMasterFilePreview(data);

    })

    .catch(function (error) {

        console.error(error);

        masterFileStatus.textContent =
            'An error occurred while processing the Excel file.';

    })

    .finally(function () {

     const hasValidFile = masterFileInput.files.length > 0 &&
        /\.(xlsx|xls)$/i.test(masterFileInput.files[0].name);

    uploadMasterButton.disabled = !hasValidFile;


    });

});

let masterFileExistingNumbers = new Set();
let masterFileExistingEmails = new Set();
let masterFileExistingPlantillas = new Set();

const UPPERCASE_PREVIEW_FIELDS = new Set([
    'last_name',
    'first_name',
    'middle_name',
    'plantilla_item_number'
]);

function normalizePersonnelTypeClient(value) {
    const cleaned = String(value ?? '').trim().toLowerCase();
    if (!cleaned) return '';
    const norm = cleaned.replace(/[\s_-]+/g, '-');
    if (norm === 'teaching') return 'Teaching';
    if (norm === 'non-teaching' || norm === 'nonteaching') return 'Non-Teaching';
    return '';
}

/* =========================================================
   PERSYS — REFERENCE LOOKUPS (Positions & Roles from DB)
   ========================================================= */
const LOOKUPS_API = `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/lookups.php`;
let cachedPositions = [];
let cachedRoles = [];

function getPositionByIdOrName(idOrName) {
    const raw = String(idOrName ?? '').trim();
    if (!raw) return null;
    return (
        cachedPositions.find((p) => String(p.position_id) === raw) ||
        cachedPositions.find((p) => String(p.position_name).toLowerCase() === raw.toLowerCase()) ||
        null
    );
}

function populatePositionSelect(selectEl, selectedVal) {
    if (!selectEl) return;
    const prev = selectedVal !== undefined ? String(selectedVal ?? '') : selectEl.value;
    selectEl.innerHTML = '<option value="">-- Select Position --</option>';
    cachedPositions.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = String(p.position_id);
        opt.textContent = p.plantilla_code
            ? `${p.position_name} (${p.plantilla_code})`
            : p.position_name;
        opt.dataset.code = String(p.plantilla_code || '').toUpperCase();
        selectEl.appendChild(opt);
    });
    if (prev) {
        const match = getPositionByIdOrName(prev);
        selectEl.value = match ? String(match.position_id) : '';
    }
}

function populateRoleSelect(selectEl, empType) {
    if (!selectEl) return;
    selectEl.innerHTML = '<option value="">-- Select a Role --</option>';
    const list = cachedRoles.length
        ? cachedRoles
        : [
            { role_id: 1, role_name: 'Admin' },
            { role_id: 2, role_name: 'Teaching Personnel' },
            { role_id: 3, role_name: 'Non-Teaching Personnel' }
          ];
    list.forEach((r) => {
        const rid = Number(r.role_id);
        if (rid === 2 && empType && empType !== 'Teaching') return;
        if (rid === 3 && empType && empType !== 'Non-Teaching') return;
        const opt = document.createElement('option');
        opt.value = String(rid);
        opt.textContent = r.role_name;
        selectEl.appendChild(opt);
    });
    selectEl.value = '';
}

async function loadEmployeeLookups() {
    try {
        const res = await fetch(LOOKUPS_API, {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: { Accept: 'application/json' }
        });
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        if (!json?.success || !json.data) return;

        cachedPositions = Array.isArray(json.data.positions) ? json.data.positions : [];
        cachedRoles = Array.isArray(json.data.roles) ? json.data.roles : [];

        populatePositionSelect(document.getElementById('ae_position_id'));
        populatePositionSelect(document.getElementById('ee_position_id'));
        populateRoleSelect(document.getElementById('role_id'), '');
    } catch (err) {
        console.error('Failed to load employee lookups:', err);
    }
}

function isValidIsoDateString(val) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
    const [y, m, d] = val.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
        dt.getUTCFullYear() === y &&
        dt.getUTCMonth() === m - 1 &&
        dt.getUTCDate() === d
    );
}

/**
 * Shared live field validator for Master File Preview, Add Employee, and Edit Employee.
 * Returns { state: 'valid' | 'invalid' | 'neutral', message: string }.
 */
function validateEmployeeFieldValue(field, rawValue, ctx = {}) {
    const val = String(rawValue ?? '').trim();

    switch (field) {
        case 'employee_number': {
            if (!val) return { state: 'invalid', message: 'Employee number is required.' };
            if (!/^\d{7}$/.test(val)) {
                return { state: 'invalid', message: 'Must be exactly 7 digits (0000000 format).' };
            }
            const key = val.toLowerCase();
            if (ctx.existingNumbers && ctx.existingNumbers.has(key)) {
                return { state: 'invalid', message: 'Employee number already exists in the database.' };
            }
            if (ctx.duplicateInFileNumbers && ctx.duplicateInFileNumbers.has(key)) {
                return { state: 'invalid', message: 'Duplicate employee number in this Excel file.' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        case 'sex': {
            const norm = val.toLowerCase();
            if (norm !== 'male' && norm !== 'female') {
                return { state: 'invalid', message: 'Sex is required (Male or Female).' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        case 'last_name': {
            if (!val) return { state: 'invalid', message: 'Last name is required.' };
            if (/\d/.test(val)) return { state: 'invalid', message: 'Letters only — numbers are not allowed.' };
            return { state: 'valid', message: 'Looks good' };
        }

        case 'first_name': {
            if (!val) return { state: 'invalid', message: 'First name is required.' };
            if (/\d/.test(val)) return { state: 'invalid', message: 'Letters only — numbers are not allowed.' };
            return { state: 'valid', message: 'Looks good' };
        }

        case 'middle_name': {
            if (!val) return { state: 'neutral', message: '' };
            if (/\d/.test(val)) return { state: 'invalid', message: 'Letters only — numbers are not allowed.' };
            return { state: 'valid', message: 'Looks good' };
        }

        case 'plantilla_item_number': {
            if (!val) return { state: 'invalid', message: 'Plantilla item number is required.' };
            const norm = val.toUpperCase();
            const expectedCode = String(ctx.expectedPlantillaCode || '').trim().toUpperCase();
            if (!expectedCode) {
                if (!/^OSEC-DECSB-[A-Z0-9]+-\d{6}-(19|20)\d{2}$/.test(norm)) {
                    return { state: 'invalid', message: 'Select a Position first. Format: OSEC-DECSB-CODE-000000-YYYY.' };
                }
                return { state: 'invalid', message: 'Select a Position with a configured Plantilla Code.' };
            }
            const escapedCode = expectedCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp(`^OSEC-DECSB-${escapedCode}-\\d{6}-(19|20)\\d{2}$`);
            if (!re.test(norm)) {
                return {
                    state: 'invalid',
                    message: `Must match OSEC-DECSB-${expectedCode}-000000-YYYY format.`
                };
            }
            if (ctx.existingPlantillas && ctx.existingPlantillas.has(norm)) {
                return { state: 'invalid', message: 'Plantilla item number already exists in the database.' };
            }
            if (ctx.duplicateInFilePlantillas && ctx.duplicateInFilePlantillas.has(norm)) {
                return { state: 'invalid', message: 'Duplicate plantilla item number in this Excel file.' };
            }
            return { state: 'valid', message: '' };
        }

        case 'position_id':
        case 'position': {
            if (!val) return { state: 'invalid', message: 'Position is required.' };
            const pos = getPositionByIdOrName(val);
            if (!pos) {
                return { state: 'invalid', message: 'Select a valid position from the Positions table.' };
            }
            if (!pos.plantilla_code) {
                return { state: 'invalid', message: 'This position is missing a Plantilla Code in Reference Data.' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        case 'salary_grade': {
            if (!val) return { state: 'invalid', message: 'Salary grade is required.' };
            if (/^-/.test(val)) {
                return { state: 'invalid', message: 'Negative numbers are not allowed.' };
            }
            if (!/^\d+$/.test(val)) {
                return { state: 'invalid', message: 'Whole numbers only (1 to 20).' };
            }
            const sgNum = Number(val);
            if (sgNum < 1 || sgNum > 20) {
                return { state: 'invalid', message: 'Salary grade must be between 1 and 20.' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        case 'step_increment': {
            if (!val) return { state: 'invalid', message: 'Step increment is required.' };
            if (/^-/.test(val)) {
                return { state: 'invalid', message: 'Negative numbers are not allowed.' };
            }
            if (!/^\d+$/.test(val)) {
                return { state: 'invalid', message: 'Whole numbers only (1 to 5).' };
            }
            const stepNum = Number(val);
            if (stepNum < 1 || stepNum > 5) {
                return { state: 'invalid', message: 'Step increment must be between 1 and 5.' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        case 'date_original_appointment': {
            const rule = ctx.dateRule || 'appointment';
            if (window.PERSYSDateValidator) {
                const dv = window.PERSYSDateValidator.validateValue(val, rule, {
                    required: true,
                    label: 'Original appointment date',
                    badInput: Boolean(ctx.badInput)
                });
                return dv.valid
                    ? { state: 'valid', message: 'Looks good' }
                    : { state: 'invalid', message: dv.message };
            }
            if (!val) return { state: 'invalid', message: 'Original appointment date is required.' };
            if (!isValidIsoDateString(val)) {
                return { state: 'invalid', message: 'Enter a valid date.' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        case 'date_last_promotion': {
            const rule = ctx.dateRule || 'appointment';
            if (window.PERSYSDateValidator) {
                const dv = window.PERSYSDateValidator.validateValue(val, rule, {
                    required: false,
                    label: 'Last promotion date',
                    badInput: Boolean(ctx.badInput),
                    afterDate: ctx.dateOriginal || '',
                    afterLabel: 'original appointment date'
                });
                if (!dv.valid) return { state: 'invalid', message: dv.message };
                return dv.state === 'valid'
                    ? { state: 'valid', message: 'Looks good' }
                    : { state: 'neutral', message: '' };
            }
            if (!val) return { state: 'neutral', message: '' };
            if (!isValidIsoDateString(val)) {
                return { state: 'invalid', message: 'Enter a valid date.' };
            }
            if (ctx.dateOriginal && isValidIsoDateString(ctx.dateOriginal) && val < ctx.dateOriginal) {
                return { state: 'invalid', message: 'Last promotion cannot be earlier than original appointment.' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        case 'deped_email': {
            if (!val) return { state: 'invalid', message: 'DepEd email is required.' };
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
                return { state: 'invalid', message: 'Enter a valid email address (e.g., name@deped.gov.ph).' };
            }
            const key = val.toLowerCase();
            if (ctx.existingEmails && ctx.existingEmails.has(key)) {
                return { state: 'invalid', message: 'DepEd email already exists in the database.' };
            }
            if (ctx.duplicateInFileEmails && ctx.duplicateInFileEmails.has(key)) {
                return { state: 'invalid', message: 'Duplicate DepEd email in this Excel file.' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        case 'personnel_type': {
            if (!normalizePersonnelTypeClient(val)) {
                return { state: 'invalid', message: 'Personnel type must be Teaching or Non-Teaching.' };
            }
            return { state: 'valid', message: 'Looks good' };
        }

        default:
            return { state: 'neutral', message: '' };
    }
}

function validateMasterFilePreviewTable() {
    const tableRows = Array.from(masterFilePreview.querySelectorAll('tbody tr[data-excel-row]'));
    if (tableRows.length === 0) return;

    // Count occurrences of employee numbers, emails & plantilla numbers within the uploaded table
    const numCounts = new Map();
    const emailCounts = new Map();
    const plantillaCounts = new Map();
    tableRows.forEach(function (tr) {
        const empInput = tr.querySelector('[data-field="employee_number"]');
        const emailInput = tr.querySelector('[data-field="deped_email"]');
        const plantillaInput = tr.querySelector('[data-field="plantilla_item_number"]');
        const numKey = (empInput ? empInput.value.trim().toLowerCase() : '');
        const emailKey = (emailInput ? emailInput.value.trim().toLowerCase() : '');
        const plantillaKey = (plantillaInput ? plantillaInput.value.trim().toUpperCase() : '');
        if (numKey) numCounts.set(numKey, (numCounts.get(numKey) || 0) + 1);
        if (emailKey) emailCounts.set(emailKey, (emailCounts.get(emailKey) || 0) + 1);
        if (plantillaKey) plantillaCounts.set(plantillaKey, (plantillaCounts.get(plantillaKey) || 0) + 1);
    });

    const dupNumbers = new Set();
    numCounts.forEach((count, key) => { if (count > 1) dupNumbers.add(key); });
    const dupEmails = new Set();
    emailCounts.forEach((count, key) => { if (count > 1) dupEmails.add(key); });
    const dupPlantillas = new Set();
    plantillaCounts.forEach((count, key) => { if (count > 1) dupPlantillas.add(key); });

    let validCount = 0;
    let invalidCount = 0;

    tableRows.forEach(function (tr) {
        const origInput = tr.querySelector('[data-field="date_original_appointment"]');
        const origDateVal = origInput ? origInput.value.trim() : '';
        const posEl = tr.querySelector('[data-field="position_id"], [data-field="position"]');
        const matchedPos = posEl ? getPositionByIdOrName(posEl.value) : null;
        const expectedPlantillaCode = matchedPos ? String(matchedPos.plantilla_code || '') : '';
        const rowErrors = [];

        const inputs = tr.querySelectorAll('[data-field]');
        inputs.forEach(function (input) {
            const field = input.dataset.field;
            const res = validateEmployeeFieldValue(field, input.value, {
                existingNumbers: masterFileExistingNumbers,
                existingEmails: masterFileExistingEmails,
                existingPlantillas: masterFileExistingPlantillas,
                duplicateInFileNumbers: dupNumbers,
                duplicateInFileEmails: dupEmails,
                duplicateInFilePlantillas: dupPlantillas,
                dateOriginal: origDateVal,
                dateRule: input.dataset.dateRule || 'appointment',
                badInput: Boolean(input.validity && input.validity.badInput),
                expectedPlantillaCode: expectedPlantillaCode
            });

            input.classList.remove('is-field-valid', 'is-field-invalid');
            let hintEl = input.parentElement ? input.parentElement.querySelector('.import-cell-hint') : null;

            if (res.state === 'invalid') {
                input.classList.add('is-field-invalid');
                rowErrors.push(res.message);
                if (!hintEl && input.parentElement) {
                    hintEl = document.createElement('span');
                    hintEl.className = 'import-cell-hint';
                    input.parentElement.appendChild(hintEl);
                }
                if (hintEl) hintEl.textContent = res.message;
            } else {
                if (res.state === 'valid') {
                    input.classList.add('is-field-valid');
                }
                if (hintEl) hintEl.remove();
            }
        });

        const isRowValid = rowErrors.length === 0;
        if (isRowValid) validCount++;
        else invalidCount++;

        tr.classList.toggle('import-valid', isRowValid);
        tr.classList.toggle('import-invalid', !isRowValid);

        const statusEl = tr.querySelector('.import-status');
        if (statusEl) {
            statusEl.textContent = isRowValid ? '✓ Valid' : '✗ Invalid';
            statusEl.classList.toggle('is-valid', isRowValid);
            statusEl.classList.toggle('is-invalid', !isRowValid);
        }

        const statusCell = statusEl ? statusEl.parentElement : null;
        if (statusCell) {
            let errBox = statusCell.querySelector('.import-errors');
            if (rowErrors.length > 0) {
                if (!errBox) {
                    errBox = document.createElement('div');
                    errBox.className = 'import-errors';
                    statusCell.appendChild(errBox);
                }
                errBox.innerHTML = rowErrors.map(escapeHtml).join('<br>');
            } else if (errBox) {
                errBox.remove();
            }
        }
    });

    const totalEl = masterFilePreview.querySelector('#importSummaryTotal');
    const validEl = masterFilePreview.querySelector('#importSummaryValid');
    const invalidEl = masterFilePreview.querySelector('#importSummaryInvalid');
    if (totalEl) totalEl.textContent = String(tableRows.length);
    if (validEl) validEl.textContent = String(validCount);
    if (invalidEl) invalidEl.textContent = String(invalidCount);
}

function renderMasterFilePreview(data) {

    if (!data.rows || data.rows.length === 0) {

        masterFilePreview.innerHTML = `
            <p style="text-align:center;">
                No employee records were found in the Excel file.
            </p>
        `;

        return;
    }

    masterFileExistingNumbers = new Set(
        Array.isArray(data.existing_employee_numbers)
            ? data.existing_employee_numbers.map((v) => String(v).trim().toLowerCase())
            : []
    );
    masterFileExistingEmails = new Set(
        Array.isArray(data.existing_emails)
            ? data.existing_emails.map((v) => String(v).trim().toLowerCase())
            : []
    );
    masterFileExistingPlantillas = new Set(
        Array.isArray(data.existing_plantillas)
            ? data.existing_plantillas.map((v) => String(v).trim().toUpperCase())
            : []
    );

    let html = `

        <div class="import-summary">

            <strong id="importSummaryTotal">${data.total_records}</strong>
            records found

            &nbsp; | &nbsp;

            <strong id="importSummaryValid" class="import-summary-valid">${data.valid_count}</strong>
            valid

            &nbsp; | &nbsp;

            <strong id="importSummaryInvalid" class="import-summary-invalid">${data.invalid_count}</strong>
            invalid

        </div>


        <div class="import-table-wrap">

            <table class="emp-table import-preview-table">

                <thead>

                    <tr>
                        <th>#</th>
                        <th>Employee Number</th>
                        <th>Personnel Type</th>
                        <th>Last Name</th>
                        <th>First Name</th>
                        <th>Middle Name</th>
                        <th>Sex</th>
                        <th>Plantilla Number</th>
                        <th>Position</th>
                        <th>Salary Grade</th>
                        <th>Step Increment</th>
                        <th>Date of Original Appointment</th>
                        <th>Date of Last Promotion</th>
                        <th>DepEd Email</th>
                        <th>Status</th>
                    </tr>

                </thead>

                <tbody>
    `;


    data.rows.forEach(function (row, index) {

        const isValid = row.status === 'valid';

        const statusText = isValid
            ? '✓ Valid'
            : '✗ Invalid';


        const errorText = row.errors && row.errors.length
            ? row.errors.map(escapeHtml).join('<br>')
            : '';

        const upperLastName   = String(row.last_name || '').trim().toUpperCase();
        const upperFirstName  = String(row.first_name || '').trim().toUpperCase();
        const upperMiddleName = String(row.middle_name || '').trim().toUpperCase();
        const upperPlantilla  = String(row.plantilla_item_number || '').trim().toUpperCase();

        html += `

            <tr
                class="${isValid ? 'import-valid' : 'import-invalid'}"
                data-excel-row="${row.excel_row}"
            >

                <td>
                    ${index + 1}
                </td>


                <!-- Employee Number -->
                <td>
                    <input
                        type="text"
                        class="import-input"
                        data-field="employee_number"
                        value="${escapeHtml(row.employee_number)}"
                    >
                </td>


                <!-- Personnel Type -->
                <td>

                    <select
                        class="import-input"
                        data-field="personnel_type"
                    >
                        <option
                            value=""
                            ${normalizePersonnelTypeClient(row.personnel_type) === '' ? 'selected' : ''}
                        >
                            -- Select --
                        </option>

                        <option
                            value="Teaching"
                            ${normalizePersonnelTypeClient(row.personnel_type) === 'Teaching' ? 'selected' : ''}
                        >
                            Teaching
                        </option>

                        <option
                            value="Non-Teaching"
                            ${normalizePersonnelTypeClient(row.personnel_type) === 'Non-Teaching' ? 'selected' : ''}
                        >
                            Non-Teaching
                        </option>

                    </select>

                </td>


                <!-- Last Name (Always UPPERCASE) -->
                <td>
                    <input
                        type="text"
                        class="import-input"
                        data-field="last_name"
                        style="text-transform:uppercase;"
                        value="${escapeHtml(upperLastName)}"
                    >
                </td>


                <!-- First Name (Always UPPERCASE) -->
                <td>
                    <input
                        type="text"
                        class="import-input"
                        data-field="first_name"
                        style="text-transform:uppercase;"
                        value="${escapeHtml(upperFirstName)}"
                    >
                </td>


                <!-- Middle Name (Always UPPERCASE) -->
                <td>
                    <input
                        type="text"
                        class="import-input"
                        data-field="middle_name"
                        style="text-transform:uppercase;"
                        value="${escapeHtml(upperMiddleName)}"
                    >
                </td>


                <!-- Sex -->
                <td>
                    <select class="import-input" data-field="sex">
                        <option value="" ${!row.sex ? 'selected' : ''}>-- Select --</option>
                        <option value="Male" ${String(row.sex || '').toLowerCase() === 'male' ? 'selected' : ''}>Male</option>
                        <option value="Female" ${String(row.sex || '').toLowerCase() === 'female' ? 'selected' : ''}>Female</option>
                    </select>
                </td>


                <!-- Plantilla Number (Always UPPERCASE) -->
                <td>
                    <input
                        type="text"
                        class="import-input"
                        data-field="plantilla_item_number"
                        style="text-transform:uppercase;"
                        value="${escapeHtml(upperPlantilla)}"
                    >
                </td>


                <!-- Position -->
                <td>
                    <select class="import-input" data-field="position_id">
                        <option value="">-- Select Position --</option>
                        ${cachedPositions.map(function (p) {
                            const matched = (row.position_id && String(p.position_id) === String(row.position_id)) ||
                                (!row.position_id && row.position && String(p.position_name).toLowerCase() === String(row.position).toLowerCase());
                            const label = p.plantilla_code ? `${p.position_name} (${p.plantilla_code})` : p.position_name;
                            return `<option value="${p.position_id}" ${matched ? 'selected' : ''}>${escapeHtml(label)}</option>`;
                        }).join('')}
                    </select>
                </td>


                <!-- Salary Grade -->
                <td>
                    <input
                        type="text"
                        inputmode="numeric"
                        class="import-input"
                        data-field="salary_grade"
                        value="${escapeHtml(row.salary_grade)}"
                    >
                </td>


                <!-- Step Increment -->
                <td>
                    <input
                        type="text"
                        inputmode="numeric"
                        class="import-input"
                        data-field="step_increment"
                        value="${escapeHtml(row.step_increment)}"
                    >
                </td>


                <!-- Date of Original Appointment -->
                <td>
                    <input
                        type="date"
                        class="import-input"
                        data-field="date_original_appointment"
                        data-date-rule="appointment"
                        data-date-managed="custom"
                        value="${escapeHtml(row.date_original_appointment || '')}"
                    >
                </td>


                <!-- Date of Last Promotion -->
                <td>
                    <input
                        type="date"
                        class="import-input"
                        data-field="date_last_promotion"
                        data-date-rule="appointment"
                        data-date-managed="custom"
                        value="${escapeHtml(row.date_last_promotion || '')}"
                    >
                </td>


                <!-- DepEd Email -->
                <td>
                    <input
                        type="email"
                        class="import-input"
                        data-field="deped_email"
                        value="${escapeHtml(row.deped_email)}"
                    >
                </td>


                <!-- Status -->
                <td>

                    <strong class="import-status ${isValid ? 'is-valid' : 'is-invalid'}">
                        ${statusText}
                    </strong>

                    ${
                        errorText
                            ? `<div class="import-errors">${errorText}</div>`
                            : ''
                    }

                </td>

            </tr>
        `;
    });


    html += `

                </tbody>

            </table>

        </div>


        <div style="
            display:flex;
            justify-content:flex-end;
            margin-top:16px;
            gap:10px;
        ">

            <button
                type="button"
                class="btn-filter"
                id="btnSaveMasterFile"
            >
                Save & Import
            </button>

        </div>
    `;


    masterFilePreview.innerHTML = html;
    validateMasterFilePreviewTable();
}

// Live validation + automatic UPPERCASE enforcement as admin edits any field in Master File Preview
if (masterFilePreview) {
    masterFilePreview.addEventListener('input', function (event) {
        const el = event.target;
        if (el && el.matches('[data-field]')) {
            if (UPPERCASE_PREVIEW_FIELDS.has(el.dataset.field) && el.value !== el.value.toUpperCase()) {
                const start = el.selectionStart;
                const end = el.selectionEnd;
                el.value = el.value.toUpperCase();
                if (typeof start === 'number' && typeof end === 'number') {
                    try { el.setSelectionRange(start, end); } catch (_) {}
                }
            }
            validateMasterFilePreviewTable();
        }
    });
    masterFilePreview.addEventListener('change', function (event) {
        const el = event.target;
        if (el && el.matches('[data-field]')) {
            if (UPPERCASE_PREVIEW_FIELDS.has(el.dataset.field)) {
                el.value = el.value.toUpperCase();
            }
            validateMasterFilePreviewTable();
        }
    });
    masterFilePreview.addEventListener('blur', function (event) {
        const el = event.target;
        if (el && el.matches('[data-field]')) {
            validateMasterFilePreviewTable();
        }
    }, true);
}

function collectMasterFileData() {

    const rows = [];

    const tableRows = masterFilePreview.querySelectorAll(
        'tbody tr[data-excel-row]'
    );


    tableRows.forEach(function (tableRow) {

        const row = {
            excel_row: tableRow.dataset.excelRow
        };


        const inputs = tableRow.querySelectorAll(
            '[data-field]'
        );


        inputs.forEach(function (input) {

            const field = input.dataset.field;
            let val = input.value.trim();
            if (UPPERCASE_PREVIEW_FIELDS.has(field)) {
                val = val.toUpperCase();
            }
            row[field] = val;

        });


        rows.push(row);

    });


    return rows;
}


/* =========================================================
   MASTER FILE — NOTIFICATION HANDLER
   ========================================================= */

function showMasterFileNotification(type, title, message) {

    const dialog = document.getElementById(
        'masterFileNotificationDialog'
    );

    const icon = document.getElementById(
        'masterFileNotificationIcon'
    );

    const titleElement = document.getElementById(
        'masterFileNotificationTitle'
    );

    const messageElement = document.getElementById(
        'masterFileNotificationMessage'
    );

    if (!dialog) {
        console.error('Master File notification dialog not found.');
        return;
    }

    const isError = type === 'error';

    dialog.classList.toggle('is-error', isError);

    //check icon or x icon
    
    const iconColor = isError ? "#D06079" : "#22A55A";

    const symbol = isError
        ? `
            <line class="persys-result-line"
                  x1="34.4" y1="37.9"
                  x2="95.8" y2="92.3" />

            <line class="persys-result-line"
                  x1="95.8" y1="38"
                  x2="34.4" y2="92.2" />
          `
        : `
            <polyline class="persys-result-check"
                      points="100.2,40.2 51.5,88.8 29.8,67.5" />
          `;

    icon.innerHTML = `
        <svg class="persys-result-svg"
             viewBox="0 0 130.2 130.2"
             xmlns="http://www.w3.org/2000/svg"
             aria-hidden="true">

            <circle class="persys-result-circle"
                    cx="65.1"
                    cy="65.1"
                    r="62.1" />

            ${symbol}

        </svg>
    `;

    icon.style.setProperty("--result-color", iconColor);

    titleElement.textContent = title;
    messageElement.textContent = message;

    if (!dialog.open) {
        dialog.showModal();
    }
}

document.getElementById('closeMasterFileNotification')
    ?.addEventListener('click', function () {

        document.getElementById(
            'masterFileNotificationDialog'
        ).close();

    });



/* =========================================================
   MASTER FILE — SAVE & IMPORT
   ========================================================= */

masterFilePreview.addEventListener('click', async function (event) {

    const saveButton = event.target.closest('#btnSaveMasterFile');

    if (!saveButton || saveButton.disabled) {
        return;
    }

    const editedRows = collectMasterFileData();

    if (!editedRows.length) {
        showMasterFileNotification(
            'error',
            'No Records Found',
            'There are no employee records to import.'
        );
        return;
    }

    saveButton.disabled = true;
    saveButton.textContent = 'Importing...';

    try {

        const response = await fetch(
            `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/saveMasterFile.php`,
            {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    rows: editedRows
                })
            }
        );

        // Preserve existing session/error handling.
        const checkedResponse =
            await window.PERSYSApiErrors.handleResponse(response);

        if (!checkedResponse) {
            return;
        }

        const data = await checkedResponse.json();

        if (!response.ok || !data.success) {

            let message = data.message ||
                'The employee records could not be imported.';

            if (Array.isArray(data.invalid_rows) &&
                data.invalid_rows.length > 0) {

                const details = data.invalid_rows
                    .slice(0, 5)
                    .map(function (row) {

                        const errors = Array.isArray(row.errors)
                            ? row.errors.join(', ')
                            : 'Invalid employee record.';

                        return 'Row ' + row.row + ': ' + errors;
                    })
                    .join('\n');

                message += '\n\n' + details;

                if (data.invalid_rows.length > 5) {
                    message += '\nAdditional invalid rows were found.';
                }
            }

            showMasterFileNotification(
                'error',
                'Import Failed',
                message
            );

            return;
        }

        // Correct field: inserted_count, not received_count.
        const insertedCount = Number(data.inserted_count);

        showMasterFileNotification(
            'success',
            'Import Successful',
            `${insertedCount} employee record(s) have been successfully imported into PERSYS.`
        );

        // Prevent the same batch from being submitted twice.
        saveButton.remove();

        // Refresh employee records without refreshing the page.
        await loadEmployeeRecords();
        window.PERSYSLiveSync?.notifyChange(["employees", "profile"]);

    } catch (error) {

        console.error('Master File Import Error:', error);

        if (window.PERSYSApiErrors?.handleNetworkError &&
            error instanceof TypeError) {

            window.PERSYSApiErrors.handleNetworkError(error);

        } else {

            showMasterFileNotification(
                'error',
                'Import Error',
                'An unexpected error occurred while importing employee records.'
            );
        }

    } finally {

        if (saveButton.isConnected) {
            saveButton.disabled = false;
            saveButton.textContent = 'Save & Import';
        }

    }

});



function escapeHtml(value) {

    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/* ── ADD EMPLOYEE MODAL ──────────────────────────────────────────────── */
var addEmpDialog   = document.getElementById('addEmployeeDialog');
var openAddEmpBtn  = document.querySelector('.btn-add-employee');
var closeAddEmpBtn = document.getElementById('closeAddEmployee');

// Note: openAddEmpBtn matches the first .btn-add-employee (the toolbar "+ Add Employee" button).
// The "Master File Upload" button uses id="openBtn" and is wired separately above.
if (openAddEmpBtn && addEmpDialog) {
    openAddEmpBtn.addEventListener('click', function() {
        const form = document.getElementById('addEmployeeForm');
        if (form) {
            form.reset();
            clearEmployeeFormValidation(form);
        }
        addEmpDialog.showModal();
    });
}
if (closeAddEmpBtn) {
    closeAddEmpBtn.addEventListener('click', function() {
        addEmpDialog.close();
    });
}

/* ── SUCCESS DIALOG CLOSE ────────────────────────────────────────────── */
var closeSuccessBtn = document.getElementById('closeSuccessDialog');
if (closeSuccessBtn) {
    closeSuccessBtn.addEventListener('click', function() {
        document.getElementById('successAddDialog').close();
        var url = new URL(window.location.href);
        url.searchParams.delete('added');
        window.history.replaceState({}, '', url.toString());
    });
}

//

/* =========================================================
   PERSYS — EMPLOYEE RECORDS API
   ========================================================= */

const EMPLOYEES_API =
  `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/employees.php`;

document.addEventListener("DOMContentLoaded", async () => {
  const authorized = await window.PERSYSAdminGuard.ready;

  if (!authorized) {
    return;
  }

  loadAdminSidebar();
  loadEmployeeLookups();
  loadEmployeeRecords();

  // Real-time live sync for Teaching, Non-Teaching & Accounts tables (skips while editing a dialog)
  window.PERSYSLiveSync?.subscribe(["employees", "profile"], async () => {
    const openDialog = document.querySelector("dialog[open]");
    if (openDialog) return;
    await loadEmployeeRecords();
    window.PERSYSLiveSync.flashElement(".records-card");
  });
});

async function loadEmployeeRecords() {
  try {
    let response;

    try {
      response = await fetch(EMPLOYEES_API, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          Accept: "application/json"
        }
      });
    } catch (error) {
      window.PERSYSApiErrors.handleNetworkError(error);
      return;
    }

    const checkedResponse =
      await window.PERSYSApiErrors.handleResponse(response);

    if (!checkedResponse) {
      return;
    }

    const result = await checkedResponse.json();

    if (!result.success) {
      throw new Error(result.message || "Unable to load employees.");
    }

    const data = result.data;

    const combinedEmployees = [
      ...(Array.isArray(data.teaching) ? data.teaching : []),
      ...(Array.isArray(data.non_teaching) ? data.non_teaching : [])
    ];

    renderPersonnelTable(
      combinedEmployees,
      "employeesTableBody",
      "No employee records found."
    );

    renderAccountsTable(data.accounts);

  } catch (error) {
    console.error("Employee records error:", error);

    showTableMessage("employeesTableBody", 14, "Unable to load records.");
    showTableMessage("accountsTableBody", 6, "Unable to load records.");
  }
}


/* =========================================================
   EMPLOYEE MANAGEMENT — PAGINATION AND SEARCH
   ========================================================= */

const employeeTableState = {
    employees: {
        records: [],
        page: 1,
        perPage: 5,
        tbodyId: "employeesTableBody",
        paginationId: "employeesPagination",
        emptyMessage: "No employee records found.",
        sortField: null,
        sortDir: null,
        filterPersonnelType: "all"
    },
    accounts: {
        records: [],
        page: 1,
        perPage: 5,
        tbodyId: "accountsTableBody",
        paginationId: "accountsPagination",
        emptyMessage: "No account records found.",
        sortField: null,
        sortDir: null,
        filterPersonnelType: "all",
        filterAccountStatus: "all"
    }
};

let activeEmployeePanelKey = "employees";

// Sortable column definitions per sub-tab
const PERSONNEL_SORT_COLUMNS = [
    { field: "employee_number",           label: "Employee Number",              kind: "text" },
    { field: "personnel_type",            label: "Personnel Type",               kind: "text" },
    { field: "last_name",                 label: "Last Name",                    kind: "text" },
    { field: "sex",                       label: "Sex",                          kind: "text" },
    { field: "plantilla_item_number",     label: "Plantilla Number",             kind: "text" },
    { field: "position",                  label: "Position",                     kind: "text" },
    { field: "salary_grade",              label: "Salary Grade",                 kind: "number" },
    { field: "step_increment",            label: "Step Increment",               kind: "number" },
    { field: "date_original_appointment", label: "Date of Original Appointment", kind: "date" },
    { field: "date_last_promotion",       label: "Date of Last Promotion",       kind: "date" }
];

// Accounts sort dropdown includes: Employee Number and Full Name (excludes DepEd Email)
const ACCOUNTS_SORT_COLUMNS = [
    { field: "employee_number", label: "Employee Number", kind: "text" },
    { field: "full_name",       label: "Full Name",       kind: "text" }
];

function getActiveSortColumns() {
    return activeEmployeePanelKey === "accounts"
        ? ACCOUNTS_SORT_COLUMNS
        : PERSONNEL_SORT_COLUMNS;
}

function getAccountStatusLabel(employee) {
    if (employee.account_id === null || employee.account_id === undefined) {
        return "No Account";
    }
    return Number(employee.is_active) === 1 ? "Active" : "Inactive";
}

function renderSortDropdownMenu() {
    const panelEl = document.getElementById("empSortDropdownPanel");
    const btnTextEl = document.getElementById("btnFilterText");
    if (!panelEl) return;

    const state = employeeTableState[activeEmployeePanelKey];
    const columns = getActiveSortColumns();

    panelEl.replaceChildren();

    const header = document.createElement("div");
    header.className = "emp-dropdown-header";
    header.textContent = "Sort By Column";
    panelEl.appendChild(header);

    const hint = document.createElement("div");
    hint.className = "emp-dropdown-hint";
    hint.textContent = "1st click: Asc (▲) • 2nd: Desc (▼) • 3rd: Reset";
    panelEl.appendChild(hint);

    columns.forEach(function (col) {
        const isSelected = state.sortField === col.field && state.sortDir !== null;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "emp-sort-item" + (isSelected ? " is-active" : "");
        btn.setAttribute("role", "menuitem");

        const nameSpan = document.createElement("span");
        nameSpan.textContent = col.label;
        btn.appendChild(nameSpan);

        if (isSelected) {
            const badge = document.createElement("span");
            badge.className = "emp-sort-dir-badge";
            badge.textContent = state.sortDir === "asc" ? "▲ Asc" : "▼ Desc";
            btn.appendChild(badge);
        }

        btn.addEventListener("click", function (e) {
            e.stopPropagation();

            // 3-click cycle: 1st = asc, 2nd = desc, 3rd = unselect
            if (state.sortField !== col.field || state.sortDir === null) {
                state.sortField = col.field;
                state.sortDir = "asc";
            } else if (state.sortDir === "asc") {
                state.sortDir = "desc";
            } else {
                state.sortField = null;
                state.sortDir = null;
            }

            state.page = 1;
            renderSortDropdownMenu();
            renderEmployeePage(activeEmployeePanelKey);
        });

        panelEl.appendChild(btn);
    });

    if (btnTextEl) {
        const activeCol = columns.find(c => c.field === state.sortField);
        if (activeCol && state.sortDir) {
            const arrow = state.sortDir === "asc" ? "▲" : "▼";
            btnTextEl.textContent = `Filter: ${activeCol.label} ${arrow}`;
        } else {
            btnTextEl.textContent = "Filter";
        }
    }
}

window.syncPersonnelFilterToolbarForPanel = function (rawPanelName) {
    if (rawPanelName === "accounts") {
        activeEmployeePanelKey = "accounts";
    } else {
        activeEmployeePanelKey = "employees";
    }

    const empFiltersEl = document.getElementById("employeesExtraFilters");
    if (empFiltersEl) {
        empFiltersEl.hidden = activeEmployeePanelKey !== "employees";
    }

    const extraFiltersEl = document.getElementById("accountsExtraFilters");
    if (extraFiltersEl) {
        extraFiltersEl.hidden = activeEmployeePanelKey !== "accounts";
    }

    // Close any open dropdown panels when switching tabs
    document.querySelectorAll(".emp-filter-wrap.is-open").forEach(function (w) {
        w.classList.remove("is-open");
        w.querySelector("button")?.setAttribute("aria-expanded", "false");
    });

    renderSortDropdownMenu();
    renderEmployeePage(activeEmployeePanelKey);
};

(function wirePersonnelFilterDropdowns() {
    const sortWrap = document.getElementById("empSortFilterWrap");
    const sortBtn  = document.getElementById("btnFilter");
    const empTypeWrap = document.getElementById("empTypeFilterWrap");
    const empTypeBtn  = document.getElementById("empTypeFilterBtn");
    const typeWrap = document.getElementById("accTypeFilterWrap");
    const typeBtn  = document.getElementById("accTypeFilterBtn");
    const statWrap = document.getElementById("accStatusFilterWrap");
    const statBtn  = document.getElementById("accStatusFilterBtn");

    function toggleWrap(targetWrap, targetBtn) {
        if (!targetWrap) return;
        const willOpen = !targetWrap.classList.contains("is-open");
        document.querySelectorAll(".emp-filter-wrap.is-open").forEach(function (w) {
            w.classList.remove("is-open");
            w.querySelector("button")?.setAttribute("aria-expanded", "false");
        });
        if (willOpen) {
            targetWrap.classList.add("is-open");
            targetBtn?.setAttribute("aria-expanded", "true");
        }
    }

    sortBtn?.addEventListener("click", function (e) {
        e.stopPropagation();
        renderSortDropdownMenu();
        toggleWrap(sortWrap, sortBtn);
    });

    empTypeBtn?.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleWrap(empTypeWrap, empTypeBtn);
    });

    typeBtn?.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleWrap(typeWrap, typeBtn);
    });

    statBtn?.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleWrap(statWrap, statBtn);
    });

    // Wire Unified Employees Personnel Type filter (All / Teaching / Non-Teaching)
    document.querySelectorAll("#empTypeDropdownPanel [data-emp-type]").forEach(function (btn) {
        btn.addEventListener("click", function (e) {
            e.stopPropagation();
            const val = btn.getAttribute("data-emp-type") || "all";
            employeeTableState.employees.filterPersonnelType = val;
            employeeTableState.employees.page = 1;

            document.querySelectorAll("#empTypeDropdownPanel [data-emp-type]").forEach(function (b) {
                b.classList.toggle("is-active", b === btn);
            });

            const txtEl = document.getElementById("empTypeFilterText");
            if (txtEl) {
                txtEl.textContent = val === "all" ? "Type: All" : `Type: ${val}`;
            }

            empTypeWrap?.classList.remove("is-open");
            empTypeBtn?.setAttribute("aria-expanded", "false");
            renderEmployeePage("employees");
        });
    });

    // Wire Accounts Personnel Type options
    document.querySelectorAll("#accTypeDropdownPanel [data-acc-type]").forEach(function (btn) {
        btn.addEventListener("click", function (e) {
            e.stopPropagation();
            const val = btn.getAttribute("data-acc-type") || "all";
            employeeTableState.accounts.filterPersonnelType = val;
            employeeTableState.accounts.page = 1;

            document.querySelectorAll("#accTypeDropdownPanel [data-acc-type]").forEach(function (b) {
                b.classList.toggle("is-active", b === btn);
            });

            const txtEl = document.getElementById("accTypeFilterText");
            if (txtEl) {
                txtEl.textContent = val === "all" ? "Type: All" : `Type: ${val}`;
            }

            typeWrap?.classList.remove("is-open");
            typeBtn?.setAttribute("aria-expanded", "false");
            renderEmployeePage("accounts");
        });
    });

    // Wire Accounts Status options
    document.querySelectorAll("#accStatusDropdownPanel [data-acc-status]").forEach(function (btn) {
        btn.addEventListener("click", function (e) {
            e.stopPropagation();
            const val = btn.getAttribute("data-acc-status") || "all";
            employeeTableState.accounts.filterAccountStatus = val;
            employeeTableState.accounts.page = 1;

            document.querySelectorAll("#accStatusDropdownPanel [data-acc-status]").forEach(function (b) {
                b.classList.toggle("is-active", b === btn);
            });

            const txtEl = document.getElementById("accStatusFilterText");
            if (txtEl) {
                txtEl.textContent = val === "all" ? "Status: All" : `Status: ${val}`;
            }

            statWrap?.classList.remove("is-open");
            statBtn?.setAttribute("aria-expanded", "false");
            renderEmployeePage("accounts");
        });
    });

    document.addEventListener("click", function () {
        document.querySelectorAll(".emp-filter-wrap.is-open").forEach(function (w) {
            w.classList.remove("is-open");
            w.querySelector("button")?.setAttribute("aria-expanded", "false");
        });
    });

    renderSortDropdownMenu();
})();

function renderPersonnelTable(employees, tableBodyId, emptyMessage) {
    const state = employeeTableState.employees;

    state.records = Array.isArray(employees) ? employees : [];
    state.emptyMessage = emptyMessage;

    renderEmployeePage("employees");
}

function renderAccountsTable(employees) {
    employeeTableState.accounts.records =
        Array.isArray(employees) ? employees : [];

    renderEmployeePage("accounts");
}

function getFilteredEmployeeRecords(type) {
    const state = employeeTableState[type];
    const searchInput = document.getElementById("empSearch");
    const term = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    let filtered = state.records.filter(function (employee) {
        const fullName = [
            employee.first_name,
            employee.middle_name,
            employee.last_name
        ].filter(Boolean).join(" ");

        const accountStatus = getAccountStatusLabel(employee);

        // Personnel Type filter (applies to both unified Employees and Accounts panels)
        const pTypeFilter = state.filterPersonnelType || "all";
        if (pTypeFilter !== "all" && String(employee.personnel_type || "") !== pTypeFilter) {
            return false;
        }

        // Accounts-only filter: Account Status
        if (type === "accounts") {
            const statusFilter = state.filterAccountStatus || "all";
            if (statusFilter !== "all" && accountStatus !== statusFilter) {
                return false;
            }
        }

        if (!term) {
            return true;
        }

        const searchableValues = [
            employee.employee_number,
            fullName,
            employee.last_name,
            employee.first_name,
            employee.middle_name,
            employee.sex,
            employee.plantilla_item_number,
            employee.position,
            employee.salary_grade,
            employee.step_increment,
            employee.date_original_appointment,
            employee.date_last_promotion,
            formatEmployeeDate(employee.date_original_appointment),
            formatEmployeeDate(employee.date_last_promotion),
            employee.deped_email,
            employee.personnel_type,
            employee.username,
            employee.role_name,
            accountStatus
        ];

        return searchableValues.some(function (value) {
            return String(value ?? "")
                .toLowerCase()
                .includes(term);
        });
    });

    // Apply 3-click column sort if active; otherwise default Accounts tab to
    // newly created employees with No Account first (most recently added at the top).
    if (state.sortField && state.sortDir) {
        const columns = type === "accounts" ? ACCOUNTS_SORT_COLUMNS : PERSONNEL_SORT_COLUMNS;
        const colMeta = columns.find(c => c.field === state.sortField);
        const kind = colMeta ? colMeta.kind : "text";
        const dirMultiplier = state.sortDir === "asc" ? 1 : -1;

        filtered = filtered.slice().sort(function (a, b) {
            if (kind === "number") {
                const numA = Number(a[state.sortField] ?? 0);
                const numB = Number(b[state.sortField] ?? 0);
                return (numA - numB) * dirMultiplier;
            }

            if (kind === "date") {
                const rawA = String(a[state.sortField] || "").trim();
                const rawB = String(b[state.sortField] || "").trim();
                const emptyA = !rawA || rawA.toLowerCase() === "none" || rawA === "0000-00-00";
                const emptyB = !rawB || rawB.toLowerCase() === "none" || rawB === "0000-00-00";

                // Always keep empty/None dates at the bottom
                if (emptyA && emptyB) return 0;
                if (emptyA) return 1;
                if (emptyB) return -1;

                return rawA.localeCompare(rawB) * dirMultiplier;
            }

            // Text / Alphanumeric natural sort
            let valA = "";
            let valB = "";

            if (state.sortField === "full_name") {
                valA = [a.first_name, a.middle_name, a.last_name].filter(Boolean).join(" ").trim();
                valB = [b.first_name, b.middle_name, b.last_name].filter(Boolean).join(" ").trim();
            } else {
                valA = String(a[state.sortField] ?? "").trim();
                valB = String(b[state.sortField] ?? "").trim();
            }

            return valA.localeCompare(valB, undefined, {
                numeric: true,
                sensitivity: "base"
            }) * dirMultiplier;
        });
    } else if (type === "accounts") {
        filtered = filtered.slice().sort(function (a, b) {
            const noAccA = a.account_id ? 1 : 0;
            const noAccB = b.account_id ? 1 : 0;
            if (noAccA !== noAccB) return noAccA - noAccB;

            const idDiff = Number(b.employee_id || 0) - Number(a.employee_id || 0);
            if (idDiff !== 0) return idDiff;

            return String(a.last_name || "").localeCompare(String(b.last_name || ""), undefined, {
                sensitivity: "base"
            });
        });
    }

    return filtered;
}

function renderEmployeePage(type) {
    const state = employeeTableState[type];
    const tbody = document.getElementById(state.tbodyId);

    if (!tbody) return;

    const records = getFilteredEmployeeRecords(type);
    const showAll = state.perPage === "all";
    const effectivePerPage = showAll
        ? Math.max(1, records.length)
        : Number(state.perPage) || 5;

    const totalPages = showAll
        ? 1
        : Math.max(1, Math.ceil(records.length / effectivePerPage));

    state.page = showAll
        ? 1
        : Math.min(Math.max(state.page, 1), totalPages);

    const startIndex = showAll ? 0 : (state.page - 1) * effectivePerPage;
    const visibleRecords = showAll
        ? records
        : records.slice(startIndex, startIndex + effectivePerPage);

    tbody.replaceChildren();

    if (visibleRecords.length === 0) {
        const searchTerm = document
            .getElementById("empSearch")
            ?.value.trim();

        showTableMessage(
            state.tbodyId,
            type === "accounts" ? 6 : 14,
            searchTerm
                ? "No matching employee records found."
                : state.emptyMessage
        );
    } else {
        visibleRecords.forEach(function (employee) {
            if (type === "accounts") {
                appendAccountRow(tbody, employee);
            } else {
                appendPersonnelRow(tbody, employee);
            }
        });
    }

    renderEmployeePagination(type, records.length, totalPages);
}


function appendPersonnelRow(tbody, employee) {
    const tr = document.createElement("tr");

    // 1. Employee Number
    const empNumTd = document.createElement("td");
    empNumTd.textContent = employee.employee_number ?? "";
    tr.appendChild(empNumTd);

    // 2. Personnel Type pill badge (Teaching / Non-Teaching)
    const typeTd = document.createElement("td");
    const typeVal = String(employee.personnel_type || "").trim();
    const typeBadge = document.createElement("span");
    typeBadge.className = "emp-type-badge " + (
        typeVal.toLowerCase() === "non-teaching"
            ? "emp-type-badge--non-teaching"
            : "emp-type-badge--teaching"
    );
    typeBadge.textContent = typeVal || "—";
    typeTd.appendChild(typeBadge);
    tr.appendChild(typeTd);

    // 3–13. Last Name, First Name, Middle Name, Sex, Plantilla Number, Position,
    //       Salary Grade, Step Increment, Original Appointment, Last Promotion, DepEd Email
    //       (preserving exact stored casing)
    const remainingValues = [
        employee.last_name,
        employee.first_name,
        employee.middle_name,
        employee.sex,
        employee.plantilla_item_number,
        employee.position,
        employee.salary_grade,
        employee.step_increment,
        formatEmployeeDate(employee.date_original_appointment),
        formatEmployeeDate(employee.date_last_promotion),
        employee.deped_email
    ];

    remainingValues.forEach(function (value) {
        const td = document.createElement("td");
        td.textContent = value ?? "";
        tr.appendChild(td);
    });

    // 14. Edit Employee action
    const actionCell = document.createElement("td");
    const editButton = document.createElement("button");

    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.className = "btn-add-employee openEditEmployeeBtn";
    editButton.dataset.employeeId = employee.employee_id;
    editButton.title = "Edit employee information";

    actionCell.appendChild(editButton);
    tr.appendChild(actionCell);

    tbody.appendChild(tr);
}


function appendAccountRow(tbody, employee) {
    const tr = document.createElement("tr");

    const fullName = [
        employee.first_name,
        employee.middle_name,
        employee.last_name
    ].filter(Boolean).join(" ");

    let accountStatus = "No Account";

    if (employee.account_id !== null) {
        accountStatus =
            Number(employee.is_active) === 1
                ? "Active"
                : "Inactive";
    }

    const values = [
        employee.employee_number,
        fullName,
        employee.personnel_type,
        employee.deped_email,
        accountStatus
    ];

    values.forEach(function (value) {
        const td = document.createElement("td");
        td.textContent = value ?? "";
        tr.appendChild(td);
    });

    const actionCell = document.createElement("td");
    const actionButton = document.createElement("button");

    actionButton.type = "button";
    actionButton.textContent =
        employee.account_id === null ? "Create Account" : "View";
    actionButton.className = "btn-add-employee";

    // Account actions will be migrated in the next step.
   
if (employee.account_id === null) {
    actionButton.classList.add("openCreateAccountBtn");

    actionButton.dataset.id = employee.employee_id;
    actionButton.dataset.number = employee.employee_number;
    actionButton.dataset.name = fullName;
    actionButton.dataset.email = employee.deped_email;
    actionButton.dataset.type = employee.personnel_type;
} 
else {
    actionButton.classList.add("openViewAccountBtn");
    actionButton.dataset.employeeId = employee.employee_id;
    actionButton.title = "View employee account information";
}


    actionCell.appendChild(actionButton);
    tr.appendChild(actionCell);

    tbody.appendChild(tr);
}

function renderEmployeePagination(type, totalRecords, totalPages) {
    const state = employeeTableState[type];
    const container = document.getElementById(state.paginationId);

    if (!container) return;

    container.replaceChildren();

    const info = document.createElement("span");
    info.className = "pagination-info";

    const showAll = state.perPage === "all";
    const start = totalRecords === 0
        ? 0
        : (showAll ? 1 : (state.page - 1) * state.perPage + 1);

    const end = showAll
        ? totalRecords
        : Math.min(state.page * state.perPage, totalRecords);

    info.textContent =
        `Showing ${start}–${end} of ${totalRecords} records`;

    const controls = document.createElement("div");
    controls.className = "pagination-controls";

    const perPageLabel = document.createElement("label");
    perPageLabel.textContent = "Rows per page: ";

    const perPageSelect = document.createElement("select");
    perPageSelect.className = "pagination-select";

    const perPageOptions = [5, 10, 20, "all"];

    perPageOptions.forEach(function (amount) {
        const option = document.createElement("option");
        option.value = String(amount);
        option.textContent = amount === "all" ? "All" : String(amount);
        option.selected = state.perPage === amount;
        perPageSelect.appendChild(option);
    });

    perPageSelect.addEventListener("change", function () {
        state.perPage = this.value === "all" ? "all" : Number(this.value);
        state.page = 1;
        renderEmployeePage(type);
    });

    perPageLabel.appendChild(perPageSelect);
    controls.appendChild(perPageLabel);

    const previousButton = createPaginationButton(
        "‹",
        state.page === 1,
        function () {
            state.page--;
            renderEmployeePage(type);
        }
    );

    previousButton.setAttribute("aria-label", "Previous page");
    controls.appendChild(previousButton);

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
        const button = createPaginationButton(
            String(pageNumber),
            false,
            function () {
                state.page = pageNumber;
                renderEmployeePage(type);
            }
        );

        if (pageNumber === state.page) {
            button.classList.add("is-active");
            button.setAttribute("aria-current", "page");
        }

        controls.appendChild(button);
    }

    const nextButton = createPaginationButton(
        "›",
        state.page === totalPages,
        function () {
            state.page++;
            renderEmployeePage(type);
        }
    );

    nextButton.setAttribute("aria-label", "Next page");
    controls.appendChild(nextButton);

    container.appendChild(info);
    container.appendChild(controls);
}

function createPaginationButton(label, disabled, onClick) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "pagination-button";
    button.textContent = label;
    button.disabled = disabled;

    button.addEventListener("click", onClick);

    return button;
}

/* Search across all loaded employee records */
document.getElementById("empSearch")
    ?.addEventListener("input", function () {
        Object.keys(employeeTableState).forEach(function (type) {
            employeeTableState[type].page = 1;
            renderEmployeePage(type);
        });
    });



/* =========================================================
   HELPERS
   ========================================================= */

function formatEmployeeDate(value) {
  if (!value) return "None";

  const parts = String(value).slice(0, 10).split("-");

  if (parts.length !== 3) {
    return String(value);
  }

  const [year, month, day] = parts;

  return `${month}/${day}/${year.slice(-2)}`;
}

function showTableMessage(tableBodyId, colspan, message) {
  const tbody = document.getElementById(tableBodyId);
  if (!tbody) return;

  tbody.replaceChildren();

  const tr = document.createElement("tr");
  const td = document.createElement("td");

  td.colSpan = colspan;
  td.style.textAlign = "center";
  td.textContent = message;

  tr.appendChild(td);
  tbody.appendChild(tr);
}


async function loadAdminSidebar() {
  try {
    const response = await fetch(
      `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/me.php`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          Accept: "application/json"
        }
      }
    );

    const checkedResponse =
      await window.PERSYSApiErrors.handleResponse(response);

    if (!checkedResponse) return;

    const result = await checkedResponse.json();

    if (!result.success) {
      throw new Error(result.message || "Unable to load Admin details.");
    }

    const sessionData = result.data;

    document.getElementById("adminUsername").textContent =
      sessionData.username;

    document.getElementById("adminRole").textContent =
      sessionData.role_name;

  } catch (error) {
    console.error("Admin sidebar loading error:", error);
  }
}


/* =========================================================
   PERSYS — MANUAL ADD EMPLOYEE
   ========================================================= */

const ADD_EMPLOYEE_API =
  `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/addEmployee.php`;

/* =========================================================
   LIVE RED / GREEN VALIDATION FOR ADD & EDIT EMPLOYEE MODALS
   ========================================================= */
function clearEmployeeFormValidation(form) {
  if (!form) return;
  form.querySelectorAll('input, select').forEach(function (el) {
    el.classList.remove('is-field-valid', 'is-field-invalid');
  });
  form.querySelectorAll('.field-validation-msg').forEach(function (msg) {
    msg.remove();
  });
}

function getExistingEmployeeSets(excludeEmployeeId) {
  const numbers = new Set();
  const emails = new Set();
  const plantillas = new Set();
  const excludeId = excludeEmployeeId ? String(excludeEmployeeId) : '';
  const all = [
    ...(employeeTableState?.employees?.records || []),
    ...(employeeTableState?.accounts?.records || [])
  ];
  all.forEach(function (rec) {
    if (!rec) return;
    if (excludeId && String(rec.employee_id) === excludeId) return;
    if (rec.employee_number) numbers.add(String(rec.employee_number).trim().toLowerCase());
    if (rec.deped_email) emails.add(String(rec.deped_email).trim().toLowerCase());
    if (rec.plantilla_item_number) plantillas.add(String(rec.plantilla_item_number).trim().toUpperCase());
  });
  return { numbers, emails, plantillas };
}

function validateEmployeeFormControl(form, el) {
  if (!el || el.disabled || el.type === 'hidden' || !el.name) return true;

  const origInput = form.querySelector('[name="date_original_appointment"]');
  const posInput = form.querySelector('[name="position_id"], [name="position"]');
  const matchedPos = posInput ? getPositionByIdOrName(posInput.value) : null;
  const editEmpIdInput = form.querySelector('[name="employee_id"]');
  const existingSets = getExistingEmployeeSets(editEmpIdInput ? editEmpIdInput.value : '');

  const res = validateEmployeeFieldValue(el.name, el.value, {
    dateOriginal: origInput ? origInput.value.trim() : '',
    dateRule: el.dataset.dateRule || (form.id === 'editEmployeeForm' ? 'appointment_edit' : 'appointment'),
    badInput: Boolean(el.validity && el.validity.badInput),
    expectedPlantillaCode: matchedPos ? String(matchedPos.plantilla_code || '') : '',
    existingNumbers: existingSets.numbers,
    existingEmails: existingSets.emails,
    existingPlantillas: existingSets.plantillas
  });

  el.classList.remove('is-field-valid', 'is-field-invalid');
  const container = el.closest('.add-emp-field') || el.parentElement;
  let msgEl = container ? container.querySelector('.field-validation-msg') : null;

  if (res.state === 'invalid') {
    el.classList.add('is-field-invalid');
    if (!msgEl && container) {
      msgEl = document.createElement('span');
      msgEl.className = 'field-validation-msg';
      container.appendChild(msgEl);
    }
    if (msgEl) {
      msgEl.className = 'field-validation-msg is-invalid';
      msgEl.textContent = '✕ ' + res.message;
    }
    return false;
  }

  if (res.state === 'valid') {
    el.classList.add('is-field-valid');
    if (msgEl) msgEl.remove();
    return true;
  }

  if (msgEl) msgEl.remove();
  return true;
}

function validateEntireEmployeeForm(form) {
  if (!form) return true;
  let firstInvalid = null;
  const controls = form.querySelectorAll('input[name], select[name]');
  controls.forEach(function (el) {
    const ok = validateEmployeeFormControl(form, el);
    if (!ok && !firstInvalid) {
      firstInvalid = el;
    }
  });
  if (firstInvalid) {
    firstInvalid.focus();
    return false;
  }
  return true;
}

function bindLiveEmployeeFormValidation(form) {
  if (!form || form.dataset.liveValidationBound === '1') return;
  form.dataset.liveValidationBound = '1';

  const handleFieldEvent = function (event) {
    const el = event.target;
    if (!el || !el.matches('input[name], select[name]')) return;
    validateEmployeeFormControl(form, el);

    // Re-check Last Promotion when Original Appointment changes
    if (el.name === 'date_original_appointment') {
      const promoInput = form.querySelector('[name="date_last_promotion"]');
      if (promoInput && promoInput.value.trim() !== '') {
        validateEmployeeFormControl(form, promoInput);
      }
    }

    // Update Plantilla placeholder & re-validate Plantilla when Position changes
    if (el.name === 'position_id' || el.name === 'position') {
      const plantillaInput = form.querySelector('[name="plantilla_item_number"]');
      const matchedPos = getPositionByIdOrName(el.value);
      if (plantillaInput) {
        plantillaInput.placeholder = matchedPos?.plantilla_code
          ? `OSEC-DECSB-${matchedPos.plantilla_code}-000000-YYYY`
          : 'OSEC-DECSB-CODE-000000-YYYY';
        if (plantillaInput.value.trim() !== '') {
          validateEmployeeFormControl(form, plantillaInput);
        }
      }
    }
  };

  form.addEventListener('input', handleFieldEvent);
  form.addEventListener('change', handleFieldEvent);
  form.addEventListener('blur', handleFieldEvent, true);
}

const addEmployeeForm = document.getElementById("addEmployeeForm");
bindLiveEmployeeFormValidation(addEmployeeForm);

if (addEmployeeForm) {
  addEmployeeForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!validateEntireEmployeeForm(addEmployeeForm)) {
      return;
    }

    const submitButton =
      addEmployeeForm.querySelector('[type="submit"]');

    if (submitButton) {
      submitButton.disabled = true;
    }

    try {
      let response;

      try {
        response = await fetch(ADD_EMPLOYEE_API, {
          method: "POST",
          credentials: "include",
          body: new FormData(addEmployeeForm),
          headers: {
            Accept: "application/json"
          }
        });
      } catch (error) {
        window.PERSYSApiErrors.handleNetworkError(error);
        return;
      }

      const checkedResponse =
        await window.PERSYSApiErrors.handleResponse(response);

      if (!checkedResponse) {
        return;
      }

      const result = await checkedResponse.json();

      
        if (!response.ok || !result.success) {

            showMasterFileNotification(
                "error",
                "Employee Not Added",
                result.message ||
                    "Unable to add employee. Please check the information and try again."
            );

            return;
        }


      // Close Add Employee modal.
      const addDialog = document.getElementById("addEmployeeDialog");

      if (addDialog?.open) {
        addDialog.close();
      }

      // Reset form for next use.
      addEmployeeForm.reset();
      clearEmployeeFormValidation(addEmployeeForm);

      // Refresh Teaching, Non-Teaching, and Accounts tables.
      await loadEmployeeRecords();
      window.PERSYSLiveSync?.notifyChange(["employees", "profile"]);

      // Show the existing success dialog.
      const successDialog =
        document.getElementById("successAddDialog");

      
        if (successDialog && !successDialog.open) {

            successDialog.showModal();

        } else {

            showMasterFileNotification(
                "success",
                "Employee Added",
                "The employee has been successfully added and is now available in the employee records."
            );

        }


    } catch (error) {
      console.error("Add Employee error:", error);

      showMasterFileNotification(
        "error",
        "Employee Not Added",
        (error && error.message && error.message !== "Request failed. Please try again.")
          ? error.message
          : "An unexpected error occurred while adding the employee. Please try again."
      );

    } finally {
      if (submitButton) {
        submitButton.disabled = false;
      }
    }
  });
}


/* =========================================================
   PERSYS — CREATE ACCOUNT API
   ========================================================= */

const CREATE_ACCOUNT_API =
    `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/createAccount.php`;

const createAccountForm = document.getElementById("createAccountForm");

const createAccountUsernameInput = document.getElementById("username");

function validateCreateAccountUsernameLive() {
    if (!createAccountUsernameInput) return true;
    const val = createAccountUsernameInput.value.trim();
    const container = createAccountUsernameInput.closest(".create-account-field") || createAccountUsernameInput.parentElement;
    let msgEl = container ? container.querySelector(".field-validation-msg") : null;

    createAccountUsernameInput.classList.remove("is-field-valid", "is-field-invalid");

    if (!val) {
        if (msgEl) msgEl.remove();
        return false;
    }

    const existingUsernames = new Set(
        (employeeTableState?.accounts?.records || [])
            .map((rec) => String(rec?.username || "").trim().toLowerCase())
            .filter(Boolean)
    );

    let err = "";
    if (val.length < 3 || val.length > 100) {
        err = "Username must be between 3 and 100 characters.";
    } else if (existingUsernames.has(val.toLowerCase())) {
        err = "Username is already taken. Please choose another.";
    }

    if (err) {
        createAccountUsernameInput.classList.add("is-field-invalid");
        if (!msgEl && container) {
            msgEl = document.createElement("span");
            msgEl.className = "field-validation-msg is-invalid";
            container.appendChild(msgEl);
        }
        if (msgEl) {
            msgEl.className = "field-validation-msg is-invalid";
            msgEl.textContent = "✕ " + err;
        }
        return false;
    }

    createAccountUsernameInput.classList.add("is-field-valid");
    if (msgEl) msgEl.remove();
    return true;
}

function resetCreateAccountUsernameValidation() {
    if (!createAccountUsernameInput) return;
    createAccountUsernameInput.classList.remove("is-field-valid", "is-field-invalid");
    const container = createAccountUsernameInput.closest(".create-account-field") || createAccountUsernameInput.parentElement;
    const msgEl = container ? container.querySelector(".field-validation-msg") : null;
    if (msgEl) msgEl.remove();
}

createAccountUsernameInput?.addEventListener("input", validateCreateAccountUsernameLive);
createAccountUsernameInput?.addEventListener("blur", validateCreateAccountUsernameLive);

if (createAccountForm) {
    createAccountForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (!createAccountForm.reportValidity()) {
            return;
        }

        if (!validateCreateAccountUsernameLive()) {
            createAccountUsernameInput?.focus();
            return;
        }

        const minPwLen = (window.PERSYSPasswordHelper && window.PERSYSPasswordHelper.MIN_LENGTH) || 6;
        const tempPassVal = document.getElementById("password")?.value || "";
        if (tempPassVal.length < minPwLen) {
            showMasterFileNotification(
                "error",
                "Invalid Password",
                "Temporary password must be at least " + minPwLen + " characters long."
            );
            document.getElementById("password")?.focus();
            return;
        }

        const submitButton =
            createAccountForm.querySelector('[type="submit"]');

        if (submitButton?.disabled) return;

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Creating Account...";
        }

        try {
            const response = await fetch(CREATE_ACCOUNT_API, {
                method: "POST",
                credentials: "include",
                headers: {
                    Accept: "application/json"
                },
                body: new FormData(createAccountForm)
            });

            const checkedResponse =
                await window.PERSYSApiErrors.handleResponse(response);

            if (!checkedResponse) return;

            const data = await checkedResponse.json();

            if (!response.ok || !data.success) {
                createAccountDialog.close();

                showMasterFileNotification(
                    "error",
                    "Account Creation Failed",
                    data.message || "Unable to create the employee account."
                );
                return;
            }

            createAccountDialog.close();
            createAccountForm.reset();

            // Refresh Accounts table after successful creation.
            await loadEmployeeRecords();
            window.PERSYSLiveSync?.notifyChange(["employees", "profile"]);

            showMasterFileNotification(
                "success",
                "Account Created",
                "The employee account has been successfully created."
            );

        } catch (error) {
            console.error("Create Account Error:", error);

            if (error instanceof TypeError &&
                window.PERSYSApiErrors?.handleNetworkError) {
                window.PERSYSApiErrors.handleNetworkError(error);
            } else {
                createAccountDialog.close();

                showMasterFileNotification(
                    "error",
                    "Account Creation Error",
                    "An unexpected error occurred. Please try again."
                );
            }

        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = "Create Account";
            }
        }
    });
}


/* =========================================================
   PERSYS — VIEW ACCOUNT (DETAILS & ACCOUNT ACTIONS)
   ========================================================= */

const ACCOUNT_ACTIONS_API =
    `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/accountActions.php`;

const viewAccountDialog =
    document.getElementById("viewAccountDialog");

const closeViewAccountButton =
    document.getElementById("closeViewAccount");

const viewAccountTabDetails =
    document.getElementById("viewAccountTabDetails");
const viewAccountTabActions =
    document.getElementById("viewAccountTabActions");
const viewAccountDetailsPane =
    document.getElementById("viewAccountDetailsPane");
const viewAccountActionsPane =
    document.getElementById("viewAccountActionsPane");

const accountStatusActionTitle =
    document.getElementById("accountStatusActionTitle");
const accountStatusActionDesc =
    document.getElementById("accountStatusActionDesc");
const accountStatusActionBtn =
    document.getElementById("accountStatusActionBtn");
const accountStatusActionBtnLabel =
    document.getElementById("accountStatusActionBtnLabel");
const accountStatusActionIcon =
    document.getElementById("accountStatusActionIcon");

const accountRoleActionTitle =
    document.getElementById("accountRoleActionTitle");
const accountRoleActionDesc =
    document.getElementById("accountRoleActionDesc");
const accountRoleActionBtn =
    document.getElementById("accountRoleActionBtn");
const accountRoleActionBtnLabel =
    document.getElementById("accountRoleActionBtnLabel");

const accountSelfActionHint =
    document.getElementById("accountSelfActionHint");

const accountActionConfirmOverlay =
    document.getElementById("accountActionConfirmOverlay");
const accountActionConfirmTitle =
    document.getElementById("accountActionConfirmTitle");
const accountActionConfirmMessage =
    document.getElementById("accountActionConfirmMessage");
const accountActionConfirmCancelBtn =
    document.getElementById("accountActionConfirmCancelBtn");
const accountActionConfirmSubmitBtn =
    document.getElementById("accountActionConfirmSubmitBtn");

let currentViewedEmployee = null;
let pendingAccountAction = null;

function switchViewAccountTab(tabName) {
    const isActions = tabName === "actions";

    if (viewAccountTabDetails) {
        viewAccountTabDetails.classList.toggle("is-active", !isActions);
        viewAccountTabDetails.setAttribute("aria-selected", String(!isActions));
    }

    if (viewAccountTabActions) {
        viewAccountTabActions.classList.toggle("is-active", isActions);
        viewAccountTabActions.setAttribute("aria-selected", String(isActions));
    }

    if (viewAccountDetailsPane) {
        viewAccountDetailsPane.hidden = isActions;
    }

    if (viewAccountActionsPane) {
        viewAccountActionsPane.hidden = !isActions;
    }

    closeAccountActionConfirm();
}

viewAccountTabDetails?.addEventListener("click", function () {
    switchViewAccountTab("details");
});

viewAccountTabActions?.addEventListener("click", function () {
    switchViewAccountTab("actions");
});

function isEmployeeAdminAccount(employee) {
    if (!employee) return false;
    if (employee.role_id !== undefined && employee.role_id !== null) {
        return Number(employee.role_id) === 1;
    }
    return String(employee.role_name || "").trim().toLowerCase() === "admin";
}

function getLoggedInAdminAccountId() {
    return Number(window.PERSYSSession?.user?.account_id || 0);
}

function populateViewAccountModal(employee) {
    if (!employee) return;

    currentViewedEmployee = employee;

    const fullName = [
        employee.first_name,
        employee.middle_name,
        employee.last_name
    ].filter(Boolean).join(" ");

    const isActive = Number(employee.is_active) === 1;
    const accountStatus = isActive ? "Active" : "Inactive";

    // Personal Information
    document.getElementById("viewEmployeeNumber").textContent =
        employee.employee_number || "—";

    document.getElementById("viewPersonnelType").textContent =
        employee.personnel_type || "—";

    document.getElementById("viewEmployeeName").textContent =
        fullName || "—";

    document.getElementById("viewDepedEmail").textContent =
        employee.deped_email || "—";

    // Account Information
    document.getElementById("viewUsername").textContent =
        employee.username || "—";

    document.getElementById("viewRole").textContent =
        employee.role_name || "—";

    const statusElement =
        document.getElementById("viewAccountStatus");

    statusElement.textContent = accountStatus;

    statusElement.classList.toggle(
        "account-status-active",
        accountStatus === "Active"
    );

    statusElement.classList.toggle(
        "account-status-inactive",
        accountStatus === "Inactive"
    );

    const createdAtElement =
        document.getElementById("viewAccountCreatedAt");

    const createdAt = employee.account_created_at;

    if (createdAt) {
        // MySQL DATETIME format: YYYY-MM-DD HH:MM:SS
        const match = String(createdAt).match(
            /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/
        );

        if (match) {
            const [, year, month, day, hour, minute, second] = match;

            const date = new Date(
                Number(year),
                Number(month) - 1,
                Number(day),
                Number(hour),
                Number(minute),
                Number(second)
            );

            createdAtElement.textContent =
                date.toLocaleString("en-PH", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true
                });
        } else {
            createdAtElement.textContent = "Date unavailable";
        }
    } else {
        createdAtElement.textContent = "Date unavailable";
    }

    // Populate Account Actions Tab
    const isAdminRole = isEmployeeAdminAccount(employee);
    const isSelfAccount =
        Number(employee.account_id) > 0 &&
        Number(employee.account_id) === getLoggedInAdminAccountId();

    if (accountStatusActionTitle && accountStatusActionDesc && accountStatusActionBtn && accountStatusActionBtnLabel) {
        if (isActive) {
            accountStatusActionTitle.textContent = "Deactivate Account";
            accountStatusActionDesc.textContent =
                "Deactivating this account will prevent the user from logging in and accessing the system.";
            accountStatusActionBtnLabel.textContent = "Deactivate Account";
            accountStatusActionBtn.className = "btn-account-deactivate";
            accountStatusActionBtn.dataset.action = "deactivate";
            if (accountStatusActionIcon) accountStatusActionIcon.hidden = false;
            accountStatusActionBtn.disabled = isSelfAccount;
        } else {
            accountStatusActionTitle.textContent = "Activate Account";
            accountStatusActionDesc.textContent =
                "Activating this account will allow the user to log in and access the system again.";
            accountStatusActionBtnLabel.textContent = "Activate Account";
            accountStatusActionBtn.className = "btn-account-activate";
            accountStatusActionBtn.dataset.action = "activate";
            if (accountStatusActionIcon) accountStatusActionIcon.hidden = true;
            accountStatusActionBtn.disabled = false;
        }
    }

    if (accountRoleActionTitle && accountRoleActionDesc && accountRoleActionBtn && accountRoleActionBtnLabel) {
        if (!isAdminRole) {
            accountRoleActionTitle.textContent = "Promote to Admin";
            accountRoleActionDesc.textContent =
                "Grant admin privileges to this account, giving them full access to all system features.";
            accountRoleActionBtnLabel.textContent = "Promote to Admin";
            accountRoleActionBtn.className = "btn-account-promote";
            accountRoleActionBtn.dataset.action = "promote";
            accountRoleActionBtn.disabled = false;
        } else {
            accountRoleActionTitle.textContent = "Demote to User";
            accountRoleActionDesc.textContent =
                `Remove admin privileges from this account and return them to their ${employee.personnel_type || "standard"} user role.`;
            accountRoleActionBtnLabel.textContent = "Demote to User";
            accountRoleActionBtn.className = "btn-account-demote";
            accountRoleActionBtn.dataset.action = "demote";
            accountRoleActionBtn.disabled = isSelfAccount;
        }
    }

    if (accountSelfActionHint) {
        accountSelfActionHint.hidden = !isSelfAccount;
    }
}

function openAccountActionConfirm(action) {
    if (!currentViewedEmployee || !accountActionConfirmOverlay) return;

    pendingAccountAction = action;

    const configMap = {
        promote: {
            title: "Promote to Admin",
            message: "Are you sure to promote this account to admin?",
            submitLabel: "Yes, Promote",
            danger: false
        },
        demote: {
            title: "Demote to User",
            message: "Are you sure to remove admin privileges from this account?",
            submitLabel: "Yes, Demote",
            danger: false
        },
        deactivate: {
            title: "Deactivate Account",
            message: "Are you sure to deactivate this account?",
            submitLabel: "Yes, Deactivate",
            danger: true
        },
        activate: {
            title: "Activate Account",
            message: "Are you sure to activate this account?",
            submitLabel: "Yes, Activate",
            danger: false
        }
    };

    const config = configMap[action];
    if (!config) return;

    accountActionConfirmTitle.textContent = config.title;
    accountActionConfirmMessage.textContent = config.message;
    accountActionConfirmSubmitBtn.textContent = config.submitLabel;
    accountActionConfirmSubmitBtn.classList.toggle("is-danger", config.danger);
    accountActionConfirmSubmitBtn.disabled = false;
    accountActionConfirmCancelBtn.disabled = false;

    accountActionConfirmOverlay.hidden = false;
}

function closeAccountActionConfirm() {
    pendingAccountAction = null;
    if (accountActionConfirmOverlay) {
        accountActionConfirmOverlay.hidden = true;
    }
}

accountStatusActionBtn?.addEventListener("click", function () {
    const action = accountStatusActionBtn.dataset.action;
    if (action && !accountStatusActionBtn.disabled) {
        openAccountActionConfirm(action);
    }
});

accountRoleActionBtn?.addEventListener("click", function () {
    const action = accountRoleActionBtn.dataset.action;
    if (action && !accountRoleActionBtn.disabled) {
        openAccountActionConfirm(action);
    }
});

accountActionConfirmCancelBtn?.addEventListener("click", function () {
    closeAccountActionConfirm();
});

accountActionConfirmOverlay?.addEventListener("click", function (event) {
    if (event.target === accountActionConfirmOverlay) {
        closeAccountActionConfirm();
    }
});

accountActionConfirmSubmitBtn?.addEventListener("click", async function () {
    if (!currentViewedEmployee || !pendingAccountAction) return;

    const actionToRun = pendingAccountAction;
    const accountId = Number(currentViewedEmployee.account_id);

    accountActionConfirmSubmitBtn.disabled = true;
    accountActionConfirmCancelBtn.disabled = true;

    try {
        const response = await fetch(ACCOUNT_ACTIONS_API, {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json"
            },
            body: JSON.stringify({
                account_id: accountId,
                action: actionToRun
            })
        });

        const checkedResponse =
            await window.PERSYSApiErrors.handleResponse(response);

        if (!checkedResponse) {
            closeAccountActionConfirm();
            return;
        }

        const result = await checkedResponse.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to update employee account.");
        }

        const updated = result.data || {};
        currentViewedEmployee.role_id = updated.role_id ?? currentViewedEmployee.role_id;
        currentViewedEmployee.role_name = updated.role_name ?? currentViewedEmployee.role_name;
        currentViewedEmployee.is_active = updated.is_active ?? currentViewedEmployee.is_active;

        closeAccountActionConfirm();
        populateViewAccountModal(currentViewedEmployee);
        await loadEmployeeRecords();
        window.PERSYSLiveSync?.notifyChange(["employees", "profile"]);

        showMasterFileNotification(
            "success",
            "Account Updated",
            result.message || "Employee account has been updated."
        );
    } catch (error) {
        console.error("Account action error:", error);
        closeAccountActionConfirm();
        showMasterFileNotification(
            "error",
            "Action Failed",
            error.message || "Unable to update employee account."
        );
    }
});

document.getElementById("accountsTableBody")
    ?.addEventListener("click", function (event) {

        const button = event.target.closest(".openViewAccountBtn");

        if (!button || button.disabled) return;

        const employeeId = button.dataset.employeeId;

        // Find the selected employee in the existing API records.
        const employee = employeeTableState.accounts.records.find(
            record => String(record.employee_id) === String(employeeId)
        );

        if (!employee) {
            showMasterFileNotification(
                "error",
                "Account Not Found",
                "The selected employee account could not be found."
            );
            return;
        }

        switchViewAccountTab("details");
        populateViewAccountModal(employee);
        viewAccountDialog.showModal();
    });

closeViewAccountButton?.addEventListener("click", function () {
    closeAccountActionConfirm();
    viewAccountDialog.close();
});


/* =========================================================
   PERSYS — EDIT EMPLOYEE MODAL
   ========================================================= */

const editEmployeeDialog =
    document.getElementById("editEmployeeDialog");

const editEmployeeForm =
    document.getElementById("editEmployeeForm");

bindLiveEmployeeFormValidation(editEmployeeForm);

function openEditEmployee(employee) {

    editEmployeeForm.reset();
    clearEmployeeFormValidation(editEmployeeForm);

    const fields = {
        ee_employee_id: employee.employee_id,
        ee_employee_number: employee.employee_number,
        ee_last_name: employee.last_name,
        ee_first_name: employee.first_name,
        ee_middle_name: employee.middle_name,
        ee_sex: employee.sex || "",
        ee_personnel_type: employee.personnel_type,
        ee_plantilla: employee.plantilla_item_number,
        ee_salary_grade: employee.salary_grade,
        ee_step_increment: employee.step_increment,
        ee_date_orig: employee.date_original_appointment,
        ee_date_promo: employee.date_last_promotion,
        ee_deped_email: employee.deped_email
    };

    Object.entries(fields).forEach(function ([id, value]) {
        const input = document.getElementById(id);

        if (input) {
            input.value = value ?? "";
        }
    });

    const eePosSelect = document.getElementById("ee_position_id");
    if (eePosSelect) {
        populatePositionSelect(eePosSelect, employee.position_id || employee.position || "");
        const matchedPos = getPositionByIdOrName(eePosSelect.value);
        const eePlantilla = document.getElementById("ee_plantilla");
        if (eePlantilla) {
            eePlantilla.placeholder = matchedPos?.plantilla_code
                ? `OSEC-DECSB-${matchedPos.plantilla_code}-000000-YYYY`
                : "OSEC-DECSB-CODE-000000-YYYY";
        }
    }

    // Show initial live green/red status for populated fields
    editEmployeeForm.querySelectorAll('input[name], select[name]').forEach(function (el) {
        if (el.value.trim() !== '') {
            validateEmployeeFormControl(editEmployeeForm, el);
        }
    });

    editEmployeeDialog.showModal();
}

// Event delegation supports pagination and search on the unified Employees table.
document.getElementById("employeesTableBody")
    ?.addEventListener("click", function (event) {

        const button =
            event.target.closest(".openEditEmployeeBtn");

        if (!button) return;

        const employeeId = button.dataset.employeeId;

        const employee = (employeeTableState.employees.records || []).find(function (record) {
            return String(record.employee_id) === String(employeeId);
        });

        if (!employee) {
            showMasterFileNotification(
                "error",
                "Employee Not Found",
                "The selected employee record could not be found."
            );
            return;
        }

        openEditEmployee(employee);
    });

document.getElementById("closeEditEmployee")
    ?.addEventListener("click", function () {
        editEmployeeDialog.close();
    });

    
/* =========================================================
   PERSYS — SAVE EMPLOYEE UPDATES
   ========================================================= */

editEmployeeForm?.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!validateEntireEmployeeForm(editEmployeeForm)) {
        return;
    }

    const saveButton = document.getElementById("saveEditEmployee");

    if (saveButton.disabled) {
        return;
    }

    // Collect edited employee information.
    const formData = new FormData(editEmployeeForm);

    saveButton.disabled = true;
    saveButton.textContent = "Saving Changes...";

    try {
        const response = await fetch(
            `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/updateEmployee.php`,
            {
                method: "POST",
                credentials: "include",
                body: formData,
                headers: {
                    Accept: "application/json"
                }
            }
        );

        // Preserve existing PERSYS session/error handling.
        const checkedResponse =
            await window.PERSYSApiErrors.handleResponse(response);

        if (!checkedResponse) {
            return;
        }

        const result = await checkedResponse.json();

        if (!checkedResponse.ok || !result.success) {
            showMasterFileNotification(
                "error",
                "Update Failed",
                result.message ||
                    "Unable to update employee information."
            );
            return;
        }

        // Close the Edit Employee modal.
        editEmployeeDialog.close();

        // Reload Teaching, Non-Teaching, and Accounts records.
        await loadEmployeeRecords();
        window.PERSYSLiveSync?.notifyChange(["employees", "profile"]);

        // Display success notification.
        showMasterFileNotification(
            "success",
            "Employee Updated",
            result.message ||
                "Employee information updated successfully."
        );

    } catch (error) {
        console.error("Update Employee Error:", error);

        if (
            error instanceof TypeError &&
            window.PERSYSApiErrors?.handleNetworkError
        ) {
            window.PERSYSApiErrors.handleNetworkError(error);
        } else {
            showMasterFileNotification(
                "error",
                "Update Error",
                "An unexpected error occurred while updating the employee."
            );
        }

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Save Changes";
    }
});


// ====================================================
// CREATE ACCOUNT — PASSWORD VISIBILITY
// ====================================================

const toggleCreatePassword =
    document.getElementById("toggleCreatePassword");

const createAccountPassword =
    document.getElementById("password");

const createAccountPasswordMeter =
    createAccountPassword && window.PERSYSPasswordHelper
        ? window.PERSYSPasswordHelper.attach({
              passwordInput: createAccountPassword
          })
        : null;

if (toggleCreatePassword && createAccountPassword) {

    toggleCreatePassword.addEventListener("click", function () {

        const isCurrentlyHidden =
            createAccountPassword.type === "password";

        createAccountPassword.type =
            isCurrentlyHidden ? "text" : "password";

        toggleCreatePassword.setAttribute(
            "aria-pressed",
            String(isCurrentlyHidden)
        );

        toggleCreatePassword.setAttribute(
            "aria-label",
            isCurrentlyHidden ? "Hide password" : "Show password"
        );

    });

}
