"""Hermetic checks for the offline model evaluation scoring."""
import importlib.util
from pathlib import Path

eval_path = Path(__file__).resolve().parents[1] / "evals" / "evaluate.py"
spec = importlib.util.spec_from_file_location("pasta_evaluate", eval_path)
evaluation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(evaluation)


def test_expected_terms_and_sources_are_scored():
    case = {
        "expected_terms": ["30 days", "invoice"],
        "expected_sources": ["contract.md"],
    }

    score = evaluation.score_answer(
        "Payment due in 30 days after invoice receipt.",
        [{"source": "contract.md"}],
        case,
    )

    assert score == {"terms_present": True, "source_grounded": True}


def test_wrong_source_and_missing_term_fail_scores():
    case = {
        "expected_terms": ["30 days"],
        "expected_sources": ["contract.md"],
    }

    score = evaluation.score_answer(
        "Payment is due tomorrow.",
        [{"source": "overview.md"}],
        case,
    )

    assert score == {"terms_present": False, "source_grounded": False}
