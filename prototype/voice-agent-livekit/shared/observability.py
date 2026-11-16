"""
Structured JSON event logging — DPR §24's metric list, Batch 8 of the
2026-09-24 gap-closure plan. Explicitly NOT a full APM/metrics pipeline (no
Prometheus exporter, no dashboards here) — "basic observability: structured
JSON logging... computed from what now actually exists" is exactly this
phase's stated scope, nothing more.

Every event is one JSON object per line via the standard `logging` module
(a real log-shipping pipeline — CloudWatch/Datadog/ELK — tails this exactly
like any other log line; nothing here talks to a metrics backend directly,
same "single switch, add the real backend later" shape as llm_client.py's
provider split).

DPR §24's metric list and where each one now actually has a source, honestly
reconciled here — several are computed from data other Batches already
persist, not fabricated for this module:
  - session completion rate: log_event("session_completed"/"session_abandoned")
    below, aggregated externally over time — no aggregation query in this repo.
  - time-to-first-audio: NOT logged — this prototype has no client-side timing
    signal wired to the agent process (would need the browser to report when
    it first hears audio back over the data channel; not built).
  - director latency p50/p95: LLMResult.latency_ms (llm_client.py) for
    role="director" IS logged per-call via log_model_request below; p50/p95
    are an aggregation over those log lines, not computed here.
  - evaluation queue depth: NOT logged — evaluate_session.py's _watch_loop
    polls for pending evaluations but never records queue depth as a metric.
  - schema-valid rate: evaluate_session.py's validate_evaluation_response
    already exists (Evaluation phase) — NOT yet wired to call log_event here;
    flagged, not silently fabricated as "done."
  - cache hit rate: derivable from model_requests.cached_tokens (Batch 4) —
    logged per-call via log_model_request, same aggregate-externally caveat.
  - cost per session: derivable from model_requests.cost_usd grouped by
    session_id (Batch 4's own table) — no aggregation query added here.
  - model error/failover rate: log_model_request's `fallback` field (Batch 8)
    + log_event("model_request_failed") on a total failure, both below.
"""
import json
import logging
import time

logger = logging.getLogger("observability")


def log_event(event: str, **fields) -> None:
    """One structured line per call — `event` is a fixed short name
    (session_completed, session_abandoned, model_request, model_request_failed,
    evaluation_completed, evaluation_failed, degradation_triggered,
    attempt_blocked); everything else is free-form context. Never raises —
    a logging failure must not be able to affect the caller, same principle
    as every other best-effort call in this codebase."""
    try:
        logger.info(json.dumps({"event": event, "ts": time.time(), **fields}, default=str))
    except Exception:
        logger.warning("Failed to emit observability event %r", event, exc_info=True)


def log_model_request(*, role: str, provider: str, model: str, latency_ms: float,
                       prompt_tokens: int, completion_tokens: int, cached_tokens: int,
                       cost_usd: float | None, fallback: bool,
                       organization_id: str | None = None, session_id: str | None = None) -> None:
    """Convenience wrapper so llm_client.py's complete() doesn't have to spell
    out the same field list twice (this + db.insert_model_request already
    persist overlapping data — see module docstring for why both exist:
    logs for shipping/aggregation, Postgres for direct querying)."""
    log_event(
        "model_request", role=role, provider=provider, model=model, latency_ms=latency_ms,
        prompt_tokens=prompt_tokens, completion_tokens=completion_tokens, cached_tokens=cached_tokens,
        cost_usd=cost_usd, fallback=fallback, organization_id=organization_id, session_id=session_id,
    )
