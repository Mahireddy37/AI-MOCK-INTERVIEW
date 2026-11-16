# Handoff: Proctoring / integrity subsystem

This is the umbrella doc for the whole integrity subsystem (DPR §17/§18) — read it first, then go to
the two feature-specific handoffs it links to below if that's the piece you're picking up. Same
read-first convention as `HANDOVER.md`: this describes the actual current state, not a plan.

## The one policy rule everything here follows

> "The subsystem produces an event timeline for human review. It never produces a verdict, a
> probability of cheating, or a single integrity score derived from noisy signals." — DPR §17.1

Every signal below is a discrete, timestamped **event**, never a score, never combined with other
signals into anything resembling a verdict. If you add a new signal, emit an event. Do not add
scoring, weighting, or a "risk level" anywhere in this subsystem — that's a hard, repeated
requirement in the DPR, not a style preference.

## Signal inventory — what DPR §17.2 asks for vs. what exists

| Signal | DPR reliability | Built? | Where |
|---|---|---|---|
| Paste events | Very high, deterministic | ✅ Yes | `proctoring.js`'s `wireDeterministicListeners()` (`paste_event`); coding-editor paste is a SEPARATE event, `code_paste_event`, in `monaco-coding.js` — deliberately not merged, see that file's header |
| Tab/window focus loss | High | ✅ Yes | `proctoring.js`'s `wireDeterministicListeners()` (`focus_loss`/`focus_regained`/`window_blur`) |
| Second voice on audio channel | High | ✅ Yes, but a heuristic stand-in | `agent/diarization.py` — autocorrelation pitch (F0) estimation + bimodal-clustering check, explicitly NOT a real embedding-based diarization model. Cannot distinguish two same-register voices from one variable voice; false negatives are the expected failure mode |
| Second face in frame / face absent | High | ✅ Yes | `proctoring.js`'s `detectLoop()` (`faceCount` from MediaPipe FaceLandmarker) |
| Gaze zone | Medium, calibration-dependent | ⚠️ Partial | See **[gaze-detection.md](gaze-detection.md)** — built, but head-pose only, not the real iris-based classifier §17.3 specifies |
| Attention check latency | Medium | ✅ Yes | `proctoring.js`'s `runBaselineAttentionCheck()`/`startAttentionChecks()`, aggregated by `server/attention_aggregation.py`'s `summarize_attention_checks()` |
| Head pose sustained away | Low-medium | ✅ Yes (this IS the gaze-zone signal today — see above) | same as gaze zone |
| Screen capture state (§22.1's `screen_capture_started/stopped/permission_revoked/track_ended`) | Not rated in §17.2, but named elsewhere | ✅ Yes | `proctoring.js`'s `initScreenCapture()` — see that section's own header comment for the exact browser-event-to-DPR-name mapping (browsers don't cleanly distinguish all four) |
| Fullscreen exit / blocked keyboard shortcuts | Not in DPR §17.2 (a newer ask, not the original spec) | ⚠️ Scaffolded, not finished | See **[interview-lockdown.md](interview-lockdown.md)** |

## The architectural gap that matters more than any single signal

DPR §22.1 names real tables for this subsystem: `integrity_events`, `gaze_episodes`,
`attention_challenges`, `keyframes`, `reviewer_dispositions` — all tenant/session-scoped, per its own
"organization_id NOT NULL as the leading column of every composite index" rule. §22.2 names the
endpoint as `POST /api/v1/sessions/{id}/events`.

**None of that exists.** The actual implementation (`server/main.py`) is:

```python
_integrity_events: list[dict] = []   # module-level, in-memory, ONE list for the whole process
```

Every event from every signal above lands in this single list with **no `session_id`, no
`organization_id`, nothing tenant-scoped at all** — a leftover of this prototype's original
single-session assumption that was never revisited when tenancy (multi-org, multi-candidate) was
built later. `GET /api/proctoring/events`, `/gaze-episodes`, `/attention-checks` all read straight
from this one list.

**This is the root cause blocking several other things you may run into while working nearby:**
- `server/reports.py`'s staff report has an `integrity_timeline: None` field with a comment
  explaining exactly this — there's no way to attribute events to a specific candidate's report.
- `server/cohort_analytics.py`'s triage queue only implements 2 of the 4 DPR-named criteria
  (zero-passing-tests, implausibly-fast solutions) — "large paste events" and "flagged integrity
  episodes" are stubbed as `"not_available"` for the same reason.
- Keyframe upload (§17.3: "low-rate keyframes uploaded only for windows containing a flagged
  episode") was never built at all — there's no session-scoped storage location for it to go to
  (though `shared/object_storage.py` — see `docs/handoffs/` or the main `HANDOVER.md` — now exists
  and would be the natural place, Batch 3 of the most recent gap-closure phase).

**If you're picking up proctoring broadly, making this pipeline session-scoped (real
`integrity_events`/`gaze_episodes`/`attention_challenges` tables, `session_id` threaded from
`index.html` through every event POST) is very likely the single highest-value thing to do** — it
unblocks the staff report, the full triage queue, and keyframe evidence capture all at once, none of
which need new detection logic, just a plumbing fix.

## Two things DPR asks for that aren't built anywhere yet

- **Keystroke cross-reference during coding (§17.4)**: "Looking down while typing is a keyboard and
  is normal. Looking down during a typing pause is reading." Nothing correlates gaze events with
  Monaco keystroke activity today — gaze and coding-editor state are two completely independent
  signals in this codebase.
- **Personal baselining (§17.4)**: "Each candidate is baselined against their own behaviour during
  the unscored warm-up... Flags derive from deviation against that personal baseline, not a
  population average." The current gaze/attention thresholds are all fixed, global constants — no
  per-candidate baseline exists anywhere.

## Fairness (§17.5) — connects directly to the "glasses" gap

DPR is explicit: *"Iris and pupil segmentation is harder on dark irises at low webcam contrast, and
public gaze corpora under-represent the target population... A model that flags one group more than
another is a defect regardless of aggregate accuracy."* This is the same underlying concern as the
"eye scanning for people with glasses (reflections handling)" requirement from the meeting notes
(see `gaze-detection.md`) — glasses glare and dark-iris low-contrast are two instances of the same
problem class. Neither is measurable until real gaze detection exists and real pilot recordings are
available (§17.6's validation protocol, also not run — needs consented honest + scripted-cheat pilot
groups this sandbox has no access to).

## Verification status, honestly

Everything in the signal table above that's marked ✅ has been: unit-tested where the logic is pure
(`summarize_attention_checks`, `derive_gaze_episodes`, the diarization pitch/bimodal functions), and
loaded/clicked in a real browser to confirm no crashes and correct event emission. **Nothing has ever
been verified against real proctoring accuracy** — no honest-vs-cheating pilot data exists, so
"detects paste events" is confirmed, "correctly identifies a second person feeding answers" is not
and cannot be until §17.6's protocol actually runs.

## Related handoffs

- **[gaze-detection.md](gaze-detection.md)** — the gaze-zone signal specifically: current head-pose
  approach, what's missing, realistic next steps.
- **[interview-lockdown.md](interview-lockdown.md)** — fullscreen/keyboard-shortcut/tab-switch, a
  newer, separate ask from the integrity signals DPR §17.2 originally specifies. Leads with what's
  technically impossible from a web page before scoping what's real.
