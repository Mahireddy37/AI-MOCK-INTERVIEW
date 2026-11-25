// Proctored lockdown: fullscreen enforcement, copy/paste blocking, and
// tab/window-switch detection. Every violation is reported via onEvent so the
// app can log it and surface it in the report's integrity section.
//
// Honest limits (a web page cannot do these — would need a desktop/exam browser):
//   * cannot block OS screenshots (PrtScn / Snipping Tool)
//   * cannot detect external screen recorders
//   * cannot *prevent* alt-tab — it can only detect and flag it

let handlers = null;
let onExitCb = null;

export async function enterLockdown(containerEl, { onEvent, onFullscreenExit } = {}) {
  onExitCb = onFullscreenExit;
  try { await (containerEl || document.documentElement).requestFullscreen(); } catch {}

  const emit = (type, detail) => onEvent && onEvent({ type, ts: Date.now(), detail });

  // Copy/cut *inside the coding editor* only moves the candidate's own code around, so it is allowed
  // (Ctrl+C / Ctrl+X). Paste stays blocked everywhere, so nothing external can get in.
  const inEditor = (e) => !!(e.target && e.target.closest && e.target.closest(".monaco-editor"));
  const block = (e) => { if ((e.type === "copy" || e.type === "cut") && inEditor(e)) return; e.preventDefault(); emit("copy_paste", e.type); };
  const onCtx = (e) => { e.preventDefault(); emit("copy_paste", "contextmenu"); };
  const onKey = (e) => {
    const k = (e.key || "").toLowerCase();
    const combo = e.ctrlKey || e.metaKey;
    if (combo && (k === "c" || k === "x") && !e.shiftKey && inEditor(e)) return;
    // copy/paste/cut, print, devtools, view-source, save
    if ((combo && ["c", "v", "x", "p", "s", "u"].includes(k)) ||
        k === "printscreen" || k === "f12" ||
        (combo && e.shiftKey && ["i", "j", "c"].includes(k))) {
      e.preventDefault(); emit("copy_paste", "shortcut:" + k); return;
    }
    // best-effort block of task/tab/window switching + Windows key. NOTE: the OS
    // intercepts Alt+Tab and the Windows key before the browser, so these often
    // can't be truly prevented from a web page — we still preventDefault what we
    // can and always DETECT + flag the switch via the blur/visibility handlers.
    if ((e.altKey && k === "tab") || k === "meta" || k === "os" ||
        (combo && ["w", "n", "t", "tab"].includes(k))) {
      e.preventDefault(); emit("tab_switch", "shortcut:" + k);
    }
  };
  let lastSwitch = 0;
  const flagSwitch = (why) => {
    const now = Date.now();
    if (now - lastSwitch < 800) return;
    lastSwitch = now;
    emit("tab_switch", why);
    onExitCb && onExitCb();   // show the blocking "return to interview" overlay
  };
  const onHidden = () => { if (document.visibilityState === "hidden") flagSwitch("hidden"); };
  const onBlur = () => flagSwitch("blur");
  const onFsChange = () => { if (!document.fullscreenElement) { emit("fullscreen_exit"); onExitCb && onExitCb(); } };

  document.addEventListener("copy", block);
  document.addEventListener("cut", block);
  document.addEventListener("paste", block);
  document.addEventListener("contextmenu", onCtx);
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("visibilitychange", onHidden);
  window.addEventListener("blur", onBlur);
  document.addEventListener("fullscreenchange", onFsChange);

  handlers = { block, onCtx, onKey, onHidden, onBlur, onFsChange };
}

export async function reenterFullscreen() {
  try { await document.documentElement.requestFullscreen(); } catch {}
}

export function stopLockdown() {
  if (!handlers) return;
  document.removeEventListener("copy", handlers.block);
  document.removeEventListener("cut", handlers.block);
  document.removeEventListener("paste", handlers.block);
  document.removeEventListener("contextmenu", handlers.onCtx);
  document.removeEventListener("keydown", handlers.onKey, true);
  document.removeEventListener("visibilitychange", handlers.onHidden);
  window.removeEventListener("blur", handlers.onBlur);
  document.removeEventListener("fullscreenchange", handlers.onFsChange);
  handlers = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
