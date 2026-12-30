"""FastAPI router for the AutoML preprocessing recommendation & Groq AI chat system.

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

from .canvas_assist import resolve_canvas_issue
from .groq_chat import build_rich_dataset_context, chat_with_groq, get_groq_runtime_config
from .knowledge_base import get_historical_knowledge_base
from .metadata_extractor import extract_meta_features, is_pymfe_available
from .model_recommender import recommend_models_for_dataframe
from .qwen_reasoner import get_qwen_runtime_config
from .schemas import (
    AIChatRequest,
    AIChatResponse,
    CanvasAssistRequest,
    CanvasAssistResponse,
    DatasetMetaFeatures,
    HistoricalDatasetEntry,
    ModelRecommendationRequest,
    ModelRecommendationResponse,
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


async def _load_source_dataframe(
    dataset_id: str, db: AsyncSession
) -> tuple[pd.DataFrame, dict[str, Any]]:
    filters = [DataSource.source_id == dataset_id]
    if str(dataset_id).isdigit():
        filters.append(DataSource.id == int(dataset_id))
    from sqlalchemy import or_

    stmt = select(DataSource).where(or_(*filters))
    res = await db.execute(stmt)
    source = res.scalar_one_or_none()
    if source is None:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_id}' not found.")
    source_dict: dict[str, Any] = {
        "config": source.config if isinstance(source.config, dict) else {},
        "connection_info": source.source_metadata if isinstance(source.source_metadata, dict) else {},
    }
    file_path = extract_file_path_from_source(source_dict)
    if not file_path:
        raise HTTPException(status_code=400, detail="Dataset has no readable local file path.")
    df = _load_dataframe_from_path(str(file_path))
    dataset_info: dict[str, Any] = {
        "dataset_id": str(source.source_id or source.id),
        "name": str(source.name),
        "description": str(source.description or ""),
        "format": Path(str(file_path)).suffix.lstrip(".").lower() or "csv",
    }
    return df, dataset_info


@router.get("/status")
async def recommendation_status() -> dict[str, Any]:
    """Report availability of PyMFE metadata extraction, KB size, and Groq AI API configuration."""
    groq_cfg = get_groq_runtime_config()
    llm_cfg = get_qwen_runtime_config()
    kb = get_historical_knowledge_base()
    return {
        "recommendation_engine": "Weighted KNN (Gower distance)",
        "reasoning_engine": groq_cfg["model"] if groq_cfg.get("api_key") else llm_cfg["model_id"],
        "provider": "groq" if groq_cfg.get("api_key") else "deterministic_fallback",
        "groq_configured": bool(groq_cfg.get("api_key")),
        "groq_model": groq_cfg["model"],
        "qwen_endpoint_configured": bool(llm_cfg.get("endpoint_url")),
        "qwen_use_transformers": bool(llm_cfg.get("use_transformers")),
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
        return extract_meta_features(
            df, target_column=payload.target_column, task_type=payload.task_type
        )
    if payload.dataset_id:
        df, _ = await _load_source_dataframe(payload.dataset_id, db)
        return extract_meta_features(
            df, target_column=payload.target_column, task_type=payload.task_type
        )
    raise HTTPException(status_code=400, detail="Provide either 'dataset_id' or 'records'.")


@router.post("/recommend", response_model=RecommendationResponse)
async def recommend_preprocessing_workflows(
    payload: RecommendationRequest,
    db: AsyncSession = Depends(get_db),
) -> RecommendationResponse:
    """Execute the recommendation flow with rich dataset metadata grounded in Groq."""
    if payload.records is not None:
        df = pd.DataFrame(payload.records)
        meta = extract_meta_features(
            df, target_column=payload.target_column, task_type=payload.task_type
        )
        rich_context = build_rich_dataset_context(df, meta)
        return recommend_from_dataframe(
            df=df,
            target_column=payload.target_column,
            task_type=payload.task_type,
            k=payload.k,
            top_n_workflows=payload.top_n_workflows,
            include_explanations=payload.include_explanations,
            use_llm=payload.use_llm,
            feature_weights=payload.feature_weights,
            rich_context=rich_context,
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
        df, dataset_info = await _load_source_dataframe(payload.dataset_id, db)
        meta = extract_meta_features(
            df, target_column=payload.target_column, task_type=payload.task_type
        )
        rich_context = build_rich_dataset_context(df, meta, dataset_info=dataset_info)
        return recommend_from_dataframe(
            df=df,
            target_column=payload.target_column,
            task_type=payload.task_type,
            k=payload.k,
            top_n_workflows=payload.top_n_workflows,
            include_explanations=payload.include_explanations,
            use_llm=payload.use_llm,
            feature_weights=payload.feature_weights,
            rich_context=rich_context,
        )

    raise HTTPException(
        status_code=400,
        detail="Provide 'dataset_id', 'records', or 'meta_features'.",
    )


@router.post("/chat", response_model=AIChatResponse)
async def ai_assistant_chat(
    payload: AIChatRequest,
    db: AsyncSession = Depends(get_db),
) -> AIChatResponse:
    """Conversational Groq AI Assistant grounded in full dataset metadata and KNN workflows."""
    df: pd.DataFrame | None = None
    dataset_info: dict[str, Any] | None = None
    if payload.dataset_id:
        df, dataset_info = await _load_source_dataframe(payload.dataset_id, db)

    return chat_with_groq(
        message=payload.message,
        df=df,
        dataset_info=dataset_info,
        target_column=payload.target_column,
        task_type=payload.task_type,
        history=payload.history,
        include_recommendations=payload.include_recommendations,
        k=payload.k,
        top_n_workflows=payload.top_n_workflows,
    )


@router.post("/models", response_model=ModelRecommendationResponse)
async def recommend_models(
    payload: ModelRecommendationRequest,
    db: AsyncSession = Depends(get_db),
) -> ModelRecommendationResponse:
    """Return dynamic, dataset-specific model recommendations powered by metadata + Groq AI."""
    if not payload.dataset_id:
        raise HTTPException(status_code=400, detail="Provide 'dataset_id'.")
    df, dataset_info = await _load_source_dataframe(payload.dataset_id, db)
    return recommend_models_for_dataframe(
        df=df,
        dataset_info=dataset_info,
        target_column=payload.target_column,
        task_type=payload.task_type,
    )


@router.post("/assist-fix", response_model=CanvasAssistResponse)
async def assist_fix_canvas_issue(
    payload: CanvasAssistRequest,
    db: AsyncSession = Depends(get_db),
) -> CanvasAssistResponse:
    """Propose safe, permission-gated actions to resolve a Canvas validation issue."""
    df: pd.DataFrame | None = None
    if payload.dataset_id:
        try:
            df, _ = await _load_source_dataframe(payload.dataset_id, db)
        except HTTPException:
            df = None
    return resolve_canvas_issue(payload, df=df)
