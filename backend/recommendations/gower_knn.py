"""Model 1: Weighted KNN Meta-Learning using mixed-type Gower distance."""

from __future__ import annotations

import math
from typing import Any

from .schemas import (
    DatasetMetaFeatures,
    HistoricalDatasetEntry,
    NeighborMatch,
    PipelineStepSpec,
    WorkflowValidationResult,
)

NUMERIC_FEATURES: tuple[str, ...] = (
    "n_rows_log",
    "n_features_log",
    "numeric_ratio",
    "categorical_ratio",
    "missing_ratio",
    "max_missing_col_ratio",
    "duplicate_ratio",
    "constant_col_count",
    "high_cardinality_count",
    "mean_abs_skewness",
    "skewed_ratio",
    "outlier_ratio",
    "mean_abs_correlation",
    "high_corr_pair_count",
    "class_imbalance_ratio",
)

BOOLEAN_FEATURES: tuple[str, ...] = (
    "has_missing",
    "has_outliers",
    "has_high_cardinality",
    "has_text_columns",
    "has_datetime_columns",
)

CATEGORICAL_FEATURES: tuple[str, ...] = ("task_type",)

DEFAULT_FEATURE_WEIGHTS: dict[str, float] = {
    "task_type": 3.0,
    "missing_ratio": 2.4,
    "has_missing": 2.0,
    "max_missing_col_ratio": 1.4,
    "has_text_columns": 2.6,
    "has_datetime_columns": 2.0,
    "has_high_cardinality": 1.8,
    "high_cardinality_count": 1.6,
    "class_imbalance_ratio": 2.2,
    "skewed_ratio": 1.5,
    "mean_abs_skewness": 1.4,
    "outlier_ratio": 1.6,
    "has_outliers": 1.3,
    "numeric_ratio": 1.8,
    "categorical_ratio": 1.8,
    "duplicate_ratio": 1.0,
    "constant_col_count": 1.0,
    "mean_abs_correlation": 1.2,
    "high_corr_pair_count": 1.2,
    "n_rows_log": 1.0,
    "n_features_log": 1.0,
}

_EPS = 1e-4


def _is_missing(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, float) and math.isnan(value):
        return True
    return False


def compute_numeric_ranges(
    vectors: list[dict[str, Any]],
    numeric_features: tuple[str, ...] = NUMERIC_FEATURES,
) -> dict[str, float]:
    """Compute per-feature numeric ranges ``max - min`` across a set of metadata dicts."""
    ranges: dict[str, float] = {}
    for feat in numeric_features:
        vals: list[float] = []
        for vec in vectors:
            v = vec.get(feat)
            if not _is_missing(v):
                fv = float(v)
                if math.isfinite(fv):
                    vals.append(fv)
        if len(vals) >= 2:
            ranges[feat] = max(vals) - min(vals)
        else:
            ranges[feat] = 0.0
    return ranges


def gower_distance(
    a: dict[str, Any],
    b: dict[str, Any],
    numeric_ranges: dict[str, float],
    weights: dict[str, float] | None = None,
) -> tuple[float, dict[str, float]]:
    """Compute weighted mixed-type Gower distance in ``[0, 1]`` plus per-feature distances.

    Handles numeric, boolean, and categorical attributes and safely excludes features
    where either side is missing (``None`` or ``NaN``).
    """
    w_map = DEFAULT_FEATURE_WEIGHTS if weights is None else {**DEFAULT_FEATURE_WEIGHTS, **weights}
    num = 0.0
    den = 0.0
    per_feature: dict[str, float] = {}

    for feat in NUMERIC_FEATURES:
        w = float(w_map.get(feat, 1.0))
        if w <= 0.0:
            continue
        va, vb = a.get(feat), b.get(feat)
        if _is_missing(va) or _is_missing(vb):
            continue
        fa, fb = float(va), float(vb)
        if not (math.isfinite(fa) and math.isfinite(fb)):
            continue
        rng = float(numeric_ranges.get(feat, 0.0))
        d = 0.0 if rng <= 0.0 else min(1.0, abs(fa - fb) / rng)
        per_feature[feat] = d
        num += w * d
        den += w

    for feat in BOOLEAN_FEATURES + CATEGORICAL_FEATURES:
        w = float(w_map.get(feat, 1.0))
        if w <= 0.0:
            continue
        va, vb = a.get(feat), b.get(feat)
        if _is_missing(va) or _is_missing(vb):
            continue
        # Treat "unknown" task type as missing so it does not penalize valid matches
        if feat == "task_type" and ("unknown" in (va, vb)):
            continue
        d = 0.0 if va == vb else 1.0
        per_feature[feat] = d
        num += w * d
        den += w

    if den == 0.0:
        return 1.0, per_feature
    return round(min(max(num / den, 0.0), 1.0), 6), per_feature


def retrieve_top_k_neighbors(
    query: DatasetMetaFeatures,
    knowledge_base: list[HistoricalDatasetEntry],
    k: int = 5,
    feature_weights: dict[str, float] | None = None,
) -> list[NeighborMatch]:
    """Retrieve the ``k`` closest historical datasets using weighted Gower distance."""
    if not knowledge_base or k <= 0:
        return []

    query_dict = query.model_dump()
    all_vectors = [query_dict, *[entry.meta_features for entry in knowledge_base]]
    ranges = compute_numeric_ranges(all_vectors)

    scored: list[NeighborMatch] = []
    for entry in knowledge_base:
        dist, per_feat = gower_distance(query_dict, entry.meta_features, ranges, feature_weights)
        similarity = round(max(0.0, min(1.0, 1.0 - dist)), 6)
        weight = round(1.0 / (dist + _EPS), 4)

        sorted_feats = sorted(per_feat.items(), key=lambda kv: kv[1])
        matching = [name for name, val in sorted_feats[:4] if val <= 0.15]
        differing = [name for name, val in reversed(sorted_feats) if val >= 0.4][:3]

        scored.append(
            NeighborMatch(
                dataset_id=entry.id,
                name=entry.name,
                domain=entry.domain,
                workflow_id=entry.workflow_id,
                workflow_name=entry.workflow_name,
                distance=dist,
                similarity=similarity,
                weight=weight,
                cv_score=entry.cv_score,
                primary_metric=entry.primary_metric,
                model_family=entry.model_family,
                top_matching_features=matching,
                top_differing_features=differing,
            )
        )

    scored.sort(key=lambda n: (n.distance, -n.cv_score, n.dataset_id))
    return scored[: min(k, len(scored))]


def rank_workflow_candidates(
    neighbors: list[NeighborMatch],
    knowledge_base: list[HistoricalDatasetEntry],
    top_n: int = 5,
) -> list[dict[str, Any]]:
    """Aggregate similarity-weighted historical workflows into ranked candidates."""
    kb_by_workflow: dict[str, HistoricalDatasetEntry] = {}
    for entry in knowledge_base:
        kb_by_workflow.setdefault(entry.workflow_id, entry)

    buckets: dict[str, dict[str, Any]] = {}
    for n in neighbors:
        entry = kb_by_workflow.get(n.workflow_id)
        if not entry:
            continue
        bucket = buckets.setdefault(
            n.workflow_id,
            {
                "workflow_id": n.workflow_id,
                "workflow_name": n.workflow_name,
                "steps": entry.steps,
                "primary_metric": n.primary_metric,
                "model_family": n.model_family,
                "supporting_neighbors": [],
                "weighted_cv_sum": 0.0,
                "similarity_sum": 0.0,
                "weight_sum": 0.0,
                "cv_scores": [],
            },
        )
        bucket["supporting_neighbors"].append(n.dataset_id)
        bucket["weighted_cv_sum"] += n.weight * n.cv_score
        bucket["similarity_sum"] += n.similarity
        bucket["weight_sum"] += n.weight
        bucket["cv_scores"].append(n.cv_score)

    max_weight = max((b["weight_sum"] for b in buckets.values()), default=1.0) or 1.0

    ranked: list[dict[str, Any]] = []
    for b in buckets.values():
        avg_cv = sum(b["cv_scores"]) / len(b["cv_scores"])
        weighted_cv = b["weighted_cv_sum"] / max(b["weight_sum"], _EPS)
        support_norm = b["weight_sum"] / max_weight
        # Combine historical weighted CV performance (65%) with neighbor similarity support (35%)
        combined = round(min(1.0, max(0.0, 0.65 * weighted_cv + 0.35 * support_norm)), 4)
        ranked.append(
            {
                "workflow_id": b["workflow_id"],
                "workflow_name": b["workflow_name"],
                "steps": b["steps"],
                "weighted_score": combined,
                "avg_cv_score": round(avg_cv, 4),
                "total_neighbor_weight": round(b["weight_sum"], 4),
                "primary_metric": b["primary_metric"],
                "model_family": b["model_family"],
                "supporting_neighbors": b["supporting_neighbors"],
            }
        )

    ranked.sort(key=lambda r: (-r["weighted_score"], -r["avg_cv_score"], r["workflow_id"]))
    return ranked[: min(top_n, len(ranked))]


def apply_validation_penalty(
    candidates: list[dict[str, Any]],
    validations: list[WorkflowValidationResult],
) -> list[dict[str, Any]]:
    """Demote invalid, leakage-unsafe, or high-warning workflows while preserving deterministic order."""
    paired = list(zip(candidates, validations, strict=True))
    paired.sort(
        key=lambda item: (
            not item[1].is_valid,
            not item[1].leakage_safe,
            item[1].warnings_count,
            -item[0]["weighted_score"],
            item[0]["workflow_id"],
        )
    )
    return [c for c, _ in paired]


def allowed_step_ids(steps: list[PipelineStepSpec]) -> set[str]:
    """Return the exact set of step IDs authorized by Model 1 for reasoning grounding."""
    return {s.step_id for s in steps}
