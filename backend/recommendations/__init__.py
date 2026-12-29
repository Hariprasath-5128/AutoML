"""Two-model AutoML preprocessing recommendation system.

Model 1: Weighted KNN Meta-Learning with Gower distance.
Validator: Deterministic rule-based compatibility, ordering & leakage checks.
Model 2: Qwen3.5-4B (Qwen/Qwen3.5-4B) grounded reasoning & explanation engine.
"""

from .gower_knn import (
    compute_numeric_ranges,
    gower_distance,
    rank_workflow_candidates,
    retrieve_top_k_neighbors,
)
from .knowledge_base import get_historical_knowledge_base
from .metadata_extractor import extract_meta_features, is_pymfe_available
from .qwen_reasoner import explain_workflow, sanitize_qwen_output
from .router import router
from .rule_validator import validate_workflow
from .service import recommend_from_dataframe, recommend_from_meta_dict

__all__ = [
    "compute_numeric_ranges",
    "explain_workflow",
    "extract_meta_features",
    "get_historical_knowledge_base",
    "gower_distance",
    "is_pymfe_available",
    "rank_workflow_candidates",
    "recommend_from_dataframe",
    "recommend_from_meta_dict",
    "retrieve_top_k_neighbors",
    "router",
    "sanitize_qwen_output",
    "validate_workflow",
]
