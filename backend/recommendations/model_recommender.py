"""Dynamic dataset-driven model recommender powered by metadata + Gower KNN + Groq AI.

Never fabricates predicted accuracy scores. Always grounds model selection, validation
strategy, and rationale in the actual extracted dataset metadata (size, feature mix,
missingness, outliers, skewness, cardinality, correlations, and target distribution).
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any

import httpx
import pandas as pd

from .groq_chat import (
    DEFAULT_GROQ_BASE_URL,
    DEFAULT_GROQ_MODEL,
    build_rich_dataset_context,
    get_groq_runtime_config,
)
from .metadata_extractor import extract_meta_features
from .schemas import (
    DatasetMetaFeatures,
    ModelCandidate,
    ModelRecommendationResponse,
    TaskType,
)
from .service import recommend_from_meta_features

logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = (
    "You are AutoML's Model Selection Engine. Given complete structured metadata (`dataset_context`) "
    "and Gower-KNN historical neighbors (`knn_summary`), recommend 3 to 5 suitable machine learning "
    "models specifically tailored to THIS dataset.\n"
    "STRICT RULES:\n"
    "1. NEVER predict, invent, or estimate accuracy/F1/R2 scores before training.\n"
    "2. Base every `rationale` and `validation` strategy on ACTUAL dataset facts in `dataset_context` "
    "(row count, feature counts, numeric/categorical mix, exact missingness %, duplicates, outlier counts, "
    "high-cardinality columns, skewness, correlations, class distribution/imbalance, or target quantiles).\n"
    "3. Choose `complexity` strictly from ['Low', 'Medium', 'High'] and `interpretability` strictly from "
    "['High', 'Medium', 'Low'].\n"
    "4. Respond strictly as valid JSON with schema:\n"
    '{"summary": str, "candidates": [{"name": str, "family": str, '
    '"complexity": "Low"|"Medium"|"High", "interpretability": "High"|"Medium"|"Low", '
    '"validation": str, "rationale": str, "preprocessing_hint": str}]}'
)

_ALLOWED_LEVELS = {"Low", "Medium", "High"}
_CACHE_TTL_SECONDS = 300.0
_MODEL_REC_CACHE: dict[tuple[Any, ...], tuple[float, ModelRecommendationResponse]] = {}


def _compact_model_context(
    meta: DatasetMetaFeatures,
    context: dict[str, Any],
    knn_summary: list[dict[str, Any]],
) -> dict[str, Any]:
    """Build a token-efficient metadata snapshot (~600 tokens) to stay well under Groq TPM."""
    dq = context.get("data_quality_summary", {})
    return {
        "dataset": {
            "name": (context.get("dataset_info") or {}).get("name"),
            "rows": meta.n_rows,
            "features": meta.n_features,
            "numeric_count": meta.numeric_count,
            "categorical_count": meta.categorical_count,
            "datetime_count": meta.datetime_count,
            "text_count": meta.text_count,
            "boolean_count": meta.boolean_count,
            "task_type": meta.task_type,
            "target_column": meta.target_column,
            "n_classes": meta.n_classes,
            "class_imbalance_ratio": meta.class_imbalance_ratio,
        },
        "quality": {
            "missing_pct": round(meta.missing_ratio * 100.0, 2),
            "exact_duplicate_rows": dq.get("exact_duplicate_rows", 0),
            "columns_with_missing": [m["column"] for m in dq.get("columns_with_missing", [])][:8],
            "columns_with_outliers": dq.get("columns_with_outliers", [])[:8],
            "high_cardinality_columns": [c["column"] for c in dq.get("high_cardinality_columns", [])][:6],
            "constant_columns": dq.get("constant_columns", [])[:6],
            "mean_abs_skewness": round(meta.mean_abs_skewness, 3),
            "high_corr_pair_count": meta.high_corr_pair_count,
            "top_correlations": dq.get("top_correlations", [])[:5],
        },
        "target_summary": context.get("target_summary"),
        "knn_summary": knn_summary[:3],
    }


def _friendly_groq_error(exc: Exception) -> str:
    if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 429:
        retry_after = exc.response.headers.get("retry-after")
        wait_note = f" (retry in ~{retry_after}s)" if retry_after else " (wait a moment and click Refresh)"
        return f"Groq rate limit reached (429){wait_note}."
    return str(exc)


def _clamp_level(value: Any, default: str = "Medium") -> str:
    s = str(value).strip().capitalize()
    return s if s in _ALLOWED_LEVELS else default


def _build_dynamic_fallback(
    meta: DatasetMetaFeatures,
    context: dict[str, Any],
    reason: str,
) -> tuple[str, list[ModelCandidate]]:
    """Build genuinely dataset-adaptive model candidates from real metadata signals."""
    dq = context.get("data_quality_summary", {})
    n_rows = meta.n_rows
    n_feats = meta.n_features
    n_dupes = int(dq.get("exact_duplicate_rows", 0))
    missing_cols = [m["column"] for m in dq.get("columns_with_missing", [])]
    outlier_cols = [o["column"] for o in dq.get("columns_with_outliers", [])]
    hi_card_cols = [c["column"] for c in dq.get("high_cardinality_columns", [])]
    casing_cols = [c["column"] for c in dq.get("whitespace_or_casing_issues", [])]
    imbalanced = bool(meta.class_imbalance_ratio and meta.class_imbalance_ratio >= 2.0)

    is_regression = meta.task_type == "regression"
    is_small = n_rows < 300
    is_large = n_rows >= 5000

    cv_base = (
        f"Repeated Stratified 5-fold CV (small n={n_rows})"
        if (not is_regression and is_small)
        else (
            "Stratified 5-fold CV (focus on PR-AUC / F1)"
            if (not is_regression and imbalanced)
            else (
                "Stratified 5-fold CV"
                if not is_regression
                else ("Repeated 5-fold CV" if is_small else "5-fold CV")
            )
        )
    )

    prep_bits: list[str] = []
    if n_dupes:
        prep_bits.append(f"drop {n_dupes} duplicate rows")
    if casing_cols:
        prep_bits.append(f"trim/normalize {', '.join(casing_cols[:2])}")
    if missing_cols:
        prep_bits.append(f"impute {', '.join(missing_cols[:3])}")
    if hi_card_cols:
        prep_bits.append(f"drop or frequency-encode {', '.join(hi_card_cols[:2])}")
    if outlier_cols:
        prep_bits.append(f"cap outliers or use RobustScaler on {', '.join(outlier_cols[:2])}")
    prep_line = "; ".join(prep_bits) if prep_bits else "minimal cleaning required"

    candidates: list[ModelCandidate] = []

    if is_regression:
        candidates.append(
            ModelCandidate(
                name="Ridge Regression" if meta.high_corr_pair_count > 0 else "Linear Regression",
                family="Linear baseline",
                complexity="Low",
                interpretability="High",
                validation=cv_base,
                rationale=(
                    f"Fast interpretable baseline for n={n_rows}, {n_feats} features"
                    + (
                        f" with L2 regularization for {meta.high_corr_pair_count} correlated feature pair(s)."
                        if meta.high_corr_pair_count > 0
                        else " to benchmark linear signal."
                    )
                ),
                preprocessing_hint=f"Scale numeric features (StandardScaler/RobustScaler); {prep_line}.",
            )
        )
        candidates.append(
            ModelCandidate(
                name="Random Forest Regressor",
                family="Bagged trees",
                complexity="Medium",
                interpretability="Medium",
                validation=cv_base,
                rationale=(
                    f"Captures non-linear interactions across {meta.numeric_count} numeric and "
                    f"{meta.categorical_count} categorical features"
                    + (
                        f" while resisting outliers in {', '.join(outlier_cols[:2])}."
                        if outlier_cols
                        else "."
                    )
                ),
                preprocessing_hint=f"Encode categoricals (One-Hot/Ordinal); {prep_line}.",
            )
        )
        candidates.append(
            ModelCandidate(
                name="LightGBM / HistGradientBoosting" if is_large else "Gradient Boosting Regressor",
                family="Boosted trees",
                complexity="High" if is_large else "Medium",
                interpretability="Low",
                validation=f"{cv_base} with early stopping",
                rationale=(
                    f"Strong tabular regressor for n={n_rows}"
                    + (
                        f"; handles skewness (mean |skew|={meta.mean_abs_skewness:.2f}) without aggressive transforms."
                        if meta.mean_abs_skewness >= 0.8
                        else " when regularized conservatively to prevent overfitting."
                    )
                ),
                preprocessing_hint=f"Keep train/test split strict before fitting encoders; {prep_line}.",
            )
        )
        if is_small and meta.numeric_ratio >= 0.7:
            candidates.append(
                ModelCandidate(
                    name="Support Vector Regressor (RBF)",
                    family="Kernel margin model",
                    complexity="Medium",
                    interpretability="Low",
                    validation=cv_base,
                    rationale=(
                        f"Effective on compact numeric datasets (n={n_rows}, {meta.numeric_count} numeric cols) "
                        "where smooth non-linear boundaries matter."
                    ),
                    preprocessing_hint="Requires feature scaling (RobustScaler/StandardScaler) inside CV folds.",
                )
            )
    else:
        n_cls = meta.n_classes or 2
        candidates.append(
            ModelCandidate(
                name="Logistic Regression" + (" (multinomial)" if n_cls > 2 else ""),
                family="Linear baseline",
                complexity="Low",
                interpretability="High",
                validation=cv_base,
                rationale=(
                    f"Clear coefficient baseline for {n_cls}-class classification on n={n_rows}, {n_feats} features"
                    + (
                        f" with class_weight='balanced' for {meta.class_imbalance_ratio:.2f}:1 imbalance."
                        if imbalanced and meta.class_imbalance_ratio
                        else "."
                    )
                ),
                preprocessing_hint=(
                    f"{'Use RobustScaler (outliers present)' if outlier_cols else 'Use StandardScaler'} "
                    f"after splitting; {prep_line}."
                ),
            )
        )

        if is_small and meta.numeric_ratio >= 0.8 and meta.categorical_count == 0:
            candidates.append(
                ModelCandidate(
                    name="Support Vector Machine (RBF)",
                    family="Kernel margin model",
                    complexity="Medium",
                    interpretability="Low",
                    validation=cv_base,
                    rationale=(
                        f"High accuracy-to-variance ratio on clean, compact numeric data "
                        f"(n={n_rows}, {meta.numeric_count} numeric cols, {meta.missing_ratio*100:.1f}% missing)."
                    ),
                    preprocessing_hint="Fit StandardScaler strictly inside each CV fold before SVM.",
                )
            )
            candidates.append(
                ModelCandidate(
                    name="K-Nearest Neighbors (KNN)",
                    family="Instance-based",
                    complexity="Low",
                    interpretability="Medium",
                    validation=cv_base,
                    rationale=(
                        f"Natural fit for small numeric geometry (n={n_rows}, {n_feats} features, "
                        f"{n_cls} classes) with low feature dimensionality."
                    ),
                    preprocessing_hint="Scale all numeric features equally; tune k via CV.",
                )
            )

        candidates.append(
            ModelCandidate(
                name="Random Forest Classifier",
                family="Bagged trees",
                complexity="Medium",
                interpretability="Medium",
                validation=cv_base,
                rationale=(
                    f"Resilient ensemble for {meta.numeric_count} numeric + {meta.categorical_count} categorical "
                    f"features (n={n_rows})"
                    + (
                        f"; tolerates outliers in {', '.join(outlier_cols[:2])}."
                        if outlier_cols
                        else " with minimal scaling requirements."
                    )
                ),
                preprocessing_hint=f"Encode categoricals inside pipeline; {prep_line}.",
            )
        )

        if not (is_small and meta.numeric_ratio >= 0.8 and meta.categorical_count == 0):
            candidates.append(
                ModelCandidate(
                    name="LightGBM / HistGradientBoosting" if is_large else "Gradient Boosting Classifier",
                    family="Boosted trees",
                    complexity="High" if is_large else "Medium",
                    interpretability="Low",
                    validation=f"{cv_base} with early stopping",
                    rationale=(
                        f"Strong nonlinear learner for mixed tabular data (n={n_rows}, "
                        f"{meta.missing_ratio*100:.1f}% missing, {meta.outlier_ratio*100:.1f}% outliers)"
                        + (
                            f"; monitor PR-AUC due to {meta.class_imbalance_ratio:.2f}:1 imbalance."
                            if imbalanced and meta.class_imbalance_ratio
                            else "."
                        )
                    ),
                    preprocessing_hint=f"Regularize depth/learning rate; {prep_line}.",
                )
            )

        if meta.has_text_columns:
            candidates.append(
                ModelCandidate(
                    name="TF-IDF + Linear SVM / Logistic",
                    family="Text linear pipeline",
                    complexity="Medium",
                    interpretability="Medium",
                    validation=cv_base,
                    rationale=f"Detected {meta.text_count} free-text column(s); sparse n-grams pair best with linear models.",
                    preprocessing_hint="Fit TfidfVectorizer strictly on training folds.",
                )
            )

    summary = (
        f"Metadata-driven shortlist for {meta.n_rows} rows × {meta.n_features} features "
        f"({meta.task_type}, {meta.missing_ratio * 100:.1f}% missing, {n_dupes} duplicates). "
        f"Fallback active: {reason}"
    )
    return summary, candidates[:5]


def recommend_models_for_dataframe(
    df: pd.DataFrame,
    dataset_info: dict[str, Any] | None = None,
    target_column: str | None = None,
    task_type: TaskType | None = None,
    config_override: dict[str, Any] | None = None,
) -> ModelRecommendationResponse:
    """Return dynamic, dataset-specific model candidates using full metadata + Groq AI."""
    meta = extract_meta_features(df, target_column=target_column, task_type=task_type)
    context = build_rich_dataset_context(df, meta, dataset_info=dataset_info)
    rec = recommend_from_meta_features(meta=meta, k=5, top_n_workflows=3, include_explanations=False, use_llm=False)

    dq = context["data_quality_summary"]
    dataset_summary = {
        "name": (dataset_info or {}).get("name") or (dataset_info or {}).get("dataset_id"),
        "rows": meta.n_rows,
        "columns": meta.n_features,
        "numeric_count": meta.numeric_count,
        "categorical_count": meta.categorical_count,
        "datetime_count": meta.datetime_count,
        "missing_pct": round(meta.missing_ratio * 100.0, 1),
        "duplicate_rows": dq["exact_duplicate_rows"],
        "outlier_cols": len(dq["columns_with_outliers"]),
        "high_cardinality_cols": len(dq["high_cardinality_columns"]),
        "casing_issue_cols": len(dq["whitespace_or_casing_issues"]),
        "class_imbalance_ratio": meta.class_imbalance_ratio,
        "n_classes": meta.n_classes,
        "task_type": meta.task_type,
        "target_column": meta.target_column,
    }

    knn_summary = [
        {
            "name": n.name,
            "similarity": n.similarity,
            "model_family": n.model_family,
            "primary_metric": n.primary_metric,
            "workflow_name": n.workflow_name,
        }
        for n in rec.neighbors[:5]
    ]

    cfg = config_override if config_override is not None else get_groq_runtime_config()
    api_key = cfg.get("api_key")
    base_url = str(cfg.get("base_url") or DEFAULT_GROQ_BASE_URL).rstrip("/")
    model_id = str(cfg.get("model") or DEFAULT_GROQ_MODEL)
    timeout_seconds = float(cfg.get("timeout_seconds", 45.0))

    cache_key = (
        str((dataset_info or {}).get("dataset_id") or (dataset_info or {}).get("name") or ""),
        meta.n_rows,
        meta.n_features,
        meta.target_column or "",
        meta.task_type,
        model_id,
    )
    if config_override is None and api_key:
        cached = _MODEL_REC_CACHE.get(cache_key)
        if cached and (time.monotonic() - cached[0]) < _CACHE_TTL_SECONDS:
            return cached[1]

    if api_key:
        try:
            compact = _compact_model_context(meta, context, knn_summary)
            user_payload = json.dumps(compact, default=str)
            url = f"{base_url}/chat/completions"
            headers = {
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            }
            body = {
                "model": model_id,
                "messages": [
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user", "content": user_payload},
                ],
                "temperature": 0.2,
                "max_tokens": 900,
                "response_format": {"type": "json_object"},
            }
            with httpx.Client(timeout=timeout_seconds) as client:
                resp = client.post(url, json=body, headers=headers)
                resp.raise_for_status()
                raw_text = resp.json()["choices"][0]["message"]["content"]

            parsed = json.loads(raw_text)
            raw_candidates = parsed.get("candidates")
            if isinstance(raw_candidates, list) and len(raw_candidates) > 0:
                candidates: list[ModelCandidate] = []
                for item in raw_candidates[:5]:
                    if not isinstance(item, dict) or not item.get("name"):
                        continue
                    candidates.append(
                        ModelCandidate(
                            name=str(item["name"]).strip(),
                            family=str(item.get("family") or "Tabular model").strip(),
                            complexity=_clamp_level(item.get("complexity"), "Medium"),  # type: ignore[arg-type]
                            interpretability=_clamp_level(item.get("interpretability"), "Medium"),  # type: ignore[arg-type]
                            validation=str(item.get("validation") or "5-fold CV").strip(),
                            rationale=str(item.get("rationale") or "").strip(),
                            preprocessing_hint=str(item.get("preprocessing_hint") or "").strip(),
                        )
                    )
                if candidates:
                    result = ModelRecommendationResponse(
                        summary=str(parsed.get("summary") or "").strip()
                        or f"Dynamic shortlist generated by Groq ({model_id}) for {meta.n_rows} rows × {meta.n_features} features.",
                        candidates=candidates,
                        meta_features=meta,
                        dataset_summary=dataset_summary,
                        provider="groq",
                        model_id=model_id,
                        llm_used=True,
                    )
                    if config_override is None:
                        _MODEL_REC_CACHE[cache_key] = (time.monotonic(), result)
                    return result
            raise ValueError("Groq response contained no valid model candidates.")
        except Exception as exc:
            friendly = _friendly_groq_error(exc)
            logger.warning("Groq model recommendation failed; using metadata-adaptive fallback: %s", friendly)
            summary, fallback_candidates = _build_dynamic_fallback(meta, context, friendly)
            return ModelRecommendationResponse(
                summary=summary,
                candidates=fallback_candidates,
                meta_features=meta,
                dataset_summary=dataset_summary,
                provider="deterministic_fallback",
                model_id=model_id,
                llm_used=False,
                fallback_reason=friendly,
            )

    summary, fallback_candidates = _build_dynamic_fallback(meta, context, "GROQ_API_KEY not configured")
    return ModelRecommendationResponse(
        summary=summary,
        candidates=fallback_candidates,
        meta_features=meta,
        dataset_summary=dataset_summary,
        provider="deterministic_fallback",
        model_id=model_id,
        llm_used=False,
        fallback_reason="GROQ_API_KEY is not configured.",
    )
