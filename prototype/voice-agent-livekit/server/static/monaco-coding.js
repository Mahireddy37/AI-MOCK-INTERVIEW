/*
 * Monaco coding-stage UI — DPR §16.1/§16.3, PLAN.md §12, agent/stage_machine.py's
 * "coding" stage. The last piece of the Coding module still missing per
 * HANDOVER.md/README.md's "Still to do for the Coding module" — everything
 * below it (Judge0 execution, stage machine, coding score) already existed.
 *
 * Wiring: index.html registers a RoomEvent.DataReceived listener that calls
 * handleStageChanged() on every `stage_changed` message from the agent (see
 * agent/agent.py's publish_stage_changed) to show/hide this container. On the
 * transition OUT of the coding stage (or an explicit Submit click), the
 * current editor contents + last test-run result are sent back over the SAME
 * data-channel topic as a `code_submission` message — see agent/agent.py's
 * on_data_received, which persists it via shared/db.py and (via
 * InterviewState.last_code_submission) references it in code_walkthrough.
 *
 * Loaded via the CDN AMD loader (`vs/loader.js`), NOT an ESM import like
 * proctoring.js's MediaPipe import — Monaco has never shipped a bundler-free
 * ESM build, only its classic RequireJS-style loader. This wraps that loader
 * in a promise so the rest of the module can just `await loadMonaco()`.
 *
 * Paste instrumentation here is DELIBERATELY separate from proctoring.js's
 * document-wide `paste_event` (DPR §16.3 vs §17.2 are different signals, and
 * the module docstring there already flags this split) — logged as
 * `code_paste_event` so a reviewer can tell "pasted into the editor" from
 * "pasted somewhere else on the page".
 *
 * Only Python and JavaScript are offered as language choices, matching
 * coding_problems.py's current two-language scope (DPR §16.1 lists six) — see
 * that file's header for the same documented gap.
 *
 * Split, same pattern as vad-gate.js/proctoring.js: pure/testable payload-
 * building (buildSubmissionPayload, shouldAutoSubmit) vs. the DOM+Monaco+
 * LiveKit wiring below it, which needs a real browser and isn't independently
 * testable.
 */

const MONACO_CDN_BASE = "https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min";
const MONACO_LANGUAGE_BY_CHOICE = { python: "python", javascript: "javascript" };

// --- Pure, unit-testable ---------------------------------------------------

/** The exact `code_submission` message shape agent/agent.py's
 * on_data_received expects. Pure — no DOM, no LiveKit. */
export function buildSubmissionPayload({ language, code, testsPassed, testsTotal, attemptNumber }) {
  return {
    type: "code_submission",
    language,
    code,
    tests_passed: testsPassed ?? 0,
    tests_total: testsTotal ?? 0,
    attempt_number: attemptNumber ?? 0,
  };
}

/** True exactly on the wasCoding=true -> isCoding=false edge — the moment the
 * coding stage just ended and an auto-submit of whatever's in the editor is
 * warranted. Not true on mount (wasCoding starts false) and not true while
 * staying in or out of the coding stage. */
export function shouldAutoSubmit(wasCoding, isCodingNow) {
  return wasCoding && !isCodingNow;
}

// --- DOM/Monaco/LiveKit wiring — not independently testable ----------------

let monacoLoadPromise = null;
function loadMonaco() {
  if (monacoLoadPromise) return monacoLoadPromise;
  monacoLoadPromise = new Promise((resolve, reject) => {
    const loaderScript = document.createElement("script");
    loaderScript.src = `${MONACO_CDN_BASE}/vs/loader.js`;
    loaderScript.onload = () => {
      window.require.config({ paths: { vs: `${MONACO_CDN_BASE}/vs` } });
      window.require(["vs/editor/editor.main"], () => resolve(window.monaco), reject);
    };
    loaderScript.onerror = () => reject(new Error("Failed to load Monaco from CDN"));
    document.head.appendChild(loaderScript);
  });
  return monacoLoadPromise;
}

let editor = null;
let starterByLanguage = {};
let currentLanguage = "python";
let currentProblemId = "two_sum";
let attemptNumber = 0;
let lastResult = { testsPassed: 0, testsTotal: 0 };
let room = null;
let wasCoding = false;
let els = {};
let sessionId = null;
let resumeHash = null;
let lastHeartbeatAt = 0;

const KEYSTROKE_HEARTBEAT_THROTTLE_MS = 10000; // DPR §11.5's 90s idle trigger only needs a periodic pulse, not every keystroke

/** Called from index.html once the LiveKit room is connected — the module
 * needs it to publish `code_submission`, but connecting is entirely index.html's
 * concern (token fetch, room.connect), not this module's. */
export function setRoom(r) {
  room = r;
}

/** Called from index.html once the agent's `session_started` data-channel
 * message arrives (agent.py's publish_session_started, added end-to-end
 * buildout phase) — before that, session_id is unknown and a paste event
 * here is simply not logged rather than posted with a missing/fake id (this
 * mirrors proctoring.js's own setSessionId, but coding-stage paste events
 * can only happen well after join, so no pre-join queueing is needed here). */
export function setSessionId(id) {
  sessionId = id;
}

/** Called from index.html with the resume's content_hash (if known) — lets
 * GET /api/coding/problem serve a resume-grounded LLM-generated problem
 * (server/coding_problem_generator.py) instead of always the static
 * registry. Optional: a null/undefined hash just omits the query param,
 * and the server falls back to the static registry the same way it does on
 * any generation failure. */
export function setResumeHash(hash) {
  resumeHash = hash || null;
}

function _problemQuery(difficulty) {
  const params = new URLSearchParams({ difficulty });
  if (resumeHash) params.set("resume_hash", resumeHash);
  return params.toString();
}

export async function initMonacoCoding({ containerEl, editorEl, statementEl, languageSelectEl, runBtn, submitBtn, resultEl }) {
  els = { containerEl, editorEl, statementEl, languageSelectEl, runBtn, submitBtn, resultEl };

  try {
    const res = await fetch(`/api/coding/problem?${_problemQuery("medium")}`);
    const problem = await res.json();
    currentProblemId = problem.id;
    statementEl.textContent = `[medium] ${problem.title}: ${problem.statement}`;
    starterByLanguage = problem.starter_code || {};
  } catch (e) {
    statementEl.textContent = "Could not load the coding problem.";
    console.warn("GET /api/coding/problem failed", e);
  }

  const monaco = await loadMonaco();
  editor = monaco.editor.create(editorEl, {
    value: starterByLanguage[currentLanguage] || "",
    language: MONACO_LANGUAGE_BY_CHOICE[currentLanguage],
    automaticLayout: true,
    theme: "vs-dark",
    minimap: { enabled: false },
    fontSize: 13,
  });

  editorEl.addEventListener("paste", (e) => {
    const text = (e.clipboardData || window.clipboardData)?.getData("text") || "";
    logCodePasteEvent(text.length);
  });

  editor.onDidChangeModelContent(() => {
    if (!wasCoding) return;
    const now = Date.now();
    if (now - lastHeartbeatAt < KEYSTROKE_HEARTBEAT_THROTTLE_MS) return;
    lastHeartbeatAt = now;
    publishKeystrokeHeartbeat();
  });

  languageSelectEl.addEventListener("change", () => {
    currentLanguage = languageSelectEl.value;
    const model = editor.getModel();
    editor.setValue(starterByLanguage[currentLanguage] || "");
    monaco.editor.setModelLanguage(model, MONACO_LANGUAGE_BY_CHOICE[currentLanguage]);
  });

  runBtn.addEventListener("click", runTests);
  submitBtn.addEventListener("click", () => submitCode("manual_submit"));
}

function publishKeystrokeHeartbeat() {
  if (!room) return;
  const bytes = new TextEncoder().encode(JSON.stringify({ type: "keystroke_heartbeat" }));
  room.localParticipant
    .publishData(bytes, { reliable: false, topic: "interview" })
    .catch((e) => console.warn("keystroke_heartbeat publish failed", e));
  // End-to-end buildout phase (DPR §17.2's gaze-vs-keystroke cross-reference,
  // now real — see server/gaze_aggregation.py's
  // flag_gaze_during_active_typing): ALSO logged as a session-scoped
  // proctoring event (same throttle as the data-channel publish above, so
  // this doesn't spam the events table) — the data-channel message alone
  // only reaches agent.py's live watchdog, never persists anywhere
  // gaze_aggregation.py (a separate process, server/main.py) could read it
  // back from.
  logKeystrokeProctoringEvent();
}

async function logKeystrokeProctoringEvent() {
  if (!sessionId) return;
  try {
    await fetch("/api/proctoring/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionId,
        events: [{ event_type: "keystroke_heartbeat", client_timestamp: new Date().toISOString(), payload: {} }],
      }),
    });
  } catch (e) {
    console.warn("keystroke_heartbeat proctoring log failed", e);
  }
}

async function logCodePasteEvent(charCount) {
  if (!sessionId) {
    console.warn("code_paste_event dropped — session_id not known yet");
    return;
  }
  try {
    await fetch("/api/proctoring/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionId,
        events: [{
          event_type: "code_paste_event",
          client_timestamp: new Date().toISOString(),
          payload: { char_count: charCount },
        }],
      }),
    });
  } catch (e) {
    // Same non-blocking principle as proctoring.js's flushEvents — a failed
    // log must never interrupt the candidate's coding.
    console.warn("code_paste_event log failed", e);
  }
}

async function runTests() {
  if (!editor) return;
  attemptNumber += 1;
  els.resultEl.textContent = "Running…";
  try {
    const res = await fetch("/api/coding/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: currentLanguage, code: editor.getValue(), problem_id: currentProblemId }),
    });
    const data = await res.json();
    if (!res.ok) {
      els.resultEl.textContent = `Execution error: ${data.detail || res.statusText}`;
      return;
    }
    lastResult = { testsPassed: data.tests_passed ?? 0, testsTotal: data.tests_total ?? 0 };
    els.resultEl.textContent = `${lastResult.testsPassed}/${lastResult.testsTotal} tests passed`;
  } catch (e) {
    els.resultEl.textContent = `Execution failed: ${e.message}`;
  }
}

export function submitCode(reason) {
  if (!editor || !room) return;
  const payload = buildSubmissionPayload({
    language: currentLanguage,
    code: editor.getValue(),
    testsPassed: lastResult.testsPassed,
    testsTotal: lastResult.testsTotal,
    attemptNumber: attemptNumber,
  });
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  room.localParticipant
    .publishData(bytes, { reliable: true, topic: "interview" })
    .then(() => {
      els.resultEl.textContent = `${els.resultEl.textContent} — submitted (${reason})`;
    })
    .catch((e) => console.warn("code_submission publish failed", e));
}

/** Called from index.html's RoomEvent.DataReceived listener for every
 * `stage_changed` message (both directions of the coding stage). */
export function handleStageChanged(message) {
  const isCodingNow = !!message.is_coding;
  if (els.containerEl) {
    els.containerEl.style.display = isCodingNow ? "block" : "none";
  }
  if (shouldAutoSubmit(wasCoding, isCodingNow)) {
    submitCode("stage_ended");
  }
  wasCoding = isCodingNow;
}

/** Called from index.html's RoomEvent.DataReceived listener for
 * `coding_problem_changed` messages (2026-09-24 requirements review) — the
 * agent decided the candidate solved the medium problem with time to spare
 * (agent.py's should_escalate_coding_difficulty) and is switching them to
 * the harder one, WITHOUT ending the coding stage. Resets the editor to the
 * new problem's starter code and clears attempt/result tracking — this is a
 * fresh problem, not a continuation. */
export async function handleProblemChanged(message) {
  if (!editor) return;
  try {
    const res = await fetch(`/api/coding/problem?${_problemQuery(message.difficulty)}`);
    const problem = await res.json();
    currentProblemId = problem.id;
    starterByLanguage = problem.starter_code || {};
    attemptNumber = 0;
    lastResult = { testsPassed: 0, testsTotal: 0 };
    els.statementEl.textContent = `[${problem.difficulty}] ${problem.title}: ${problem.statement}`;
    editor.setValue(starterByLanguage[currentLanguage] || "");
    els.resultEl.textContent = "New problem — give it a try!";
  } catch (e) {
    console.warn(`Failed to load the ${message.difficulty} coding problem`, e);
  }
}
