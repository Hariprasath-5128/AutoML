"""Comprehensive unit & integration tests for the two-model AutoML recommendation engine."""

from __future__ import annotations

import json
import unittest
from unittest.mock import MagicMock, patch

import numpy as np
import pandas as pd
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.recommendations.gower_knn import (
    apply_validation_penalty,
    compute_numeric_ranges,
    gower_distance,
    rank_workflow_candidates,
    retrieve_top_k_neighbors,
)
from backend.recommendations.knowledge_base import get_historical_knowledge_base
from backend.recommendations.metadata_extractor import (
    extract_meta_features,
    meta_features_from_dict,
)
from backend.recommendations.qwen_reasoner import (
    build_deterministic_explanation,
    explain_workflow,
    sanitize_qwen_output,
)
from backend.recommendations.router import router as recommendations_router
from backend.recommendations.rule_validator import validate_workflow
from backend.recommendations.schemas import PipelineStepSpec
from backend.recommendations.service import recommend_from_dataframe, recommend_from_meta_dict


class TestMetadataExtractor(unittest.TestCase):
    def test_clean_numeric_classification(self) -> None:
        rng = np.random.default_rng(42)
        df = pd.DataFrame({
            "f1": rng.normal(0, 1, 120),
            "f2": rng.normal(5, 2, 120),
            "f3": rng.uniform(0, 10, 120),
            "target": [0, 1] * 60,
        })
        meta = extract_meta_features(df, target_column="target", use_pymfe=False)
        self.assertEqual(meta.n_rows, 120)
        self.assertEqual(meta.n_features, 3)
        self.assertEqual(meta.numeric_count, 3)
        self.assertEqual(meta.categorical_count, 0)
        self.assertEqual(meta.missing_ratio, 0.0)
        self.assertFalse(meta.has_missing)
        self.assertEqual(meta.task_type, "classification")
        self.assertEqual(meta.n_classes, 2)
        self.assertAlmostEqual(meta.class_imbalance_ratio or 0.0, 1.0, places=3)
        self.assertIn("custom", meta.extractor_sources)

    def test_mixed_dirty_dataset_detection(self) -> None:
        n = 80
        df = pd.DataFrame({
            "skewed_num": np.concatenate([np.ones(72) * 1.0, [50, 80, 120, 200, 300, 400, 500, 1000]]),
            "with_nulls": [np.nan if i % 4 == 0 else float(i) for i in range(n)],
            "const_col": ["same"] * n,
            "high_card": [f"city_{i}" for i in range(n)],
            "created_at": pd.date_range("2024-01-01", periods=n, freq="D"),
            "notes": [f"Customer support ticket number {i} describing an urgent billing problem in detail." for i in range(n)],
            "flag": [i % 2 == 0 for i in range(n)],
            "y": [0] * 70 + [1] * 10,
        })
        meta = extract_meta_features(df, target_column="y", use_pymfe=False)
        self.assertTrue(meta.has_missing)
        self.assertGreater(meta.missing_ratio, 0.0)
        self.assertGreaterEqual(meta.constant_col_count, 1)
        self.assertGreaterEqual(meta.high_cardinality_count, 1)
        self.assertTrue(meta.has_high_cardinality)
        self.assertTrue(meta.has_datetime_columns)
        self.assertTrue(meta.has_text_columns)
        self.assertEqual(meta.boolean_count, 1)
        self.assertTrue(meta.has_outliers)
        self.assertGreater(meta.mean_abs_skewness, 1.0)
        self.assertEqual(meta.task_type, "classification")
        self.assertAlmostEqual(meta.class_imbalance_ratio or 0.0, 7.0, places=3)

    def test_regression_task_detection(self) -> None:
        rng = np.random.default_rng(7)
        df = pd.DataFrame({
            "x1": rng.normal(0, 1, 200),
            "x2": rng.normal(0, 1, 200),
            "price": rng.normal(250000, 50000, 200),
        })
        meta = extract_meta_features(df, target_column="price", use_pymfe=False)
        self.assertEqual(meta.task_type, "regression")
        self.assertIsNone(meta.class_imbalance_ratio)
        self.assertIsNone(meta.n_classes)

    def test_empty_dataframe_safe(self) -> None:
        df = pd.DataFrame({"a": pd.Series(dtype=float), "b": pd.Series(dtype=str)})
        meta = extract_meta_features(df, use_pymfe=False)
        self.assertEqual(meta.n_rows, 0)
        self.assertEqual(meta.n_features, 2)
        self.assertEqual(meta.missing_ratio, 0.0)

    def test_meta_features_from_dict_clamping(self) -> None:
        meta = meta_features_from_dict({"n_rows": 500, "n_features": 12, "missing_ratio": 1.5, "task_type": "classification"})
        self.assertEqual(meta.missing_ratio, 1.0)
        self.assertTrue(meta.has_missing)
        self.assertEqual(meta.extractor_sources, ["provided"])


class TestGowerDistanceAndKNN(unittest.TestCase):
    def test_identity_symmetry_and_bounds(self) -> None:
        a = {"n_rows_log": 2.0, "missing_ratio": 0.1, "has_missing": True, "task_type": "classification"}
        b = {"n_rows_log": 4.0, "missing_ratio": 0.3, "has_missing": False, "task_type": "regression"}
        ranges = compute_numeric_ranges([a, b])

        d_self, _ = gower_distance(a, a, ranges)
        d_ab, _ = gower_distance(a, b, ranges)
        d_ba, _ = gower_distance(b, a, ranges)

        self.assertEqual(d_self, 0.0)
        self.assertEqual(d_ab, d_ba)
        self.assertGreaterEqual(d_ab, 0.0)
        self.assertLessEqual(d_ab, 1.0)

    def test_exact_hand_calculated_gower(self) -> None:
        a = {"numeric_ratio": 0.0, "has_missing": True, "task_type": "classification"}
        b = {"numeric_ratio": 1.0, "has_missing": False, "task_type": "classification"}
        ranges = {"numeric_ratio": 1.0}
        weights = {"numeric_ratio": 2.0, "has_missing": 1.0, "task_type": 1.0}
        # num = 2*1 + 1*1 + 1*0 = 3; den = 2 + 1 + 1 = 4 -> 0.75
        d, per_feat = gower_distance(a, b, ranges, weights=weights)
        self.assertAlmostEqual(d, 0.75, places=6)
        self.assertEqual(per_feat["numeric_ratio"], 1.0)
        self.assertEqual(per_feat["has_missing"], 1.0)
        self.assertEqual(per_feat["task_type"], 0.0)

    def test_missing_and_all_missing_features(self) -> None:
        a = {"numeric_ratio": None, "task_type": "unknown"}
        b = {"numeric_ratio": float("nan"), "task_type": "unknown"}
        d, per_feat = gower_distance(a, b, {"numeric_ratio": 1.0})
        self.assertEqual(d, 1.0)
        self.assertEqual(per_feat, {})

    def test_zero_range_returns_zero(self) -> None:
        a = {"numeric_ratio": 0.5}
        b = {"numeric_ratio": 0.5}
        d, _ = gower_distance(a, b, {"numeric_ratio": 0.0}, weights={"numeric_ratio": 1.0})
        self.assertEqual(d, 0.0)

    def test_knn_retrieves_expected_archetypes(self) -> None:
        kb = get_historical_knowledge_base()

        # Fraud-like imbalanced numeric classification
        fraud_meta = meta_features_from_dict({
            "n_rows": 30000, "n_features": 30, "numeric_ratio": 0.96, "categorical_ratio": 0.04,
            "missing_ratio": 0.01, "outlier_ratio": 0.11, "mean_abs_skewness": 2.4, "skewed_ratio": 0.6,
            "class_imbalance_ratio": 18.0, "has_missing": True, "has_outliers": True,
            "has_high_cardinality": False, "has_text_columns": False, "has_datetime_columns": False,
            "task_type": "classification",
        })
        neighbors = retrieve_top_k_neighbors(fraud_meta, kb, k=5)
        self.assertEqual(len(neighbors), 5)
        self.assertEqual(neighbors[0].dataset_id, "kb-credit-fraud")
        self.assertTrue(all(neighbors[i].distance <= neighbors[i + 1].distance for i in range(4)))

        # Clean low-dim numeric classification
        iris_meta = meta_features_from_dict({
            "n_rows": 150, "n_features": 4, "numeric_ratio": 1.0, "categorical_ratio": 0.0,
            "missing_ratio": 0.0, "outlier_ratio": 0.0, "mean_abs_skewness": 0.3,
            "class_imbalance_ratio": 1.0, "has_missing": False, "has_outliers": False,
            "has_high_cardinality": False, "has_text_columns": False, "has_datetime_columns": False,
            "task_type": "classification",
        })
        iris_neighbors = retrieve_top_k_neighbors(iris_meta, kb, k=5)
        self.assertEqual(iris_neighbors[0].dataset_id, "kb-iris-clean-numeric")

        # Skewed mixed regression
        house_meta = meta_features_from_dict({
            "n_rows": 1460, "n_features": 80, "numeric_ratio": 0.48, "categorical_ratio": 0.52,
            "missing_ratio": 0.14, "max_missing_col_ratio": 0.65, "outlier_ratio": 0.07,
            "mean_abs_skewness": 2.2, "skewed_ratio": 0.55, "high_cardinality_count": 3,
            "has_missing": True, "has_outliers": True, "has_high_cardinality": True,
            "has_text_columns": False, "has_datetime_columns": False, "task_type": "regression",
        })
        house_neighbors = retrieve_top_k_neighbors(house_meta, kb, k=5)
        self.assertEqual(house_neighbors[0].dataset_id, "kb-house-prices")

        ranked = rank_workflow_candidates(house_neighbors, kb, top_n=5)
        self.assertGreaterEqual(len(ranked), 1)
        self.assertTrue(all(ranked[i]["weighted_score"] >= ranked[i + 1]["weighted_score"] for i in range(len(ranked) - 1)))


class TestRuleValidator(unittest.TestCase):
    def _step(self, step_id: str, category: str, fit: bool = False, node: str | None = None) -> PipelineStepSpec:
        return PipelineStepSpec(
            step_id=step_id,
            category=category,
            label=step_id,
            automl_node=node or category,
            fit_on_train_only=fit,
        )

    def test_valid_leakage_safe_workflow_passes(self) -> None:
        meta = meta_features_from_dict({"missing_ratio": 0.05, "categorical_count": 2, "task_type": "classification"})
        steps = [
            self._step("split", "split"),
            self._step("impute", "imputation", fit=True),
            self._step("encode", "encoding", fit=True),
            self._step("scale", "scaling", fit=True),
        ]
        res = validate_workflow(steps, meta)
        self.assertTrue(res.is_valid)
        self.assertTrue(res.leakage_safe)
        self.assertEqual(res.status, "passed")

    def test_fit_before_split_flagged_as_leakage(self) -> None:
        meta = meta_features_from_dict({"missing_ratio": 0.05, "task_type": "classification"})
        steps = [
            self._step("scale", "scaling", fit=True),
            self._step("impute", "imputation", fit=True),
            self._step("split", "split"),
        ]
        res = validate_workflow(steps, meta)
        self.assertFalse(res.is_valid)
        self.assertFalse(res.leakage_safe)
        self.assertEqual(res.status, "failed")
        rule_ids = {c.rule_id for c in res.checks if not c.passed}
        self.assertIn("leakage.fit_before_split", rule_ids)
        self.assertIn("ordering.impute_before_numeric_ops", rule_ids)

    def test_resampling_incompatible_with_regression(self) -> None:
        meta = meta_features_from_dict({"task_type": "regression", "missing_ratio": 0.0})
        steps = [self._step("split", "split"), self._step("smote", "resampling", fit=True)]
        res = validate_workflow(steps, meta)
        self.assertFalse(res.is_valid)
        self.assertTrue(any(c.rule_id == "compat.resampling_regression" for c in res.checks))

    def test_resampling_warns_on_balanced_classes(self) -> None:
        meta = meta_features_from_dict({"task_type": "classification", "class_imbalance_ratio": 1.2})
        steps = [self._step("split", "split"), self._step("smote", "resampling", fit=True)]
        res = validate_workflow(steps, meta)
        self.assertTrue(res.is_valid)
        self.assertEqual(res.status, "warnings")
        self.assertTrue(any(c.rule_id == "applicability.resampling_balanced" for c in res.checks))

    def test_vectorization_requires_text_columns(self) -> None:
        meta = meta_features_from_dict({"task_type": "classification", "has_text_columns": False, "text_count": 0})
        steps = [self._step("split", "split"), self._step("tfidf", "vectorization", fit=True)]
        res = validate_workflow(steps, meta)
        self.assertFalse(res.is_valid)
        self.assertTrue(any(c.rule_id == "compat.vectorization_no_text" for c in res.checks))

    def test_missing_data_without_imputation_fails(self) -> None:
        meta = meta_features_from_dict({"task_type": "classification", "missing_ratio": 0.12})
        steps = [self._step("split", "split"), self._step("scale", "scaling", fit=True)]
        res = validate_workflow(steps, meta)
        self.assertFalse(res.is_valid)
        self.assertTrue(any(c.rule_id == "applicability.missing_needs_imputation" for c in res.checks))

    def test_duplicate_step_ids_fail(self) -> None:
        meta = meta_features_from_dict({"task_type": "classification", "missing_ratio": 0.0})
        steps = [self._step("split", "split"), self._step("s1", "scaling", True), self._step("s1", "scaling", True)]
        res = validate_workflow(steps, meta)
        self.assertFalse(res.is_valid)
        self.assertTrue(any(c.rule_id == "ordering.unique_step_ids" for c in res.checks))

    def test_validation_penalty_demotes_unsafe_workflow(self) -> None:
        meta = meta_features_from_dict({"task_type": "regression", "missing_ratio": 0.0})
        c_bad = {"workflow_id": "bad", "weighted_score": 0.99}
        c_good = {"workflow_id": "good", "weighted_score": 0.50}
        v_bad = validate_workflow([self._step("smote", "resampling", True)], meta)
        v_good = validate_workflow([self._step("split", "split"), self._step("scale", "scaling", True)], meta)
        ordered = apply_validation_penalty([c_bad, c_good], [v_bad, v_good])
        self.assertEqual(ordered[0]["workflow_id"], "good")


class TestQwenReasonerAndGuardrails(unittest.TestCase):
    def setUp(self) -> None:
        self.meta = meta_features_from_dict({"n_rows": 1000, "n_features": 10, "missing_ratio": 0.08, "task_type": "classification"})
        self.steps = [
            PipelineStepSpec(step_id="split", category="split", label="Split", automl_node="TrainTestSplitter"),
            PipelineStepSpec(step_id="impute", category="imputation", label="Impute", automl_node="SimpleImputer", fit_on_train_only=True),
        ]
        self.validation = validate_workflow(self.steps, self.meta)

    def test_sanitize_blocks_invented_step_ids(self) -> None:
        raw = {
            "summary": "Explanation text.",
            "step_explanations": [
                {"step_id": "impute", "why_recommended": "Handles missing values.", "benefits": ["No NaNs"]},
                {"step_id": "hallucinated_magic_step", "why_recommended": "Invented!", "benefits": []},
            ],
            "alternatives_summary": ["KNNImputer"],
            "risks_summary": ["Leakage if before split"],
        }
        out = sanitize_qwen_output(raw, self.steps, self.validation, model_id="Qwen/Qwen3.5-4B")
        self.assertTrue(out.llm_used)
        self.assertEqual(out.explanation_source, "qwen3.5-4b")
        self.assertEqual([s.step_id for s in out.step_explanations], ["impute"])
        self.assertTrue(any("hallucinated_magic_step" in note for note in out.guardrail_notes))

    def test_deterministic_fallback_when_no_endpoint(self) -> None:
        exp = explain_workflow(
            self.meta, "Test WF", self.steps, [], self.validation,
            use_llm=True, config_override={"model_id": "Qwen/Qwen3.5-4B", "endpoint_url": None},
        )
        self.assertFalse(exp.llm_used)
        self.assertEqual(exp.explanation_source, "deterministic_fallback")
        self.assertIn("not configured", exp.fallback_reason or "")
        self.assertEqual(len(exp.step_explanations), 2)

    def test_live_qwen_endpoint_mocked(self) -> None:
        mock_response = MagicMock()
        mock_response.raise_for_status.return_value = None
        mock_response.json.return_value = {
            "choices": [{
                "message": {
                    "content": json.dumps({
                        "summary": "Grounded Qwen3.5-4B summary.",
                        "step_explanations": [
                            {"step_id": "split", "why_recommended": "Isolates test data.", "benefits": ["Safe"], "alternatives": [], "risks": []},
                            {"step_id": "impute", "why_recommended": "Fills 8% nulls.", "benefits": ["Stable"], "alternatives": [], "risks": []},
                        ],
                        "alternatives_summary": [],
                        "risks_summary": [],
                    })
                }
            }]
        }
        mock_client = MagicMock()
        mock_client.__enter__.return_value.post.return_value = mock_response
        with patch("backend.recommendations.qwen_reasoner.httpx.Client", return_value=mock_client):
            exp = explain_workflow(
                self.meta, "Test WF", self.steps, [], self.validation,
                use_llm=True,
                config_override={"model_id": "Qwen/Qwen3.5-4B", "endpoint_url": "http://localhost:8001", "timeout_seconds": 5},
            )
        self.assertTrue(exp.llm_used)
        self.assertEqual(exp.explanation_source, "qwen3.5-4b")
        self.assertEqual(exp.summary, "Grounded Qwen3.5-4B summary.")

    def test_endpoint_failure_falls_back_gracefully(self) -> None:
        with patch("backend.recommendations.qwen_reasoner._call_openai_compatible_qwen", side_effect=RuntimeError("conn refused")):
            exp = explain_workflow(
                self.meta, "Test WF", self.steps, [], self.validation,
                use_llm=True,
                config_override={"model_id": "Qwen/Qwen3.5-4B", "endpoint_url": "http://localhost:9999"},
            )
        self.assertFalse(exp.llm_used)
        self.assertEqual(exp.explanation_source, "deterministic_fallback")
        self.assertIn("conn refused", exp.fallback_reason or "")


class TestEndToEndAndRouter(unittest.TestCase):
    def test_end_to_end_dataframe_recommendation(self) -> None:
        rng = np.random.default_rng(0)
        df = pd.DataFrame({
            "age": [np.nan if i % 10 == 0 else float(rng.integers(18, 70)) for i in range(100)],
            "fare": rng.lognormal(3, 1, 100),
            "class": rng.choice(["A", "B", "C"], size=100),
            "survived": rng.choice([0, 1], size=100),
        })
        resp = recommend_from_dataframe(
            df, target_column="survived", k=5, top_n_workflows=5,
            qwen_config_override={"model_id": "Qwen/Qwen3.5-4B", "endpoint_url": None},
        )
        self.assertEqual(len(resp.neighbors), 5)
        self.assertGreaterEqual(len(resp.workflows), 1)
        self.assertEqual(resp.workflows[0].rank, 1)
        self.assertIsNotNone(resp.workflows[0].explanation)
        self.assertEqual(resp.explanation_source, "deterministic_fallback")
        self.assertFalse(resp.llm_used)

    def test_fastapi_router_endpoints(self) -> None:
        from backend.dependencies import get_db

        async def _fake_db():
            yield None

        app = FastAPI()
        app.dependency_overrides[get_db] = _fake_db
        app.include_router(recommendations_router, prefix="/api")
        client = TestClient(app)

        status_resp = client.get("/api/recommendations/status")
        self.assertEqual(status_resp.status_code, 200)
        self.assertIn("groq_configured", status_resp.json())
        self.assertEqual(status_resp.json()["reasoning_engine"], "qwen/qwen3.8-27b")

        kb_resp = client.get("/api/recommendations/knowledge-base")
        self.assertEqual(kb_resp.status_code, 200)
        self.assertGreaterEqual(len(kb_resp.json()), 8)

        bad_resp = client.post("/api/recommendations/recommend", json={})
        self.assertEqual(bad_resp.status_code, 400)

        rec_resp = client.post(
            "/api/recommendations/recommend",
            json={
                "records": [
                    {"x": float(i), "cat": "a" if i % 2 == 0 else "b", "y": i % 2}
                    for i in range(30)
                ],
                "target_column": "y",
                "k": 5,
                "top_n_workflows": 5,
                "use_llm": False,
            },
        )
        self.assertEqual(rec_resp.status_code, 200)
        data = rec_resp.json()
        self.assertEqual(len(data["neighbors"]), 5)
        self.assertGreaterEqual(len(data["workflows"]), 1)
        self.assertEqual(data["meta_features"]["task_type"], "classification")

    def test_rich_dataset_context_and_groq_chat_mocked(self) -> None:
        from backend.recommendations.groq_chat import build_rich_dataset_context, chat_with_groq

        df = pd.DataFrame(
            {
                "region": ["North", " north ", "South", "East", None] * 6,
                "amount": [10.0, 12.0, 11.0, 500.0, 13.0] * 6,
                "churn": ["Yes", "No", "No", "Yes", "No"] * 6,
            }
        )
        meta = extract_meta_features(df, target_column="churn")
        ctx = build_rich_dataset_context(df, meta, dataset_info={"name": "Sample"})
        dq = ctx["data_quality_summary"]
        self.assertEqual(dq["exact_duplicate_rows"], 25)
        self.assertEqual(len(dq["columns_with_missing"]), 1)
        self.assertEqual(len(dq["whitespace_or_casing_issues"]), 1)
        self.assertIn("class_distribution", ctx["target_summary"])
        self.assertEqual(len(ctx["sample_rows"]), 3)

        with patch(
            "backend.recommendations.groq_chat._call_groq_chat",
            return_value="Grounded Groq answer citing region whitespace.",
        ) as mock_call:
            resp = chat_with_groq(
                message="What data quality issues exist?",
                df=df,
                dataset_info={"name": "Sample"},
                target_column="churn",
                config_override={"api_key": "test-key", "model": "qwen/qwen3.8-27b"},
            )
            self.assertTrue(resp.llm_used)
            self.assertEqual(resp.provider, "groq")
            self.assertIn("column_profiles", resp.metadata_fields_sent)
            self.assertIn("data_quality_summary", resp.metadata_fields_sent)
            self.assertIn("knn_recommendations", resp.metadata_fields_sent)
            sent_messages = mock_call.call_args.kwargs["messages"]
            self.assertTrue(any("whitespace_or_casing_issues" in m["content"] for m in sent_messages))


if __name__ == "__main__":
    unittest.main()
