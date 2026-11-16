/*
 * Interview lockdown — STARTING SCAFFOLD, handed off 2026-09-24. NOT wired
 * into index.html yet, NOT feature-complete — see docs/handoffs/
 * interview-lockdown.md (repo root) for the full handoff: what's realistic
 * to build here, what's a hard browser-security boundary no amount of JS can
 * cross, and exactly how to wire this in.
 *
 * Scope, stated plainly up front because the original ask ("disable all
 * browser extensions and keyboard shortcuts, tab switch, full screen lock")
 * is not fully achievable from a web page, by design:
 *   - Fullscreen: can be REQUESTED and its exit DETECTED, never fully
 *     enforced — every browser guarantees Esc always exits fullscreen, no
 *     page can override that (a deliberate user-safety escape hatch).
 *   - Tab switch / window blur: can be DETECTED, never PREVENTED. This
 *     prototype already has this half-built — see proctoring.js's
 *     wireDeterministicListeners() (focus_loss/focus_regained/window_blur
 *     events, already posted to the same /api/proctoring/events endpoint
 *     this file also posts to). Extend that, don't duplicate it here.
 *   - Keyboard shortcuts: a page can preventDefault a SMALL set of in-page
 *     combos (Ctrl+C/V/X/P, F12/Ctrl+Shift+I/J/C are attempted below) —
 *     best-effort/deterrent only, inconsistently enforced across browsers,
 *     and OS-level shortcuts (Alt+Tab, Cmd+Tab, the Windows/Cmd key,
 *     Ctrl+Shift+Esc) are INVISIBLE to a web page and cannot be touched.
 *   - Browser extensions: there is no API, none, for a web page to detect
 *     OR disable another extension — this is a hard security boundary every
 *     browser enforces on purpose. Nothing in this file attempts it; see the
 *     handoff doc's "What's not possible" section before spending time on it.
 *
 * Same architecture as every other proctoring module in this prototype
 * (DPR §17/§4: observations only, batched, never a verdict) — every check
 * below emits a discrete event through logEvent()/flushEvents(), which are
 * copy-pasted from proctoring.js's own pattern rather than imported, so this
 * file has zero coupling to it (a colleague working on gaze detection in
 * parallel can't break this file by editing that one). If that duplication
 * bothers you, factor the two into a shared eventQueue module — not done
 * here to keep this scaffold a single, easy-to-review file.
 *
 * Split, same convention as every other module here: pure/testable
 * classification (classifyKeydownEvent) vs. thin DOM/Fullscreen-API wiring
 * (initLockdown) that needs a real browser and isn't independently testable.
 */

const FLUSH_INTERVAL_MS = 4000;
let eventQueue = [];
let sessionId = null;

// End-to-end buildout phase: same session-scoping fix as proctoring.js's own
// setSessionId — /api/proctoring/events now requires a session_id per batch.
// initLockdown() only ever runs after "Join Interview" (a live LiveKit
// session already exists by then), so unlike proctoring.js's own pre-join
// queueing concern, this file's events never actually fire before
// session_id is known in practice — but the guard is symmetric anyway.
export function setSessionId(id) {
  sessionId = id;
}

function logEvent(event_type, payload = {}) {
  eventQueue.push({ event_type, client_timestamp: new Date().toISOString(), payload });
}

async function flushEvents() {
  if (eventQueue.length === 0 || !sessionId) return;
  const batch = eventQueue.splice(0, eventQueue.length);
  try {
    await fetch("/api/proctoring/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, events: batch }),
    });
  } catch (e) {
    console.warn("lockdown event flush failed", e);
  }
}

// --- Pure, unit-testable ---------------------------------------------------

/**
 * The specific in-page shortcut combos this scaffold attempts to intercept.
 * Deliberately a SHORT, named list, not a blanket "block everything" —
 * see the handoff doc for why an exhaustive blocklist is both impossible
 * and a bad idea (you'd also block the candidate's own normal typing).
 * Each entry is a predicate over the same shape a real KeyboardEvent has
 * (key, ctrlKey, metaKey, shiftKey, altKey) so this stays testable with
 * plain objects, no DOM needed.
 */
const BLOCKED_COMBOS = [
  { event_type: "blocked_copy", test: (e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" },
  { event_type: "blocked_paste", test: (e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" },
  { event_type: "blocked_cut", test: (e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x" },
  { event_type: "blocked_print", test: (e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p" },
  { event_type: "blocked_devtools", test: (e) => e.key === "F12" },
  { event_type: "blocked_devtools", test: (e) => (e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c"].includes(e.key.toLowerCase()) },
  { event_type: "blocked_view_source", test: (e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "u" },
];

/**
 * Pure. `event` needs only { key, ctrlKey, metaKey, shiftKey, altKey } —
 * pass a real KeyboardEvent or a plain object shaped like one. Returns the
 * matching event_type, or null if this combo isn't one of the ones above
 * (meaning: let it through untouched, never preventDefault a combo not on
 * the list — an unlisted combo is almost certainly the candidate typing
 * normally, e.g. Ctrl+A to select their own code, Ctrl+Z to undo).
 */
export function classifyKeydownEvent(event) {
  const match = BLOCKED_COMBOS.find((combo) => combo.test(event));
  return match ? match.event_type : null;
}

// --- DOM/Fullscreen-API wiring — not independently testable ----------------

let active = false;
let lockdownContainerEl = null;
let onFullscreenExit = null;

function handleKeydown(e) {
  const eventType = classifyKeydownEvent(e);
  if (eventType) {
    e.preventDefault();
    logEvent(eventType, { key: e.key });
  }
}

function handleContextMenu(e) {
  e.preventDefault();
  logEvent("blocked_context_menu");
}

// End-to-end buildout phase: real copy/cut blocking, not just the keydown
// classifier above — a candidate can trigger copy/cut via the browser's own
// right-click menu or an OS-level gesture, neither of which fires the
// Ctrl+C/X keydown BLOCKED_COMBOS matches. These are the actual clipboard
// events every browser fires regardless of HOW copy/cut was triggered.
// Paste is deliberately NOT duplicated here — proctoring.js's own `paste`
// listener already exists and stays document-wide/log-only, unchanged; DPR
// distinguishes "block copy/cut of interview content" from "log paste into
// the page" as different concerns (§16.3 vs §17.2), same split this file's
// own header note about code_paste_event vs paste_event already documents
// for monaco-coding.js.
function handleCopyOrCut(e) {
  e.preventDefault();
  logEvent(e.type === "cut" ? "blocked_cut" : "blocked_copy", { via: "clipboard_event" });
}

function handleFullscreenChange() {
  if (!active) return;
  if (document.fullscreenElement) {
    logEvent("fullscreen_reentered");
  } else {
    logEvent("fullscreen_exited");
    onFullscreenExit?.(); // e.g. index.html shows a "click to resume fullscreen" overlay
  }
}

/**
 * Call once, after the candidate has joined (needs a user gesture — call
 * this FROM a click handler, e.g. the existing "Join Interview" button in
 * index.html, same requirement Fullscreen API always has). `onExit` is
 * called every time the candidate leaves fullscreen (Esc, F11, browser
 * chrome) — index.html's job to decide the UX (a re-prompt overlay is the
 * obvious one; NOT built here, see the handoff doc).
 */
export async function initLockdown({ containerEl, onExit } = {}) {
  lockdownContainerEl = containerEl || document.documentElement;
  onFullscreenExit = onExit || null;
  active = true;

  document.addEventListener("keydown", handleKeydown, true);
  document.addEventListener("contextmenu", handleContextMenu);
  document.addEventListener("copy", handleCopyOrCut);
  document.addEventListener("cut", handleCopyOrCut);
  document.addEventListener("fullscreenchange", handleFullscreenChange);
  setInterval(flushEvents, FLUSH_INTERVAL_MS);

  try {
    await lockdownContainerEl.requestFullscreen();
  } catch (e) {
    // Fullscreen can be refused (not a user gesture, browser policy, etc.) —
    // log it and continue; per this whole prototype's convention, proctoring
    // must never block the interview itself.
    logEvent("fullscreen_request_failed", { reason: e.name });
  }
}

export function stopLockdown() {
  active = false;
  document.removeEventListener("keydown", handleKeydown, true);
  document.removeEventListener("contextmenu", handleContextMenu);
  document.removeEventListener("copy", handleCopyOrCut);
  document.removeEventListener("cut", handleCopyOrCut);
  document.removeEventListener("fullscreenchange", handleFullscreenChange);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

/**
 * Re-entering fullscreen needs its own fresh user gesture (the Fullscreen
 * API's own restriction, same as the initial request in initLockdown) — call
 * this from the click handler of whatever "click to resume" UI index.html
 * shows in its onExit callback.
 */
export async function resumeFullscreen() {
  if (!lockdownContainerEl) return;
  try {
    await lockdownContainerEl.requestFullscreen();
  } catch (e) {
    logEvent("fullscreen_request_failed", { reason: e.name, context: "resume" });
  }
}

// --- Still not built, stated plainly (see docs/handoffs/interview-lockdown.md) ---
// Whether repeated fullscreen exits or blocked-shortcut attempts should ever
// escalate to anything staff-visible (DPR §17.1's "never a verdict" line
// applies here too), or stay purely observational forever, is a product
// decision this scaffold deliberately leaves open — not a technical gap.
// Devtools-shortcut-blocking behavior specifically is known to vary by
// browser/version and has only been checked in this session's one available
// browser, not a full Chrome/Firefox/Safari matrix.
