"""
Attention-check summary — DPR §18.

Pure aggregation over the same integrity_events log gaze episodes are derived
from (gaze_aggregation.py): pulls out attention_check_baseline/
attention_check_response events and summarizes them. DPR §18 is explicit this
is never pass/fail and never part of the performance score — this function
computes a count and latency stats, nothing resembling a grade.
"""


def summarize_attention_checks(events: list[dict]) -> dict:
    baseline = next((e for e in events if e.get("event_type") == "attention_check_baseline"), None)
    responses = [e for e in events if e.get("event_type") == "attention_check_response"]

    latencies = [
        e["payload"]["latency_ms"] for e in responses if e.get("payload", {}).get("latency_ms") is not None
    ]
    missed = [e for e in responses if e.get("payload", {}).get("missed")]

    return {
        "baseline_latency_ms": baseline["payload"]["latency_ms"] if baseline else None,
        "total_challenges": len(responses),
        "missed_count": len(missed),
        "mean_latency_ms": round(sum(latencies) / len(latencies), 1) if latencies else None,
        "responses": responses,
    }
