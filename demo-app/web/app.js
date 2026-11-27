// AI Mock Interview — front-end flow controller.
import * as proctor from "./proctoring.js?v=39";
import { enterLockdown, reenterFullscreen, stopLockdown } from "./lockdown.js?v=39";

const state = {
  token: localStorage.getItem("mi_token") || null,
  user: null, authMode: "signup",
  resume: null, flow: null, coding: false,
  sessionId: null, plan: [], itemIndex: 0, transcript: [], codingResult: null,
  problem: null, editor: null, baseline: null, events: [], stopMonitor: null,
};

// ---------- helpers ----------
const CFG = window.APP_CONFIG || {};
const API_BASE = (CFG.apiBase || "").replace(/\/$/, "");   // "" = same origin
const $ = (id) => document.getElementById(id);
// Clean URLs: pages live at real paths (/home, /dashboard, /resume/...). Internally a route is still written "#/home";
// curRoute() reads it from the path, and pushState/replaceState turn "#/x" into "/x".
const curRoute = () => (location.pathname !== "/" ? "#" + location.pathname.replace(/\/+$/, "") : "");
for (const m of ["pushState", "replaceState"]) {
  const orig = history[m].bind(history);
  history[m] = (st, t, url) => orig(st, t, typeof url === "string" && url.startsWith("#/") ? url.slice(1) : url);
}
if (location.hash.startsWith("#/")) history.replaceState(null, "", location.hash);   // old bookmark /#/dashboard -> /dashboard
const views = [...document.querySelectorAll(".view")];
// Browser Back/Forward (and keyboard/gesture back) only moves between these pre-/post-assessment pages.
// The interview itself (device check, calibration, room) is never driven by the browser history.
const ROUTE_OF = { "view-home": "#/home", "view-resume-builder": "#/resume", "view-dashboard": "#/dashboard", "view-resume": "#/upload", "view-type": "#/format", "view-consent": "#/consent" };
const VIEW_OF = Object.fromEntries(Object.entries(ROUTE_OF).map(([v, h]) => [h, v]));
const LOCKED_VIEWS = new Set(["view-devicecheck", "view-calibration", "view-room"]);
// Resume Builder steps live under #/resume: "#/resume" is its start page, "#/resume/session/<id>/<step>" a step.
const RB_HASH = "#/resume";
const isBuilderHash = (h) => h === RB_HASH || h.startsWith(RB_HASH + "/");
const builderPathFromHash = (h) => (h.startsWith(RB_HASH + "/") ? h.slice(RB_HASH.length) : "/");
let lastNavHash = curRoute();
// Pre-interview progress survives a refresh (per tab). It is stored ONLY for these setup pages and is cleared as soon
// as any other page is shown — in particular the interview room, so an active interview is never affected by it.
const SETUP_VIEWS = new Set(["view-type", "view-consent", "view-devicecheck", "view-calibration"]);
function persistSetup(id) {
  try {
    if (SETUP_VIEWS.has(id)) sessionStorage.setItem("mi_setup", JSON.stringify({ view: id, flow: state.flow, coding: !!state.coding }));
    else { sessionStorage.removeItem("mi_setup"); sessionStorage.removeItem("mi_speaker"); }
  } catch {}
}
function readSetup() { try { return JSON.parse(sessionStorage.getItem("mi_setup") || "null"); } catch { return null; } }
function show(id) {
  persistSetup(id);
  const prev = document.querySelector(".view.active")?.id;
  views.forEach((v) => v.classList.toggle("active", v.id === id));
  document.querySelector(".app-shell")?.classList.toggle("wide", id !== "view-room");   // every page fills the screen, except the interview room (left exactly as it was)
  window.scrollTo({ top: 0, behavior: "smooth" });
  // A report has its own history entry (#/report/<session id>), so browser Back goes to the page before it
  // and Forward returns to it, instead of the report sitting under the previous page's URL.
  const hash = id === "view-report" ? (state.sessionId ? `#/report/${state.sessionId}` : null) : ROUTE_OF[id];
  const alreadyThere = id === "view-resume-builder" ? isBuilderHash(curRoute()) : curRoute() === hash;
  if (hash && state.user && !alreadyThere) {
    // replace (not push) on the first page after load, and when leaving the one-off upload/review step,
    // so Back from the dashboard returns to Home instead of a page the user already finished
    const replace = !curRoute() || (id === "view-dashboard" && (prev === "view-resume" || prev === "view-extraction"));
    history[replace ? "replaceState" : "pushState"](null, "", hash);
  }
  if (hash) lastNavHash = alreadyThere ? curRoute() : hash;
  if (hash && id !== "view-home") rememberRoute(alreadyThere ? curRoute() : hash);
}
// Remember the last page per user so that signing in again (new tab, reopened site, expired session) returns there
// instead of always landing on Home. Only used when the URL itself carries no page (see restoreRoute).
function rememberRoute(h) {
  try { if (state.user && h) localStorage.setItem("mi_last_route", JSON.stringify({ u: state.user.username, h })); } catch {}
}
function savedRoute() {
  try {
    const s = JSON.parse(localStorage.getItem("mi_last_route") || "null");
    return s && state.user && s.u === state.user.username && typeof s.h === "string" && s.h.startsWith("#/") ? s.h : null;
  } catch { return null; }
}
function toast(m) { const t = $("toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2800); }
let _loadTimer = null;
function showLoading(title, sub) {
  $("loading-title").textContent = title || "Working…";
  $("loading-sub").textContent = sub || "";
  const t0 = Date.now(); $("loading-timer").textContent = "0s";
  $("loading-overlay").classList.add("visible");
  clearInterval(_loadTimer);
  _loadTimer = setInterval(() => { $("loading-timer").textContent = Math.floor((Date.now() - t0) / 1000) + "s"; }, 250);
}
function hideLoading() { clearInterval(_loadTimer); _loadTimer = null; $("loading-overlay").classList.remove("visible"); }
function esc(s) { return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function authHeaders(extra = {}) { return state.token ? { ...extra, Authorization: `Bearer ${state.token}` } : extra; }
async function api(path, opts = {}, retries = 2) {
  // Only auto-retry idempotent GETs. Retrying a POST on a network blip could create
  // a duplicate row (e.g. a second resume/session) if the first one actually landed.
  const canRetry = (opts.method || "GET").toUpperCase() === "GET";
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(API_BASE + path, { ...opts, headers: authHeaders(opts.headers || {}) });
      if (!res.ok) { let d = res.statusText; try { d = (await res.json()).detail || d; } catch {} throw new Error(d); }
      return await res.json();
    } catch (e) {
      const isNetwork = e instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(e.message || "");
      if (canRetry && isNetwork && attempt < retries) { await new Promise((r) => setTimeout(r, 800 * (attempt + 1))); continue; }
      throw e;
    }
  }
}
function renderStepper(elId, current) {
  const steps = ["Resume", "Format", "Consent", "Checks", "Interview"];
  const el = $(elId); if (!el) return;
  el.innerHTML = steps.map((s, i) => {
    const cls = i < current ? "done" : i === current ? "current" : "";
    return `<span class="step ${cls}"><span class="num">${i < current ? "✓" : i + 1}</span>${s}</span>` + (i < steps.length - 1 ? '<span class="step-sep"></span>' : "");
  }).join("");
}

// ---------- health ----------
(async function health() {
  try { const h = await api("/api/health"); state.stt = !!h.stt; $("ollama-dot").className = "status-dot " + (h.ollama ? "ok" : "warn"); $("ollama-chip").title = h.ollama ? "AI ready" : "AI offline"; }
  catch { $("ollama-dot").className = "status-dot warn"; $("ollama-chip").title = "AI offline"; }
})();

// ---------- auth ----------
function setPasswordVisible(visible) {
  const input = $("auth-password"), btn = $("pw-toggle");
  input.type = visible ? "text" : "password";
  btn.setAttribute("aria-pressed", String(visible));
  const label = visible ? "Hide password" : "Show password";
  btn.setAttribute("aria-label", label); btn.title = label;
}
$("pw-toggle").addEventListener("click", () => { setPasswordVisible($("auth-password").type === "password"); $("auth-password").focus(); });
function setAuthMode(mode) {
  state.authMode = mode;
  setPasswordVisible(false);                 // always re-hide when switching sign in / sign up
  $("view-auth").classList.toggle("signin", mode === "signin");
  $("auth-title").textContent = mode === "signup" ? "Create your account" : "Welcome back";
  $("auth-sub").textContent = mode === "signup" ? "Sign up to start practising. Your interviews are saved privately to your account." : "Sign in to continue.";
  $("auth-btn").textContent = mode === "signup" ? "Create account" : "Sign in";
  $("auth-toggle-wrap").innerHTML = mode === "signup"
    ? 'Already have an account? <button class="link-btn" id="auth-toggle" style="color:var(--primary-600);font-weight:700;">Sign in</button>'
    : 'New here? <button class="link-btn" id="auth-toggle" style="color:var(--primary-600);font-weight:700;">Create an account</button>';
  $("auth-toggle").addEventListener("click", () => setAuthMode(mode === "signup" ? "signin" : "signup"));
}
setAuthMode("signup");
$("auth-btn").addEventListener("click", doAuth);
$("auth-password").addEventListener("keydown", (e) => { if (e.key === "Enter") doAuth(); });
async function doAuth() {
  const username = $("auth-username").value.trim(), password = $("auth-password").value, full_name = $("auth-fullname").value.trim();
  const msg = $("auth-msg");
  if (!username || !password) { msg.textContent = "Enter a username and password."; msg.className = "form-msg error"; return; }
  $("auth-btn").disabled = true; msg.textContent = "Please wait…"; msg.className = "form-msg";
  try {
    const path = state.authMode === "signup" ? "/api/signup" : "/api/login";
    const body = state.authMode === "signup" ? { username, password, full_name } : { username, password };
    const data = await api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    state.token = data.token; localStorage.setItem("mi_token", data.token);
    state.user = { username: data.username, full_name: data.full_name };
    afterLogin(data.has_resume, true);   // a fresh sign-in/sign-up always lands on the default home page, never a remembered route
  } catch (e) { msg.textContent = e.message; msg.className = "form-msg error"; }
  finally { $("auth-btn").disabled = false; }
}
// Forget where the user was: saved setup progress, and the page in the URL (e.g. #/report/123).
function clearSavedRoute() {
  try { sessionStorage.removeItem("mi_setup"); sessionStorage.removeItem("mi_speaker"); localStorage.removeItem("mi_last_route"); } catch {}
  try { history.replaceState(null, "", "/"); } catch {}
  lastNavHash = "";
}
function afterLogin(hasResume, fresh = false) {
  $("user-name").textContent = state.user.full_name || state.user.username;
  $("user-chip").classList.remove("hidden");
  if (window.self === window.top) {
    $("signout-btn").classList.remove("hidden");
  } else {
    $("signout-btn").classList.add("hidden");
  }
  $("dash-name").textContent = (state.user.full_name || state.user.username).split(" ")[0];
  state.hasResume = !!hasResume;
  preloadModules();                                                // Resume Builder loads alongside the Mock Interview
  $("home-name").textContent = $("dash-name").textContent;
  if (fresh) { clearSavedRoute(); show("view-home"); return; }   // explicit login: default page, nothing restored
  restoreRoute();                                                 // page refresh while signed in: keep the current page
}
// After a refresh, return to the page the user was on (pre-interview pages only). The interview room is never
// restored here: it is not persisted, so a refresh there behaves exactly as it did before.
function restoreRoute() {
  // URL has no page (reopened site / new tab): land on Home, never on the previously closed page.
  const h = curRoute(), saved = readSetup();           // read BEFORE any show(), which rewrites it
  if (isBuilderHash(h)) { openResumeBuilder(); return; }
  const rm = /^#\/report\/(\d+)$/.exec(h);
  if (rm) { lastNavHash = h; openPastReport(rm[1]); return; }   // refresh on a report page: reopen that report
  if (saved && state.hasResume && (saved.view === "view-devicecheck" || saved.view === "view-calibration")) {
    state.flow = saved.flow || "interview"; state.coding = !!saved.coding;
    if (saved.view === "view-devicecheck") { renderStepper("stepper-device", 3); show("view-devicecheck"); startDeviceCheck(); }
    else restoreCalibration();
    return;
  }
  const target = VIEW_OF[h];
  if (!target || target === "view-home" || target === "view-resume-builder" || (!state.hasResume && target !== "view-resume")) { show("view-home"); return; }
  if (saved) { state.flow = saved.flow || "interview"; state.coding = !!saved.coding; } else if (!state.flow) state.flow = "interview";
  lastNavHash = h;
  if (target === "view-consent") { goConsent(); return; }
  if (target === "view-dashboard") loadHistory();
  if (target === "view-resume") renderStepper("stepper-resume", 0);
  if (target === "view-type") renderStepper("stepper-type", 1);
  show(target);
}
// Refresh during calibration: stay on the calibration page, silently re-run every readiness check, and only
// let calibration proceed if they all pass; otherwise fall back to the device-check page showing what failed.
async function restoreCalibration() {
  renderStepper("stepper-calib", 4); show("view-calibration");
  $("calib-start").disabled = true;
  const keepSpeaker = (() => { try { return sessionStorage.getItem("mi_speaker") === "1"; } catch { return false; } })();
  const done = startDeviceCheck({ keepSpeaker });              // resets + re-validates synchronously-first, then async
  $("calib-instruction").textContent = "Re-validating your camera, microphone and environment…";
  await done;
  const run = checkRun;
  for (let i = 0; i < 40 && !deviceBlock && run === checkRun && !Object.entries(dchecks).every(([k, v]) => k === "speaker" || v); i++) await new Promise((r) => setTimeout(r, 250));
  if (run !== checkRun || document.querySelector(".view.active")?.id !== "view-calibration") return;
  if (devicesReady()) {
    $("calib-instruction").textContent = "Click “Start calibration” — then follow each green dot with your eyes.";
    $("calib-start").disabled = false;
  } else { renderStepper("stepper-device", 3); show("view-devicecheck"); toast("Please finish the setup checks again."); }
}
$("home-interview").addEventListener("click", () => {
  if (state.hasResume) { loadHistory(); show("view-dashboard"); }
  else { renderStepper("stepper-resume", 0); show("view-resume"); }
});
// ---------- AI Resume Builder (integrated module: same page, same login, same server) ----------
// The Resume Builder's React source (resume-src/) is compiled to web/resume/resume-module.js and
// mounted straight into #rb-root. Routes: #/home and #/resume (browser back/forward work).
let resumeBuilder = null;     // the mounted module handle (null until the module has loaded AND mounted)
let rbLoading = null;        // in-flight load promise, so concurrent callers share one download / one mount
let rbInitialPath = "/";     // route the module was mounted at
// Loads + mounts the Resume Builder exactly once. Called right after sign-in (see afterLogin) so the module is
// downloaded and initialised before the user opens it; openResumeBuilder() reuses the same promise/handle.
function loadResumeBuilder() {
  if (resumeBuilder) return Promise.resolve(resumeBuilder);
  if (rbLoading) return rbLoading;
  const host = $("rb-root");
  host.textContent = "Loading Resume Builder…";
  rbLoading = (async () => {
    const cfg = await api("/api/config");
    const mod = await import(`/resume/resume-module.js?v=${cfg.resume_module_version}`);
    if (typeof mod.mountResumeBuilder !== "function") throw new Error("module is missing its entry point");
    const rbBase = cfg.resume_api_base.startsWith("/") ? API_BASE + cfg.resume_api_base : cfg.resume_api_base;
    rbInitialPath = builderPathFromHash(curRoute());
    host.textContent = "";
    resumeBuilder = mod.mountResumeBuilder(host, {
      apiBase: rbBase,
      getToken: () => state.token,
      onHome: () => { history.pushState(null, "", "#/home"); show("view-home"); },   // "Home" on the Resume Builder start page
      initialPath: rbInitialPath,
      onRoute: (path, replace) => {                                      // each step = one browser history entry
        if (document.querySelector(".view.active")?.id !== "view-resume-builder") return;   // ignore updates while hidden / after leaving
        const wanted = path === "/" ? RB_HASH : RB_HASH + path;
        if (curRoute() !== wanted) history[replace ? "replaceState" : "pushState"](null, "", wanted);
        lastNavHash = wanted;
        rememberRoute(wanted);
      },
    });
    return resumeBuilder;
  })().catch((e) => {
    rbLoading = null; resumeBuilder = null;                              // allow a retry the next time the page is opened
    console.error("Resume Builder failed to load", e);
    host.textContent = "Could not load the Resume Builder (" + e.message + "). Check your connection and reopen this page to try again.";
    throw e;
  });
  return rbLoading;
}
// Start both modules after sign-in: the Mock Interview is the page itself (already loaded); the Resume Builder is
// loaded + mounted in the background so it is ready the moment the user opens it. Failures are reported once here
// and again, with a retry, when the user opens the page.
function preloadModules() {
  loadResumeBuilder().catch(() => toast("The Resume Builder could not be loaded. It will retry when you open it."));
}
async function openResumeBuilder() {
  show("view-resume-builder");
  try {
    const rb = await loadResumeBuilder();
    // deep link (refresh / Back onto a step) that arrived while the module was still loading: go to that step
    const want = builderPathFromHash(curRoute());
    if (document.querySelector(".view.active")?.id === "view-resume-builder" && isBuilderHash(curRoute()) && want !== rbInitialPath) {
      rbInitialPath = want; rb.navigate(want);
    }
  } catch { /* message already shown inside the page */ }
}
// Back / Forward: show the page that matches the URL (covers every page in ROUTE_OF, not just Home + Resume Builder)
window.addEventListener("popstate", () => {
  if (!state.user) return;
  const cur = document.querySelector(".view.active")?.id;
  if (LOCKED_VIEWS.has(cur)) {                         // mid-interview: stay put, use the on-page Back button
    history.pushState(null, "", lastNavHash || "#/dashboard");
    if (cur !== "view-room") toast("Use the Back button on this page to go back.");
    return;
  }
  if (isBuilderHash(curRoute())) {                  // a Resume Builder step: show it and move the module to that step
    lastNavHash = curRoute();
    if (resumeBuilder) {
      if (cur !== "view-resume-builder") show("view-resume-builder");
      resumeBuilder.navigate(builderPathFromHash(curRoute()));
    } else openResumeBuilder();
    return;
  }
  const rm = /^#\/report\/(\d+)$/.exec(curRoute());   // Back/Forward onto a report entry: (re)load that report
  if (rm) {
    lastNavHash = curRoute();
    if (cur !== "view-report" || String(state.sessionId) !== rm[1]) openPastReport(rm[1]);
    return;
  }
  const target = VIEW_OF[curRoute()];
  if (!target || target === cur) { if (target) lastNavHash = curRoute(); return; }
  // after an assessment, Back must not re-enter the setup pages: go to the Dashboard instead
  if (cur === "view-report" && (target === "view-type" || target === "view-consent")) {
    if (target === "view-type") { history.back(); return; }   // skip the format page: the entry before it is the Dashboard
    history.replaceState(null, "", "#/dashboard"); lastNavHash = "#/dashboard";
    loadHistory(); show("view-dashboard");
    return;
  }
  lastNavHash = curRoute();
  if (target === "view-consent") { goConsent(); return; }   // resets the checkbox and stepper like a fresh visit
  {
    if (target === "view-dashboard") loadHistory();
    if (target === "view-resume") renderStepper("stepper-resume", 0);
    if (target === "view-type") { state.flow = "interview"; renderStepper("stepper-type", 1); }
    show(target);
  }
});
$("home-resume-builder").addEventListener("click", () => { history.pushState(null, "", RB_HASH); openResumeBuilder(); resumeBuilder?.navigate("/"); });
$("dash-home-btn").addEventListener("click", () => show("view-home"));
$("signout-btn").addEventListener("click", () => { clearSavedRoute(); localStorage.removeItem("mi_token"); location.reload(); });

async function autoLoginSso(username, fullName) {
  try {
    const data = await api("/api/sso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, full_name: fullName })
    });
    state.token = data.token;
    localStorage.setItem("mi_token", data.token);
    state.user = { username: data.username, full_name: data.full_name };
    afterLogin(data.has_resume);
    return true;
  } catch (err) {
    const password = "lms_integrated_pass";
    try {
      const logData = await api("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      state.token = logData.token;
      localStorage.setItem("mi_token", logData.token);
      state.user = { username: logData.username, full_name: logData.full_name };
      afterLogin(logData.has_resume);
      return true;
    } catch {
      try {
        const signData = await api("/api/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password, full_name: fullName })
        });
        state.token = signData.token;
        localStorage.setItem("mi_token", signData.token);
        state.user = { username: signData.username, full_name: signData.full_name };
        afterLogin(signData.has_resume);
        return true;
      } catch (signupErr) {
        console.error("Auto login failed:", signupErr);
        return false;
      }
    }
  }
}

// Auto-authenticate using LMS portal credentials if passed
const urlParams = new URLSearchParams(window.location.search);
const ssoUser = !CFG.allowUrlSso ? null : urlParams.get("lms_user") || urlParams.get("username") || urlParams.get("user") || urlParams.get("email");
const ssoName = urlParams.get("lms_name") || urlParams.get("full_name") || urlParams.get("name");

(async function initAuth() {
  if (ssoUser) {
    const ok = await autoLoginSso(ssoUser, ssoName);
    if (ok) return;
  }

  if (state.token) {
    try {
      const me = await api("/api/me");
      state.user = { username: me.username, full_name: me.full_name };
      afterLogin(me.has_resume);
      return;
    } catch {
      state.token = null;
      localStorage.removeItem("mi_token");
    }
  }

  if (CFG.allowUrlSso) window.addEventListener("message", async (e) => {
    if (e.data && e.data.type === "LMS_AUTH" && e.data.user) {
      const { username, full_name } = e.data.user;
      if (username) {
        await autoLoginSso(username, full_name);
      }
    }
  });

  // Only show manual auth view if standalone and not logged in
  show("view-auth");
})();

// ---------- resume ----------
const dz = $("dropzone"), resumeInput = $("resume-input");
dz.addEventListener("click", () => resumeInput.click());
dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag"); });
dz.addEventListener("dragleave", () => dz.classList.remove("drag"));
dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("drag"); if (e.dataTransfer.files[0]) uploadResume(e.dataTransfer.files[0]); });
resumeInput.addEventListener("change", () => { if (resumeInput.files[0]) uploadResume(resumeInput.files[0]); });
async function uploadResume(file) {
  const msg = $("resume-msg");
  msg.textContent = ""; msg.className = "form-msg";
  const form = new FormData(); form.append("file", file);
  showLoading("Preparing your interview", "Generating your interview questions and coding problems from your resume. This can take a few minutes — please keep this tab open.");
  try {
    const data = await api("/api/resume", { method: "POST", body: form });
    state.resume = data;
    renderExtraction(data);
    renderStepper("stepper-extract", 1);
    show("view-extraction");
  } catch (e) { msg.textContent = "Upload failed: " + e.message; msg.className = "form-msg error"; }
  finally { hideLoading(); }
}
function renderExtraction(d) {
  const lv = d.counts?.levels || {};
  let html = "";
  html += `<div class="proj" style="background:var(--primary-soft);border-color:transparent;">`;
  html += `<b>${esc(d.candidate_name || "Candidate")}</b>`;
  if (d.declared_stack) html += `<div class="tech" style="color:var(--primary-600);font-weight:600;">Primary stack: ${esc(d.declared_stack)}</div>`;
  html += `</div>`;
  if (d.skills?.length) html += `<h2 class="section" style="margin-top:16px;">Skills</h2><div class="pill-row">${d.skills.map((s) => `<span class="pill">${esc(s)}</span>`).join("")}</div>`;
  if (d.projects?.length) {
    html += `<h2 class="section" style="margin-top:16px;">Projects</h2>`;
    d.projects.forEach((p) => { html += `<div class="proj"><b>${esc(p.name || "Project")}</b>${esc(p.description || "")}<div class="tech">${(p.technologies || []).map(esc).join(" · ")}</div></div>`; });
  }
  html += `<div class="demo-hint" style="margin-top:18px;">✅ Generated <b>${d.counts?.interview_questions || 0}</b> interview questions (easy ${lv.easy || 0} · medium ${lv.medium || 0} · hard ${lv.hard || 0}) and <b>${d.counts?.coding || 0}</b> coding problems from your skills — all ready.</div>`;
  $("extract-body").innerHTML = html || '<div class="muted">No structured details found — generic questions will be used.</div>';
}
$("extract-continue").addEventListener("click", () => { loadHistory(); show("view-dashboard"); });
$("extract-reupload").addEventListener("click", () => { $("resume-msg").textContent = ""; renderStepper("stepper-resume", 0); show("view-resume"); });
$("resume-skip").addEventListener("click", () => { loadHistory(); show("view-dashboard"); });

// ---------- dashboard ----------
async function loadHistory() {
  const el = $("history");
  try {
    const all = (await api("/api/sessions")).sessions;
    const sessions = all.filter((s) => !pendingDeletes.has(String(s.id)));   // hide attempts inside their Undo window
    if (!sessions.length) { el.innerHTML = '<div class="muted">No attempts yet.</div>'; return; }
    el.innerHTML = `<table><thead><tr><th>When</th><th>Type</th><th>Status</th><th>Score</th><th></th></tr></thead><tbody>${
      sessions.map((s) => `<tr><td>${s.started_at ? new Date(s.started_at).toLocaleString() : "—"}</td>
        <td>${s.mode}${s.coding ? " + coding" : ""}</td>
        <td><span class="pill ${s.status === "completed" ? "completed" : ""}">${s.status}</span></td>
        <td>${s.score != null ? s.score + "/100" : "—"}</td>
        <td class="row-actions">${s.status === "completed" ? `<button class="btn btn-ghost btn-sm" data-sid="${s.id}">View report</button>` : ""}
          <button class="btn btn-delete btn-sm" data-del="${s.id}" title="Delete this attempt" aria-label="Delete this attempt"><svg viewBox="0 0 512 512" width="26" height="26" aria-hidden="true"><path fill="#e63946" d="M178 92l10-30q7-22 30-22h76q23 0 30 22l10 30h-26l-7-20q-2-6-9-6h-68q-7 0-9 6l-7 20z"/><rect fill="#e63946" x="48" y="90" width="416" height="74" rx="37"/><path fill="#e63946" d="M82 186h348l-18 244q-3 54-52 54H152q-50 0-52-54z"/><rect fill="#ececec" x="198" y="238" width="32" height="118" rx="16"/><rect fill="#ececec" x="282" y="238" width="32" height="118" rx="16"/></svg></button></td></tr>`).join("")}</tbody></table>`;
    el.querySelectorAll("button[data-sid]").forEach((b) => b.addEventListener("click", () => openPastReport(b.dataset.sid)));
    el.querySelectorAll("button[data-del]").forEach((b) => b.addEventListener("click", () => deleteAttempt(b.dataset.del, b)));
  } catch { el.innerHTML = '<div class="muted">Could not load history.</div>'; }
}
// Delete with a 5-second Undo: the row is hidden at once and the real DELETE is only sent when the window closes,
// so Undo is a genuine undo (nothing has touched the database yet). If the tab is closed inside the window,
// pagehide sends the delete (keepalive) so a "deleted" attempt never comes back.
const UNDO_MS = 5000;
const pendingDeletes = new Map();   // session id -> { timer, row }
function toastUndo(msg, onUndo, ms) {
  const t = $("toast");
  t.textContent = "";
  const span = document.createElement("span"); span.textContent = msg;
  const b = document.createElement("button"); b.type = "button"; b.className = "toast-undo"; b.textContent = "Undo";
  b.addEventListener("click", () => { clearTimeout(toast._t); t.classList.remove("show"); onUndo(); });
  t.append(span, b); t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), ms);
}
async function finalizeDelete(sid) {
  const p = pendingDeletes.get(sid); if (!p) return;
  pendingDeletes.delete(sid);
  try { await api(`/api/session/${sid}`, { method: "DELETE" }); }
  catch (e) { if (p.row) p.row.style.display = ""; toast("Could not delete: " + e.message); loadHistory(); }
}
function deleteAttempt(sid, btn) {
  if (pendingDeletes.has(sid)) return;
  const row = btn.closest("tr"); if (row) row.style.display = "none";
  pendingDeletes.set(sid, { row, timer: setTimeout(() => finalizeDelete(sid), UNDO_MS) });
  toastUndo("Deleted successfully", () => {
    const p = pendingDeletes.get(sid); if (!p) return;
    clearTimeout(p.timer); pendingDeletes.delete(sid);
    if (p.row) p.row.style.display = "";
    loadHistory();
  }, UNDO_MS);
}
window.addEventListener("pagehide", () => {
  for (const [sid, p] of pendingDeletes) {
    clearTimeout(p.timer);
    try { fetch(`${API_BASE}/api/session/${sid}`, { method: "DELETE", headers: authHeaders(), keepalive: true }); } catch {}
  }
  pendingDeletes.clear();
});
async function openPastReport(sid) {
  try {
    const d = await api(`/api/session/${sid}`);
    state.sessionId = d.id; state.flow = d.mode; state.coding = d.coding; state.transcript = d.transcript || [];
    state.codingResult = (d.report && d.report.coding_result) || null;
    renderReport(d.report || { score: d.score, transcript: d.transcript });
    show("view-report");
  } catch (e) {
    toast("Could not open report: " + e.message);
    if (document.querySelector(".view.active")?.id !== "view-report") {   // arrived via URL/Back with nothing to show → Dashboard
      history.replaceState(null, "", "#/dashboard"); lastNavHash = "#/dashboard";
      loadHistory(); show("view-dashboard");
    }
  }
}
$("new-resume-btn").addEventListener("click", () => { $("resume-msg").textContent = ""; renderStepper("stepper-resume", 0); show("view-resume"); });
$("go-interview").addEventListener("click", () => { state.flow = "interview"; renderStepper("stepper-type", 1); show("view-type"); });
$("go-assignment").addEventListener("click", () => { state.flow = "assignment"; state.coding = false; goConsent(); });
$("type-back").addEventListener("click", () => history.back());   // previous page = Dashboard
$("type-discussion").addEventListener("click", () => { state.coding = false; goConsent(); });
$("type-coding").addEventListener("click", () => { state.coding = true; goConsent(); });

// ---------- consent ----------
function goConsent() { renderStepper("stepper-consent", 2); resetConsent(); show("view-consent"); }
function resetConsent() { $("consent-all").checked = false; $("consent-continue").disabled = true; }
$("consent-all").addEventListener("change", () => { $("consent-continue").disabled = !$("consent-all").checked; });
$("consent-back").addEventListener("click", () => history.back());   // previous page = Dashboard (Assignment) or Interview format
$("consent-continue").addEventListener("click", () => { renderStepper("stepper-device", 3); startDeviceCheck(); show("view-devicecheck"); });

// ---------- device check ----------
// Pre-interview validation, in order: AI API key → browser → camera → microphone → background noise → readiness.
// Each check shows one of: not checked / checking / passed / failed / action required, and the Continue button
// is enabled ONLY when every mandatory check has passed — warnings never grant access.
const NOISE_MAX = 75;     // speech-band level (0-255); at or above this the room is too noisy to start
const dchecks = { browser: false, mic: false, speaker: false, face: false, noise: false };
const REQUIRED_TEXT = { browser: "a supported browser", mic: "a working microphone", speaker: "speaker confirmation", face: "your face visible (one person)", noise: "a quiet environment" };
let audioStop = null, faceLoopId = null, stopDeviceWatch = null, checkRun = 0, deviceBlock = "", deviceQuiet = false;   // deviceQuiet: blocked, but the reason is already shown on its own row
function setChk(id, cls, txt) { const el = $(id); el.className = "check-state " + cls; el.textContent = txt; }
function updateDeviceContinue() {
  const missing = Object.keys(REQUIRED_TEXT).filter((k) => !dchecks[k]);
  $("device-continue").disabled = missing.length > 0;
  $("device-msg").textContent = "";   // no hint lines under the checks
}
// Live re-verification right before access is granted (never trust an earlier "passed").
function devicesReady() {
  const st = proctor.deviceStatus();
  return Object.values(dchecks).every(Boolean) && st.audio && st.video;
}
// Drops EVERY piece of per-interview setup state and releases camera/mic, so the next interview starts from zero.
function resetInterviewSetup() {
  checkRun++;                                   // invalidates any in-flight check from the previous run
  Object.keys(dchecks).forEach((k) => (dchecks[k] = false));
  deviceBlock = ""; deviceQuiet = false;
  if (faceLoopId) { clearInterval(faceLoopId); faceLoopId = null; }
  if (audioStop) { try { audioStop(); } catch {} audioStop = null; }
  if (stopDeviceWatch) { try { stopDeviceWatch(); } catch {} stopDeviceWatch = null; }
  proctor.stopCamera();                         // stops tracks + closes the audio analyser
  $("check-cam").srcObject = null;
  state.baseline = null;
  $("calib-join").classList.add("hidden"); $("calib-start").textContent = "Start calibration";
  $("calib-instruction").textContent = "Click “Start calibration” — then follow each green dot with your eyes.";
}
function resetDeviceCheckUI() {
  ["chk-browser", "chk-net", "chk-mic", "chk-face", "chk-noise"].forEach((id) => setChk(id, "checking", "not checked"));
  $("api-retry").classList.add("hidden");
  $("mic-meter").style.width = "0%"; $("chk-mic").closest(".check-row").querySelector(".check-icon").classList.remove("mic-live");
  $("tone-ok").classList.add("hidden"); $("tone-ok").textContent = "I heard it ✓";
  $("noise-btn").disabled = true;
}
function blockDevices(msg) { deviceBlock = msg; $("api-retry").classList.remove("hidden"); updateDeviceContinue(); }
const mediaWhy = (e) => (e === "NotAllowedError" || e === "SecurityError") ? "permission denied" : (e === "NotFoundError" || e === "OverconstrainedError") ? "not found" : "unavailable";

// 4. Background noise — measured automatically; the RESULT decides access.
async function runNoiseCheck() {
  const run = checkRun, s = proctor.getStream();
  dchecks.noise = false; updateDeviceContinue();
  if (!s || !proctor.deviceStatus().audio) { setChk("chk-noise", "warn", "action required"); return; }
  // After a page refresh the browser keeps audio suspended until a click; a suspended context reads as silence,
  // which would wrongly "pass" the noise check. Never trust it — ask for a click instead.
  if (!(await proctor.audioRunning(s))) {
    setChk("chk-noise", "warn", "action required"); $("noise-btn").disabled = false;
    deviceBlock = "";
    updateDeviceContinue(); return;
  }
  setChk("chk-noise", "checking", "listening 3s… stay quiet"); $("noise-btn").disabled = true;
  const floor = await proctor.measureNoiseFloor(s, 3000);
  if (run !== checkRun) return;
  $("noise-btn").disabled = false;
  if (!proctor.deviceStatus().audio) { setChk("chk-noise", "warn", "action required"); return; }   // mic vanished mid-test
  if (floor < NOISE_MAX) { dchecks.noise = true; setChk("chk-noise", "pass", "Passed"); deviceBlock = ""; }
  else {
    setChk("chk-noise", "fail", "Too Noisy");
    deviceBlock = "Background noise is too high. Move somewhere quieter (no other voices), then click “Test 3s” again.";
    toast("Too much background noise — the interview can't start until the room is quiet.");
  }
  updateDeviceContinue();
}
function onDeviceLost() {                       // camera/mic unplugged, revoked or OS-muted
  const cur = document.querySelector(".view.active")?.id;
  if (cur !== "view-devicecheck" && cur !== "view-calibration") return;
  const st = proctor.deviceStatus();
  if (!st.audio) { dchecks.mic = false; dchecks.noise = false; setChk("chk-mic", "fail", "disconnected"); setChk("chk-noise", "warn", "action required"); }
  if (!st.video) { dchecks.face = false; setChk("chk-face", "fail", "camera disconnected"); }
  if (st.audio && st.video) return;
  blockDevices("A camera or microphone was disconnected or blocked. Reconnect it and click “Re-check”.");
  if (cur === "view-calibration") show("view-devicecheck");
}
navigator.mediaDevices?.addEventListener?.("devicechange", () => { if (stopDeviceWatch) onDeviceLost(); });

async function startDeviceCheck(opts = {}) {
  resetInterviewSetup(); resetDeviceCheckUI();
  // Only a refresh DURING calibration keeps the (manual) speaker confirmation; every other run starts fully fresh.
  if (opts.keepSpeaker) { dchecks.speaker = true; $("tone-ok").classList.remove("hidden"); $("tone-ok").textContent = "confirmed ✓"; }
  updateDeviceContinue();
  const run = checkRun, stale = () => run !== checkRun;
  dchecks.browser = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  setChk("chk-browser", dchecks.browser ? "pass" : "fail", dchecks.browser ? "supported ✓" : "failed");
  if (!dchecks.browser) { blockDevices("This browser lacks the required camera/microphone APIs. Use a current Chrome, Edge or Firefox."); return; }
  try { const t0 = performance.now(); await api("/api/health"); setChk("chk-net", "pass", `${Math.round(performance.now() - t0)}ms ✓`); } catch { setChk("chk-net", "warn", "offline"); }
  if (stale()) return;
  // 2+3. Camera and microphone (browser permission prompt happens here; already-granted permissions don't re-prompt,
  // but a brand-new stream is always opened so we verify the devices work right now).
  setChk("chk-mic", "checking", "checking…"); setChk("chk-face", "checking", "checking…");
  const cam = await proctor.startCamera($("check-cam"));
  if (stale()) { proctor.stopCamera(); return; }
  if (!cam.ok) {
    const p = await proctor.probeDevices();
    if (stale()) return;
    if (p.cam) setChk("chk-face", "fail", "camera " + mediaWhy(p.cam)); else setChk("chk-face", "warn", "action required");
    if (p.mic) setChk("chk-mic", "fail", "microphone " + mediaWhy(p.mic)); else setChk("chk-mic", "warn", "action required");
    setChk("chk-noise", "warn", "action required");
    blockDevices("Camera and microphone access is required. Allow both in the browser (lock icon in the address bar) and connect any missing device, then click “Re-check”.");
    return;
  }
  stopDeviceWatch = proctor.watchDevices(onDeviceLost);
  const stream = proctor.getStream();
  const micIcon = $("chk-mic").closest(".check-row").querySelector(".check-icon");
  audioStop = proctor.startSetupMeter(stream, (lv) => { $("mic-meter").style.width = lv + "%"; micIcon.classList.toggle("mic-live", lv > 8); });
  const st = proctor.deviceStatus();
  if (!st.audio) { setChk("chk-mic", "fail", "no signal"); setChk("chk-noise", "warn", "action required"); blockDevices("The microphone isn't delivering audio. Check it isn't muted or in use by another app, then click “Re-check”."); return; }
  dchecks.mic = true; setChk("chk-mic", "pass", "working ✓");
  // Background noise is NEVER measured automatically — only when the user clicks "Test 3s".
  setChk("chk-noise", "warn", "not tested"); $("noise-btn").disabled = false;
  deviceBlock = "";
  // Face detection runs alongside the noise measurement.
  setChk("chk-face", "checking", "loading model…");
  const faceReady = proctor.loadFaceModel().then((modelOk) => {
    if (stale()) return;
    const faceLoop = faceLoopId = setInterval(() => {
      const curView = document.querySelector(".view.active")?.id;
      if (stale() || (curView !== "view-devicecheck" && curView !== "view-calibration")) { clearInterval(faceLoop); return; }
      if (curView === "view-calibration" && dchecks.face) { clearInterval(faceLoop); return; }   // don't compete with calibration's own gaze sampling
      if (!proctor.deviceStatus().video) { dchecks.face = false; setChk("chk-face", "fail", "camera disconnected"); updateDeviceContinue(); return; }
      if (!modelOk) { dchecks.face = true; setChk("chk-face", "warn", "camera on (detection n/a)"); updateDeviceContinue(); clearInterval(faceLoop); return; }
      const { faces } = proctor.detectOnce($("check-cam"));
      if (faces === 1) { dchecks.face = true; setChk("chk-face", "pass", "face detected ✓"); }
      else if (faces > 1) { dchecks.face = false; setChk("chk-face", "fail", `${faces} people!`); }
      else if (faces === 0 && !dchecks.face) setChk("chk-face", "warn", "action required");   // once passed, a momentary miss must not undo it
      updateDeviceContinue();
    }, 500);
  });
  await faceReady;
  updateDeviceContinue();
}
$("api-retry").addEventListener("click", startDeviceCheck);   // "Re-check": re-runs the WHOLE sequence from scratch
$("tone-btn").addEventListener("click", () => {
  try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 440; o.connect(g); g.connect(ctx.destination); g.gain.value = 0.1; o.start(); setTimeout(() => { o.stop(); ctx.close(); }, 600); $("tone-ok").classList.remove("hidden"); } catch { toast("Could not play tone."); }
});
$("tone-ok").addEventListener("click", () => { try { sessionStorage.setItem("mi_speaker", "1"); } catch {} dchecks.speaker = true; $("tone-ok").textContent = "confirmed ✓"; updateDeviceContinue(); });
$("noise-btn").addEventListener("click", () => { if (!proctor.getStream()) { toast("Fix the failed checks above first."); return; } runNoiseCheck(); });
$("device-back").addEventListener("click", () => { cleanupMedia(); goConsent(); });
$("device-continue").addEventListener("click", () => {
  if (!devicesReady()) { toast("A required check no longer passes."); updateDeviceContinue(); return; }
  renderStepper("stepper-calib", 4); show("view-calibration");
});

// ---------- gaze calibration ----------
$("calib-back").addEventListener("click", () => { renderStepper("stepper-device", 3); show("view-devicecheck"); startDeviceCheck(); });   // returning to the device check re-runs it from scratch
$("calib-start").addEventListener("click", runCalibration);
async function runCalibration() {
  $("calib-start").disabled = true; const dot = $("calib-dot"); dot.classList.add("on");
  // 9-point grid (+ a final centre) — gaze is sampled at EVERY point so we learn
  // the candidate's real on-screen gaze range, not a single-point guess.
  const points = [[50, 50], [8, 8], [50, 8], [92, 8], [92, 50], [92, 92], [50, 92], [8, 92], [8, 50], [50, 50]];
  const samples = []; let captured = 0;
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i]; dot.style.left = x + "%"; dot.style.top = y + "%";
    $("calib-instruction").textContent = `Look at the dot… (${i + 1}/${points.length}) · captured ${captured}`;
    await new Promise((r) => setTimeout(r, 650));
    const g = await proctor.sampleGaze($("check-cam"), 550);
    if (g) { samples.push(g); captured++; $("calib-instruction").textContent = `Look at the dot… (${i + 1}/${points.length}) · captured ${captured} ✓`; }
  }
  dot.classList.remove("on");
  if (samples.length >= 4) {
    const hs = samples.map((s) => s.h), vs = samples.map((s) => s.v);
    state.baseline = { hMin: Math.min(...hs), hMax: Math.max(...hs), vMin: Math.min(...vs), vMax: Math.max(...vs) };
    $("calib-instruction").textContent = `Calibrated ✓ — captured ${captured} gaze points across the screen. You're ready to join.`;
  } else if (samples.length >= 1) {
    state.baseline = samples[samples.length - 1];
    $("calib-instruction").textContent = `Calibrated (limited — only ${captured} points captured). You can still join.`;
  } else {
    state.baseline = null;
    $("calib-instruction").textContent = "Gaze not detected (camera/model unavailable) — off-screen detection will be skipped. You can still join.";
  }
  $("calib-join").classList.remove("hidden"); $("calib-start").disabled = false; $("calib-start").textContent = "Re-run calibration";
}
$("calib-join").addEventListener("click", joinInterview);

// ---------- join → session + room ----------
async function joinInterview() {
  // Final readiness gate: every mandatory check must STILL pass and both devices must be live right now.
  if (!devicesReady()) { toast("Setup checks incomplete — please redo the device check."); renderStepper("stepper-device", 3); show("view-devicecheck"); startDeviceCheck(); return; }
  $("calib-join").disabled = true;
  showLoading("Starting your interview", "Setting up your proctored session…");
  try {
    // The server re-validates the API key itself (503 if not accepted), so this cannot be bypassed from the client.
    const data = await api("/api/session/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: state.flow, coding: state.coding }) });
    state.sessionId = data.session_id; state.plan = data.plan; state.coding = data.coding;
  } catch (e) {
    hideLoading(); $("calib-join").disabled = false;
    toast("Interview cannot start: " + e.message);
    renderStepper("stepper-device", 3); show("view-devicecheck"); startDeviceCheck();   // shows the failed API-key check with the reason
    return;
  }
  hideLoading(); $("calib-join").disabled = false;
  state.itemIndex = 0; state.transcript = []; state.codingResult = null; state.events = [];
  state.violations = { leftScreen: 0, faceAbsent: 0, secondPerson: 0, lastLeftAt: 0 };
  state.terminated = false; state.terminationReason = null; state.ended = false;
  $("coding-result").className = "run-result"; disposeEditor(); $("monaco-editor").innerHTML = ""; state.problem = null;

  const stream = proctor.getStream();
  if (stream) { $("proctor-cam").srcObject = stream; $("proctor-cam").play?.().catch(() => {}); $("proctor-cam").classList.add("visible"); $("proctor-badge").classList.add("visible"); }
  await enterLockdown(document.documentElement, { onEvent: pushEvent, onFullscreenExit: () => $("fs-overlay").classList.add("visible") });
  state.stopMonitor = proctor.startMonitoring($("proctor-cam"), { baseline: state.baseline, onEvent: pushEvent });

  $("room-title").textContent = state.flow === "assignment" ? "Assignment in progress" : "Interview in progress";
  $("room-mode-label").textContent = state.flow === "assignment" ? "Assignment · coding problems only" : (state.coding ? "Interview · questions, then a coding round" : "Interview · spoken discussion");
  show("view-room");
  scheduleAttentionChecks();
  renderItem();
}
function pushEvent(e) {
  state.events.push(e);
  const label = { tab_switch: "Tab/window switch detected", fullscreen_exit: "Left fullscreen", copy_paste: "Copy/paste blocked", multiple_faces: "Second person detected", face_absent: "Face not visible", background_noise: "Background noise" }[e.type];
  if (label) toast("⚠ " + label);
  // auto-terminate on repeated suspicious activity
  if (!$("view-room").classList.contains("active") || state.terminated) return;
  const v = state.violations;
  if (e.type === "tab_switch" || e.type === "fullscreen_exit") { if (e.ts - v.lastLeftAt > 1200) { v.leftScreen++; v.lastLeftAt = e.ts; } }
  else if (e.type === "face_absent") v.faceAbsent++;
  else if (e.type === "multiple_faces") v.secondPerson++;
  let reason = null;
  if (v.secondPerson >= 1) reason = "A second person was detected in the camera frame.";
  else if (v.faceAbsent >= 2) reason = "Your face was not visible on camera more than once.";
  else if (v.leftScreen >= 3) reason = "You left the interview screen / switched tabs 3 times.";
  if (reason) terminateInterview(reason);
}
function terminateInterview(reason) {
  if (state.terminated) return;
  state.terminated = true; state.terminationReason = reason;
  toast("⛔ Interview ended — suspicious activity recorded");
  endInterview();
}
$("fs-resume").addEventListener("click", async () => { await reenterFullscreen(); $("fs-overlay").classList.remove("visible"); });

// ---------- "Click me" attention checks ----------
// A small button appears 4–6 times at random gaze-point positions. The candidate
// must spot & click it within a short window; misses are reported as attention lapses.
const GAZE_POINTS = [[50, 50], [8, 8], [50, 8], [92, 8], [92, 50], [92, 92], [50, 92], [8, 92], [8, 50]];
const GAZE_LABELS = ["center", "top-left", "top-center", "top-right", "mid-right", "bottom-right", "bottom-center", "bottom-left", "mid-left"];
let attentionTimers = [];
function scheduleAttentionChecks() {
  stopAttentionChecks();
  state.attention = { shown: 0, clicked: 0, missed: 0 };
  const count = 4 + Math.floor(Math.random() * 3);          // 4–6 checks
  let t = 15000 + Math.random() * 15000;                    // first after 15–30s
  for (let i = 0; i < count; i++) {
    attentionTimers.push(setTimeout(showClickMe, t));
    t += 25000 + Math.random() * 25000;                     // then every 25–50s
  }
}
function showClickMe() {
  if (!$("view-room").classList.contains("active")) return;
  const cm = $("clickme");
  const i = Math.floor(Math.random() * GAZE_POINTS.length);
  const [x, y] = GAZE_POINTS[i]; const point = GAZE_LABELS[i];
  cm.style.left = `calc(${x}% - 60px)`; cm.style.top = `calc(${y}% - 24px)`;
  cm.classList.add("visible");
  state.attention.shown++;
  state.events.push({ type: "attention_shown", ts: Date.now(), point });
  let done = false;
  const onClick = () => { if (done) return; done = true; state.attention.clicked++; state.events.push({ type: "attention_clicked", ts: Date.now(), point }); cm.classList.remove("visible"); cm.removeEventListener("click", onClick); clearTimeout(cm._to); };
  cm.addEventListener("click", onClick);
  cm._to = setTimeout(() => { if (done) return; done = true; cm.removeEventListener("click", onClick); state.attention.missed++; state.events.push({ type: "attention_missed", ts: Date.now(), point }); cm.classList.remove("visible"); toast(`⚠ Missed a 'Click me' check (${point})`); }, 4000);
}
function stopAttentionChecks() {
  attentionTimers.forEach(clearTimeout); attentionTimers = [];
  const cm = $("clickme"); if (cm) { cm.classList.remove("visible"); clearTimeout(cm._to); }
}

// ---------- real-time rolling interview ----------
// Hands-free: question is spoken, then we listen. If the candidate doesn't start
// within 15s → move on. Once they start, a 6s pause means the answer is done.
const NO_ANSWER_MS = 15000, PAUSE_MS = 15000, SRV_LAG_MS = 18000;
const RING_C = 2 * Math.PI * 19;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recog = null, engine = null;

function setStatus(text, cls) { $("live-status-text").textContent = text; const d = document.querySelector("#live-status .live-dot"); if (d) d.className = "live-dot " + (cls || ""); }
function setCountdown(secondsLeft, total) {
  const frac = total ? Math.max(0, Math.min(1, secondsLeft / total)) : 0;
  const ring = $("ring-prog"); ring.style.strokeDasharray = RING_C; ring.style.strokeDashoffset = RING_C * (1 - frac);
  ring.style.stroke = !total ? "var(--border)" : (secondsLeft <= (total <= 6 ? 2 : 4) ? "var(--amber)" : "var(--primary)");
  $("countdown-num").textContent = total && secondsLeft > 0 ? Math.ceil(secondsLeft) : "–";
}
function drawEqualizer(lv) { document.querySelectorAll("#equalizer span").forEach((b) => { b.style.height = Math.max(12, Math.min(100, 12 + lv * (0.6 + Math.random() * 0.9))) + "%"; }); }
function resetEqualizer() { document.querySelectorAll("#equalizer span").forEach((b) => (b.style.height = "12%")); }

function renderItem() {
  if (state.ended) return;                       // interview already over — do not continue the loop
  const item = state.plan[state.itemIndex]; const n = state.plan.length;
  $("q-progress").style.width = (state.itemIndex / n) * 100 + "%";
  if (!item) return endInterview();
  stopEngine();
  if (item.type === "coding") {
    $("q-counter").textContent = `Coding round · item ${state.itemIndex + 1} of ${n}`;
    $("discussion-block").classList.add("hidden"); $("coding-panel").classList.remove("hidden");
    loadCodingItem(item);
    speak("Here is your coding problem. Read it, write your solution, run the tests, and submit when ready.");
  } else {
    $("q-counter").textContent = `Question ${state.itemIndex + 1} of ${n}`;
    disposeEditor(); $("coding-panel").classList.add("hidden"); $("discussion-block").classList.remove("hidden");
    $("current-question").textContent = item.question;
    $("live-caption").textContent = ""; setCountdown(0, 0); setStatus("Interviewer is asking…", "asking");
    speak(item.question, () => startListening(item));
  }
}
function nextItem() { if (state.ended) return; stopEngine(); state.itemIndex++; if (state.itemIndex >= state.plan.length) endInterview(); else renderItem(); }

function speak(text, onDone) {
  if (state.ended) return;                        // never start speaking once the interview has ended
  let called = false; const done = () => { if (called || state.ended) return; called = true; $("avatar").classList.remove("speaking"); onDone && onDone(); };
  if (!("speechSynthesis" in window)) { setTimeout(done, 400); return; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.rate = 1; u.lang = "en-US";
  u.onstart = () => $("avatar").classList.add("speaking"); u.onend = done; u.onerror = done;
  window.speechSynthesis.speak(u);
  // safety for browsers that never fire onend — kept longer than the actual speech
  // duration (~66ms/char) so listening never starts while the question is still playing.
  setTimeout(done, 4000 + text.length * 90);
}
function stopSpeaking() {
  if (!("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    // some engines resume a queued utterance a moment later — cancel again to be sure
    setTimeout(() => { try { window.speechSynthesis.cancel(); } catch {} }, 150);
    setTimeout(() => { try { window.speechSynthesis.cancel(); } catch {} }, 600);
  } catch {}
  $("avatar").classList.remove("speaking");
}

// Server-side speech-to-text backup: record short standalone audio segments and send each to
// /api/transcribe. Used whenever the browser's own recognizer is missing, blocked or silent.
const SEG_MS = 6000, SEG_MAX_MS = 12000;   // longer segments = fewer words cut mid-way, better Whisper accuracy
function startServerStt(eng, stream) {
  if (!state.stt || !stream || typeof MediaRecorder === "undefined" || !stream.getAudioTracks().length) return null;
  const audio = new MediaStream(stream.getAudioTracks());
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
  let stopped = false, rec = null, timer = null, stopP = null, segT0 = 0;
  const pending = (eng.pending = eng.pending || new Set());
  const cycle = () => {
    if (stopped) return;
    let chunks = [];
    eng.segPeak = 0;
    const part = { startW: (eng.brWords || []).length, endW: null, srv: null };   // browser words spoken during this segment
    (eng.parts = eng.parts || []).push(part);
    try { rec = new MediaRecorder(audio, mime ? { mimeType: mime } : undefined); } catch { return; }
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const job = segUpload(part, chunks);
      pending.add(job); job.finally(() => pending.delete(job));
    };
    const segUpload = async (part, chunks) => {
      part.endW = (eng.brWords || []).length;
      const peak = eng.segPeak, blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
      if (!stopped) cycle();                                    // start the next segment right away
      if (peak < 8) return;                                     // silent segment → nothing to transcribe (browser words, if any, stay)
      if (eng.decided) return;
      try {
        const fd = new FormData();
        const skills = (state.resume?.skills || []).slice(0, 25).join(", ");
        fd.append("context", `${eng.item?.question || ""}
${skills}`.slice(0, 600));   // vocabulary hints for the recognizer
        fd.append("previous", (eng.srvText || "").slice(-200));                           // continuity across 7 s segments
        fd.append("file", blob, "seg." + (blob.type.includes("mp4") ? "mp4" : blob.type.includes("ogg") ? "ogg" : "webm"));
        const r = await api("/api/transcribe", { method: "POST", body: fd });
        const text = (r.text || "").trim();
        if (!eng.decided) {                             // server (Whisper) text replaces ONLY its own segment's browser words
          part.srv = text;
          eng.srvText = eng.parts.map((x) => x.srv || "").join(" ").trim();
          if (text) {                                           // an empty result (silence/noise) must not reset the pause timer
            if (!eng.started) { eng.started = true; setStatus("Answering… pause when you're done", "answering"); }
            eng.lastSpeechAt = Date.now();
          }
          rebuildAnswer(eng);
        }
      } catch (e) {
        console.warn("[stt] server transcription failed:", e.message);
        if (!eng.sttWarned) { eng.sttWarned = true; toast("🎤 Server speech-to-text failed: " + e.message); }
      }
    };
    rec.start();
    segT0 = Date.now();
    // Cut the segment at a natural pause (quiet for 350 ms) once it is long enough; hard limit 12 s. Never mid-word.
    clearInterval(timer);
    timer = setInterval(() => {
      const age = Date.now() - segT0, quiet = Date.now() - (eng.lastLoud || 0) > 350;
      if ((age >= SEG_MS && quiet) || age >= SEG_MAX_MS) { clearInterval(timer); try { rec.state === "recording" && rec.stop(); } catch {} }
    }, 100);
  };
  cycle();
  // Stop recording and resolve once the final segment AND every in-flight transcript has come back (so no tail words are lost).
  return () => stopP || (stopP = new Promise((res) => {
    stopped = true; clearInterval(timer);
    const flush = () => Promise.allSettled([...pending]).then(() => Promise.allSettled([...pending])).then(res);
    if (rec && rec.state === "recording") {
      const prev = rec.onstop; rec.onstop = (ev) => { prev && prev(ev); flush(); };
      try { rec.stop(); } catch { flush(); }
    } else flush();
  }));
}

function startListening(item) {
  if (state.ended) return;                        // don't start listening after the interview ended
  if (!SR && !state.stt) return voiceUnavailable(item);
  $("typed-fallback").classList.add("hidden");
  const eng = engine = { item, answer: "", finalText: "", started: false, lastSpeechAt: 0, decided: false, startedAt: Date.now(), waveStop: null, loop: null, segPeak: 0, srHeard: false, srvText: "", recStop: null, brWords: [], parts: [] };
  setStatus("Listening — start speaking", "listening");
  const stream = proctor.getStream();
  if (stream && !proctor.deviceStatus().audio) { engine = null; return voiceUnavailable(item, "Microphone disconnected or muted — reconnect it and click “Retry microphone”"); }
  const mic = stream && stream.getAudioTracks()[0];
  if (mic) {                                   // mic unplugged / revoked / OS-muted mid-answer: keep what was said, tell the candidate
    const lost = () => setTimeout(() => { if (!eng.decided && engine === eng && !proctor.deviceStatus().audio) micLost(eng); }, 1500);
    mic.addEventListener("ended", lost); mic.addEventListener("mute", lost);
    eng.micOff = () => { mic.removeEventListener("ended", lost); mic.removeEventListener("mute", lost); };
  }
  if (stream) eng.waveStop = proctor.startAudioMeter(stream, (lv) => { eng.segPeak = Math.max(eng.segPeak, lv); if (lv >= 8) eng.lastLoud = Date.now(); if (lv >= 25) eng.lastVoice = Date.now(); drawEqualizer(lv); });
  proctor.setSpeaking(true);   // don't flag the candidate's own voice as background noise
  eng.recStop = startServerStt(eng, stream);
  if (!SR) { eng.loop = setInterval(() => listenTick(eng), 150); return; }
  try {
    recog = new SR(); recog.lang = "en-IN"; recog.interimResults = true; recog.continuous = true;
    recog.onresult = (e) => onSpeech(eng, e);
    const FATAL = {
      "not-allowed": "Microphone blocked — allow mic access (lock icon in the address bar) and reload",
      "service-not-allowed": "Speech service blocked by the browser",
      "audio-capture": "No microphone found — check your input device",
      "network": "Speech recognition needs internet (and doesn't work in Brave/Firefox) — use Chrome or Edge",
      "language-not-supported": "Speech language not supported by this browser",
    };
    let restarts = 0, recogDropped = false;
    // Browser recognizer unusable → keep going on server transcription if available, else typed answer.
    const dropRecog = (msg) => {
      if (state.stt && eng.recStop) { recogDropped = true; try { recog.onend = null; recog.abort(); } catch {} return; }
      stopEngine(); voiceUnavailable(item, msg);
    };
    recog.onerror = (ev) => {
      console.warn("[speech] error:", ev.error);
      if (ev.error === "not-allowed" || ev.error === "audio-capture") { stopEngine(); voiceUnavailable(item, FATAL[ev.error]); }
      else if (FATAL[ev.error]) dropRecog(FATAL[ev.error]);
    };
    recog.onend = () => {
      if (eng.decided || engine !== eng || recogDropped) return;
      // recognition ended without ever hearing anything several times → rely on server STT or typing
      if (!eng.started && ++restarts > 6) return dropRecog("Couldn't hear you — check your microphone");
      setTimeout(() => { if (!eng.decided && engine === eng && !recogDropped) { try { recog.start(); } catch {} } }, 250);
    };
    recog.onstart = () => console.info("[speech] listening");
    recog.start();
  } catch { if (!state.stt) return voiceUnavailable(item); }
  eng.loop = setInterval(() => listenTick(eng), 150);
}
function micLost(eng) {
  toast("🎤 Microphone disconnected or muted");
  const partial = (eng.answer || "").trim();
  if (eng.started || partial) return finishAnswer(eng, partial);          // an answer was in progress → save it (next question asks to reconnect)
  stopEngine(); voiceUnavailable(eng.item, "Microphone disconnected or muted — reconnect it and click “Retry microphone”");
}
function listenTick(eng) {
  if (eng.decided) return;
  const now = Date.now();
  // Server-side STT only delivers text every 6-12 s (+ ~5 s provider latency), so "last text arrived" lags real speech
  // by up to ~17 s. Clearly audible voice (eng.lastVoice, level >= 25 so idle room noise doesn't count) therefore delays the
  // timeout slightly (max +5 s after the last text; max 30 s before the first text). Real silence still ends after exactly 15 s.
  if (!eng.started) {
    const heard = eng.lastVoice ? Math.min(eng.lastVoice + SRV_LAG_MS, eng.startedAt + NO_ANSWER_MS + 15000) : 0;
    const left = (Math.max(eng.startedAt + NO_ANSWER_MS, heard) - now) / 1000;
    setCountdown(left, NO_ANSWER_MS / 1000);
    if (left <= 0) finishAnswer(eng, "");
  } else {
    const left = (PAUSE_MS - (now - Math.max(eng.lastSpeechAt, Math.min(eng.lastVoice || 0, eng.lastSpeechAt + 5000)))) / 1000;
    setCountdown(left, PAUSE_MS / 1000);
    if (left <= 0) finishAnswer(eng, eng.answer.trim());
  }
}
// Answer = per 7 s segment: Whisper text when it has arrived, otherwise the browser's words for that segment.
// Nothing already captured is ever dropped when new speech or a server transcript arrives.
const _norm = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, "");
// Drop leading words of `next` that merely repeat the tail of `done` (browser words arrive late, so a segment's
// preview can start with words Whisper already transcribed for the previous segment).
function trimOverlap(done, next, minK = 1) {
  const a = done.split(/\s+/).filter(Boolean), b = next.split(/\s+/).filter(Boolean);
  for (let k = Math.min(14, a.length, b.length); k >= minK; k--) {
    if (a.slice(-k).every((w, i) => _norm(w) === _norm(b[i]))) return b.slice(k).join(" ");
  }
  return b.join(" ");
}
function rebuildAnswer(eng) {
  const w = eng.brWords || [], parts = eng.parts || [];
  let text = "";
  if (!parts.length) text = w.join(" ");
  else {
    text = w.slice(0, parts[0].startW).join(" ");
    for (const p of parts) {
      // Whisper result (may be "" = silence). A segment cut mid-phrase can make Whisper (primed with the previous text) re-say
      // the words that ended the previous segment ("…with Spring Boot." + "Spring Boot and Kubernetes") → drop a 2+ word repeat.
      if (p.srv != null) { text = (text + " " + trimOverlap(text, p.srv.trim(), 2)).trim(); continue; }
      const br = w.slice(p.startW, p.endW == null ? w.length : p.endW).join(" ");        // not transcribed yet / failed → browser words
      text = (text + " " + trimOverlap(text, br)).trim();
    }
  }
  text = text.trim();
  if (text) { eng.answer = text; $("live-caption").textContent = text; }
}
function onSpeech(eng, e) {
  if (eng.decided) return;
  let interim = "";
  for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) eng.finalText += r[0].transcript + " "; else interim += r[0].transcript; }
  const combined = (eng.finalText + interim).trim();
  if (combined) {
    eng.brWords = combined.split(/\s+/);
    eng.srHeard = true;                         // browser recognizer works → ignore server transcripts
    if (!eng.started) { eng.started = true; setStatus("Answering… pause when you're done", "answering"); }
    eng.lastSpeechAt = Date.now();
    rebuildAnswer(eng);
  }
}
function finishAnswer(eng, text) {
  if (eng.decided || eng.finishing) return;
  eng.finishing = true;
  if (!eng.recStop) return completeAnswer(eng, text);
  setStatus("Finishing your answer…", "answering");
  // flush the last recorded segment through Whisper before closing (max 8 s), so the end of the answer is never cut off
  Promise.race([eng.recStop(), new Promise((r) => setTimeout(r, 8000))]).then(() => completeAnswer(eng, (eng.answer || text || "").trim()));
}
function completeAnswer(eng, text) {
  if (eng.decided) return; eng.decided = true;
  stopEngine();
  setStatus(text ? "Got it — next question" : "No answer — moving on", "");
  setCountdown(0, 0);
  const entry = { type: "theory", question: eng.item.question, answer: text, score: null, note: "" };
  state.transcript.push(entry);
  scoreInBackground(entry);
  setTimeout(nextItem, 700);
}
// Score an answer in the background so it's ready by report time (report's complete
// step re-scores anything still null, so a failure here loses nothing).
function scoreInBackground(entry) {
  const ans = (entry.answer || "").trim();
  if (!ans) { entry.score = 0; return; }   // empty → 0, no server call
  api("/api/evaluate-answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: entry.question, answer: ans }) })
    .then((ev) => { if (entry.score === null && ev.graded !== false) { entry.score = ev.score; entry.note = ev.note; } })
    .catch(() => {});   // stays null → re-scored at complete
}
function stopEngine() {
  if (engine) { clearInterval(engine.loop); engine.micOff && engine.micOff(); engine.waveStop && engine.waveStop(); engine.recStop && engine.recStop(); engine.decided = true; engine = null; }
  proctor.setSpeaking(false);
  if (recog) { try { recog.onend = null; recog.onresult = null; recog.stop(); } catch {} recog = null; }
  resetEqualizer();
}

// Answers are voice-only (no typing). If the mic or speech recognition can't work, say exactly why and
// offer "Retry microphone"; the candidate can still use "Next question" to skip.
function voiceUnavailable(item, reason) {
  $("typed-fallback").classList.remove("hidden");           // now only holds the "Retry microphone" button
  const why = reason || (SR ? "Voice isn't available right now." : "This browser has no speech recognition — open the interview in Chrome or Edge.");
  setStatus(why, "");
  $("live-caption").textContent = why + " Check your microphone, then click “Retry microphone”.";
  if (reason) toast("🎤 " + reason);
  setCountdown(0, 0);
}
$("retry-mic").addEventListener("click", async () => {
  const item = state.plan[state.itemIndex]; if (state.ended || !item || item.type !== "theory") return;
  $("typed-fallback").classList.add("hidden"); $("live-caption").textContent = "";
  if (proctor.getStream() && !proctor.deviceStatus().audio && !(await proctor.reacquireMic())) {   // dead mic track → get a fresh one
    return voiceUnavailable(item, "Still can't reach the microphone — check it is connected, unmuted and allowed, then retry");
  }
  startListening(item);
});
// skip the 15s wait and go to the next question immediately
$("next-q").addEventListener("click", () => { if (engine && !engine.decided) finishAnswer(engine, (engine.answer || "").trim()); });

// ---------- coding item ----------
async function loadCodingItem(item) {
  $("coding-title").textContent = "Coding problem"; $("coding-diff").textContent = "";
  disposeEditor(); $("coding-result").className = "run-result"; $("monaco-editor").innerHTML = "";
  $("coding-statement").textContent = "Loading your coding problem…";
  let p = item;
  if (item.pending || !item.statement) {
    try { p = await api(`/api/coding/problem?session_id=${state.sessionId}&item_index=${state.itemIndex}`); }
    catch (e) { $("coding-statement").textContent = "Could not load the coding problem: " + e.message; return; }
  }
  if (state.ended || state.plan[state.itemIndex] !== item) return;   // user moved on while the problem was loading
  state.problem = p;
  $("coding-title").textContent = p.title; $("coding-diff").textContent = p.difficulty || "medium";
  $("coding-statement").innerHTML = `<b>${esc(p.title)}</b><br>${esc(p.statement)}`;
  await mountEditor(p.starter.python);
}
$("coding-lang").addEventListener("change", () => {
  const lang = $("coding-lang").value, starter = state.problem?.starter?.[lang] || "";
  if (state.editor?.setValue) { state.editor.setValue(starter); window.monaco && window.monaco.editor.setModelLanguage(state.editor.getModel(), lang === "javascript" ? "javascript" : "python"); }
});
// Exactly one editor may exist at a time. Every mount takes a ticket; a mount that is no longer the latest
// (a slower, overlapping call) is dropped, and the previous instance is disposed so its input listeners
// can never fire alongside the new one (that produced double Backspace / erratic arrow keys).
let editorMountSeq = 0;
function disposeEditor() {
  editorMountSeq++;
  try { state.editor?.dispose?.(); } catch {}
  try { window.monaco?.editor.getModels().forEach((m) => m.dispose()); } catch {}
  state.editor = null;
}
async function mountEditor(initial) {
  disposeEditor();
  const ticket = editorMountSeq;
  $("monaco-editor").innerHTML = "";
  const ok = await loadMonaco();
  if (ticket !== editorMountSeq) return;          // superseded by a newer mount or by leaving the coding panel
  $("monaco-editor").innerHTML = "";
  if (ok) {
    state.editor = window.monaco.editor.create($("monaco-editor"), {
      value: initial, language: "python", theme: "vs", fontSize: 13, minimap: { enabled: false }, automaticLayout: true, scrollBeyondLastLine: false,
      tabSize: 4, insertSpaces: true, detectIndentation: false, autoIndent: "full",
      quickSuggestions: false, acceptSuggestionOnEnter: "off",   // pop-up no longer hijacks ↑/↓/Enter; Ctrl+Space still opens it
      cursorSmoothCaretAnimation: "off", smoothScrolling: false,
    });
    // A plain Backspace must remove exactly ONE character. We run Monaco's own single-character delete
    // ourselves (once, with the browser default suppressed) so no OS/IME/"word-delete" behaviour can widen it.
    // Ctrl/Alt/Meta+Backspace and IME composition (keyCode 229) are left alone.
    state.editor.onKeyDown((e) => {
      const b = e.browserEvent;
      if (e.keyCode === window.monaco.KeyCode.Backspace && !b.ctrlKey && !b.altKey && !b.metaKey && !b.isComposing && b.keyCode !== 229) {
        e.preventDefault(); e.stopPropagation();
        state.editor.trigger("keyboard", "deleteLeft", null);
      }
    });
  } else { $("monaco-editor").innerHTML = `<textarea style="width:100%;height:100%;border:none;padding:12px;font-family:ui-monospace,Consolas,monospace;font-size:13px;resize:none;">${esc(initial)}</textarea>`; state.editor = { getValue: () => $("monaco-editor").querySelector("textarea").value, setValue: (v) => ($("monaco-editor").querySelector("textarea").value = v) }; }
}
function loadMonaco() {
  return new Promise((resolve) => {
    if (window.monaco) return resolve(true);
    const base = "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs";
    const s = document.createElement("script"); s.src = base + "/loader.js";
    s.onload = () => { window.require.config({ paths: { vs: base } }); window.require(["vs/editor/editor.main"], () => resolve(true), () => resolve(false)); };
    s.onerror = () => resolve(false); setTimeout(() => { if (!window.monaco) resolve(false); }, 9000);
    document.body.appendChild(s);
  });
}
$("coding-run").addEventListener("click", () => runCode(false));
$("coding-submit").addEventListener("click", () => runCode(true));
async function runCode(isSubmit) {
  if (!state.problem) return;
  const lang = $("coding-lang").value, code = state.editor.getValue(), box = $("coding-result");
  box.className = "run-result visible"; box.textContent = "Running against tests…";
  try {
    const r = await api("/api/coding/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: state.sessionId, item_index: state.itemIndex, language: lang, code }) });
    const pass = r.passed === r.total && r.total > 0;
    box.className = "run-result visible " + (pass ? "pass" : "fail");
    box.innerHTML = `<b>${r.status}</b> — ${r.passed}/${r.total} tests passed.` + (r.stderr ? `<pre>${esc(r.stderr)}</pre>` : "");
    if (isSubmit) {
      const score = r.total ? Math.round(100 * r.passed / r.total) : 0;
      state.codingResult = { passed: r.passed, total: r.total, status: r.status, title: state.problem.title };
      state.transcript.push({ type: "coding", question: `Coding: ${state.problem.title}`, answer: `${r.status} — ${r.passed}/${r.total} tests passed`, score, note: state.problem.title });
      toast(pass ? "Accepted ✓ — continuing…" : "Submitted — continuing…");
      setTimeout(nextItem, 900);
    }
  } catch (e) { box.className = "run-result visible fail"; box.textContent = "Run failed: " + e.message; }
}

// ---------- end + report ----------
$("end-btn").addEventListener("click", () => { if (confirm("End the session and generate your report?")) endInterview(); });
function cleanupMedia() {
  if (audioStop) { audioStop(); audioStop = null; }
  if (state.stopMonitor) { state.stopMonitor(); state.stopMonitor = null; }
  proctor.stopCamera();
  $("proctor-cam").srcObject = null;
  resetInterviewSetup();       // forget every previous check result so the next interview is validated from scratch
}
async function endInterview() {
  if (state.ended) return;                        // guard: end the interview exactly once (no second report)
  state.ended = true;
  stopSpeaking();                                 // hard-stop any TTS, now and for a moment after
  stopEngine(); stopAttentionChecks();
  stopLockdown(); cleanupMedia();
  $("proctor-cam").classList.remove("visible"); $("proctor-badge").classList.remove("visible"); $("fs-overlay").classList.remove("visible");
  show("view-report");
  submitReport();
}
// When the interview ends early, list every planned item in the report; unattempted ones score 0.
function padTranscriptWithUnattempted() {
  const plan = state.plan || [];
  // Positional: the first N theory / coding items of the plan were reached; every later one is unattempted (score 0).
  const theoryDone = state.transcript.filter((t) => t.type !== "coding").length;
  const codingDone = state.transcript.filter((t) => t.type === "coding").length;
  let ti = 0, ci = 0;
  for (const item of plan) {
    if (item.type === "coding") {
      if (ci++ >= codingDone) state.transcript.push({ type: "coding", question: item.title ? `Coding: ${item.title}` : `Coding problem ${ci}`, answer: "(no answer)", score: 0, note: "Not attempted — interview ended early" });
    } else if (ti++ >= theoryDone) {
      state.transcript.push({ type: "theory", question: item.question, answer: "(no answer)", score: 0, note: "Not attempted — interview ended early" });
    }
  }
}
async function submitReport() {
  padTranscriptWithUnattempted();
  $("report-retry").classList.add("hidden");
  $("report-summary").textContent = "Generating your report…";
  showLoading("Generating your report", "Scoring your answers and compiling your report…");
  try {
    const report = await api("/api/session/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: state.sessionId, transcript: state.transcript, coding_result: state.codingResult, proctoring: { events: state.events, terminated: state.terminationReason || null } }) });
    renderReport(report);
  } catch (e) {
    // Don't discard the interview — the answers are still in memory in this tab.
    $("report-summary").textContent = "Report generation failed — the server may be restarting. Your interview answers are safe in this tab; click “Retry report” once it's back.";
    $("report-verdict").textContent = "";
    $("report-retry").classList.remove("hidden");
  } finally { hideLoading(); }
}
$("report-retry").addEventListener("click", submitReport);
function renderReport(r) {
  const tr = r.transcript || state.transcript || [];
  $("report-sub").textContent = `${state.flow === "assignment" ? "Assignment" : "Interview"} · ${tr.length} items`;
  $("report-summary").textContent = r.summary || ""; $("report-verdict").textContent = r.verdict || "";
  animateRing(r.score || 0);
  $("report-strengths").innerHTML = (r.strengths || []).map((s) => `<li>${esc(s)}</li>`).join("") || "<li>—</li>";
  $("report-improvements").innerHTML = (r.improvements || []).map((s) => `<li>${esc(s)}</li>`).join("") || "<li>—</li>";
  const integ = r.integrity || { flags: [], clean: true }; const badge = $("integrity-badge");
  // early-termination banner
  const banner = $("report-banner");
  if (integ.terminated) {
    banner.classList.remove("hidden");
    banner.innerHTML = `<b>⛔ Interview ended early — suspicious activity recorded</b>Reason: ${esc(integ.terminated)}`;
  } else { banner.classList.add("hidden"); }
  // attention: positive line here; the missed case is already listed in flags (with gaze points)
  const att = integ.attention;
  const attLine = (att && att.shown && att.missed === 0) ? `<li>Attention checks: all ${att.shown} “Click me” prompts clicked ✓</li>` : "";
  const termLine = integ.terminated ? `<li style="font-weight:700;color:var(--red)">Interview ended early: ${esc(integ.terminated)}</li>` : "";
  const clean = integ.clean && !integ.terminated;
  if (clean) { badge.className = "check-state pass"; badge.textContent = "No issues"; $("report-integrity").className = "report-list good"; $("report-integrity").innerHTML = "<li>No suspicious activity detected.</li>" + attLine; }
  else { badge.className = "check-state fail"; badge.textContent = integ.terminated ? "Ended early" : `${integ.flags.length} flag(s)`; $("report-integrity").className = "report-list bad"; $("report-integrity").innerHTML = termLine + integ.flags.map((f) => `<li>${esc(f)}</li>`).join("") + attLine; }
  const cr = r.coding_result || state.codingResult;
  if (cr) { $("report-coding-card").classList.remove("hidden"); $("report-coding").textContent = `${cr.title || "Problem"}: ${cr.status} — ${cr.passed}/${cr.total} tests passed.`; }
  else $("report-coding-card").classList.add("hidden");
  // --- visualizations ---
  const answered = tr.filter((t) => (t.answer || "").trim() && t.answer !== "(no answer)").length;
  const codingPct = cr && cr.total ? Math.round(100 * cr.passed / cr.total) : null;
  $("report-viz").innerHTML =
    vizTile("Overall", (r.score || 0) + "/100", r.score || 0, true) +
    vizTile("Answered", `${answered}/${tr.length}`, tr.length ? Math.round(100 * answered / tr.length) : 0) +
    (codingPct !== null ? vizTile("Coding tests", codingPct + "%", codingPct) : "") +
    `<div class="viz-tile"><div class="label">Integrity</div><div class="value" style="color:${integ.clean ? "var(--primary)" : "var(--amber)"}">${integ.clean ? "Clean" : (integ.flags.length + " flag" + (integ.flags.length > 1 ? "s" : ""))}</div></div>`;
  $("report-qbars").innerHTML = tr.map((t, i) => {
    const graded = t.score != null, pct = graded ? Math.max(0, Math.min(100, t.score)) : 0;
    return `<div class="qbar" title="${esc(t.question)} — ${graded ? t.score + "/100" : "not graded"}"><div class="v">${graded ? t.score : "–"}</div><div class="fill" style="--p:${pct}"></div><div class="n">${i + 1}</div></div>`;
  }).join("") || '<div class="muted">No items.</div>';
  $("report-qa").innerHTML = tr.map((t) => `<div class="qa"><span class="sc">${t.score == null ? "not graded" : t.score + "/100"}</span><div class="q">${t.type === "coding" ? "💻 " : ""}${esc(t.question)}</div><div class="a">${esc(t.answer || "(no answer)")}</div>${t.note ? `<div class="a" style="color:var(--muted)">↳ ${esc(t.note)}</div>` : ""}</div>`).join("") || '<div class="muted">No answers recorded.</div>';
  $("report-qa").classList.add("hidden"); $("toggle-qa").textContent = "View questions & answers";
}
function vizTile(label, value, pct, good) {
  return `<div class="viz-tile"><div class="label">${label}</div><div class="value ${good ? "good" : ""}">${esc(value)}</div><div class="bar-track"><div style="width:${Math.max(0, Math.min(100, pct))}%"></div></div></div>`;
}
async function exportReport(fmt) {
  if (!state.sessionId) { toast("No session to export."); return; }
  try {
    const res = await fetch(`${API_BASE}/api/session/${state.sessionId}/export?format=${fmt}`, { headers: authHeaders() });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `interview-report-${state.sessionId}.${fmt === "docx" ? "docx" : "pdf"}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`Exported ${fmt.toUpperCase()} ✓`);
  } catch (e) { toast("Export failed: " + e.message); }
}
$("export-pdf").addEventListener("click", () => exportReport("pdf"));
$("export-docx").addEventListener("click", () => exportReport("docx"));
function animateRing(target) {
  const ring = $("score-ring"), num = $("score-num"); let cur = 0;
  const step = () => { cur += Math.max(1, Math.round((target - cur) / 8)); if (cur >= target) cur = target; ring.style.setProperty("--p", cur); num.textContent = cur; if (cur < target) requestAnimationFrame(step); };
  step();
}
$("toggle-qa").addEventListener("click", () => { const el = $("report-qa"); const hidden = el.classList.toggle("hidden"); $("toggle-qa").textContent = hidden ? "View questions & answers" : "Hide questions & answers"; });
$("report-home").addEventListener("click", () => { loadHistory(); show("view-dashboard"); });
