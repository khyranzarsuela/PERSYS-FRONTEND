// PERSYS - Admin Service Credits (Manage Service Credits)
// Handles summary, Excel upload & Data Preview, Manual Upload (1–5 rows),
// Personnel Service Credits Records tracker, and Activities popup modal.

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    // --------------------------------------------------
    // 1. API CONFIGURATION
    // --------------------------------------------------

    function getApiBaseUrl() {
        let configuredBase = "";

        if (typeof API_BASE_URL !== "undefined") {
            configuredBase = API_BASE_URL;
        } else if (window.API_BASE_URL) {
            configuredBase = window.API_BASE_URL;
        } else if (window.PERSYS_CONFIG && window.PERSYS_CONFIG.API_BASE_URL) {
            configuredBase = window.PERSYS_CONFIG.API_BASE_URL;
        } else if (window.API_BASE) {
            configuredBase = window.API_BASE;
        }

        if (configuredBase) {
            configuredBase = configuredBase.replace(/\/+$/, "");
            if (!configuredBase.endsWith("/api")) {
                configuredBase += "/api";
            }
            return configuredBase;
        }

        const isLocal =
            /^\/PERSYS-FRONTEND(\/|l$)/i.test(window.location.pathname) ||
            window.location.hostname === "localhost" ||
            window.location.hostname === "127.0.0.1";

        if (isLocal) {
            return "/PERSYS-BACKEND/api";
        }

        return "/api";
    }

    const API_BASE = getApiBaseUrl();

    const API = {
        summary: `${API_BASE}/admin/serviceCredits/summary.php`,
        upload: `${API_BASE}/admin/serviceCredits/upload.php`,
        post: `${API_BASE}/admin/serviceCredits/post.php`,
        employeeActivities: `${API_BASE}/admin/serviceCredits/employeeActivities.php`,
        lookups: `${API_BASE}/admin/lookups.php`
    };

    const MAX_MANUAL_ROWS = 5;

    // --------------------------------------------------
    // 2. ELEMENT REFERENCES
    // --------------------------------------------------

    const form = document.getElementById("serviceCreditForm");
    const fileInput = document.getElementById("excelFileInput");
    const uploadButton = document.getElementById("btnUploadServiceCredits");
    const fileNameDisplay = document.getElementById("scFileName");

    const validationBanner = document.getElementById("serviceCreditValidationBanner");
    const previewEmptyBox = document.getElementById("scPreviewEmptyBox");
    const previewTableWrap = document.getElementById("scPreviewTableWrap");
    const previewBody = document.getElementById("serviceCreditPreviewBody");
    const previewPagination = document.getElementById("scPreviewPagination");
    const saveButton = document.getElementById("btnSaveServiceCredits");

    // Manual Upload elements
    const manualBanner = document.getElementById("manualUploadBanner");
    const manualBannerText = document.getElementById("manualUploadBannerText");
    const manualRowsContainer = document.getElementById("manualUploadRowsContainer");
    const manualAddArea = document.getElementById("manualAddPersonnelArea");
    const manualNextRowIndex = document.getElementById("manualNextRowIndex");
    const btnAddManualPersonnel = document.getElementById("btnAddManualPersonnel");
    const btnSubmitManualUpload = document.getElementById("btnSubmitManualUpload");

    // Personnel Service Credits Records elements
    const personnelSearchInput = document.getElementById("scPersonnelSearch");
    const personnelRecordsBody = document.getElementById("scPersonnelRecordsBody");
    const personnelPagination = document.getElementById("scPersonnelPagination");

    // Activities Modal elements
    const activitiesModalOverlay = document.getElementById("scActivitiesModalOverlay");
    const activitiesModal = document.getElementById("scActivitiesModal");
    const activitiesCloseBtn = document.getElementById("scActivitiesCloseBtn");
    const activitiesEmployeeName = document.getElementById("scActivitiesEmployeeName");
    const activitiesTableBody = document.getElementById("scActivitiesTableBody");

    // Summary stat elements
    const localCreditsElement = document.getElementById("totalLocalCredits");
    const nationalCreditsElement = document.getElementById("totalNationalCredits");
    const uploadRecordsElement = document.getElementById("totalUploadRecords");

    // State
    let previewRows = [];
    let previewFileName = "";
    let previewPage = 1;
    let previewPerPage = 5;

    let employeesList = [];
    let availableActivities = [];
    let availableCreditTypes = [
        { credit_type_id: 1, credit_type_name: "Local" },
        { credit_type_id: 2, credit_type_name: "National" },
        { credit_type_id: 3, credit_type_name: "Wellness" }
    ];
    let manualRows = [createEmptyManualRow()];

    async function loadServiceCreditLookups() {
        try {
            const res = await fetch(API.lookups, {
                method: "GET",
                credentials: "include",
                cache: "no-store",
                headers: { Accept: "application/json" }
            });
            if (!res.ok) return;
            const json = await res.json().catch(() => null);
            if (!json?.success || !json.data) return;

            if (Array.isArray(json.data.activities)) {
                availableActivities = json.data.activities;
            }
            if (Array.isArray(json.data.service_credit_types) && json.data.service_credit_types.length > 0) {
                availableCreditTypes = json.data.service_credit_types;
            }

            renderManualUploadRows();
            if (previewRows.length > 0) {
                renderPreviewTable();
            }
        } catch (err) {
            console.error("Failed to load service credit lookups:", err);
        }
    }

    function buildActivityOptionsHtml(selectedName) {
        const selNorm = String(selectedName || "").trim().toLowerCase();
        const opts = ['<option value="">-- Select Activity --</option>'];
        let matched = false;
        availableActivities.forEach(act => {
            const name = String(act.activity_name || "").trim();
            if (!name) return;
            const isSel = selNorm !== "" && name.toLowerCase() === selNorm;
            if (isSel) matched = true;
            opts.push(`<option value="${escapeHtml(name)}" ${isSel ? "selected" : ""}>${escapeHtml(name)}</option>`);
        });
        if (selNorm !== "" && !matched) {
            opts.push(`<option value="${escapeHtml(selectedName)}" selected>${escapeHtml(selectedName)} (Not in Activities)</option>`);
        }
        return opts.join("");
    }

    function buildCreditTypeOptionsHtml(selectedNature, placeholderText) {
        const selNorm = String(selectedNature || "").trim().toUpperCase();
        const opts = [`<option value="">${escapeHtml(placeholderText || "-- Select --")}</option>`];
        availableCreditTypes.forEach(ct => {
            const label = String(ct.credit_type_name || "").trim();
            const valUpper = label.toUpperCase();
            if (!valUpper) return;
            const isSel = selNorm === valUpper;
            opts.push(`<option value="${escapeHtml(valUpper)}" ${isSel ? "selected" : ""}>${escapeHtml(label)}</option>`);
        });
        return opts.join("");
    }

    let personnelRecords = [];
    let personnelPage = 1;
    let personnelPerPage = 5;

    function createEmptyManualRow() {
        return {
            employee_number: "",
            employee_name: "",
            name_of_activity: "",
            activity_start_date: "",
            activity_end_date: "",
            number_of_service_credits: "",
            nature_of_service_credits: ""
        };
    }

    // --------------------------------------------------
    // 3. GENERAL HELPERS
    // --------------------------------------------------

    async function fetchJson(url, options = {}) {
        const response = await fetch(url, {
            credentials: "include",
            ...options
        });

        let result;
        try {
            result = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || `Request failed. HTTP ${response.status}.`
            );
        }

        return result;
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };
            return entities[character];
        });
    }

    function formatCredits(value) {
        const number = Number(value ?? 0);
        return Number.isFinite(number)
            ? number.toLocaleString("en-PH", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 2
            })
            : "0";
    }

    function formatTwoDecimals(value) {
        const number = Number(value ?? 0);
        return Number.isFinite(number) ? number.toFixed(2) : "0.00";
    }

    function normalizeName(value) {
        return String(value ?? "")
            .toUpperCase()
            .replace(/[^A-Z0-9\s-]/g, "")
            .replace(/\s+/g, " ")
            .trim();
    }

    function isValidDate(value) {
        if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            return false;
        }
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(year, month - 1, day);
        return (
            date.getFullYear() === year &&
            date.getMonth() === month - 1 &&
            date.getDate() === day
        );
    }

    function showBanner(message, type = "error") {
        if (!validationBanner) return;
        const textElement = validationBanner.querySelector(".sc-error-text");
        if (textElement) {
            textElement.textContent = message;
        } else {
            validationBanner.textContent = message;
        }

        validationBanner.classList.remove("sc-error-banner", "sc-success-banner");
        validationBanner.classList.add(
            type === "success" ? "sc-success-banner" : "sc-error-banner"
        );
        validationBanner.style.display = "flex";
    }

    function hideBanner() {
        if (!validationBanner) return;
        validationBanner.style.display = "none";
    }

    function showManualBanner(message, type = "error") {
        if (!manualBanner) return;
        if (manualBannerText) {
            manualBannerText.textContent = message;
        } else {
            manualBanner.textContent = message;
        }
        manualBanner.classList.remove("sc-error-banner", "sc-success-banner");
        manualBanner.classList.add(
            type === "success" ? "sc-success-banner" : "sc-error-banner"
        );
        manualBanner.style.display = "flex";
    }

    function hideManualBanner() {
        if (!manualBanner) return;
        manualBanner.style.display = "none";
    }

    // --------------------------------------------------
    // 4. LOAD SUMMARY, EMPLOYEES, AND PERSONNEL RECORDS
    // --------------------------------------------------

    async function loadSummary() {
        try {
            const result = await fetchJson(API.summary);
            const data = result.data || {};

            if (localCreditsElement) {
                localCreditsElement.textContent = formatCredits(data.total_local_credits);
            }
            if (nationalCreditsElement) {
                nationalCreditsElement.textContent = formatCredits(data.total_national_credits);
            }
            if (uploadRecordsElement) {
                const countVal =
                    data.total_uploaded_files !== undefined
                        ? data.total_uploaded_files
                        : data.total_upload_records;
                uploadRecordsElement.textContent = formatCredits(countVal);
            }

            const sidebarUsername = document.getElementById("sidebarUsername");
            const sidebarRole = document.getElementById("sidebarRole");
            if (sidebarUsername && data.admin) sidebarUsername.textContent = data.admin.username;
            if (sidebarRole && data.admin) sidebarRole.textContent = data.admin.role_name;

            if (Array.isArray(data.employees)) {
                employeesList = data.employees;
                renderManualUploadRows();
            }

            personnelRecords = Array.isArray(data.personnel_records)
                ? data.personnel_records
                : [];
            renderPersonnelRecordsTable();

        } catch (error) {
            console.error("Service Credits Summary Error:", error);

            if (personnelRecordsBody) {
                personnelRecordsBody.innerHTML = `
                    <tr>
                        <td colspan="13" style="text-align:center;padding:32px;color:#9ca3af;font-style:italic;">
                            Unable to load personnel service credit records.
                        </td>
                    </tr>
                `;
            }
            if (personnelPagination) {
                personnelPagination.replaceChildren();
            }
        }
    }

    // --------------------------------------------------
    // 4B. PERSONNEL SERVICE CREDITS RECORDS TABLE
    // --------------------------------------------------

    function getFilteredPersonnelRecords() {
        const term = String(personnelSearchInput?.value || "").trim().toLowerCase();
        if (!term) return personnelRecords;

        return personnelRecords.filter(rec => {
            const empNo = String(rec.employee_number || "").toLowerCase();
            const name = String(rec.employee_name || "").toLowerCase();
            const role = String(rec.role || "").toLowerCase();
            return (
                empNo.includes(term) ||
                name.includes(term) ||
                role.includes(term)
            );
        });
    }

    function renderPersonnelRecordsTable() {
        if (!personnelRecordsBody) return;

        const filtered = getFilteredPersonnelRecords();
        const total = filtered.length;
        const showAll = personnelPerPage === "all";
        const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / personnelPerPage));
        personnelPage = showAll ? 1 : Math.min(Math.max(1, personnelPage), totalPages);

        personnelRecordsBody.replaceChildren();

        if (total === 0) {
            const tr = document.createElement("tr");
            const td = document.createElement("td");
            td.colSpan = 13;
            td.style.cssText = "text-align:center;padding:32px;color:#9ca3af;font-style:italic;";
            td.textContent = personnelRecords.length
                ? "No matching personnel service credit records found."
                : "No personnel records found.";
            tr.appendChild(td);
            personnelRecordsBody.appendChild(tr);

            renderPersonnelPagination(0, 1);
            return;
        }

        const startIdx = showAll ? 0 : (personnelPage - 1) * personnelPerPage;
        const visible = showAll ? filtered : filtered.slice(startIdx, startIdx + personnelPerPage);

        visible.forEach(rec => {
            personnelRecordsBody.appendChild(buildPersonnelRecordRow(rec));
        });

        renderPersonnelPagination(total, totalPages);
    }

    function buildPersonnelRecordRow(rec) {
        const tr = document.createElement("tr");

        const tdEmpNo = document.createElement("td");
        tdEmpNo.textContent = rec.employee_number || "—";

        const tdName = document.createElement("td");
        tdName.textContent = rec.employee_name || "—";

        const tdRole = document.createElement("td");
        tdRole.textContent = rec.role || "—";

        // Current Balance (L, N, W)
        const tdBalL = makeNumericCell(rec.balance_national, true);
        const tdBalN = makeNumericCell(rec.balance_wellness, false);
        const tdBalW = makeNumericCell(rec.balance_local, false);

        // Overall Earned (L, N, W)
        const tdEarnL = makeNumericCell(rec.earned_national, true);
        const tdEarnN = makeNumericCell(rec.earned_wellness, false);
        const tdEarnW = makeNumericCell(rec.earned_local, false);

        // Total Used (L, N, W)
        const tdUsedL = makeNumericCell(rec.used_national, true);
        const tdUsedN = makeNumericCell(rec.used_wellness, false);
        const tdUsedW = makeNumericCell(rec.used_local, false);

        // Activities "View" button
        const tdAction = document.createElement("td");
        tdAction.className = "sc-action-cell";

        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "btn-sc-activities-view";
        viewBtn.textContent = "View";
        viewBtn.addEventListener("click", () => openActivitiesModal(rec));
        tdAction.appendChild(viewBtn);

        tr.append(
            tdEmpNo,
            tdName,
            tdRole,
            tdBalL,
            tdBalN,
            tdBalW,
            tdEarnL,
            tdEarnN,
            tdEarnW,
            tdUsedL,
            tdUsedN,
            tdUsedW,
            tdAction
        );

        return tr;
    }

    function makeNumericCell(val, isGroupStart) {
        const td = document.createElement("td");
        td.className = "sc-num-cell" + (isGroupStart ? " sc-num-group-start" : "");
        td.textContent = formatTwoDecimals(val);
        return td;
    }

    function renderPersonnelPagination(totalRecords, totalPages) {
        if (!personnelPagination) return;
        personnelPagination.replaceChildren();

        const info = document.createElement("span");
        info.className = "pagination-info";

        const showAll = personnelPerPage === "all";
        const start = totalRecords === 0
            ? 0
            : (showAll ? 1 : (personnelPage - 1) * personnelPerPage + 1);
        const end = showAll ? totalRecords : Math.min(personnelPage * personnelPerPage, totalRecords);

        info.textContent = `Showing ${start}–${end} of ${totalRecords} records`;

        const controls = document.createElement("div");
        controls.className = "pagination-controls";

        const perPageLabel = document.createElement("label");
        perPageLabel.textContent = "Rows per page: ";

        const perPageSelect = document.createElement("select");
        perPageSelect.className = "pagination-select";

        [5, 10, 20, "all"].forEach(amount => {
            const option = document.createElement("option");
            option.value = String(amount);
            option.textContent = amount === "all" ? "All" : String(amount);
            option.selected = personnelPerPage === amount;
            perPageSelect.appendChild(option);
        });

        perPageSelect.addEventListener("change", function () {
            personnelPerPage = this.value === "all" ? "all" : (Number(this.value) || 5);
            personnelPage = 1;
            renderPersonnelRecordsTable();
        });

        perPageLabel.appendChild(perPageSelect);
        controls.appendChild(perPageLabel);

        const prevBtn = createPaginationButton(
            "‹",
            personnelPage === 1,
            () => {
                personnelPage--;
                renderPersonnelRecordsTable();
            }
        );
        prevBtn.setAttribute("aria-label", "Previous page");
        controls.appendChild(prevBtn);

        for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
            const btn = createPaginationButton(
                String(pageNum),
                false,
                () => {
                    personnelPage = pageNum;
                    renderPersonnelRecordsTable();
                }
            );
            if (pageNum === personnelPage) {
                btn.classList.add("is-active");
                btn.setAttribute("aria-current", "page");
            }
            controls.appendChild(btn);
        }

        const nextBtn = createPaginationButton(
            "›",
            personnelPage === totalPages,
            () => {
                personnelPage++;
                renderPersonnelRecordsTable();
            }
        );
        nextBtn.setAttribute("aria-label", "Next page");
        controls.appendChild(nextBtn);

        personnelPagination.append(info, controls);
    }

    if (personnelSearchInput) {
        personnelSearchInput.addEventListener("input", () => {
            personnelPage = 1;
            renderPersonnelRecordsTable();
        });
    }

    // --------------------------------------------------
    // 4C. ACTIVITIES MODAL POPUP (When clicking "View")
    // --------------------------------------------------

    function setActiveActivitiesTab(tabKey) {
        const isDeducted = tabKey === "deducted";
        const tabEarned = document.getElementById("scActTabEarned");
        const tabDeducted = document.getElementById("scActTabDeducted");
        const panelEarned = document.getElementById("scActPanelEarned");
        const panelDeducted = document.getElementById("scActPanelDeducted");

        tabEarned?.classList.toggle("is-active", !isDeducted);
        tabEarned?.setAttribute("aria-selected", !isDeducted ? "true" : "false");
        tabDeducted?.classList.toggle("is-active", isDeducted);
        tabDeducted?.setAttribute("aria-selected", isDeducted ? "true" : "false");

        if (panelEarned) panelEarned.hidden = isDeducted;
        if (panelDeducted) panelDeducted.hidden = !isDeducted;
    }

    function wireActivitiesModal() {
        activitiesCloseBtn?.addEventListener("click", closeActivitiesModal);
        activitiesModalOverlay?.addEventListener("click", event => {
            if (event.target === activitiesModalOverlay) {
                closeActivitiesModal();
            }
        });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && activitiesModalOverlay?.classList.contains("is-open")) {
                closeActivitiesModal();
            }
        });

        document.getElementById("scActTabEarned")?.addEventListener("click", () => {
            setActiveActivitiesTab("earned");
        });
        document.getElementById("scActTabDeducted")?.addEventListener("click", () => {
            setActiveActivitiesTab("deducted");
        });
    }

    function closeActivitiesModal() {
        activitiesModalOverlay?.classList.remove("is-open");
        document.body.style.overflow = "";
    }

    async function openActivitiesModal(rec) {
        if (!activitiesModalOverlay || !activitiesModal) return;

        const deductionsTableBody = document.getElementById("scDeductionsTableBody");
        const earnedCountEl = document.getElementById("scActivitiesEarnedCount");
        const deductedCountEl = document.getElementById("scActivitiesDeductedCount");

        setActiveActivitiesTab("earned");

        if (activitiesEmployeeName) {
            activitiesEmployeeName.textContent = rec.employee_name || "—";
        }
        if (earnedCountEl) earnedCountEl.textContent = "0";
        if (deductedCountEl) deductedCountEl.textContent = "0";

        if (activitiesTableBody) {
            activitiesTableBody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align:center;padding:24px;color:#6b7280;">
                        Loading activities...
                    </td>
                </tr>
            `;
        }
        if (deductionsTableBody) {
            deductionsTableBody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align:center;padding:24px;color:#6b7280;">
                        Loading deduction history...
                    </td>
                </tr>
            `;
        }

        activitiesModalOverlay.classList.add("is-open");
        document.body.style.overflow = "hidden";
        activitiesModal.focus();

        const empId = Number(rec.employee_id || 0);
        if (empId <= 0) {
            renderActivitiesModalEmpty("No activities found for this employee.");
            renderDeductionsModalEmpty("No deduction history found for this employee.");
            return;
        }

        try {
            const result = await fetchJson(
                `${API.employeeActivities}?employee_id=${encodeURIComponent(empId)}`
            );

            const empInfo = result.data?.employee;
            if (empInfo && activitiesEmployeeName) {
                activitiesEmployeeName.textContent =
                    empInfo.employee_name || rec.employee_name || "—";
            }

            const activities = Array.isArray(result.data?.activities)
                ? result.data.activities
                : [];
            const deductions = Array.isArray(result.data?.deductions)
                ? result.data.deductions
                : [];

            if (earnedCountEl) earnedCountEl.textContent = String(activities.length);
            if (deductedCountEl) deductedCountEl.textContent = String(deductions.length);

            if (!activities.length) {
                renderActivitiesModalEmpty("No service credit activities recorded yet.");
            } else if (activitiesTableBody) {
                activitiesTableBody.replaceChildren();
                activities.forEach(act => {
                    const tr = document.createElement("tr");

                    const tdActivity = document.createElement("td");
                    tdActivity.textContent = act.activity_name || "—";

                    const tdDate = document.createElement("td");
                    tdDate.textContent = act.date_display || "—";

                    const tdCredits = document.createElement("td");
                    tdCredits.textContent = formatTwoDecimals(act.credit_amount);

                    const tdType = document.createElement("td");
                    tdType.textContent = act.credit_type || "—";

                    tr.append(tdActivity, tdDate, tdCredits, tdType);
                    activitiesTableBody.appendChild(tr);
                });
            }

            if (!deductions.length) {
                renderDeductionsModalEmpty("No approved leave deductions recorded yet.");
            } else if (deductionsTableBody) {
                deductionsTableBody.replaceChildren();
                deductions.forEach(ded => {
                    const tr = document.createElement("tr");

                    const tdActivity = document.createElement("td");
                    const mainLabel = document.createElement("span");
                    mainLabel.textContent = ded.activity_name || "Leave deduction";
                    tdActivity.appendChild(mainLabel);
                    if (ded.leave_type_name) {
                        const sub = document.createElement("span");
                        sub.className = "sc-deducted-sub";
                        sub.textContent = ded.leave_type_name;
                        tdActivity.appendChild(sub);
                    }

                    const tdDate = document.createElement("td");
                    tdDate.textContent = ded.date_display || "—";

                    const tdStatus = document.createElement("td");
                    const badge = document.createElement("span");
                    badge.className = "sc-deducted-badge";
                    badge.textContent = ded.status || "DEDUCTED";
                    tdStatus.appendChild(badge);

                    const tdCredits = document.createElement("td");
                    tdCredits.className = "sc-deducted-amount";
                    tdCredits.textContent = `-${formatTwoDecimals(ded.credit_amount)}`;

                    const tdType = document.createElement("td");
                    tdType.textContent = ded.credit_type || "—";

                    tr.append(tdActivity, tdDate, tdStatus, tdCredits, tdType);
                    deductionsTableBody.appendChild(tr);
                });
            }
        } catch (error) {
            console.error("Employee activities load error:", error);
            const msg = error.message || "Unable to load employee activities.";
            renderActivitiesModalEmpty(msg);
            renderDeductionsModalEmpty(msg);
        }
    }

    function renderActivitiesModalEmpty(message) {
        if (!activitiesTableBody) return;
        activitiesTableBody.replaceChildren();
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 4;
        td.style.cssText = "text-align:center;padding:24px;color:#9ca3af;font-style:italic;";
        td.textContent = message;
        tr.appendChild(td);
        activitiesTableBody.appendChild(tr);
    }

    function renderDeductionsModalEmpty(message) {
        const deductionsTableBody = document.getElementById("scDeductionsTableBody");
        if (!deductionsTableBody) return;
        deductionsTableBody.replaceChildren();
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 5;
        td.style.cssText = "text-align:center;padding:24px;color:#9ca3af;font-style:italic;";
        td.textContent = message;
        tr.appendChild(td);
        deductionsTableBody.appendChild(tr);
    }

    // --------------------------------------------------
    // 5. EXCEL FILE SELECTION & UPLOAD PREVIEW
    // --------------------------------------------------

    if (fileInput) {
        fileInput.addEventListener("change", () => {
            const file = fileInput.files[0];
            const isValid = file && /\.(xlsx|xls)$/i.test(file.name);

            if (fileNameDisplay) {
                fileNameDisplay.textContent = file
                    ? (isValid ? `Selected: ${file.name}` : "Unsupported format. Please select an .xlsx or .xls file.")
                    : "No file selected";
            }

            hideBanner();
        });
    }

    // --------------------------------------------------
    // 6. EXCEL ROW VALIDATION
    // --------------------------------------------------

    function isNonTeachingPersonnelType(personnelType) {
        const norm = String(personnelType || "").trim().toLowerCase();
        return norm === "non-teaching" || norm === "non teaching" || norm === "nt";
    }

    function findEmployeeByNumber(empNo) {
        const target = String(empNo || "").trim().toLowerCase();
        if (!target || !Array.isArray(employeesList) || !employeesList.length) return null;
        return employeesList.find(
            e => String(e.employee_number || "").trim().toLowerCase() === target
        ) || null;
    }

    function parsePositiveDecimalStrict(rawVal) {
        const str = String(rawVal ?? "").trim();
        if (!str) return { empty: true, valid: false, value: NaN };
        if (!/^\d+(\.\d+)?$/.test(str)) {
            return { empty: false, valid: false, value: NaN };
        }
        const num = Number(str);
        return {
            empty: false,
            valid: Number.isFinite(num) && num > 0,
            value: num
        };
    }

    /**
     * Per-field validation map for Service Credits (Data Preview & Manual Upload).
     * Returns { fieldResults: Record<string, {state, message}>, errors: string[] }.
     */
    function validateServiceCreditRowFields(row, options = {}) {
        const isManual = Boolean(options.isManual);
        const fieldResults = {};
        const errors = [];

        const empNoTrim = String(row.employee_number || "").trim();
        const matchedEmp = findEmployeeByNumber(empNoTrim);

        // Keep row metadata synced when employee number is edited inline
        if (matchedEmp) {
            row.employee_id = matchedEmp.employee_id;
            row.database_employee_name = matchedEmp.employee_name || row.database_employee_name || "";
            row.personnel_type = matchedEmp.personnel_type || row.personnel_type || "";
        }

        // 1. Employee Number
        if (!empNoTrim) {
            const msg = isManual ? "Please select an employee." : "Employee number is required.";
            fieldResults.employee_number = { state: "invalid", message: msg };
            errors.push(msg);
        } else if (employeesList.length > 0 && !matchedEmp) {
            const msg = "Employee number does not exist in the system.";
            fieldResults.employee_number = { state: "invalid", message: msg };
            errors.push(msg);
        } else if (employeesList.length === 0 && !row.employee_id && !isManual) {
            const msg = "Employee number does not exist in the system.";
            fieldResults.employee_number = { state: "invalid", message: msg };
            errors.push(msg);
        } else {
            fieldResults.employee_number = { state: "valid", message: "Valid" };
        }

        // 2. Employee Name (Preview table only)
        if (!isManual) {
            const empNameTrim = String(row.employee_name || "").trim();
            if (!empNameTrim) {
                const msg = "Employee name is required.";
                fieldResults.employee_name = { state: "invalid", message: msg };
                errors.push(msg);
            } else if (
                row.database_employee_name &&
                normalizeName(empNameTrim) !== normalizeName(row.database_employee_name)
            ) {
                const msg = "Employee name does not match the employee number.";
                fieldResults.employee_name = { state: "invalid", message: msg };
                errors.push(msg);
            } else {
                fieldResults.employee_name = { state: "valid", message: "Valid" };
            }
        }

        // 3. Name of Activity (must exist in active `activities` table)
        const actVal = String(row.name_of_activity || "").trim();
        if (!actVal) {
            const msg = "Activity is required.";
            fieldResults.name_of_activity = { state: "invalid", message: msg };
            errors.push(msg);
        } else if (
            availableActivities.length > 0 &&
            !availableActivities.some(a => String(a.activity_name || "").trim().toLowerCase() === actVal.toLowerCase())
        ) {
            const msg = "Select an active Activity from Reference Data.";
            fieldResults.name_of_activity = { state: "invalid", message: msg };
            errors.push(`Activity "${actVal}" is not in the active Activities list.`);
        } else {
            fieldResults.name_of_activity = { state: "valid", message: "Valid" };
        }

        // 4. Start Date
        const startValid = isValidDate(row.activity_start_date);
        if (!startValid) {
            const msg = "A valid start date is required.";
            fieldResults.activity_start_date = { state: "invalid", message: msg };
            errors.push(msg);
        } else {
            fieldResults.activity_start_date = { state: "valid", message: "Valid" };
        }

        // 5. End Date
        const endValid = isValidDate(row.activity_end_date);
        if (!endValid) {
            const msg = "A valid end date is required.";
            fieldResults.activity_end_date = { state: "invalid", message: msg };
            errors.push(msg);
        } else if (startValid && row.activity_end_date < row.activity_start_date) {
            const msg = "End date cannot be earlier than start date.";
            fieldResults.activity_end_date = { state: "invalid", message: msg };
            errors.push(msg);
        } else {
            fieldResults.activity_end_date = { state: "valid", message: "Valid" };
        }

        // 6. Service Credits (strict positive decimal/number)
        const parsedCredits = parsePositiveDecimalStrict(row.number_of_service_credits);
        if (parsedCredits.empty) {
            const msg = "Service credits is required.";
            fieldResults.number_of_service_credits = { state: "invalid", message: msg };
            errors.push(msg);
        } else if (!parsedCredits.valid) {
            const msg = "Numbers only — enter a value greater than 0 (e.g. 1.5).";
            fieldResults.number_of_service_credits = { state: "invalid", message: msg };
            errors.push(msg);
        } else {
            fieldResults.number_of_service_credits = { state: "valid", message: "Valid" };
        }

        // 7. Credit Type / Nature (dynamic from `service_credit_types`)
        const nature = String(row.nature_of_service_credits || "").trim().toUpperCase();
        const validCreditTypeKeys = availableCreditTypes.map(ct => String(ct.credit_type_name || "").trim().toUpperCase()).filter(Boolean);
        if (!nature || !validCreditTypeKeys.includes(nature)) {
            const msg = "Select a valid Service Credit Type.";
            fieldResults.nature_of_service_credits = { state: "invalid", message: msg };
            errors.push("Select a valid Service Credit Type from Reference Data.");
        } else {
            const resolvedPersonnelType = matchedEmp?.personnel_type || row.personnel_type || "";
            if (nature === "NATIONAL" && isNonTeachingPersonnelType(resolvedPersonnelType)) {
                const msg = "Non-Teaching personnel cannot receive National service credits.";
                fieldResults.nature_of_service_credits = { state: "invalid", message: msg };
                errors.push(msg);
            } else {
                fieldResults.nature_of_service_credits = { state: "valid", message: "Valid" };
            }

            if (nature === "WELLNESS" && parsedCredits.valid && parsedCredits.value > 5) {
                const msg = "Wellness service credits cannot exceed 5.00 credits per year.";
                fieldResults.number_of_service_credits = { state: "invalid", message: msg };
                errors.push(msg);
            }
        }

        return { fieldResults, errors };
    }

    function applyFieldValidationState(el, result, showValidText = false) {
        if (!el) return;
        el.classList.remove("is-field-valid", "is-field-invalid", "is-invalid");
        const parent = el.parentElement;
        let hint = parent ? parent.querySelector(".sc-field-hint") : null;

        if (!result || result.state === "neutral") {
            if (hint) hint.remove();
            return;
        }

        if (result.state === "invalid") {
            el.classList.add("is-field-invalid");
            if (!hint && parent) {
                hint = document.createElement("span");
                hint.className = "sc-field-hint";
                parent.appendChild(hint);
            }
            if (hint) {
                hint.className = "sc-field-hint is-invalid";
                hint.textContent = "✕ " + result.message;
            }
        } else if (result.state === "valid") {
            el.classList.add("is-field-valid");
            if (hint) {
                hint.remove();
            }
        }
    }

    function applyPreviewRowFieldStates(rowElement, row) {
        if (!rowElement || !row) return;
        const { fieldResults } = validateServiceCreditRowFields(row, { isManual: false });
        rowElement.querySelectorAll("[data-field]").forEach(el => {
            const f = el.dataset.field;
            applyFieldValidationState(el, fieldResults[f], false);
        });
    }

    function validateRow(row) {
        const { errors } = validateServiceCreditRowFields(row, { isManual: false });
        row.status = errors.length ? "invalid" : "valid";
        row.errors = errors;
        return errors;
    }

    function getValidationSummary() {
        let validCount = 0;
        let invalidCount = 0;

        previewRows.forEach(row => {
            validateRow(row);
            if (row.status === "valid") {
                validCount++;
            } else {
                invalidCount++;
            }
        });

        return {
            validCount,
            invalidCount,
            total: previewRows.length
        };
    }

    // --------------------------------------------------
    // 7. RENDER DATA PREVIEW TABLE (WITH EMPLOYEES-STYLE PAGINATION)
    // --------------------------------------------------

    function renderPreview() {
        if (!previewBody) return;

        const total = previewRows.length;

        if (!total) {
            previewBody.innerHTML = "";
            if (previewEmptyBox) previewEmptyBox.style.display = "block";
            if (previewTableWrap) previewTableWrap.style.display = "none";
            if (previewPagination) {
                previewPagination.style.display = "none";
                previewPagination.replaceChildren();
            }
            if (saveButton) saveButton.disabled = true;
            return;
        }

        if (previewEmptyBox) previewEmptyBox.style.display = "none";
        if (previewTableWrap) previewTableWrap.style.display = "block";
        if (previewPagination) previewPagination.style.display = "flex";

        previewRows.forEach(validateRow);

        const showAll = previewPerPage === "all";
        const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / previewPerPage));
        previewPage = showAll ? 1 : Math.min(Math.max(1, previewPage), totalPages);

        const startIdx = showAll ? 0 : (previewPage - 1) * previewPerPage;
        const endIdx = showAll ? total : Math.min(startIdx + previewPerPage, total);
        const visibleRows = previewRows.slice(startIdx, endIdx);

        previewBody.innerHTML = visibleRows.map((row, localIdx) => {
            const globalIndex = startIdx + localIdx;
            const rowClass = row.status === "valid" ? "sc-row-valid" : "sc-row-invalid";
            const statusClass = row.status === "valid" ? "sc-status-valid" : "sc-status-invalid";
            const natureUpper = String(row.nature_of_service_credits || "").toUpperCase();

            const errorsHtml = row.errors.length
                ? `
                    <ul class="sc-row-errors">
                        ${row.errors.map(error => `<li>${escapeHtml(error)}</li>`).join("")}
                    </ul>
                `
                : "";

            return `
                <tr class="${rowClass}" data-index="${globalIndex}">
                    <td>
                        <input
                            type="text"
                            class="sc-preview-input number"
                            data-field="employee_number"
                            value="${escapeHtml(row.employee_number)}"
                        >
                    </td>
                    <td>
                        <input
                            type="text"
                            class="sc-preview-input name"
                            data-field="employee_name"
                            value="${escapeHtml(row.employee_name)}"
                        >
                    </td>
                    <td>
                        <select
                            class="sc-preview-select activity"
                            data-field="name_of_activity"
                        >
                            ${buildActivityOptionsHtml(row.name_of_activity)}
                        </select>
                    </td>
                    <td>
                        <input
                            type="date"
                            class="sc-preview-input date"
                            data-field="activity_start_date"
                            value="${escapeHtml(row.activity_start_date)}"
                        >
                    </td>
                    <td>
                        <input
                            type="date"
                            class="sc-preview-input date"
                            data-field="activity_end_date"
                            value="${escapeHtml(row.activity_end_date)}"
                        >
                    </td>
                    <td>
                        <input
                            type="text"
                            inputmode="decimal"
                            class="sc-preview-input credit"
                            data-field="number_of_service_credits"
                            value="${escapeHtml(row.number_of_service_credits)}"
                        >
                    </td>
                    <td>
                        <select
                            class="sc-preview-select"
                            data-field="nature_of_service_credits"
                        >
                            ${buildCreditTypeOptionsHtml(natureUpper, "-- Select --")}
                        </select>
                    </td>
                    <td>
                        <span class="${statusClass}">
                            ${row.status === "valid" ? "Valid" : "Invalid"}
                        </span>
                        ${errorsHtml}
                    </td>
                    <td>
                        <button
                            type="button"
                            class="sc-remove-row"
                            data-action="remove"
                            title="Remove row"
                        >
                            Remove
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

        // Apply per-cell live red/green styling on all rendered preview rows
        previewBody.querySelectorAll("tr[data-index]").forEach(rowEl => {
            const idx = Number(rowEl.dataset.index);
            if (previewRows[idx]) {
                applyPreviewRowFieldStates(rowEl, previewRows[idx]);
            }
        });

        renderPreviewPagination(total, totalPages);
        updatePreviewSummary();
    }

    function renderPreviewPagination(totalRecords, totalPages) {
        if (!previewPagination) return;
        previewPagination.replaceChildren();

        const info = document.createElement("span");
        info.className = "pagination-info";

        const showAll = previewPerPage === "all";
        const start = totalRecords === 0
            ? 0
            : (showAll ? 1 : (previewPage - 1) * previewPerPage + 1);
        const end = showAll ? totalRecords : Math.min(previewPage * previewPerPage, totalRecords);

        info.textContent = `Showing ${start}–${end} of ${totalRecords} records`;

        const controls = document.createElement("div");
        controls.className = "pagination-controls";

        const perPageLabel = document.createElement("label");
        perPageLabel.textContent = "Rows per page: ";

        const perPageSelect = document.createElement("select");
        perPageSelect.className = "pagination-select";

        [5, 10, 20, "all"].forEach(amount => {
            const option = document.createElement("option");
            option.value = String(amount);
            option.textContent = amount === "all" ? "All" : String(amount);
            option.selected = previewPerPage === amount;
            perPageSelect.appendChild(option);
        });

        perPageSelect.addEventListener("change", function () {
            previewPerPage = this.value === "all" ? "all" : (Number(this.value) || 5);
            previewPage = 1;
            renderPreview();
        });

        perPageLabel.appendChild(perPageSelect);
        controls.appendChild(perPageLabel);

        const prevBtn = createPaginationButton(
            "‹",
            previewPage === 1,
            () => {
                previewPage--;
                renderPreview();
            }
        );
        prevBtn.setAttribute("aria-label", "Previous page");
        controls.appendChild(prevBtn);

        for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
            const btn = createPaginationButton(
                String(pageNum),
                false,
                () => {
                    previewPage = pageNum;
                    renderPreview();
                }
            );
            if (pageNum === previewPage) {
                btn.classList.add("is-active");
                btn.setAttribute("aria-current", "page");
            }
            controls.appendChild(btn);
        }

        const nextBtn = createPaginationButton(
            "›",
            previewPage === totalPages,
            () => {
                previewPage++;
                renderPreview();
            }
        );
        nextBtn.setAttribute("aria-label", "Next page");
        controls.appendChild(nextBtn);

        previewPagination.append(info, controls);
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

    function updatePreviewSummary() {
        const summary = getValidationSummary();

        if (saveButton) {
            saveButton.disabled = summary.total === 0 || summary.invalidCount > 0;
        }

        if (summary.invalidCount > 0) {
            showBanner(
                `${summary.invalidCount} of ${summary.total} record(s) need correction. Please review the highlighted rows.`,
                "error"
            );
        } else if (summary.total > 0) {
            showBanner(
                `All ${summary.validCount} record(s) passed validation. You may now click Upload & Save.`,
                "success"
            );
        }
    }

    // --------------------------------------------------
    // 8. PREVIEW TABLE EDITING AND ROW REMOVAL
    // --------------------------------------------------

    if (previewBody) {
        previewBody.addEventListener("input", event => {
            const fieldElement = event.target.closest("[data-field]");
            if (!fieldElement) return;

            const rowElement = fieldElement.closest("tr[data-index]");
            if (!rowElement) return;

            const index = Number(rowElement.dataset.index);
            const field = fieldElement.dataset.field;
            if (!previewRows[index]) return;

            previewRows[index][field] = fieldElement.value;
            validateRow(previewRows[index]);

            const row = previewRows[index];
            rowElement.classList.toggle("sc-row-valid", row.status === "valid");
            rowElement.classList.toggle("sc-row-invalid", row.status === "invalid");
            applyPreviewRowFieldStates(rowElement, row);

            const statusCell = rowElement.children[7];
            if (statusCell) {
                const statusClass = row.status === "valid" ? "sc-status-valid" : "sc-status-invalid";
                statusCell.innerHTML = `
                    <span class="${statusClass}">
                        ${row.status === "valid" ? "Valid" : "Invalid"}
                    </span>
                    ${row.errors.length
                        ? `<ul class="sc-row-errors">
                                ${row.errors.map(error => `<li>${escapeHtml(error)}</li>`).join("")}
                               </ul>`
                        : ""
                    }
                `;
            }

            updatePreviewSummary();
        });

        previewBody.addEventListener("change", event => {
            const fieldElement = event.target.closest("[data-field]");
            if (!fieldElement) return;

            const rowElement = fieldElement.closest("tr[data-index]");
            if (!rowElement) return;

            const index = Number(rowElement.dataset.index);
            const field = fieldElement.dataset.field;
            if (!previewRows[index]) return;

            previewRows[index][field] = fieldElement.value;
            validateRow(previewRows[index]);
            renderPreview();
        });

        previewBody.addEventListener("click", event => {
            const removeButton = event.target.closest('[data-action="remove"]');
            if (!removeButton) return;

            const rowElement = removeButton.closest("tr[data-index]");
            if (!rowElement) return;

            const index = Number(rowElement.dataset.index);
            previewRows.splice(index, 1);
            renderPreview();
            if (!previewRows.length) {
                hideBanner();
            }
        });
    }

    // --------------------------------------------------
    // 9. UPLOAD AND VALIDATE EXCEL FILE
    // --------------------------------------------------

    async function handleExcelUploadSubmit() {
        const file = fileInput?.files[0];

        if (!file) {
            if (fileInput) {
                fileInput.click();
            } else {
                showBanner("Please select an Excel file first.", "error");
            }
            return;
        }

        const extension = file.name.split(".").pop().toLowerCase();
        if (!["xlsx", "xls"].includes(extension)) {
            showBanner("Only .xlsx and .xls Excel files are supported.", "error");
            return;
        }

        const formData = new FormData(form);
        const originalHtml = uploadButton ? uploadButton.innerHTML : "";

        try {
            hideBanner();
            if (uploadButton) {
                uploadButton.disabled = true;
                uploadButton.textContent = "Uploading...";
            }

            const result = await fetchJson(API.upload, {
                method: "POST",
                body: formData
            });

            previewFileName = result.file_name || file.name;
            previewRows = result.rows || [];
            previewPage = 1;

            renderPreview();

            if (!previewRows.length) {
                showBanner("The uploaded file contains no records to preview.", "error");
                return;
            }

            const summary = getValidationSummary();
            showBanner(
                `Upload validation completed. ${summary.validCount} valid record(s), ${summary.invalidCount} invalid record(s).`,
                summary.invalidCount > 0 ? "error" : "success"
            );

        } catch (error) {
            console.error("Service Credits Upload Error:", error);
            previewRows = [];
            previewFileName = "";
            renderPreview();
            showBanner(error.message || "Unable to upload the Excel file.", "error");
        } finally {
            if (uploadButton) {
                uploadButton.disabled = false;
                uploadButton.innerHTML = originalHtml;
            }
        }
    }

    if (form) {
        form.addEventListener("submit", async event => {
            event.preventDefault();
            await handleExcelUploadSubmit();
        });
    }

    // --------------------------------------------------
    // 10. UPLOAD & SAVE (EXCEL DATA PREVIEW POSTING)
    // --------------------------------------------------

    if (saveButton) {
        saveButton.addEventListener("click", async () => {
            const summary = getValidationSummary();

            if (!summary.total) {
                showBanner("There are no records to post.", "error");
                return;
            }

            if (summary.invalidCount > 0) {
                showBanner("Please correct all invalid records before saving.", "error");
                return;
            }

            const confirmMsg = `Are you sure you want to Upload & Save ${summary.total} service-credit record(s)?`;
            const confirmed = window.PERSYSModal
                ? await window.PERSYSModal.confirm(
                    confirmMsg,
                    "Confirm Service Credits Upload",
                    "Upload & Save",
                    "Cancel"
                )
                : window.confirm(confirmMsg);
            if (!confirmed) return;

            const originalText = saveButton.textContent;
            try {
                saveButton.disabled = true;
                saveButton.textContent = "Saving...";

                const result = await fetchJson(API.post, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        file_name: previewFileName,
                        rows: previewRows
                    })
                });

                showBanner(
                    result.message || `${result.posted_count} record(s) successfully posted.`,
                    "success"
                );

                previewRows = [];
                previewFileName = "";
                renderPreview();

                if (form) form.reset();
                if (fileNameDisplay) fileNameDisplay.textContent = "No file selected";

                await loadSummary();
                window.PERSYSLiveSync?.notifyChange(["service_credits"]);
                if (window.PERSYSEmailQueue && typeof window.PERSYSEmailQueue.notifyQueued === "function") {
                    window.PERSYSEmailQueue.notifyQueued();
                }

            } catch (error) {
                console.error("Service Credits Posting Error:", error);
                showBanner(
                    error.message || "Unable to save and post service credits.",
                    "error"
                );
            } finally {
                saveButton.textContent = originalText;
                if (previewRows.length) {
                    updatePreviewSummary();
                } else {
                    saveButton.disabled = true;
                }
            }
        });
    }

    // --------------------------------------------------
    // 11. MANUAL UPLOAD (1 TO 5 ROWS MAX)
    // --------------------------------------------------

    function buildEmployeeOptionsHtml(selectedEmployeeNumber) {
        const defaultOpt = `<option value="">Select employee</option>`;
        const options = employeesList.map(emp => {
            const empNo = String(emp.employee_number || "");
            const empDbName = String(emp.employee_name || "");
            const label = String(emp.display_name || emp.employee_name || empNo);
            const selected = empNo && empNo === String(selectedEmployeeNumber || "") ? "selected" : "";
            return `<option value="${escapeHtml(empNo)}" data-employee-name="${escapeHtml(empDbName)}" ${selected}>${escapeHtml(label)}</option>`;
        });
        return defaultOpt + options.join("");
    }

    function renderManualUploadRows() {
        if (!manualRowsContainer) return;

        manualRowsContainer.innerHTML = manualRows.map((row, idx) => {
            const rowNum = idx + 1;
            const hasEmpNo = Boolean(row.employee_number);
            const empBadgeText = hasEmpNo ? row.employee_number : "Auto";
            const empBadgeClass = hasEmpNo
                ? "sc-manual-empno-badge has-value"
                : "sc-manual-empno-badge";
            const nature = String(row.nature_of_service_credits || "").toUpperCase();

            return `
                <div class="sc-manual-item-row" data-manual-index="${idx}" role="row">
                    <span class="sc-manual-row-index">${rowNum}.</span>

                    <div
                        class="${empBadgeClass}"
                        data-manual-empno-badge="${idx}"
                        title="${escapeHtml(empBadgeText)}"
                    >
                        ${escapeHtml(empBadgeText)}
                    </div>

                    <div>
                        <select
                            class="sc-manual-select"
                            data-manual-field="employee_number"
                            aria-label="Row ${rowNum} Employee Name"
                        >
                            ${buildEmployeeOptionsHtml(row.employee_number)}
                        </select>
                    </div>

                    <div>
                        <select
                            class="sc-manual-select"
                            data-manual-field="name_of_activity"
                            aria-label="Row ${rowNum} Name of Activity"
                        >
                            ${buildActivityOptionsHtml(row.name_of_activity)}
                        </select>
                    </div>

                    <div>
                        <input
                            type="date"
                            class="sc-manual-input"
                            data-manual-field="activity_start_date"
                            value="${escapeHtml(row.activity_start_date)}"
                            aria-label="Row ${rowNum} Start Date"
                        >
                    </div>

                    <div>
                        <input
                            type="date"
                            class="sc-manual-input"
                            data-manual-field="activity_end_date"
                            value="${escapeHtml(row.activity_end_date)}"
                            aria-label="Row ${rowNum} End Date"
                        >
                    </div>

                    <div>
                        <input
                            type="text"
                            inputmode="decimal"
                            class="sc-manual-input"
                            data-manual-field="number_of_service_credits"
                            placeholder="0.0"
                            value="${escapeHtml(row.number_of_service_credits)}"
                            aria-label="Row ${rowNum} Service Credits"
                        >
                    </div>

                    <div>
                        <select
                            class="sc-manual-select"
                            data-manual-field="nature_of_service_credits"
                            aria-label="Row ${rowNum} Credit Type"
                        >
                            ${buildCreditTypeOptionsHtml(nature, "Select type")}
                        </select>
                    </div>

                    <div>
                        <button
                            type="button"
                            class="btn-manual-remove"
                            data-manual-action="remove"
                            aria-label="Remove row ${rowNum}"
                        >
                            Remove
                        </button>
                    </div>
                </div>
            `;
        }).join("");

        if (manualAddArea) {
            if (manualRows.length >= MAX_MANUAL_ROWS) {
                manualAddArea.style.display = "none";
            } else {
                manualAddArea.style.display = "flex";
                if (manualNextRowIndex) {
                    manualNextRowIndex.textContent = `${manualRows.length + 1}.`;
                }
            }
        }

        // Restore live validation highlights for any already-filled manual fields
        manualRows.forEach((row, idx) => {
            const rowEl = manualRowsContainer.querySelector(`[data-manual-index="${idx}"]`);
            if (!rowEl) return;
            const { fieldResults } = validateServiceCreditRowFields(row, { isManual: true });
            rowEl.querySelectorAll("[data-manual-field]").forEach(el => {
                const f = el.dataset.manualField;
                if (String(row[f] || "").trim() !== "") {
                    applyFieldValidationState(el, fieldResults[f], true);
                }
            });
        });
    }

    function validateManualRowLive(rowEl, idx, targetField = null, forceAll = false) {
        if (!rowEl || !manualRows[idx]) return [];
        const row = manualRows[idx];
        const { fieldResults, errors } = validateServiceCreditRowFields(row, { isManual: true });

        if (forceAll) {
            rowEl.querySelectorAll("[data-manual-field]").forEach(el => {
                const f = el.dataset.manualField;
                applyFieldValidationState(el, fieldResults[f], true);
            });
            return errors;
        }

        // Validate the touched field plus any cross-dependent fields that already have a value
        const fieldsToCheck = new Set();
        if (targetField) fieldsToCheck.add(targetField);

        if (targetField === "employee_number" && String(row.nature_of_service_credits || "").trim() !== "") {
            fieldsToCheck.add("nature_of_service_credits");
        }
        if (targetField === "nature_of_service_credits" && String(row.number_of_service_credits || "").trim() !== "") {
            fieldsToCheck.add("number_of_service_credits");
        }
        if (targetField === "activity_start_date" && String(row.activity_end_date || "").trim() !== "") {
            fieldsToCheck.add("activity_end_date");
        }
        if (targetField === "activity_end_date" && String(row.activity_start_date || "").trim() !== "") {
            fieldsToCheck.add("activity_start_date");
        }

        fieldsToCheck.forEach(f => {
            const el = rowEl.querySelector(`[data-manual-field="${f}"]`);
            if (el) {
                applyFieldValidationState(el, fieldResults[f], true);
            }
        });

        return errors;
    }

    if (manualRowsContainer) {
        manualRowsContainer.addEventListener("change", event => {
            const fieldEl = event.target.closest("[data-manual-field]");
            if (!fieldEl) return;

            const rowEl = fieldEl.closest("[data-manual-index]");
            if (!rowEl) return;

            const idx = Number(rowEl.dataset.manualIndex);
            const field = fieldEl.dataset.manualField;
            if (!manualRows[idx]) return;

            hideManualBanner();

            if (field === "employee_number") {
                const selectedEmpNo = fieldEl.value;
                const selectedOption = fieldEl.options[fieldEl.selectedIndex];
                const empDbName = selectedOption?.dataset?.employeeName || "";

                manualRows[idx].employee_number = selectedEmpNo;
                manualRows[idx].employee_name = empDbName;

                const badgeEl = rowEl.querySelector(`[data-manual-empno-badge="${idx}"]`);
                if (badgeEl) {
                    badgeEl.textContent = selectedEmpNo || "Auto";
                    badgeEl.title = selectedEmpNo || "Auto";
                    badgeEl.classList.toggle("has-value", Boolean(selectedEmpNo));
                }
            } else {
                manualRows[idx][field] = fieldEl.value;
            }

            validateManualRowLive(rowEl, idx, field, false);
        });

        manualRowsContainer.addEventListener("input", event => {
            const fieldEl = event.target.closest("[data-manual-field]");
            if (!fieldEl) return;

            const rowEl = fieldEl.closest("[data-manual-index]");
            if (!rowEl) return;

            const idx = Number(rowEl.dataset.manualIndex);
            const field = fieldEl.dataset.manualField;
            if (!manualRows[idx] || field === "employee_number") return;

            manualRows[idx][field] = fieldEl.value;
            validateManualRowLive(rowEl, idx, field, false);
        });

        manualRowsContainer.addEventListener("blur", event => {
            const fieldEl = event.target.closest("[data-manual-field]");
            if (!fieldEl) return;

            const rowEl = fieldEl.closest("[data-manual-index]");
            if (!rowEl) return;

            const idx = Number(rowEl.dataset.manualIndex);
            const field = fieldEl.dataset.manualField;
            if (!manualRows[idx]) return;

            validateManualRowLive(rowEl, idx, field, false);
        }, true);

        manualRowsContainer.addEventListener("click", event => {
            const removeBtn = event.target.closest('[data-manual-action="remove"]');
            if (!removeBtn) return;

            const rowEl = removeBtn.closest("[data-manual-index]");
            if (!rowEl) return;

            const idx = Number(rowEl.dataset.manualIndex);
            hideManualBanner();

            if (manualRows.length <= 1) {
                manualRows[0] = createEmptyManualRow();
            } else {
                manualRows.splice(idx, 1);
            }

            renderManualUploadRows();
        });
    }

    if (btnAddManualPersonnel) {
        btnAddManualPersonnel.addEventListener("click", () => {
            hideManualBanner();

            if (manualRows.length >= MAX_MANUAL_ROWS) {
                showManualBanner("You can only add up to 5 personnel rows at a time.", "error");
                return;
            }

            manualRows.push(createEmptyManualRow());
            renderManualUploadRows();
        });
    }

    if (btnSubmitManualUpload) {
        btnSubmitManualUpload.addEventListener("click", async () => {
            hideManualBanner();

            const rowErrors = [];
            let firstInvalidControl = null;

            manualRows.forEach((row, idx) => {
                const rowNum = idx + 1;
                const rowEl = manualRowsContainer?.querySelector(`[data-manual-index="${idx}"]`);
                const errs = validateManualRowLive(rowEl, idx, null, true);
                errs.forEach(msg => rowErrors.push(`Row ${rowNum}: ${msg}`));
                if (!firstInvalidControl && rowEl) {
                    firstInvalidControl = rowEl.querySelector(".is-field-invalid");
                }
            });

            if (rowErrors.length > 0) {
                showManualBanner(rowErrors[0], "error");
                if (firstInvalidControl) firstInvalidControl.focus();
                return;
            }

            const manualConfirmMsg = `Are you sure you want to upload ${manualRows.length} manual service credit record(s)?`;
            const confirmed = window.PERSYSModal
                ? await window.PERSYSModal.confirm(
                    manualConfirmMsg,
                    "Confirm Manual Upload",
                    "Upload",
                    "Cancel"
                )
                : window.confirm(manualConfirmMsg);
            if (!confirmed) return;

            const originalText = btnSubmitManualUpload.textContent;
            try {
                btnSubmitManualUpload.disabled = true;
                btnSubmitManualUpload.textContent = "Uploading...";

                const result = await fetchJson(API.post, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        file_name: "Manual Upload",
                        rows: manualRows
                    })
                });

                showManualBanner(
                    result.message || `${result.posted_count} manual service credit record(s) uploaded.`,
                    "success"
                );

                manualRows = [createEmptyManualRow()];
                renderManualUploadRows();

                // Reload summary & Personnel Service Credits Records in real time
                await loadSummary();
                window.PERSYSLiveSync?.notifyChange(["service_credits"]);
                if (window.PERSYSEmailQueue && typeof window.PERSYSEmailQueue.notifyQueued === "function") {
                    window.PERSYSEmailQueue.notifyQueued();
                }

            } catch (error) {
                console.error("Manual Service Credits Upload Error:", error);
                showManualBanner(
                    error.message || "Unable to upload manual service credits.",
                    "error"
                );
            } finally {
                btnSubmitManualUpload.disabled = false;
                btnSubmitManualUpload.textContent = originalText;
            }
        });
    }

    // --------------------------------------------------
    // 12. INITIAL PAGE LOAD
    // --------------------------------------------------

    window.PERSYSAdminGuard?.ready?.then(authorized => {
        if (!authorized) return;

        const pFlags = window.PERSYSAdminGuard.getPrincipalFeatures?.() || {};
        if (pFlags.is_principal && pFlags.can_upload_service_credits === false) {
            activatePrincipalServiceCreditsMode();
            return;
        }

        renderManualUploadRows();
        wireActivitiesModal();
        loadServiceCreditLookups();
        loadSummary();

        // Real-time live sync for Personnel Service Credits Records summary (never touches Data Preview drafts)
        window.PERSYSLiveSync?.subscribe(["service_credits", "leave_requests"], async () => {
            await loadSummary();
            window.PERSYSLiveSync.flashElement("#personnelRecordsSection");
        });
    });

    async function activatePrincipalServiceCreditsMode() {
        const topbarTitle = document.querySelector(".topbar-title");
        if (topbarTitle) topbarTitle.textContent = "Service Credits";

        document.querySelectorAll(".sc-top-overview-grid, .sc-preview-card, .sc-manual-card, #personnelRecordsSection").forEach(el => {
            el.style.display = "none";
        });

        const principalView = document.getElementById("principalServiceCreditsView");
        if (principalView) {
            principalView.hidden = false;
            principalView.style.display = "flex";
        }

        const USER_SC_API = `${API_BASE}/user/serviceCredits.php`;
        let allTx = [];
        let filteredTx = [];
        let pPage = 1;
        let pPerPage = 5;

        const searchEl = document.getElementById("pScSearchInput");
        const typeEl = document.getElementById("pScCreditTypeFilter");
        const statusEl = document.getElementById("pScStatusFilter");

        searchEl?.addEventListener("input", applyPrincipalScFilters);
        typeEl?.addEventListener("change", applyPrincipalScFilters);
        statusEl?.addEventListener("change", applyPrincipalScFilters);

        async function loadPrincipalServiceCredits(preservePage = false) {
            try {
                const savedPage = pPage;
                const result = await fetchJson(USER_SC_API, { method: "GET" });
                const data = result.data || {};
                allTx = Array.isArray(data.transactions) ? data.transactions : [];

                let natEarned = 0, natUsed = 0;
                let welEarned = 0, welUsed = 0;
                let locEarned = 0, locUsed = 0;

                allTx.forEach(t => {
                    const amt = Number(t.credit_amount ?? 0) || 0;
                    const isEarned = String(t.transaction_type || "").toUpperCase() === "EARNED";
                    const cName = String(t.credit_type_name || "").toUpperCase();
                    const cId = Number(t.credit_type_id || 0);

                    if (cName === "NATIONAL" || cId === 2) {
                        if (isEarned) natEarned += amt; else natUsed += amt;
                    } else if (cName === "WELLNESS" || cId === 3) {
                        if (isEarned) welEarned += amt; else welUsed += amt;
                    } else if (cName === "LOCAL" || cId === 1) {
                        if (isEarned) locEarned += amt; else locUsed += amt;
                    }
                });

                const setTxt = (id, val) => {
                    const el = document.getElementById(id);
                    if (el) el.textContent = Number(val || 0).toFixed(2);
                };

                setTxt("pScNationalBal", data.total_national_credits ?? (natEarned - natUsed));
                setTxt("pScNationalEarned", natEarned);
                setTxt("pScNationalUsed", natUsed);

                setTxt("pScWellnessBal", data.total_wellness_credits ?? (welEarned - welUsed));
                setTxt("pScWellnessEarned", welEarned);
                setTxt("pScWellnessUsed", welUsed);

                setTxt("pScLocalBal", data.total_local_credits ?? (locEarned - locUsed));
                setTxt("pScLocalEarned", locEarned);
                setTxt("pScLocalUsed", locUsed);

                applyPrincipalScFilters();
                if (preservePage) {
                    pPage = savedPage;
                    if (typeof renderPrincipalScPage === "function") renderPrincipalScPage();
                }
            } catch (err) {
                console.error("Principal service credits load error:", err);
            }
        }

        await loadPrincipalServiceCredits(false);

        window.PERSYSLiveSync?.subscribe(["service_credits", "leave_requests"], async () => {
            const before = {
                local: document.getElementById("pScLocalBal")?.textContent,
                national: document.getElementById("pScNationalBal")?.textContent,
                wellness: document.getElementById("pScWellnessBal")?.textContent
            };
            await loadPrincipalServiceCredits(true);
            [
                ["local", "pScLocalBal"],
                ["national", "pScNationalBal"],
                ["wellness", "pScWellnessBal"]
            ].forEach(([key, id]) => {
                const el = document.getElementById(id);
                if (el && el.textContent !== before[key]) {
                    window.PERSYSLiveSync.flashElement(el.closest(".p-sc-card, .sc-balance-card") || el);
                }
            });
        });

        function applyPrincipalScFilters() {
            const q = (searchEl?.value || "").trim().toLowerCase();
            const typeVal = (typeEl?.value || "all").toLowerCase();
            const statusVal = (statusEl?.value || "all").toLowerCase();

            filteredTx = allTx.filter(t => {
                const cType = String(t.credit_type_name || "").toLowerCase();
                const st = String(t.transaction_type || "").toLowerCase();
                const act = String(t.activity_name || "").toLowerCase();
                const dt = String(t.activity_start_date || t.created_at || "").toLowerCase();

                if (typeVal !== "all" && cType !== typeVal) return false;
                if (statusVal !== "all" && st !== statusVal) return false;
                if (q && !act.includes(q) && !cType.includes(q) && !dt.includes(q) && !st.includes(q)) return false;
                return true;
            });

            pPage = 1;
            renderPrincipalScTable();
        }

        function renderPrincipalScTable() {
            const tbody = document.getElementById("pScHistoryTableBody");
            const pagEl = document.getElementById("pScHistoryPagination");
            if (!tbody) return;

            tbody.replaceChildren();
            const total = filteredTx.length;
            const showAll = pPerPage === "all";
            const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / pPerPage));
            pPage = showAll ? 1 : Math.min(Math.max(1, pPage), totalPages);

            if (total === 0) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px;color:#9ca3af;font-style:italic;">No service credit history records found.</td></tr>`;
                if (pagEl) pagEl.innerHTML = "";
                return;
            }

            const start = showAll ? 0 : (pPage - 1) * pPerPage;
            const slice = showAll ? filteredTx : filteredTx.slice(start, start + pPerPage);

            slice.forEach(t => {
                const tr = document.createElement("tr");
                const rawDate = String(t.activity_start_date || t.created_at || "").slice(0, 10);
                const parts = rawDate.split("-");
                const fmtDate = parts.length === 3 ? `${parts[1]}/${parts[2]}/${parts[0]}` : rawDate;

                const isEarned = String(t.transaction_type || "").toUpperCase() === "EARNED";
                const badgeClass = isEarned ? "p-sc-badge is-earned" : "p-sc-badge is-deducted";
                const badgeText = isEarned ? "EARNED" : "DEDUCTED";

                tr.innerHTML = `
                    <td>${escapeHtml(fmtDate)}</td>
                    <td>${escapeHtml(t.credit_type_name || "—")}</td>
                    <td>${escapeHtml(t.activity_name || "—")}</td>
                    <td><span class="${badgeClass}">${badgeText}</span></td>
                    <td style="text-align:right;font-weight:700;">${Number(t.credit_amount ?? 0).toFixed(2)}</td>
                `;
                tbody.appendChild(tr);
            });

            renderPerPagePagination({
                container: pagEl,
                totalItems: total,
                currentPage: pPage,
                perPage: pPerPage,
                onPageChange: nextP => { pPage = nextP; renderPrincipalScTable(); },
                onPerPageChange: nextSize => { pPerPage = nextSize; pPage = 1; renderPrincipalScTable(); }
            });
        }

        function renderPerPagePagination({ container, totalItems, currentPage, perPage, onPageChange, onPerPageChange }) {
            if (!container) return;
            container.replaceChildren();
            if (totalItems === 0) return;

            const showAll = perPage === "all";
            const totalPages = showAll ? 1 : Math.max(1, Math.ceil(totalItems / perPage));
            const start = showAll ? 1 : (currentPage - 1) * perPage + 1;
            const end = showAll ? totalItems : Math.min(currentPage * perPage, totalItems);

            const info = document.createElement("span");
            info.className = "pagination-info";
            info.textContent = `Showing ${start}–${end} of ${totalItems} records`;

            const controls = document.createElement("div");
            controls.className = "pagination-controls";

            const perPageLabel = document.createElement("label");
            perPageLabel.textContent = "Rows per page: ";

            const perPageSelect = document.createElement("select");
            perPageSelect.className = "pagination-select";
            perPageSelect.setAttribute("aria-label", "Rows per page");

            [5, 10, 20, "all"].forEach(amount => {
                const option = document.createElement("option");
                option.value = String(amount);
                option.textContent = amount === "all" ? "All" : String(amount);
                option.selected = perPage === amount;
                perPageSelect.appendChild(option);
            });

            perPageSelect.addEventListener("change", function () {
                onPerPageChange(this.value === "all" ? "all" : (Number(this.value) || 5));
            });

            perPageLabel.appendChild(perPageSelect);
            controls.appendChild(perPageLabel);

            const prevBtn = createPaginationButton("‹", currentPage <= 1, () => onPageChange(currentPage - 1));
            prevBtn.setAttribute("aria-label", "Previous page");
            controls.appendChild(prevBtn);

            for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
                const btn = createPaginationButton(String(pageNum), false, () => onPageChange(pageNum));
                if (pageNum === currentPage) {
                    btn.classList.add("is-active");
                    btn.setAttribute("aria-current", "page");
                }
                controls.appendChild(btn);
            }

            const nextBtn = createPaginationButton("›", currentPage >= totalPages, () => onPageChange(currentPage + 1));
            nextBtn.setAttribute("aria-label", "Next page");
            controls.appendChild(nextBtn);

            container.append(info, controls);
        }
    }
});
