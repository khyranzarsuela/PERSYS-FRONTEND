/* ============================================================
   PERSYS — User Profile & Profile Appearance Modal
   Fetches data from /api/user/profile.php, displays the hero
   banner + avatar (custom DB image or system default), and lets
   employees upload or reset their Profile Picture & Banner.
   ============================================================ */

const USER_PROFILE_EDIT_REQ_API =
  `${window.PERSYS_CONFIG.API_BASE_URL}/api/user/profileEditRequests.php`;

document.addEventListener("DOMContentLoaded", async () => {
  const authorized = await window.PERSYSUserGuard.ready;

  if (!authorized) {
    return;
  }

  const API_URL =
    `${window.PERSYS_CONFIG.API_BASE_URL}/api/user/profile.php`;
  const UPDATE_MEDIA_API_URL =
    `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/updateProfileMedia.php`;

  const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
  const MAX_BANNER_BYTES = 5 * 1024 * 1024; // 5 MB
  const ALLOWED_MIMES = ["image/jpeg", "image/png", "image/webp"];

  let currentProfileData = null;
  let avatarObjectUrl = null;
  let bannerObjectUrl = null;

  // Find an element by ID.
  const byId = (id) => document.getElementById(id);

  /**
   * Safely set an element's text content.
   * Uses fallback (default "—") when the value is empty or null.
   */
  function setText(id, value, fallback = "—") {
    const el = byId(id);

    if (!el) {
      console.warn(`Profile element not found: #${id}`);
      return;
    }

    el.textContent =
      value === null || value === undefined || value === ""
        ? fallback
        : String(value);
  }

  /**
   * Format a "YYYY-MM-DD" database date as "MM/DD/YY".
   * Returns "None" for empty/null values.
   */
  function formatDate(value) {
    if (!value) return "None";

    const parts = String(value).split("-");

    if (parts.length !== 3) return value;

    const [year, month, day] = parts;

    return `${month}/${day}/${year.slice(-2)}`;
  }

  function getMediaUrl(type, version) {
    const v = version ? `&v=${encodeURIComponent(String(version))}` : "";
    return `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/profileMedia.php?type=${type}${v}`;
  }

  function getProfileInitials(profile) {
    if (!profile) return "U";
    return (
      [profile.first_name, profile.last_name]
        .filter(Boolean)
        .map((name) => String(name).trim().charAt(0).toUpperCase())
        .join("") || "U"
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

  function renderProfileToPage(profile) {
    currentProfileData = profile;

    // ── Sidebar ─────────────────────────────────────────────
    setText("profileSidebarName", profile.username);
    setText("profileSidebarRole", profile.role_name);

    // ── Hero banner ──────────────────────────────────────────
    const fullName = [profile.first_name, profile.middle_name, profile.last_name]
      .filter((v) => v && String(v).trim())
      .join(" ");

    setText("profileFullName", fullName);
    setText("profileHeroPosition", profile.position);
    setText("profileEmployeeNumber", profile.employee_number);
    setText("profileDepEdEmail", profile.deped_email);

    const initials = getProfileInitials(profile);
    renderHeroMedia(profile, initials);

    // ── Personal Information panel ───────────────────────────
    setText("profileLastName", profile.last_name);
    setText("profileFirstName", profile.first_name);
    setText("profileMiddleName", profile.middle_name);
    setText("profileSex", profile.sex);

    // ── Employee Information panel ───────────────────────────
    setText("profilePlantillaItem", profile.plantilla_item_number);
    setText("profilePosition", profile.position);
    setText("profileSalaryGrade", profile.salary_grade);
    setText("profileStepIncrement", profile.step_increment);
    setText("profileAppointmentDate", formatDate(profile.date_original_appointment));
    setText("profileLastPromotion", formatDate(profile.date_last_promotion));

    // ── Account Information panel ────────────────────────────
    setText("profileDepEdEmailField", profile.deped_email);
    setText("profileUsername", profile.username);
    setText("profileAccountRole", profile.role_name);
  }

  async function loadUserProfile() {
    try {
      let response;

      try {
        response = await fetch(API_URL, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: {
            Accept: "application/json"
          }
        });
      } catch (networkError) {
        window.PERSYSApiErrors.handleNetworkError(networkError);
        return;
      }

      const checkedResponse =
        await window.PERSYSApiErrors.handleResponse(response);

      if (!checkedResponse) {
        return;
      }

      const result = await checkedResponse.json();

      if (!result.success) {
        throw new Error(result.message || "Unable to load profile information.");
      }

      renderProfileToPage(result.data.profile);
    } catch (error) {
      console.error("User profile loading error:", error);

      const message =
        error.message === "Failed to fetch"
          ? "Unable to connect to the profile API. Check XAMPP and the API URL."
          : error.message;

      const errorEl = byId("profileError");

      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
      } else {
        alert(message);
      }
    }
  }

  /* ═══════════════════════════════════════════════════════════════
     EDIT PROFILE MODAL WIRING (Profile Picture & Banner Only)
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

  function showModalNotice(type, message) {
    if (!noticeEl) return;
    noticeEl.textContent = message;
    noticeEl.className = `profile-modal-notice ${type === "success" ? "is-success" : "is-error"
      }`;
    noticeEl.hidden = false;
  }

  function clearModalNotice() {
    if (!noticeEl) return;
    noticeEl.textContent = "";
    noticeEl.hidden = true;
  }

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

  function openEditProfileModal() {
    if (!modalOverlay || !editForm) return;
    editForm.reset();
    clearModalNotice();
    revokeMediaPreviews();
    if (removeAvatarInput) removeAvatarInput.value = "0";
    if (removeBannerInput) removeBannerInput.value = "0";
    syncModalMediaPreviews();
    showModalNotice(
      "success",
      "Upload or reset your Profile Picture and Banner below. For personal or employee record changes, please use 'Request Edit Profile' on your Dashboard."
    );
    modalOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    byId("ep_profile_picture")?.focus();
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

    const formData = new FormData();
    if (avatarInput?.files?.[0]) {
      formData.append("profile_picture", avatarInput.files[0]);
    }
    if (bannerInput?.files?.[0]) {
      formData.append("banner_image", bannerInput.files[0]);
    }
    if (removeAvatarInput?.value === "1") {
      formData.append("remove_profile_picture", "1");
    }
    if (removeBannerInput?.value === "1") {
      formData.append("remove_banner_image", "1");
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
          body: formData,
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
          result.message || "Unable to update profile picture or banner."
        );
        return;
      }

      await loadUserProfile();
      window.PERSYSLiveSync?.notifyChange(["profile"]);
      showModalNotice(
        "success",
        result.message || "Profile appearance updated successfully."
      );
      setTimeout(() => closeEditProfileModal(), 650);
    } catch (err) {
      console.error("Update profile media error:", err);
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

  wireRequestEditProfileModal(() => {
    closeEditProfileModal();
  });

  await loadUserProfile();

  // Real-time live sync when Admin updates this employee's details or resolves/declines edit requests
  window.PERSYSLiveSync?.subscribe(["profile", "profile_edit_requests"], async ({ changedDomains }) => {
    if (changedDomains.includes("profile")) {
      const modalOpen = modalOverlay && !modalOverlay.hidden;
      await loadUserProfile();
      if (!modalOpen) {
        window.PERSYSLiveSync.flashElement(".profile-details-grid");
      }
    }
    if (changedDomains.includes("profile_edit_requests")) {
      await loadMyProfileEditRequests();
      const reqOverlay = document.getElementById("requestEditProfileModalOverlay");
      if (reqOverlay && !reqOverlay.hidden) {
        window.PERSYSLiveSync.flashElement("#myEditRequestsList");
      }
    }
  });
});

/* ═══════════════════════════════════════════════════════════════
   REQUEST EDIT PROFILE MODAL & MY REQUESTS HISTORY
═══════════════════════════════════════════════════════════════ */

function wireRequestEditProfileModal(onBeforeOpen) {
  const openBtn = document.getElementById("btnQuickRequestEditProfile");
  const overlay = document.getElementById("requestEditProfileModalOverlay");
  const closeXBtn = document.getElementById("btnCloseRequestEditProfileX");
  const cancelBtn = document.getElementById("btnCancelRequestEditProfile");
  const form = document.getElementById("requestEditProfileForm");
  const categoryEl = document.getElementById("editReqCategory");
  const messageEl = document.getElementById("editReqMessage");
  const charCountEl = document.getElementById("editReqCharCount");
  const submitBtn = document.getElementById("btnSubmitRequestEditProfile");
  const noticeEl = document.getElementById("requestEditProfileNotice");

  function showNotice(type, text) {
    if (!noticeEl) return;
    noticeEl.textContent = text;
    noticeEl.className = `edit-req-notice ${type === "success" ? "is-success" : "is-error"
      }`;
    noticeEl.hidden = false;
  }

  function clearNotice() {
    if (!noticeEl) return;
    noticeEl.textContent = "";
    noticeEl.hidden = true;
  }

  function updateCharCount() {
    if (!messageEl || !charCountEl) return;
    const len = messageEl.value.length;
    charCountEl.textContent = `${len} / 1000`;
  }

  function openModal() {
    if (!overlay) return;
    if (typeof onBeforeOpen === "function") {
      onBeforeOpen();
    }
    clearNotice();
    form?.reset();
    updateCharCount();
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    messageEl?.focus();
    loadMyProfileEditRequests();
  }

  function closeModal() {
    if (!overlay) return;
    overlay.hidden = true;
    document.body.style.overflow = "";
  }

  openBtn?.addEventListener("click", openModal);
  closeXBtn?.addEventListener("click", closeModal);
  cancelBtn?.addEventListener("click", closeModal);
  messageEl?.addEventListener("input", updateCharCount);

  overlay?.addEventListener("click", (e) => {
    if (e.target === overlay) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && overlay && !overlay.hidden) {
      closeModal();
    }
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearNotice();

    const category = (categoryEl?.value ?? "Personal Information").trim();
    const message = (messageEl?.value ?? "").trim();

    if (message.length < 5) {
      showNotice(
        "error",
        "Please enter at least 5 characters describing the changes needed."
      );
      messageEl?.focus();
      return;
    }

    if (message.length > 1000) {
      showNotice("error", "Request message must not exceed 1,000 characters.");
      messageEl?.focus();
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";
    }

    try {
      let response;
      try {
        response = await fetch(USER_PROFILE_EDIT_REQ_API, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            category,
            message
          })
        });
      } catch (networkErr) {
        window.PERSYSApiErrors.handleNetworkError(networkErr);
        return;
      }

      if (response.status === 401 || response.status === 403) {
        await window.PERSYSApiErrors.handleResponse(response);
        return;
      }

      const result = await response.json().catch(() => null);
      if (!response.ok || !result || !result.success) {
        showNotice(
          "error",
          result?.message || "Unable to submit profile edit request."
        );
        return;
      }

      if (messageEl) messageEl.value = "";
      updateCharCount();
      showNotice(
        "success",
        result.message ||
        "Your profile edit request has been sent to the administrator."
      );
      await loadMyProfileEditRequests();
      window.PERSYSLiveSync?.notifyChange(["profile_edit_requests"]);
    } catch (err) {
      console.error("Submit profile edit request error:", err);
      showNotice(
        "error",
        "An unexpected error occurred while submitting your request."
      );
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Send Request";
      }
    }
  });
}

async function loadMyProfileEditRequests() {
  const listEl = document.getElementById("myEditRequestsList");
  if (!listEl) return;

  try {
    const response = await fetch(USER_PROFILE_EDIT_REQ_API, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error("Unable to load your submitted requests.");
    }

    const result = await response.json();
    const requests = Array.isArray(result?.data?.requests)
      ? result.data.requests
      : [];

    listEl.replaceChildren();

    if (requests.length === 0) {
      const emptyP = document.createElement("p");
      emptyP.style.cssText =
        "font-size:0.825rem; color:#9ca3af; font-style:italic; margin:0;";
      emptyP.textContent = "You have not submitted any profile edit requests yet.";
      listEl.appendChild(emptyP);
      return;
    }

    requests.forEach((req) => {
      const card = document.createElement("div");
      card.className = "my-edit-req-card";

      const top = document.createElement("div");
      top.className = "my-edit-req-top";

      const idCat = document.createElement("span");
      idCat.className = "my-edit-req-id-cat";
      idCat.textContent = `${req.request_id || "REQ"} • ${req.category || "Profile"
        }`;

      const rawStatus = String(req.status || "PENDING").toUpperCase();
      const badge = document.createElement("span");
      badge.className =
        "my-edit-req-badge " +
        (rawStatus === "RESOLVED"
          ? "is-resolved"
          : rawStatus === "DECLINED"
            ? "is-declined"
            : "is-pending");
      badge.textContent = rawStatus;

      top.append(idCat, badge);

      const msg = document.createElement("p");
      msg.className = "my-edit-req-msg";
      msg.textContent = req.message || "";

      const dateSpan = document.createElement("span");
      dateSpan.className = "my-edit-req-date";
      const createdFmt = formatIsoDateTime(req.created_at);
      dateSpan.textContent = req.resolved_at
        ? `Submitted: ${createdFmt} • Reviewed: ${formatIsoDateTime(
          req.resolved_at
        )}${req.resolved_by ? ` by ${req.resolved_by}` : ""}`
        : `Submitted: ${createdFmt}`;

      card.append(top, msg);

      if (req.admin_note) {
        const note = document.createElement("div");
        note.className = "my-edit-req-note";
        note.textContent = `Admin Note: ${req.admin_note}`;
        card.appendChild(note);
      }

      card.appendChild(dateSpan);
      listEl.appendChild(card);
    });
  } catch (err) {
    console.error("Load my edit requests error:", err);
    listEl.replaceChildren();
    const errP = document.createElement("p");
    errP.style.cssText =
      "font-size:0.825rem; color:#dc2626; font-style:italic; margin:0;";
    errP.textContent = "Unable to load your submitted requests.";
    listEl.appendChild(errP);
  }
}

function formatIsoDateTime(val) {
  if (!val) return "—";
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}