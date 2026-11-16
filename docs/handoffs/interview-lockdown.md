# Handoff: Interview lockdown (fullscreen, keyboard shortcuts, tab-switch)

Read this before writing any code — the single most important thing in this handoff is the "what's
not possible" section below. The original ask ("disable all browser extensions and keyboard
shortcuts and tab switch, lock the screen in full screen") is **not fully achievable from a web
page**, on purpose, by every browser's own security design. This doc scopes what's real so you don't
spend time chasing something no amount of JavaScript can do.

## Where the code lives

| Piece | File | Status |
|---|---|---|
| Starting scaffold (this handoff's deliverable) | `prototype/voice-agent-livekit/server/static/lockdown.js` | Written, unit-tested, **not wired into `index.html` yet** |
| Tab-switch / window-blur detection (already exists — extend it, don't rebuild it) | `prototype/voice-agent-livekit/server/static/proctoring.js`, `wireDeterministicListeners()` | Done, live |
| Event ingestion endpoint (reused, no backend change needed) | `prototype/voice-agent-livekit/server/main.py`, `POST /api/proctoring/events` | Done, live |

## What's not possible — read this first

- **Browser extensions cannot be detected or disabled from a web page.** There is no API for this,
  in any browser, ever. It's a hard security boundary: if a page could see or control other
  extensions, every ad-blocker, password manager, and privacy tool would be attackable by any
  website. Don't build a "detect suspicious extension" heuristic (DOM-fingerprinting some known
  extension's footprint) either unless a stakeholder explicitly signs off on it as a known-weak,
  easily-evaded signal — it's fragile and will produce false confidence. If disabling extensions is a
  hard requirement, it needs a completely different technical approach (a managed/kiosk browser
  profile, a proctoring browser extension of your own that candidates install beforehand, or a
  locked-down exam client) — not something this web app can do to an arbitrary browser.
- **Fullscreen cannot be force-locked.** Every browser guarantees the candidate can always press Esc
  to exit fullscreen — this is a deliberate user-safety escape hatch, not a bug to work around. You
  can REQUEST fullscreen and DETECT when they leave it (both in the scaffold), never PREVENT leaving.
- **OS-level shortcuts are invisible to a web page.** Alt+Tab / Cmd+Tab, the Windows key, Cmd+Space,
  Ctrl+Shift+Esc (Task Manager) — none of these ever reach the browser's JavaScript at all; there is
  nothing to intercept because the OS handles them before the browser sees them.
- **In-page keyboard shortcuts are only best-effort.** `keydown` + `preventDefault()` works for some
  combos in some browsers (Ctrl+C/V/X/P, sometimes F12/devtools shortcuts) but this is inconsistent
  across Chrome/Firefox/Safari and browser versions, and trivially bypassed by a candidate who knows
  to use the browser's menu instead of the shortcut. Treat this as a deterrent, never a guarantee —
  don't let any product decision depend on it actually stopping someone determined.

## What IS realistic, and what the scaffold does

`server/static/lockdown.js` (new file, follows this repo's established pattern — pure/testable
classification split from thin DOM wiring, same shape as `vad-gate.js`/`proctoring.js`):

- **`classifyKeydownEvent(event)`** — pure, unit-tested (see below). Matches a named, short list of
  in-page shortcuts (copy/paste/cut/print, F12, Ctrl+Shift+I/J/C, Ctrl+U) and returns which one
  matched, or `null` for anything else — deliberately NOT a blanket "block everything" (that would
  also block the candidate's own normal typing, e.g. Ctrl+A to select their own code, Ctrl+Z to
  undo).
- **`initLockdown({ containerEl, onExit })`** — the wiring: requests fullscreen (must be called from
  a user-gesture handler, e.g. the existing "Join Interview" button), listens for `fullscreenchange`
  and calls `onExit` every time the candidate leaves fullscreen (your job to build the "click to
  resume" UI, not built here — re-entering also needs a fresh user gesture), intercepts the keydown
  list above, and blocks the right-click context menu. Every one of these emits a discrete event
  (`fullscreen_exited`, `blocked_copy`, `blocked_context_menu`, etc.) through the SAME
  `/api/proctoring/events` pipeline every other proctoring signal in this repo already uses — no
  backend change needed, `ProctoringEvent`'s shape (`event_type` + free-form `payload`) already
  covers this.
- **`stopLockdown()`** — tears down the listeners and exits fullscreen, call it wherever `index.html`
  currently calls `leave()`.

**Verified so far**: `classifyKeydownEvent()` was run directly under Node against a table of
combos, confirming the blocked list matches and everything else (Ctrl+A, Ctrl+Z, plain letters,
Alt+Tab) correctly passes through untouched. **NOT yet verified**: the actual DOM/Fullscreen-API
wiring in a real browser — devtools-shortcut-blocking behavior specifically is known to vary by
browser/version and needs to be checked in each one you intend to support, not assumed from reading
the API docs.

## What's left (the actual handoff TODO — also inlined as comments at the bottom of the file)

1. **Wire it into `index.html`**: call `initLockdown()` from the join button's click handler
   (alongside the other `init*()` calls already there for proctoring/coding), `stopLockdown()` from
   `leave()`.
2. **Build the re-entry UI** for `onExit` — an overlay/banner telling the candidate they left
   fullscreen and need to click to resume (their click is what satisfies the Fullscreen API's
   user-gesture requirement for re-entering).
3. **Decide the product question this scaffold deliberately leaves open**: should repeated
   fullscreen-exits or blocked-shortcut attempts ever escalate to anything staff-visible, or stay
   purely observational forever (matching this whole proctoring subsystem's "never a verdict"
   principle, DPR §4/§17.1)? That's a product call, not a technical one — get it from whoever owns
   the integrity/proctoring product decisions before building anything on top of the raw events.
4. **Real cross-browser testing** — Chrome, Firefox, Safari at minimum, since the keyboard-shortcut
   interception behavior genuinely differs between them.
5. If "disable extensions" is still a hard requirement from a stakeholder after reading the "what's
   not possible" section above, escalate it — it needs a different technical approach entirely (see
   that section), not more work on this file.
