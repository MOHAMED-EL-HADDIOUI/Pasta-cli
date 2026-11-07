"""Run a small local regression set against the configured Ollama model.

The report contains aggregate scores and case IDs only; prompts and answers
are intentionally omitted so evaluation output cannot copy client content.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

SIDECAR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SIDECAR))

from app.core.ollama_client import OLLAMA_MODEL, generate_answer  # noqa: E402


def score_answer(answer: str, citations: list[dict], case: dict) -> dict[str, bool]:
    answer_folded = answer.casefold()
    expected_terms = case["expected_terms"]
    expected_sources = set(case["expected_sources"])
    cited_sources = {citation["source"] for citation in citations}
    return {
        "terms_present": all(term.casefold() in answer_folded for term in expected_terms),
        "source_grounded": bool(expected_sources & cited_sources),
    }


def run_evaluation(cases: list[dict]) -> dict:
    results = []
    fallback_count = 0
    total_latency_ms = 0
    for case in cases:
        started = time.perf_counter()
        answer, citations, fallback = generate_answer(case["question"], case["chunks"])
        latency_ms = round((time.perf_counter() - started) * 1000)
        score = score_answer(answer, citations, case)
        fallback_count += int(fallback)
        total_latency_ms += latency_ms
        results.append({"id": case["id"], **score, "fallback": fallback, "latency_ms": latency_ms})

    count = len(results)
    return {
        "model": OLLAMA_MODEL,
        "cases": count,
        "term_pass_rate": round(sum(item["terms_present"] for item in results) / count, 4) if count else 0.0,
        "grounding_pass_rate": round(sum(item["source_grounded"] for item in results) / count, 4) if count else 0.0,
        "fallback_rate": round(fallback_count / count, 4) if count else 0.0,
        "average_latency_ms": round(total_latency_ms / count) if count else 0,
        "results": results,
    }


def main() -> int:
    cases = json.loads(Path(__file__).with_name("cases.json").read_text(encoding="utf-8"))
    print(json.dumps(run_evaluation(cases), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
