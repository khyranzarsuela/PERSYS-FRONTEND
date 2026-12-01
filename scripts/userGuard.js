/* ============================================================
   PERSYS — Shared User Authentication Guard
   ------------------------------------------------------------
   User pages require the USER VIEW. That is:
     - Teaching (2) / Non-Teaching (3) accounts, always
     - Admins (1) who switched to user view via Switch Account

   - Not logged in                     → login page
   - Admin currently in admin view     → admin dashboard
   - Anything else                     → 403 error page
   ============================================================ */

(function () {
  "use strict";

  const API_URL =
    `${window.PERSYS_CONFIG.API_BASE_URL}/api/auth/me.php`;

  const BASE = window.PERSYS_CONFIG.FRONTEND_BASE_URL;
  const LOGIN_URL = `${BASE}/index.html`;
  const ERROR_URL = `${BASE}/error.html`;
  const ADMIN_DASHBOARD_URL = `${BASE}/Pages/Admin/adminDashboard.html`;

  // Hide protected page content while the session is checked.
  document.documentElement.style.visibility = "hidden";

  let sessionData = null;

  async function verifyUserSession() {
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
      const roleId = Number(data.role_id);
      const isAdmin = roleId === 1;
      const isUserRole = roleId === 2 || roleId === 3;
      // Older backends have no active_view: derive it from the role.
      const activeView = data.active_view || (isAdmin ? "admin" : "user");

      if (activeView === "user" && (isUserRole || isAdmin)) {
        sessionData = data;
        applySidebarAvatar(data);
        document.documentElement.style.visibility = "visible";
        return true;
      }

      // Admin still in admin view → send them to their admin side.
      window.location.replace(
        isAdmin ? ADMIN_DASHBOARD_URL : ERROR_URL + "?code=403"
      );
      return false;

    } catch (error) {
      console.error("User session verification failed:", error);
      window.location.replace(ERROR_URL + "?code=connection");
      return false;
    }
  }

  function makeDefaultLetterAvatarDataUri(letter) {
    const ch = String(letter || "U").trim().charAt(0).toUpperCase() || "U";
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
      "U";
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

  const ready = verifyUserSession();

  // Other user scripts can wait for this verification.
  window.PERSYSUserGuard = { ready };

  // Shared session info (used by switchAccount.js).
  window.PERSYSSession = {
    ready: ready.then((ok) => (ok ? sessionData : null))
  };
})();
