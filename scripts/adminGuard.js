/* ============================================================
   PERSYS — Shared Admin Authentication Guard
   ------------------------------------------------------------
   Admin pages require the ADMIN VIEW (not just the admin role).

   - Not logged in                     → login page
   - Admin currently in user view      → their user dashboard
   - Regular user (never allowed)      → 403 error page
   ============================================================ */

(function () {
  "use strict";

  const API_URL =
    `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/me.php`;

  const BASE = window.PERSYS_CONFIG.FRONTEND_BASE_URL;
  const LOGIN_URL = `${BASE}/index.html`;
  const ERROR_URL = `${BASE}/error.html`;
  const USER_DASHBOARD_URL = `${BASE}/Pages/Users/userDashboard.html`;
  const LOGO_URL = `${BASE}/assets/SAC%20logo.jpg`;

  // Synchronously apply persisted Dark Mode & Font Scale before first paint (zero flash/jump)
  function applyEarlyPreferences() {
    try {
      const readEarlyCookie = (key) => {
        const prefix = key + "=";
        const parts = (document.cookie || "").split(";");
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i].trim();
          if (p.indexOf(prefix) === 0) return decodeURIComponent(p.substring(prefix.length));
        }
        return localStorage.getItem(key);
      };

      const theme = readEarlyCookie("persysTheme");
      if (theme === "dark") {
        document.documentElement.setAttribute("data-theme", "dark");
      }

      const rawSize = Number(readEarlyCookie("persysFontSize"));
      const size = Number.isFinite(rawSize) && rawSize > 0 ? Math.min(24, Math.max(12, rawSize)) : 16;

      const rootEl = document.documentElement;
      rootEl.style.setProperty("--app-font-size", size + "px");
      rootEl.style.setProperty("--persys-font-size", size + "px");
      if (size <= 14) {
        rootEl.setAttribute("data-font-scale", "small");
        rootEl.removeAttribute("data-font-expanded");
      } else {
        const tier = size <= 17 ? "medium" : (size <= 20 ? "large" : "xlarge");
        const extra = size - 14;
        const topbarHeight = Math.round(72 + extra * 1.6);
        rootEl.setAttribute("data-font-scale", tier);
        rootEl.setAttribute("data-font-expanded", "true");
        rootEl.style.setProperty("--topbar-height", topbarHeight + "px");
      }
    } catch (_) { /* ignore */ }
  }
  applyEarlyPreferences();

  // Hide protected body content behind the branded PERSYS loading splash while auth runs
  const guardStyle = document.createElement("style");
  guardStyle.id = "persys-guard-hide";
  guardStyle.textContent =
    "body { visibility: hidden !important; }" +
    "#persysPageLoader { position:fixed; inset:0; z-index:99999; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:18px; background:#f3eefc; }" +
    "html[data-theme='dark'] #persysPageLoader { background:#130e1e; }";
  (document.head || document.documentElement).appendChild(guardStyle);

  const topProgress = document.createElement("div");
  topProgress.id = "persysTopProgress";
  topProgress.className = "persys-top-progress is-active";
  topProgress.setAttribute("aria-hidden", "true");
  topProgress.innerHTML = '<div class="persys-top-progress-bar"></div>';
  document.documentElement.appendChild(topProgress);

  const pageLoader = document.createElement("div");
  pageLoader.id = "persysPageLoader";
  pageLoader.className = "persys-page-loader";
  pageLoader.setAttribute("role", "status");
  pageLoader.setAttribute("aria-live", "polite");
  pageLoader.setAttribute("aria-label", "Loading PERSYS workspace");
  pageLoader.innerHTML =
    '<div class="persys-loader-emblem" aria-hidden="true">' +
      '<div class="persys-loader-ring-outer"></div>' +
      '<div class="persys-loader-ring-inner"></div>' +
      '<img class="persys-loader-logo" src="' + LOGO_URL + '" alt="" />' +
    '</div>' +
    '<div class="persys-loader-brand">' +
      '<p class="persys-loader-title">PERSYS</p>' +
      '<div class="persys-loader-status">' +
        '<span>Loading workspace</span>' +
        '<span class="persys-dots" aria-hidden="true"><span></span><span></span><span></span></span>' +
      '</div>' +
    '</div>';
  document.documentElement.appendChild(pageLoader);

  function showTopBar() {
    topProgress.classList.remove("is-finishing");
    topProgress.classList.add("is-active");
  }

  function hideTopBar() {
    topProgress.classList.add("is-finishing");
    setTimeout(() => {
      topProgress.classList.remove("is-active", "is-finishing");
    }, 240);
  }

  function revealProtectedPage() {
    guardStyle.remove();
    document.documentElement.style.visibility = "visible";
    hideTopBar();
    pageLoader.classList.add("is-done");
    setTimeout(() => {
      if (pageLoader.parentNode) pageLoader.parentNode.removeChild(pageLoader);
    }, 320);
  }

  // Show top progress bar immediately when navigating between internal PERSYS pages
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const link = e.target?.closest?.("a[href]");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    if (!href || href.startsWith("#") || href.startsWith("javascript:") || link.target === "_blank" || link.hasAttribute("download")) return;
    try {
      const dest = new URL(link.href, window.location.href);
      if (dest.origin === window.location.origin && dest.href !== window.location.href) {
        showTopBar();
      }
    } catch (_) { /* ignore */ }
  });

  window.addEventListener("pageshow", () => {
    hideTopBar();
  });

  window.PERSYSLoader = {
    showTopBar,
    hideTopBar,
    setButtonLoading(btn, isLoading, loadingText) {
      if (!btn) return;
      if (isLoading) {
        if (!btn.dataset.persysOrigHtml) {
          btn.dataset.persysOrigHtml = btn.innerHTML;
        }
        btn.disabled = true;
        btn.classList.add("is-processing");
        if (loadingText) btn.textContent = loadingText;
      } else {
        btn.disabled = false;
        btn.classList.remove("is-processing");
        if (btn.dataset.persysOrigHtml !== undefined) {
          btn.innerHTML = btn.dataset.persysOrigHtml;
          delete btn.dataset.persysOrigHtml;
        }
      }
    }
  };

  let sessionData = null;

  async function verifyAdminSession() {
    try {
      const response = await fetch(API_URL, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });

      if (response.status === 401) {
        window.location.replace(LOGIN_URL);
        return false;
      }

      if (response.status === 403) {
        window.location.replace(ERROR_URL + "?code=403");
        return false;
      }

      if (!response.ok) {
        window.location.replace(ERROR_URL + "?code=500");
        return false;
      }

      const result = await response.json();

      if (!result.success || !result.data) {
        window.location.replace(ERROR_URL + "?code=500");
        return false;
      }

      const data = result.data;
      const isAdmin = Number(data.role_id) === 1;
      // Older backends have no active_view: treat admins as admin view.
      const activeView = data.active_view || (isAdmin ? "admin" : "user");

      if (activeView !== "admin") {
        // An admin who switched to user view goes back to their user side.
        window.location.replace(
          isAdmin ? USER_DASHBOARD_URL : ERROR_URL + "?code=403"
        );
        return false;
      }

      sessionData = data;
      applySidebarAvatar(data);
      applyPrincipalGlobalRules(data);
      revealProtectedPage();
      return true;

    } catch (error) {
      console.error("Admin session verification failed:", error);
      window.location.replace(ERROR_URL + "?code=connection");
      return false;
    }
  }

  function makeDefaultLetterAvatarDataUri(letter) {
    const ch = String(letter || "A").trim().charAt(0).toUpperCase() || "A";
    const safeCh = ch.replace(/[<>&"']/g, "");
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">` +
      `<rect width="72" height="72" rx="36" fill="#6B0FBA"/>` +
      `<text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" ` +
      `fill="#FFFFFF" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700">${safeCh}</text>` +
      `</svg>`;
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  }

  function getAvatarUrl(version) {
    const v = version ? `&v=${encodeURIComponent(String(version))}` : "";
    return `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/profileMedia.php?type=avatar${v}`;
  }

  function getBannerUrl(version) {
    const v = version ? `&v=${encodeURIComponent(String(version))}` : "";
    return `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/profileMedia.php?type=banner${v}`;
  }

  function applySidebarAvatar(info) {
    const srcInfo = info || sessionData || {};
    const letterSource =
      (srcInfo.first_name && String(srcInfo.first_name).trim()) ||
      (srcInfo.username && String(srcInfo.username).trim()) ||
      "A";
    const fallbackUri = makeDefaultLetterAvatarDataUri(letterSource);

    function paint() {
      const avatars = document.querySelectorAll("#sidebar .sidebar-avatar, .sidebar-avatar");
      avatars.forEach((img) => {
        if (srcInfo.has_profile_picture) {
          img.dataset.hasCustomAvatar = "1";
          img.onerror = function () {
            img.onerror = null;
            img.dataset.hasCustomAvatar = "0";
            img.src = fallbackUri;
          };
          img.src = getAvatarUrl(srcInfo.media_version || Date.now());
        } else {
          img.onerror = null;
          img.dataset.hasCustomAvatar = "0";
          img.src = fallbackUri;
        }
      });
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", paint, { once: true });
    } else {
      paint();
    }
  }

  window.PERSYSProfileMedia = {
    makeDefaultLetterAvatarDataUri,
    getAvatarUrl,
    getBannerUrl,
    applySidebarAvatar
  };

  /**
   * Apply global Principal ("Super Admin") sidebar & feature rules driven by .env:
   * - Sidebar role label under username -> "Principal" (or configured label)
   * - Hide History tab when can_view_history_tab is false (and redirect if on adminHistory.html)
   * - Hide Accounts sub-tab and disable employee write buttons on adminEmployees.html when configured
   */
  function applyPrincipalGlobalRules(data) {
    const flags = (data && data.principal_features) || {};
    const isPrincipal = Boolean(data && data.is_principal);
    const displayRole = data.display_role_name || data.role_name || "Admin";

    // Redirect away from adminHistory.html if History tab is turned off for Principal
    if (isPrincipal && flags.can_view_history_tab === false) {
      if (/adminHistory\.html/i.test(window.location.pathname)) {
        window.location.replace(`${BASE}/Pages/Admin/adminDashboard.html`);
        return;
      }
    }

    // Redirect restricted Principals away from Reference Data Management
    if (isPrincipal && flags.restrictions_enabled !== false) {
      if (/adminReferenceData\.html/i.test(window.location.pathname)) {
        window.location.replace(`${BASE}/Pages/Admin/adminDashboard.html`);
        return;
      }
    }

    function enforceDomRules() {
      // 1. Set and lock sidebar role label (e.g. "Principal")
      const roleEls = document.querySelectorAll("#adminRole, #profileSidebarRole, .sidebar-role");
      roleEls.forEach((el) => {
        if (el.textContent !== displayRole) {
          el.textContent = displayRole;
        }
      });

      const nameEl = document.querySelector("#adminUsername, #profileSidebarName, .sidebar-name");
      if (nameEl && data.username && (nameEl.textContent === "Loading..." || !nameEl.textContent.trim())) {
        nameEl.textContent = data.username;
      }

      if (!isPrincipal) return;

      // 2. Hide History tab in sidebar if can_view_history_tab === false
      if (flags.can_view_history_tab === false) {
        document.querySelectorAll('.sidebar-nav a[href*="adminHistory.html"]').forEach((link) => {
          const li = link.closest("li");
          if (li) li.style.display = "none";
          else link.style.display = "none";
        });
      }

      // 2b. Hide Reference Data tab for restricted Principal accounts
      if (flags.restrictions_enabled !== false) {
        document.querySelectorAll('.sidebar-nav a[href*="adminReferenceData.html"]').forEach((link) => {
          const li = link.closest("li");
          if (li) li.style.display = "none";
          else link.style.display = "none";
        });
      }

      // 3. Employees page: Hide Accounts sub-tab if can_view_accounts_subtab === false
      if (flags.can_view_accounts_subtab === false) {
        const btnAccounts = document.getElementById("btnAccounts");
        if (btnAccounts) {
          const li = btnAccounts.closest("li");
          if (li) li.style.display = "none";
          else btnAccounts.style.display = "none";
        }
        const panelAccounts = document.getElementById("panel-accounts");
        if (panelAccounts) {
          panelAccounts.style.display = "none";
        }
      }

      // 4. Employees page: Disable Add Employee, Master File Upload, and Edit buttons if can_edit_employees === false
      if (flags.can_edit_employees === false) {
        document.querySelectorAll(".btn-add-employee, #openBtn").forEach((btn) => {
          btn.disabled = true;
          btn.style.opacity = "0.48";
          btn.style.cursor = "not-allowed";
          btn.style.pointerEvents = "none";
          btn.title = "Disabled for Principal view";
        });

        document.querySelectorAll(".emp-table button, .btn-edit-employee").forEach((btn) => {
          if (/edit/i.test(btn.textContent || "")) {
            btn.disabled = true;
            btn.style.opacity = "0.48";
            btn.style.cursor = "not-allowed";
            btn.style.pointerEvents = "none";
            btn.title = "Disabled for Principal view";
          }
        });
      }
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => {
        enforceDomRules();
        const obs = new MutationObserver(enforceDomRules);
        obs.observe(document.body, { childList: true, subtree: true });
      });
    } else {
      enforceDomRules();
      const obs = new MutationObserver(enforceDomRules);
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  const ready = verifyAdminSession();

  // Other Admin scripts can wait for this verification.
  window.PERSYSAdminGuard = {
    ready,
    getSession: () => sessionData,
    getPrincipalFeatures: () => (sessionData && sessionData.principal_features) || {}
  };

  // Shared session info (used by switchAccount.js).
  window.PERSYSSession = {
    ready: ready.then((ok) => (ok ? sessionData : null))
  };
})();
