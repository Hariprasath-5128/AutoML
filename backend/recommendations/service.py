"""End-to-end orchestrator for the two-model AutoML preprocessing recommender."""

from __future__ import annotations

import pandas as pd

from .gower_knn import (
    apply_validation_penalty,
    rank_workflow_candidates,
    retrieve_top_k_neighbors,
)
from .knowledge_base import get_historical_knowledge_base
from .metadata_extractor import extract_meta_features, meta_features_from_dict
from .qwen_reasoner import explain_workflow
from .rule_validator import validate_workflow
from .schemas import (
    DatasetMetaFeatures,
    HistoricalDatasetEntry,
    RecommendationResponse,
    TaskType,
    WorkflowCandidate,
)


def recommend_from_dataframe(
    df: pd.DataFrame,
    target_column: str | None = None,
    task_type: TaskType | None = None,
    k: int = 5,
    top_n_workflows: int = 5,
    include_explanations: bool = True,
    use_llm: bool = True,
    feature_weights: dict[str, float] | None = None,
    knowledge_base: list[HistoricalDatasetEntry] | None = None,
    qwen_config_override: dict | None = None,
    rich_context: dict | None = None,
) -> RecommendationResponse:
    """Run the full flow: Extract -> Gower Weighted KNN -> Rank -> Validate -> Explain."""
    meta = extract_meta_features(df, target_column=target_column, task_type=task_type)
    return recommend_from_meta_features(
        meta=meta,
        k=k,
        top_n_workflows=top_n_workflows,
        include_explanations=include_explanations,
        use_llm=use_llm,
        feature_weights=feature_weights,
        knowledge_base=knowledge_base,
        qwen_config_override=qwen_config_override,
        rich_context=rich_context,
    )


def recommend_from_meta_dict(
    raw_meta: dict,
    k: int = 5,
    top_n_workflows: int = 5,
    include_explanations: bool = True,
    use_llm: bool = True,
    feature_weights: dict[str, float] | None = None,
    knowledge_base: list[HistoricalDatasetEntry] | None = None,
    qwen_config_override: dict | None = None,
) -> RecommendationResponse:
    """Run recommendations directly from a pre-extracted metadata dictionary."""
    meta = meta_features_from_dict(raw_meta)
    return recommend_from_meta_features(
        meta=meta,
        k=k,
        top_n_workflows=top_n_workflows,
        include_explanations=include_explanations,
        use_llm=use_llm,
        feature_weights=feature_weights,
        knowledge_base=knowledge_base,
        qwen_config_override=qwen_config_override,
    )


def recommend_from_meta_features(
    meta: DatasetMetaFeatures,
    k: int = 5,
    top_n_workflows: int = 5,
    include_explanations: bool = True,
    use_llm: bool = True,
    feature_weights: dict[str, float] | None = None,
    knowledge_base: list[HistoricalDatasetEntry] | None = None,
    qwen_config_override: dict | None = None,
    rich_context: dict | None = None,
) -> RecommendationResponse:
    """Core orchestrator over normalized ``DatasetMetaFeatures``."""
    kb = knowledge_base if knowledge_base is not None else get_historical_knowledge_base()
    neighbors = retrieve_top_k_neighbors(meta, kb, k=k, feature_weights=feature_weights)
    ranked_raw = rank_workflow_candidates(neighbors, kb, top_n=top_n_workflows)

    validations = [validate_workflow(c["steps"], meta) for c in ranked_raw]
    val_by_id = {c["workflow_id"]: v for c, v in zip(ranked_raw, validations, strict=True)}
    ordered_raw = apply_validation_penalty(ranked_raw, validations)

    workflows: list[WorkflowCandidate] = []
    any_llm_used = False
    explanation_source = "skipped"
    reasoning_engine = "qwen/qwen3.8-27b"

    for rank_idx, cand in enumerate(ordered_raw, start=1):
        val = val_by_id[cand["workflow_id"]]
        supporting = [n for n in neighbors if n.dataset_id in cand["supporting_neighbors"]]
        explanation = None
        if include_explanations:
            explanation = explain_workflow(
                meta=meta,
                workflow_name=cand["workflow_name"],
                steps=cand["steps"],
                neighbors=supporting or neighbors,
                validation=val,
                use_llm=use_llm,
                config_override=qwen_config_override,
                rich_context=rich_context,
            )
            reasoning_engine = explanation.model_id
            if explanation.llm_used:
                any_llm_used = True
                explanation_source = explanation.explanation_source
            elif not any_llm_used:
                explanation_source = "deterministic_fallback"

        workflows.append(
            WorkflowCandidate(
                rank=rank_idx,
                workflow_id=cand["workflow_id"],
                workflow_name=cand["workflow_name"],
                steps=cand["steps"],
                weighted_score=cand["weighted_score"],
                avg_cv_score=cand["avg_cv_score"],
                total_neighbor_weight=cand["total_neighbor_weight"],
                primary_metric=cand["primary_metric"],
                model_family=cand["model_family"],
                supporting_neighbors=cand["supporting_neighbors"],
                validation=val,
                explanation=explanation,
            )
        )

    return RecommendationResponse(
        meta_features=meta,
        neighbors=neighbors,
        workflows=workflows,
        reasoning_engine=reasoning_engine,
        llm_used=any_llm_used,
        explanation_source=explanation_source,  # type: ignore[arg-type]
    )
