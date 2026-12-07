// PERSYS Frontend API Configuration

(function () {
  "use strict";

  // Detect local/LAN XAMPP subfolder deployment (works on localhost, 127.0.0.1,
  // any LAN IP like 192.168.x.x, and any port like :8080) while keeping "" on Vercel.
  const isLocal =
    /^\/PERSYS-FRONTEND(\/|$)/i.test(window.location.pathname) ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

  const API_BASE_URL = isLocal
    ? "/PERSYS-BACKEND"
    : "";

  const FRONTEND_BASE_URL = isLocal
    ? "/PERSYS-FRONTEND"
    : "";

  window.PERSYS_CONFIG = Object.freeze({
    isLocal,
    API_BASE_URL,
    FRONTEND_BASE_URL
  });
})();