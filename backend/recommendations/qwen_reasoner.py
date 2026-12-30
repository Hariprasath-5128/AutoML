"""Model 2: Qwen3.5-4B reasoning engine with strict grounding guardrails.

Important invariant:
    Qwen3.5-4B explains and contextualizes recommendations produced by Model 1
    (Weighted KNN with Gower distance) and checked by the deterministic rule
    validator. It must NOT invent new preprocessing operations or override
    validator safety verdicts.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any

import httpx

from .schemas import (
    DatasetMetaFeatures,
    NeighborMatch,
    PipelineStepSpec,
    StepExplanation,
    WorkflowExplanation,
    WorkflowValidationResult,
)

logger = logging.getLogger(__name__)

DEFAULT_QWEN_MODEL_ID = "qwen/qwen3.8-27b"
DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1"

_SYSTEM_PROMPT = (
    "You are the reasoning assistant for AutoML. Your ONLY job is to explain and "
    "contextualize a preprocessing workflow that was ALREADY selected by a Weighted KNN "
    "(Gower distance) engine and ALREADY checked by a deterministic validator.\n"
    "STRICT RULES:\n"
    "1. Do NOT invent, add, or recommend step_ids outside the provided `allowed_step_ids`.\n"
    "2. Do NOT contradict or override `validation.status`, `validation.is_valid`, or `validation.leakage_safe`.\n"
    "3. Ground every explanation in the provided `meta_features`, `neighbors`, and `validation.checks`.\n"
    "4. Respond with valid JSON matching keys: summary (str), step_explanations "
    "(list of {step_id, why_recommended, benefits, alternatives, risks}), "
    "alternatives_summary (list[str]), risks_summary (list[str])."
)

_STEP_KNOWLEDGE: dict[str, dict[str, Any]] = {
    "split": {
        "benefits": ["Prevents train-test data leakage by isolating held-out evaluation rows."],
        "alternatives": ["StratifiedKFold cross-validation", "TimeSeriesSplit for temporal data"],
        "risks": ["Random splitting leaks future values if rows are time-ordered."],
    },
    "cleaning": {
        "benefits": ["Removes redundant or uninformative rows/columns before fitting models."],
        "alternatives": ["Manual column curation", "Domain-specific validation rules"],
        "risks": ["Over-aggressive column dropping can discard sparse but predictive signals."],
    },
    "imputation": {
        "benefits": ["Preserves sample size so estimators do not fail on missing values."],
        "alternatives": ["KNNImputer / IterativeImputer", "Native NaN handling in boosted trees"],
        "risks": ["Imputing before splitting leaks distribution statistics into test data."],
    },
    "encoding": {
        "benefits": ["Converts categorical attributes into numeric inputs compatible with ML models."],
        "alternatives": ["One-Hot Encoding", "Ordinal Encoding", "Frequency Encoding", "Target Encoding (train-only)"],
        "risks": ["One-hot encoding high-cardinality columns can cause dimensionality explosion."],
    },
    "scaling": {
        "benefits": ["Places numeric features on comparable scales for linear, SVM, and distance models."],
        "alternatives": ["StandardScaler", "MinMaxScaler", "RobustScaler"],
        "risks": ["StandardScaler is sensitive to extreme outliers; prefer RobustScaler when outliers dominate."],
    },
    "outliers": {
        "benefits": ["Reduces distortion caused by extreme numeric spikes."],
        "alternatives": ["IQR clipping", "Z-score filtering", "RobustScaler without hard removal"],
        "risks": ["Removing outliers blindly may discard rare valid events (e.g. fraud or faults)."],
    },
    "transformation": {
        "benefits": ["Reduces skewness and stabilizes variance for linear and neural models."],
        "alternatives": ["Log1p transform", "Yeo-Johnson PowerTransformer", "QuantileTransformer"],
        "risks": ["Log transform requires non-negative values; Yeo-Johnson handles negatives safely."],
    },
    "resampling": {
        "benefits": ["Improves minority-class recall on severely imbalanced classification datasets."],
        "alternatives": ["Class weights (class_weight='balanced')", "Threshold tuning on PR curve"],
        "risks": ["Never apply resampling before splitting — it leaks synthetic neighbors into validation."],
    },
    "feature_selection": {
        "benefits": ["Removes redundant collinear features to reduce overfitting and training cost."],
        "alternatives": ["Mutual information", "L1/Lasso selection", "Tree permutation importance"],
        "risks": ["Supervised selection outside CV folds causes optimistic evaluation bias."],
    },
    "vectorization": {
        "benefits": ["Converts unstructured text into sparse numeric token features."],
        "alternatives": ["CountVectorizer", "Dense sentence embeddings"],
        "risks": ["High `max_features` increases memory usage; fit vocabulary strictly on train folds."],
    },
    "feature_engineering": {
        "benefits": ["Extracts structured calendar or domain signals not visible in raw values."],
        "alternatives": ["Cyclical sin/cos encoding", "Lag/rolling window features"],
        "risks": ["Date differences against future timestamps introduce temporal leakage."],
    },
}


def build_reasoning_prompt(
    meta: DatasetMetaFeatures,
    workflow_name: str,
    steps: list[PipelineStepSpec],
    neighbors: list[NeighborMatch],
    validation: WorkflowValidationResult,
    rich_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build the strictly grounded JSON context payload supplied to the reasoning LLM."""
    payload: dict[str, Any] = {
        "workflow_name": workflow_name,
        "allowed_step_ids": [s.step_id for s in steps],
        "steps": [s.model_dump() for s in steps],
        "meta_features": meta.model_dump(),
        "neighbors": [
            {
                "name": n.name,
                "similarity": n.similarity,
                "cv_score": n.cv_score,
                "primary_metric": n.primary_metric,
                "matching_features": n.top_matching_features,
            }
            for n in neighbors[:5]
        ],
        "validation": validation.model_dump(),
    }
    if rich_context:
        payload["dataset_info"] = rich_context.get("dataset_info")
        payload["data_quality_summary"] = rich_context.get("data_quality_summary")
        payload["target_summary"] = rich_context.get("target_summary")
        payload["column_profiles"] = rich_context.get("column_profiles")
        payload["sample_rows"] = rich_context.get("sample_rows")
    return payload


def sanitize_qwen_output(
    raw: dict[str, Any],
    steps: list[PipelineStepSpec],
    validation: WorkflowValidationResult,
    model_id: str,
    explanation_source: str = "qwen3.5-4b",
) -> WorkflowExplanation:
    """Enforce grounding guardrails: strip unauthorized step IDs and preserve validator status."""
    allowed = {s.step_id for s in steps}
    guardrail_notes: list[str] = []

    raw_steps = raw.get("step_explanations")
    sanitized_steps: list[StepExplanation] = []
    if isinstance(raw_steps, list):
        for item in raw_steps:
            if not isinstance(item, dict):
                continue
            sid = str(item.get("step_id", "")).strip()
            if sid not in allowed:
                guardrail_notes.append(
                    f"Blocked unauthorized step_id '{sid}' generated by LLM (not in Model 1 workflow)."
                )
                continue
            sanitized_steps.append(
                StepExplanation(
                    step_id=sid,
                    why_recommended=str(item.get("why_recommended", "")),
                    benefits=[str(x) for x in (item.get("benefits") or [])],
                    alternatives=[str(x) for x in (item.get("alternatives") or [])],
                    risks=[str(x) for x in (item.get("risks") or [])],
                )
            )

    summary = str(raw.get("summary", "")).strip()
    if not summary:
        summary = f"Grounded explanation for validated workflow (status: {validation.status})."

    # Append explicit validator anchor so LLM prose can never obscure a failed/unsafe verdict
    if not validation.is_valid or not validation.leakage_safe:
        guardrail_notes.append(
            f"Deterministic validator status enforced: {validation.status} "
            f"(is_valid={validation.is_valid}, leakage_safe={validation.leakage_safe})."
        )

    return WorkflowExplanation(
        summary=summary,
        step_explanations=sanitized_steps,
        alternatives_summary=[str(x) for x in (raw.get("alternatives_summary") or [])],
        risks_summary=[str(x) for x in (raw.get("risks_summary") or [])],
        explanation_source=explanation_source,  # type: ignore[arg-type]
        model_id=model_id,
        llm_used=True,
        guardrail_notes=guardrail_notes,
    )


def build_deterministic_explanation(
    meta: DatasetMetaFeatures,
    workflow_name: str,
    steps: list[PipelineStepSpec],
    neighbors: list[NeighborMatch],
    validation: WorkflowValidationResult,
    model_id: str = DEFAULT_QWEN_MODEL_ID,
    fallback_reason: str = "Qwen3.5-4B endpoint not configured.",
) -> WorkflowExplanation:
    """Create a grounded explanation strictly from metadata, neighbors, and validator checks."""
    top_sim = neighbors[0].similarity if neighbors else 0.0
    top_name = neighbors[0].name if neighbors else "historical baseline"
    summary = (
        f"'{workflow_name}' was retrieved via Weighted KNN (Gower distance) from {len(neighbors)} "
        f"similar historical dataset(s) — closest match '{top_name}' (similarity {top_sim:.2f}). "
        f"Deterministic validation status: {validation.status.upper()} "
        f"({validation.errors_count} error(s), {validation.warnings_count} warning(s))."
    )

    step_explanations: list[StepExplanation] = []
    risks_summary: list[str] = []
    alternatives_summary: list[str] = []

    for step in steps:
        kb = _STEP_KNOWLEDGE.get(step.category, {})
        why = step.description or f"Included from top-ranked historical workflow for {step.category}."
        if step.category == "imputation" and meta.has_missing:
            why = (
                f"Detected {meta.missing_ratio * 100:.1f}% average missingness "
                f"(max column {meta.max_missing_col_ratio * 100:.1f}%); {why}"
            )
        elif step.category == "outliers" and meta.has_outliers:
            why = f"Detected {meta.outlier_ratio * 100:.1f}% IQR outliers in numeric features; {why}"
        elif step.category == "transformation" and meta.mean_abs_skewness >= 1.0:
            why = f"Mean |skewness| is {meta.mean_abs_skewness:.2f}; {why}"
        elif step.category == "resampling" and meta.class_imbalance_ratio is not None:
            why = f"Class imbalance ratio is {meta.class_imbalance_ratio:.2f}:1; {why}"
        elif step.category == "encoding" and meta.has_high_cardinality:
            why = f"Found {meta.high_cardinality_count} high-cardinality categorical column(s); {why}"

        step_risks = list(kb.get("risks", []))
        step_alts = list(kb.get("alternatives", []))
        # Attach any validator findings specific to this step
        for chk in validation.checks:
            if chk.step_id == step.step_id and not chk.passed:
                step_risks.append(f"[{chk.severity.upper()}] {chk.message}")

        step_explanations.append(
            StepExplanation(
                step_id=step.step_id,
                why_recommended=why,
                benefits=list(kb.get("benefits", [])),
                alternatives=step_alts,
                risks=step_risks,
            )
        )
        if step_risks:
            risks_summary.append(f"{step.label}: {step_risks[0]}")
        if step_alts:
            alternatives_summary.append(f"{step.label}: consider {', '.join(step_alts[:2])}")

    # Include workflow-level validator warnings/errors
    for chk in validation.checks:
        if chk.step_id is None and not chk.passed:
            risks_summary.append(f"[{chk.severity.upper()}] {chk.message}")

    return WorkflowExplanation(
        summary=summary,
        step_explanations=step_explanations,
        alternatives_summary=alternatives_summary[:4],
        risks_summary=risks_summary[:5],
        explanation_source="deterministic_fallback",
        model_id=model_id,
        llm_used=False,
        fallback_reason=fallback_reason,
        guardrail_notes=["Explanations strictly derived from extracted metadata, KNN neighbors, and rule validator."],
    )


def get_qwen_runtime_config() -> dict[str, Any]:
    """Read Groq AI API settings (preferred) or legacy Qwen endpoint settings."""
    try:
        from backend.config import get_settings

        s = get_settings()
        groq_api_key = getattr(s, "GROQ_API_KEY", None) or os.getenv("GROQ_API_KEY")
        groq_base_url = getattr(s, "GROQ_BASE_URL", None) or os.getenv("GROQ_BASE_URL") or DEFAULT_GROQ_BASE_URL
        groq_model = getattr(s, "GROQ_MODEL", None) or os.getenv("GROQ_MODEL") or DEFAULT_QWEN_MODEL_ID
        groq_timeout = float(getattr(s, "GROQ_TIMEOUT_SECONDS", 45.0))

        qwen_endpoint = getattr(s, "QWEN_ENDPOINT_URL", None) or os.getenv("QWEN_ENDPOINT_URL")
        qwen_model = getattr(s, "QWEN_MODEL_ID", None) or os.getenv("QWEN_MODEL_ID", DEFAULT_QWEN_MODEL_ID)
        qwen_api_key = getattr(s, "QWEN_API_KEY", None) or os.getenv("QWEN_API_KEY")
        use_transformers = bool(
            getattr(s, "QWEN_USE_TRANSFORMERS", False)
            or os.getenv("QWEN_USE_TRANSFORMERS", "").lower() in ("1", "true", "yes")
        )
        timeout_seconds = float(getattr(s, "QWEN_TIMEOUT_SECONDS", 45.0))
    except Exception:
        groq_api_key = os.getenv("GROQ_API_KEY")
        groq_base_url = os.getenv("GROQ_BASE_URL") or DEFAULT_GROQ_BASE_URL
        groq_model = os.getenv("GROQ_MODEL") or DEFAULT_QWEN_MODEL_ID
        groq_timeout = float(os.getenv("GROQ_TIMEOUT_SECONDS", "45"))
        qwen_endpoint = os.getenv("QWEN_ENDPOINT_URL")
        qwen_model = os.getenv("QWEN_MODEL_ID", DEFAULT_QWEN_MODEL_ID)
        qwen_api_key = os.getenv("QWEN_API_KEY")
        use_transformers = os.getenv("QWEN_USE_TRANSFORMERS", "").lower() in ("1", "true", "yes")
        timeout_seconds = float(os.getenv("QWEN_TIMEOUT_SECONDS", "45"))

    if groq_api_key:
        return {
            "provider": "groq",
            "model_id": str(groq_model),
            "endpoint_url": str(groq_base_url).rstrip("/"),
            "api_key": str(groq_api_key),
            "use_transformers": False,
            "timeout_seconds": groq_timeout,
            "groq_configured": True,
        }

    return {
        "provider": "qwen3.5-4b",
        "model_id": str(qwen_model),
        "endpoint_url": qwen_endpoint,
        "api_key": qwen_api_key,
        "use_transformers": use_transformers,
        "timeout_seconds": timeout_seconds,
        "groq_configured": False,
    }


def _call_openai_compatible_qwen(
    payload: dict[str, Any],
    endpoint_url: str,
    model_id: str,
    api_key: str | None,
    timeout_seconds: float,
) -> dict[str, Any]:
    """Call a Qwen3.5-4B OpenAI-compatible ``/v1/chat/completions`` endpoint."""
    url = endpoint_url.rstrip("/")
    if not url.endswith("/chat/completions"):
        url = f"{url}/v1/chat/completions"

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    body = {
        "model": model_id,
        "messages": [
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": json.dumps(payload)},
        ],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    }

    with httpx.Client(timeout=timeout_seconds) as client:
        resp = client.post(url, json=body, headers=headers)
        resp.raise_for_status()
        data = resp.json()

    content = data["choices"][0]["message"]["content"]
    return json.loads(content)


def explain_workflow(
    meta: DatasetMetaFeatures,
    workflow_name: str,
    steps: list[PipelineStepSpec],
    neighbors: list[NeighborMatch],
    validation: WorkflowValidationResult,
    use_llm: bool = True,
    config_override: dict[str, Any] | None = None,
    rich_context: dict[str, Any] | None = None,
) -> WorkflowExplanation:
    """Explain a validated workflow using Groq (preferred) or legacy Qwen, else deterministic fallback."""
    cfg = config_override if config_override is not None else get_qwen_runtime_config()
    model_id = str(cfg.get("model_id") or DEFAULT_QWEN_MODEL_ID)
    provider = str(cfg.get("provider") or ("groq" if "groq.com" in str(cfg.get("endpoint_url") or "") else "qwen3.5-4b"))

    if not use_llm:
        return build_deterministic_explanation(
            meta, workflow_name, steps, neighbors, validation, model_id=model_id,
            fallback_reason="LLM reasoning disabled for this request.",
        )

    endpoint_url = cfg.get("endpoint_url")
    if endpoint_url:
        prompt_payload = build_reasoning_prompt(
            meta, workflow_name, steps, neighbors, validation, rich_context=rich_context,
        )
        try:
            raw = _call_openai_compatible_qwen(
                prompt_payload,
                endpoint_url=str(endpoint_url),
                model_id=model_id,
                api_key=cfg.get("api_key"),
                timeout_seconds=float(cfg.get("timeout_seconds", 45.0)),
            )
            return sanitize_qwen_output(
                raw, steps, validation, model_id=model_id, explanation_source=provider,
            )
        except Exception as exc:
            logger.warning("%s endpoint failed; using deterministic fallback: %s", provider, exc)
            return build_deterministic_explanation(
                meta, workflow_name, steps, neighbors, validation, model_id=model_id,
                fallback_reason=f"{provider} endpoint error: {exc}",
            )

    return build_deterministic_explanation(
        meta, workflow_name, steps, neighbors, validation, model_id=model_id,
        fallback_reason="GROQ_API_KEY is not configured; using grounded deterministic explanation.",
    )
