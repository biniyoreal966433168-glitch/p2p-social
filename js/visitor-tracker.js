(() => {
  "use strict";
  if (window.__p2pVisitorTrackerStarted) return;
  window.__p2pVisitorTrackerStarted = true;

  const API = "https://mbsvuwrgigqfporxwpfr.supabase.co/functions/v1/visitor-analytics";
  const API_KEY = "sb_publishable_iclqtQHDwK5IEve0cNjrgQ_CdUDCuBa";
  const SESSION_KEY = "p2p_visitor_session_v1";
  const NOTICE_KEY = "p2p_analytics_notice_closed_v1";
  let sessionId = "";

  function getSessionId() {
    const now = Date.now();
    try {
      const old = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (old && old.id && now - Number(old.last || 0) < 30 * 60 * 1000) {
        old.last = now;
        localStorage.setItem(SESSION_KEY, JSON.stringify(old));
        return old.id;
      }
      const fresh = { id: crypto.randomUUID(), last: now };
      localStorage.setItem(SESSION_KEY, JSON.stringify(fresh));
      return fresh.id;
    } catch (_) {
      return crypto.randomUUID();
    }
  }

  function getAccessToken() {
    try {
      const preferred = localStorage.getItem("sb-mbsvuwrgigqfporxwpfr-auth-token");
      if (preferred) {
        const parsed = JSON.parse(preferred);
        if (parsed && parsed.access_token) return parsed.access_token;
      }
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith("sb-") || !key.endsWith("-auth-token")) continue;
        const parsed = JSON.parse(localStorage.getItem(key) || "null");
        if (parsed && parsed.access_token) return parsed.access_token;
      }
    } catch (_) {}
    return "";
  }

  function record(eventType) {
    const payload = {
      action: "record",
      event_type: eventType,
      session_id: sessionId,
      page_path: location.pathname + location.search.slice(0, 80),
      referrer: document.referrer || ""
    };
    const headers = { "Content-Type": "application/json", "apikey": API_KEY };
    const token = getAccessToken();
    if (token) headers.Authorization = "Bearer " + token;
    try {
      fetch(API, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        keepalive: true,
        credentials: "omit"
      }).catch(() => {});
    } catch (_) {}
  }

  function addPrivacyNotice() {
    try { if (localStorage.getItem(NOTICE_KEY) === "1") return; } catch (_) {}
    const show = () => {
      if (document.getElementById("p2p-analytics-notice")) return;
      const box = document.createElement("div");
      box.id = "p2p-analytics-notice";
      box.innerHTML = '<span>P2P Social analytics records IP address, approximate city/country and visit or download events for security and service analytics.</span><button type="button" aria-label="Close analytics notice">×</button>';
      box.style.cssText = "position:fixed;z-index:2147483000;left:10px;bottom:10px;max-width:min(440px,calc(100vw - 20px));display:flex;align-items:center;gap:12px;padding:9px 11px;border:1px solid rgba(141,241,220,.32);border-radius:12px;background:rgba(3,18,32,.92);color:#eaf8ff;box-shadow:0 8px 28px #0005;backdrop-filter:blur(14px);font:11px/1.45 Arial,sans-serif";
      const button = box.querySelector("button");
      button.style.cssText = "flex:0 0 24px;width:24px;height:24px;border:0;border-radius:7px;background:rgba(255,255,255,.12);color:#fff;font-size:18px;cursor:pointer";
      button.addEventListener("click", () => {
        try { localStorage.setItem(NOTICE_KEY, "1"); } catch (_) {}
        box.remove();
      });
      document.body.appendChild(box);
    };
    if (document.body) show();
    else document.addEventListener("DOMContentLoaded", show, { once: true });
  }

  sessionId = getSessionId();
  const start = () => {
    record("website_visit");
    addPrivacyNotice();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();

  document.addEventListener("click", (event) => {
    const target = event.target && event.target.closest
      ? event.target.closest("#social-android,#social-windows,#social-macos,#social-linux,#terminal-android")
      : null;
    if (target) record("app_download");
  }, true);

  window.setInterval(() => {
    if (!document.hidden) {
      try {
        const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
        if (saved) {
          saved.last = Date.now();
          localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
        }
      } catch (_) {}
      record("website_visit");
    }
  }, 60000);
})();