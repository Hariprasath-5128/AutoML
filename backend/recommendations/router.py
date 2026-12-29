"""FastAPI router for the two-model AutoML preprocessing recommendation system.

Mounted at ``/api/recommendations``.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.models import DataSource
from backend.dependencies import get_db
from backend.utils.file_utils import extract_file_path_from_source

from .knowledge_base import get_historical_knowledge_base
from .metadata_extractor import extract_meta_features, is_pymfe_available
from .qwen_reasoner import get_qwen_runtime_config
from .schemas import (
    DatasetMetaFeatures,
    HistoricalDatasetEntry,
    RecommendationRequest,
    RecommendationResponse,
)
from .service import recommend_from_dataframe, recommend_from_meta_dict

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/recommendations", tags=["Recommendations"])


def _load_dataframe_from_path(file_path: str, max_rows: int = 10000) -> pd.DataFrame:
    path = Path(file_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Dataset file not found on disk.")
    suffix = path.suffix.lower()
    if suffix == ".csv":
        return pd.read_csv(path, nrows=max_rows)
    if suffix in (".parquet", ".pq"):
        return pd.read_parquet(path).head(max_rows)
    if suffix == ".json":
        return pd.read_json(path).head(max_rows)
    if suffix in (".xlsx", ".xls"):
        return pd.read_excel(path, nrows=max_rows)
    raise HTTPException(status_code=400, detail=f"Unsupported dataset format: {suffix}")


async def _load_source_dataframe(dataset_id: str, db: AsyncSession) -> pd.DataFrame:
    stmt = select(DataSource).where(
        (DataSource.source_id == dataset_id) | (DataSource.id == dataset_id)
    )
    res = await db.execute(stmt)
    source = res.scalar_one_or_none()
    if source is None:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_id}' not found.")
    file_path = extract_file_path_from_source(source)
    if not file_path:
        raise HTTPException(status_code=400, detail="Dataset has no readable local file path.")
    return _load_dataframe_from_path(file_path)


@router.get("/status")
async def recommendation_status() -> dict[str, Any]:
    """Report availability of PyMFE metadata extraction, KB size, and Qwen3.5-4B configuration."""
    qwen_cfg = get_qwen_runtime_config()
    kb = get_historical_knowledge_base()
    return {
        "recommendation_engine": "Weighted KNN (Gower distance)",
        "reasoning_engine": qwen_cfg["model_id"],
        "qwen_endpoint_configured": bool(qwen_cfg.get("endpoint_url")),
        "qwen_use_transformers": bool(qwen_cfg.get("use_transformers")),
        "pymfe_available": is_pymfe_available(),
        "knowledge_base_size": len(kb),
        "validator_engine": "Deterministic rule-based validator",
        "future_upgrade": "MetaML-style multi-label learning",
    }


@router.get("/knowledge-base", response_model=list[HistoricalDatasetEntry])
async def list_knowledge_base() -> list[HistoricalDatasetEntry]:
    """List curated historical datasets and preprocessing workflows used by Gower KNN."""
    return get_historical_knowledge_base()


@router.post("/extract", response_model=DatasetMetaFeatures)
async def extract_dataset_metadata(
    payload: RecommendationRequest,
    db: AsyncSession = Depends(get_db),
) -> DatasetMetaFeatures:
    """Extract normalized meta-features using PyMFE (if installed) + custom extractor."""
    if payload.records is not None:
        df = pd.DataFrame(payload.records)
        return extract_meta_features(df, target_column=payload.target_column, task_type=payload.task_type)
    if payload.dataset_id:
        df = await _load_source_dataframe(payload.dataset_id, db)
        return extract_meta_features(df, target_column=payload.target_column, task_type=payload.task_type)
    raise HTTPException(status_code=400, detail="Provide either 'dataset_id' or 'records'.")


@router.post("/recommend", response_model=RecommendationResponse)
async def recommend_preprocessing_workflows(
    payload: RecommendationRequest,
    db: AsyncSession = Depends(get_db),
) -> RecommendationResponse:
    """Execute the full two-model recommendation flow and return ranked, validated workflows."""
    if payload.records is not None:
        df = pd.DataFrame(payload.records)
        return recommend_from_dataframe(
            df=df,
            target_column=payload.target_column,
            task_type=payload.task_type,
            k=payload.k,
            top_n_workflows=payload.top_n_workflows,
            include_explanations=payload.include_explanations,
            use_llm=payload.use_llm,
            feature_weights=payload.feature_weights,
        )

    if payload.meta_features is not None:
        return recommend_from_meta_dict(
            raw_meta=payload.meta_features,
            k=payload.k,
            top_n_workflows=payload.top_n_workflows,
            include_explanations=payload.include_explanations,
            use_llm=payload.use_llm,
            feature_weights=payload.feature_weights,
        )

    if payload.dataset_id:
        df = await _load_source_dataframe(payload.dataset_id, db)
        return recommend_from_dataframe(
            df=df,
            target_column=payload.target_column,
            task_type=payload.task_type,
            k=payload.k,
            top_n_workflows=payload.top_n_workflows,
            include_explanations=payload.include_explanations,
            use_llm=payload.use_llm,
            feature_weights=payload.feature_weights,
        )

    raise HTTPException(
        status_code=400,
        detail="Provide 'dataset_id', 'records', or 'meta_features'.",
    )
