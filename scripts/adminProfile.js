/* ============================================================
   PERSYS — Admin Profile & Self-Edit Profile Modal
   Loads and updates the logged-in administrator's own
   Personal Information, Employee Information, and Account Information.
   ============================================================ */

document.addEventListener("DOMContentLoaded", async () => {
    const authorized = await window.PERSYSAdminGuard.ready;
    if (!authorized) {
        return;
    }

    const PROFILE_API_URL =
        `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/profile.php`;
    const UPDATE_PROFILE_API_URL =
        `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/updateProfile.php`;
    const UPDATE_MEDIA_API_URL =
        `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/updateProfileMedia.php`;

    const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
    const MAX_BANNER_BYTES = 5 * 1024 * 1024; // 5 MB
    const ALLOWED_MIMES = ["image/jpeg", "image/png", "image/webp"];

    let currentProfileData = null;
    let avatarObjectUrl = null;
    let bannerObjectUrl = null;

    const byId = (id) => document.getElementById(id);

    function setText(id, value, fallback = "—") {
        const element = byId(id);
        if (!element) return;
        element.textContent =
            value === null || value === undefined || value === ""
                ? fallback
                : String(value);
    }

    function formatDate(value) {
        if (!value) {
            return "None";
        }
        const parts = String(value).slice(0, 10).split("-");
        if (parts.length !== 3) {
            return value;
        }
        const [year, month, day] = parts;
        return `${month}/${day}/${year.slice(-2)}`;
    }

    function renderProfileToPage(profile) {
        currentProfileData = profile;

        // Personal Information
        setText("profileLastName", profile.last_name);
        setText("profileFirstName", profile.first_name);
        setText("profileMiddleName", profile.middle_name);

        // Employee Information
        setText("profilePlantillaItem", profile.plantilla_item_number);
        setText("profilePosition", profile.position);
        setText("profileSalaryGrade", profile.salary_grade);
        setText("profileStepIncrement", profile.step_increment);
        setText(
            "profileAppointmentDate",
            formatDate(profile.date_original_appointment)
        );
        setText(
            "profileLastPromotion",
            formatDate(profile.date_last_promotion)
        );
        setText("profileEmployeeNumber", profile.employee_number);

        // Account Information
        setText("profileDepEdEmail", profile.deped_email);
        setText("profileUsername", profile.username);

        // Sidebar information
        setText("profileSidebarName", profile.username);
        setText("profileSidebarRole", profile.role_name);

        // Hero Banner
        const fullName = [
            profile.first_name,
            profile.middle_name,
            profile.last_name
        ]
            .filter((value) => value && String(value).trim())
            .join(" ");

        setText("profileFullName", fullName);
        setText("profileHeroPosition", profile.position);
        setText("profileAccountRole", profile.role_name);

        const initials = [profile.first_name, profile.last_name]
            .filter(Boolean)
            .map((name) => String(name).trim().charAt(0).toUpperCase())
            .join("") || "A";

        renderHeroMedia(profile, initials);

        const statusElement = byId("profileAccountStatus");
        if (statusElement) {
            const rawStatus = profile.is_active;
            statusElement.classList.remove("is-active", "is-inactive");

            if (rawStatus === 1 || rawStatus === "1" || rawStatus === true) {
                statusElement.textContent = "Active";
                statusElement.classList.add("is-active");
            } else if (rawStatus === 0 || rawStatus === "0" || rawStatus === false) {
                statusElement.textContent = "Inactive";
                statusElement.classList.add("is-inactive");
            } else {
                statusElement.textContent = "Active";
                statusElement.classList.add("is-active");
            }
        }
    }

    function getMediaUrl(type, version) {
        const v = version ? `&v=${encodeURIComponent(String(version))}` : "";
        return `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/profileMedia.php?type=${type}${v}`;
    }

    function getProfileInitials(profile) {
        if (!profile) return "A";
        return (
            [profile.first_name, profile.last_name]
                .filter(Boolean)
                .map((name) => String(name).trim().charAt(0).toUpperCase())
                .join("") || "A"
        );
    }

    function renderAvatarIntoElement(el, imgUrl, fallbackInitials) {
        if (!el) return;
        el.replaceChildren();
        if (imgUrl) {
            const img = document.createElement("img");
            img.className = "profile-hero-avatar-img";
            img.alt = "Profile photo";
            img.onerror = () => {
                el.replaceChildren();
                el.textContent = fallbackInitials;
            };
            img.src = imgUrl;
            el.appendChild(img);
        } else {
            el.textContent = fallbackInitials;
        }
    }

    function renderHeroMedia(profile, initials) {
        const avatarEl = byId("profileAvatarInitials");
        const heroEl = document.querySelector(".profile-content .profile-hero");
        const hasPic = Boolean(profile.has_profile_picture);
        const hasBanner = Boolean(profile.has_profile_banner);
        const version = profile.media_version || Date.now();

        renderAvatarIntoElement(
            avatarEl,
            hasPic ? getMediaUrl("avatar", version) : null,
            initials
        );

        if (heroEl) {
            if (hasBanner) {
                const bannerUrl = getMediaUrl("banner", version);
                heroEl.style.backgroundImage =
                    `linear-gradient(90deg, rgba(37, 0, 68, 0.78) 0%, rgba(75, 8, 125, 0.48) 55%, rgba(75, 8, 125, 0.12) 100%), url("${bannerUrl}")`;
            } else {
                heroEl.style.backgroundImage = "";
            }
        }

        if (window.PERSYSProfileMedia?.applySidebarAvatar) {
            window.PERSYSProfileMedia.applySidebarAvatar(profile);
        }
    }

    async function loadAdminProfile() {
        try {
            let response;
            try {
                response = await fetch(PROFILE_API_URL, {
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
            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || "Unable to load profile information."
                );
            }

            renderProfileToPage(result.data.profile);
        } catch (error) {
            console.error("Admin profile loading error:", error);
            const message =
                error.message === "Failed to fetch"
                    ? "Unable to connect to the profile API. Check XAMPP and the API URL."
                    : error.message;

            const errorElement = byId("profileError");
            if (errorElement) {
                errorElement.textContent = message;
                errorElement.hidden = false;
            } else {
                alert(message);
            }
        }
    }

    /* ═══════════════════════════════════════════════════════════════
       EDIT PROFILE MODAL WIRING
    ═══════════════════════════════════════════════════════════════ */

    const modalOverlay = byId("editProfileModalOverlay");
    const editForm = byId("editProfileForm");
    const openBtn = byId("btnOpenEditProfile");
    const closeXBtn = byId("btnCloseEditProfileX");
    const cancelBtn = byId("btnCancelEditProfile");
    const saveBtn = byId("btnSaveEditProfile");
    const noticeEl = byId("editProfileFormNotice");

    const avatarInput = byId("ep_profile_picture");
    const bannerInput = byId("ep_banner_image");
    const removeAvatarInput = byId("ep_remove_profile_picture");
    const removeBannerInput = byId("ep_remove_banner_image");
    const avatarPreviewEl = byId("epAvatarPreview");
    const bannerPreviewEl = byId("epBannerPreview");
    const bannerBadgeEl = byId("epBannerPreviewBadge");
    const resetAvatarBtn = byId("btnResetProfilePicture");
    const resetBannerBtn = byId("btnResetBannerImage");

    function revokeMediaPreviews() {
        if (avatarObjectUrl) {
            URL.revokeObjectURL(avatarObjectUrl);
            avatarObjectUrl = null;
        }
        if (bannerObjectUrl) {
            URL.revokeObjectURL(bannerObjectUrl);
            bannerObjectUrl = null;
        }
    }

    function syncModalMediaPreviews() {
        const p = currentProfileData || {};
        const initials = getProfileInitials(p);
        const version = p.media_version || Date.now();

        const avatarFile = avatarInput?.files?.[0] || null;
        const removeAvatar = removeAvatarInput?.value === "1";

        if (avatarFile && avatarObjectUrl) {
            renderAvatarIntoElement(avatarPreviewEl, avatarObjectUrl, initials);
            if (resetAvatarBtn) resetAvatarBtn.disabled = false;
        } else if (!removeAvatar && p.has_profile_picture) {
            renderAvatarIntoElement(avatarPreviewEl, getMediaUrl("avatar", version), initials);
            if (resetAvatarBtn) resetAvatarBtn.disabled = false;
        } else {
            renderAvatarIntoElement(avatarPreviewEl, null, initials);
            if (resetAvatarBtn) resetAvatarBtn.disabled = !p.has_profile_picture && !avatarFile;
        }

        const bannerFile = bannerInput?.files?.[0] || null;
        const removeBanner = removeBannerInput?.value === "1";

        if (bannerPreviewEl) {
            if (bannerFile && bannerObjectUrl) {
                bannerPreviewEl.style.backgroundImage =
                    `linear-gradient(90deg, rgba(37, 0, 68, 0.84) 0%, rgba(75, 8, 125, 0.62) 55%, rgba(75, 8, 125, 0.22) 100%), url("${bannerObjectUrl}")`;
                if (bannerBadgeEl) bannerBadgeEl.textContent = "New Banner Selected";
                if (resetBannerBtn) resetBannerBtn.disabled = false;
            } else if (!removeBanner && p.has_profile_banner) {
                const bannerUrl = getMediaUrl("banner", version);
                bannerPreviewEl.style.backgroundImage =
                    `linear-gradient(90deg, rgba(37, 0, 68, 0.84) 0%, rgba(75, 8, 125, 0.62) 55%, rgba(75, 8, 125, 0.22) 100%), url("${bannerUrl}")`;
                if (bannerBadgeEl) bannerBadgeEl.textContent = "Custom Banner";
                if (resetBannerBtn) resetBannerBtn.disabled = false;
            } else {
                bannerPreviewEl.style.backgroundImage = "";
                if (bannerBadgeEl) bannerBadgeEl.textContent = "Default Banner";
                if (resetBannerBtn) resetBannerBtn.disabled = !p.has_profile_banner && !bannerFile;
            }
        }
    }

    avatarInput?.addEventListener("change", () => {
        clearModalNotice();
        const file = avatarInput.files?.[0];
        if (avatarObjectUrl) {
            URL.revokeObjectURL(avatarObjectUrl);
            avatarObjectUrl = null;
        }
        if (!file) {
            syncModalMediaPreviews();
            return;
        }
        if (!ALLOWED_MIMES.includes(file.type)) {
            showModalNotice("error", "Profile Picture must be a JPG, PNG, or WebP image.");
            avatarInput.value = "";
            syncModalMediaPreviews();
            return;
        }
        if (file.size > MAX_AVATAR_BYTES) {
            showModalNotice("error", "Profile Picture must be 2 MB or smaller.");
            avatarInput.value = "";
            syncModalMediaPreviews();
            return;
        }
        if (removeAvatarInput) removeAvatarInput.value = "0";
        avatarObjectUrl = URL.createObjectURL(file);
        syncModalMediaPreviews();
    });

    bannerInput?.addEventListener("change", () => {
        clearModalNotice();
        const file = bannerInput.files?.[0];
        if (bannerObjectUrl) {
            URL.revokeObjectURL(bannerObjectUrl);
            bannerObjectUrl = null;
        }
        if (!file) {
            syncModalMediaPreviews();
            return;
        }
        if (!ALLOWED_MIMES.includes(file.type)) {
            showModalNotice("error", "Profile Banner must be a JPG, PNG, or WebP image.");
            bannerInput.value = "";
            syncModalMediaPreviews();
            return;
        }
        if (file.size > MAX_BANNER_BYTES) {
            showModalNotice("error", "Profile Banner must be 5 MB or smaller.");
            bannerInput.value = "";
            syncModalMediaPreviews();
            return;
        }
        if (removeBannerInput) removeBannerInput.value = "0";
        bannerObjectUrl = URL.createObjectURL(file);
        syncModalMediaPreviews();
    });

    resetAvatarBtn?.addEventListener("click", () => {
        clearModalNotice();
        if (avatarInput) avatarInput.value = "";
        if (avatarObjectUrl) {
            URL.revokeObjectURL(avatarObjectUrl);
            avatarObjectUrl = null;
        }
        if (removeAvatarInput) removeAvatarInput.value = "1";
        syncModalMediaPreviews();
    });

    resetBannerBtn?.addEventListener("click", () => {
        clearModalNotice();
        if (bannerInput) bannerInput.value = "";
        if (bannerObjectUrl) {
            URL.revokeObjectURL(bannerObjectUrl);
            bannerObjectUrl = null;
        }
        if (removeBannerInput) removeBannerInput.value = "1";
        syncModalMediaPreviews();
    });

    const profilePasswordMeter = window.PERSYSPasswordHelper
        ? window.PERSYSPasswordHelper.attach({
              passwordInput: byId("ep_new_password"),
              confirmInput: byId("ep_confirm_password")
          })
        : null;

    function showModalNotice(type, message) {
        if (!noticeEl) return;
        noticeEl.textContent = message;
        noticeEl.className = `profile-modal-notice ${
            type === "success" ? "is-success" : "is-error"
        }`;
        noticeEl.hidden = false;
    }

    function clearModalNotice() {
        if (!noticeEl) return;
        noticeEl.textContent = "";
        noticeEl.hidden = true;
    }

    const LOOKUPS_API_URL =
        `${window.PERSYS_CONFIG.API_BASE_URL}/api/admin/lookups.php?exclude_self=1`;

    let cachedProfilePositions = [];
    let profileTakenSets = {
        employee_numbers: new Set(),
        deped_emails: new Set(),
        plantilla_numbers: new Set(),
        usernames: new Set()
    };

    async function loadProfilePositionsLookup() {
        const posSelect = byId("ep_position_id");
        if (!posSelect) return;
        try {
            const res = await fetch(LOOKUPS_API_URL, {
                method: "GET",
                credentials: "include",
                cache: "no-store",
                headers: { Accept: "application/json" }
            });
            if (!res.ok) return;
            const json = await res.json().catch(() => null);
            const list = Array.isArray(json?.data?.positions) ? json.data.positions : [];
            cachedProfilePositions = list;

            const taken = json?.data?.taken_identifiers || {};
            profileTakenSets = {
                employee_numbers: new Set((taken.employee_numbers || []).map((v) => String(v).trim().toLowerCase())),
                deped_emails: new Set((taken.deped_emails || []).map((v) => String(v).trim().toLowerCase())),
                plantilla_numbers: new Set((taken.plantilla_numbers || []).map((v) => String(v).trim().toUpperCase())),
                usernames: new Set((taken.usernames || []).map((v) => String(v).trim().toLowerCase()))
            };

            const currentVal = posSelect.value;
            posSelect.innerHTML = '<option value="">-- Select Position --</option>';
            list.forEach((pos) => {
                const opt = document.createElement("option");
                opt.value = String(pos.position_id);
                opt.textContent = pos.plantilla_code
                    ? `${pos.position_name} (${pos.plantilla_code})`
                    : pos.position_name;
                opt.dataset.code = String(pos.plantilla_code || "").toUpperCase();
                posSelect.appendChild(opt);
            });
            if (currentVal) posSelect.value = currentVal;
        } catch (err) {
            console.error("Failed to load positions lookup:", err);
        }
    }

    function clearProfileFieldValidation() {
        if (!editForm) return;
        editForm.querySelectorAll("input, select").forEach((el) => {
            el.classList.remove("is-field-valid", "is-field-invalid");
        });
        editForm.querySelectorAll(".profile-field-err").forEach((el) => el.remove());
    }

    function validateProfileControl(el) {
        if (!el || el.disabled || el.readOnly || el.type === "hidden" || el.type === "file" || !el.name) {
            return true;
        }
        if (el.name === "new_password" || el.name === "confirm_password") {
            return true;
        }

        const val = String(el.value || "").trim();
        let err = "";
        let state = "neutral";

        switch (el.name) {
            case "last_name":
            case "first_name":
                if (!val) err = (el.name === "last_name" ? "Last Name" : "First Name") + " is required.";
                else if (/\d/.test(val)) err = "Letters only — numbers are not allowed.";
                else state = "valid";
                break;
            case "middle_name":
                if (val && /\d/.test(val)) err = "Letters only — numbers are not allowed.";
                else if (val) state = "valid";
                break;
            case "sex":
                if (val !== "Male" && val !== "Female") err = "Sex is required (Male or Female).";
                else state = "valid";
                break;
            case "employee_number":
                if (!val) err = "Employee Number is required.";
                else if (!/^\d{7}$/.test(val)) err = "Must be exactly 7 digits (0000000 format).";
                else if (profileTakenSets.employee_numbers.has(val.toLowerCase())) err = "Employee Number already belongs to another employee.";
                else state = "valid";
                break;
            case "position_id": {
                const selOpt = el.options?.[el.selectedIndex];
                if (!val) err = "Position is required.";
                else if (!selOpt?.dataset?.code) err = "Selected Position is missing a Plantilla Code in Reference Data.";
                else state = "valid";
                break;
            }
            case "plantilla_item_number": {
                const posSel = byId("ep_position_id");
                const code = posSel?.options?.[posSel.selectedIndex]?.dataset?.code || "";
                const up = val.toUpperCase();
                if (!val) err = "Plantilla Item Number is required.";
                else if (!code) err = "Select a Position with a configured Plantilla Code first.";
                else {
                    const escCode = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                    if (!new RegExp(`^OSEC-DECSB-${escCode}-\\d{6}-(19|20)\\d{2}$`).test(up)) {
                        err = `Must match OSEC-DECSB-${code}-000000-YYYY format.`;
                    } else if (profileTakenSets.plantilla_numbers.has(up)) {
                        err = "Plantilla Item Number already belongs to another employee.";
                    } else {
                        state = "valid";
                    }
                }
                break;
            }
            case "salary_grade":
            case "step_increment":
                if (!val) err = (el.name === "salary_grade" ? "Salary Grade" : "Step Increment") + " is required.";
                else if (!/^[1-9]\d*$/.test(val)) err = "Enter a positive whole number (1 or higher).";
                else state = "valid";
                break;
            case "date_original_appointment":
                if (!val) err = "Date of Original Appointment is required.";
                else state = "valid";
                break;
            case "date_last_promotion": {
                const origVal = (byId("ep_date_orig")?.value || "").trim();
                if (val && origVal && val < origVal) err = "Last Promotion cannot be earlier than Original Appointment.";
                else if (val) state = "valid";
                break;
            }
            case "username":
                if (!val) err = "Username is required.";
                else if (val.length < 3 || val.length > 50) err = "Username must be between 3 and 50 characters.";
                else if (profileTakenSets.usernames.has(val.toLowerCase())) err = "Username is already taken by another account.";
                else state = "valid";
                break;
            case "deped_email":
                if (!val) err = "DepEd Email is required.";
                else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) err = "Enter a valid email address.";
                else if (profileTakenSets.deped_emails.has(val.toLowerCase())) err = "DepEd Email already belongs to another employee.";
                else state = "valid";
                break;
        }

        el.classList.remove("is-field-valid", "is-field-invalid");
        const container = el.closest(".profile-modal-field") || el.parentElement;
        let errEl = container ? container.querySelector(".profile-field-err") : null;

        if (err) {
            el.classList.add("is-field-invalid");
            if (!errEl && container) {
                errEl = document.createElement("span");
                errEl.className = "profile-field-err";
                container.appendChild(errEl);
            }
            if (errEl) errEl.textContent = "✕ " + err;
            return false;
        }

        if (state === "valid") {
            el.classList.add("is-field-valid");
        }
        if (errEl) errEl.remove();
        return true;
    }

    function validateAllProfileFields() {
        if (!editForm) return true;
        let firstBad = null;
        editForm.querySelectorAll("input[name], select[name]").forEach((el) => {
            const ok = validateProfileControl(el);
            if (!ok && !firstBad) firstBad = el;
        });
        if (firstBad) {
            firstBad.focus();
            return false;
        }
        return true;
    }

    function updateProfilePlantillaHint() {
        const posSelect = byId("ep_position_id");
        const plantillaInput = byId("ep_plantilla");
        if (!posSelect || !plantillaInput) return;
        const selectedOpt = posSelect.options[posSelect.selectedIndex];
        const code = selectedOpt?.dataset?.code || "";
        plantillaInput.placeholder = code
            ? `OSEC-DECSB-${code}-000000-YYYY`
            : "OSEC-DECSB-CODE-000000-YYYY";
        if (plantillaInput.value.trim() !== "") {
            validateProfileControl(plantillaInput);
        }
    }

    byId("ep_position_id")?.addEventListener("change", updateProfilePlantillaHint);

    if (editForm) {
        const onProfileFieldChange = (e) => {
            const el = e.target;
            if (!el || !el.matches("input[name], select[name]")) return;
            validateProfileControl(el);
            if (el.name === "date_original_appointment") {
                const promo = byId("ep_date_promo");
                if (promo && promo.value.trim() !== "") validateProfileControl(promo);
            }
        };
        editForm.addEventListener("input", onProfileFieldChange);
        editForm.addEventListener("change", onProfileFieldChange);
        editForm.addEventListener("blur", onProfileFieldChange, true);
    }

    function openEditProfileModal() {
        if (!currentProfileData || !modalOverlay || !editForm) return;

        editForm.reset();
        clearModalNotice();
        clearProfileFieldValidation();
        revokeMediaPreviews();
        if (removeAvatarInput) removeAvatarInput.value = "0";
        if (removeBannerInput) removeBannerInput.value = "0";
        syncModalMediaPreviews();

        const p = currentProfileData;
        const setVal = (id, val) => {
            const el = byId(id);
            if (el) el.value = val ?? "";
        };

        setVal("ep_last_name", p.last_name);
        setVal("ep_first_name", p.first_name);
        setVal("ep_middle_name", p.middle_name);
        setVal("ep_sex", p.sex || "");
        setVal("ep_employee_number", p.employee_number);
        setVal("ep_personnel_type", p.personnel_type || "Teaching");
        setVal("ep_plantilla", p.plantilla_item_number);
        if (p.position_id) {
            setVal("ep_position_id", String(p.position_id));
        } else if (p.position && cachedProfilePositions.length) {
            const found = cachedProfilePositions.find(
                (item) => String(item.position_name).toLowerCase() === String(p.position).toLowerCase()
            );
            setVal("ep_position_id", found ? String(found.position_id) : "");
        }
        updateProfilePlantillaHint();
        setVal("ep_salary_grade", p.salary_grade);
        setVal("ep_step_increment", p.step_increment);
        setVal(
            "ep_date_orig",
            p.date_original_appointment
                ? String(p.date_original_appointment).slice(0, 10)
                : ""
        );
        setVal(
            "ep_date_promo",
            p.date_last_promotion
                ? String(p.date_last_promotion).slice(0, 10)
                : ""
        );
        setVal("ep_username", p.username);
        setVal("ep_deped_email", p.deped_email);
        setVal("ep_account_role", p.role_name || "Admin");
        setVal(
            "ep_account_status",
            p.is_active === 0 || p.is_active === "0" ? "Inactive" : "Active"
        );
        setVal("ep_new_password", "");
        setVal("ep_confirm_password", "");
        if (profilePasswordMeter) profilePasswordMeter.reset();

        // If Principal has PRINCIPAL_PROFILE_MEDIA_ONLY=true, only Profile Picture & Banner uploads are active
        const flags = window.PERSYSAdminGuard?.getPrincipalFeatures?.() || {};
        const isMediaOnly = Boolean(flags.is_principal && flags.profile_media_only);
        const nonMediaIds = [
            "ep_last_name", "ep_first_name", "ep_middle_name", "ep_sex",
            "ep_employee_number", "ep_personnel_type", "ep_plantilla",
            "ep_position_id", "ep_salary_grade", "ep_step_increment",
            "ep_date_orig", "ep_date_promo",
            "ep_username", "ep_deped_email", "ep_new_password", "ep_confirm_password"
        ];
        nonMediaIds.forEach((id) => {
            const el = byId(id);
            if (el) {
                el.disabled = isMediaOnly;
                el.style.opacity = isMediaOnly ? "0.6" : "";
                el.style.cursor = isMediaOnly ? "not-allowed" : "";
            }
        });
        if (isMediaOnly) {
            showModalNotice(
                "success",
                "Principal Mode: Profile Picture and Banner uploads are active. For personal or employee record changes, please use 'Request Edit Profile' on your Dashboard."
            );
        }

        modalOverlay.hidden = false;
        document.body.style.overflow = "hidden";
        if (!isMediaOnly) {
            byId("ep_last_name")?.focus();
        }
    }

    function closeEditProfileModal() {
        if (!modalOverlay) return;
        revokeMediaPreviews();
        modalOverlay.hidden = true;
        document.body.style.overflow = "";
    }

    openBtn?.addEventListener("click", openEditProfileModal);
    closeXBtn?.addEventListener("click", closeEditProfileModal);
    cancelBtn?.addEventListener("click", closeEditProfileModal);

    modalOverlay?.addEventListener("click", (e) => {
        if (e.target === modalOverlay) {
            closeEditProfileModal();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && modalOverlay && !modalOverlay.hidden) {
            closeEditProfileModal();
        }
    });

    editForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        clearModalNotice();

        const flags = window.PERSYSAdminGuard?.getPrincipalFeatures?.() || {};
        if (flags.is_principal && flags.profile_media_only) {
            const mediaFormData = new FormData();
            if (avatarInput?.files?.[0]) {
                mediaFormData.append("profile_picture", avatarInput.files[0]);
            }
            if (bannerInput?.files?.[0]) {
                mediaFormData.append("banner_image", bannerInput.files[0]);
            }
            if (removeAvatarInput?.value === "1") {
                mediaFormData.append("remove_profile_picture", "1");
            }
            if (removeBannerInput?.value === "1") {
                mediaFormData.append("remove_banner_image", "1");
            }

            if (saveBtn) {
                saveBtn.disabled = true;
                saveBtn.textContent = "Saving Changes...";
            }

            try {
                let response;
                try {
                    response = await fetch(UPDATE_MEDIA_API_URL, {
                        method: "POST",
                        credentials: "include",
                        body: mediaFormData,
                        headers: { Accept: "application/json" }
                    });
                } catch (networkErr) {
                    window.PERSYSApiErrors.handleNetworkError(networkErr);
                    return;
                }

                const checked = await window.PERSYSApiErrors.handleResponse(response);
                if (!checked) return;

                const result = await checked.json();
                if (!response.ok || !result.success) {
                    showModalNotice(
                        "error",
                        result.message || "Unable to save profile picture or banner."
                    );
                    return;
                }

                await loadProfilePositionsLookup();
    await loadAdminProfile();
                showModalNotice(
                    "success",
                    result.message || "Profile appearance updated successfully."
                );
                setTimeout(() => closeEditProfileModal(), 650);
            } catch (err) {
                console.error("Update media error:", err);
                showModalNotice(
                    "error",
                    err.message || "An unexpected error occurred while saving."
                );
            } finally {
                if (saveBtn) {
                    saveBtn.disabled = false;
                    saveBtn.textContent = "Save Changes";
                }
            }
            return;
        }

        if (!validateAllProfileFields()) {
            return;
        }

        const newPass = byId("ep_new_password")?.value ?? "";
        const confirmPass = byId("ep_confirm_password")?.value ?? "";

        if (newPass !== "" || confirmPass !== "") {
            if (newPass.length < 6) {
                showModalNotice(
                    "error",
                    "New Password must be at least 6 characters long."
                );
                byId("ep_new_password")?.focus();
                return;
            }
            if (newPass !== confirmPass) {
                showModalNotice(
                    "error",
                    "New Password and Confirm New Password do not match."
                );
                byId("ep_confirm_password")?.focus();
                return;
            }
        }

        const formData = new FormData(editForm);

        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = "Saving Changes...";
        }

        try {
            let response;
            try {
                response = await fetch(UPDATE_PROFILE_API_URL, {
                    method: "POST",
                    credentials: "include",
                    body: formData,
                    headers: {
                        Accept: "application/json"
                    }
                });
            } catch (networkErr) {
                window.PERSYSApiErrors.handleNetworkError(networkErr);
                return;
            }

            const checked =
                await window.PERSYSApiErrors.handleResponse(response);
            if (!checked) return;

            const result = await checked.json();
            if (!response.ok || !result.success) {
                showModalNotice(
                    "error",
                    result.message || "Unable to update profile information."
                );
                return;
            }

            await loadProfilePositionsLookup();
    await loadAdminProfile();
            window.PERSYSLiveSync?.notifyChange(["profile"]);
            closeEditProfileModal();
        } catch (err) {
            console.error("Update profile error:", err);
            showModalNotice(
                "error",
                err.message || "An unexpected error occurred while saving."
            );
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = "Save Changes";
            }
        }
    });

    await loadProfilePositionsLookup();
    await loadAdminProfile();

    // Real-time live sync for Admin / Principal profile changes
    window.PERSYSLiveSync?.subscribe(["profile"], async () => {
        const modalOpen = editModalOverlay && editModalOverlay.classList.contains("is-open");
        if (modalOpen) return;
        await loadProfilePositionsLookup();
    await loadAdminProfile();
        window.PERSYSLiveSync.flashElement(".profile-cards-grid");
    });
});
