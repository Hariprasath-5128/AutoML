"""Strict Pydantic schemas for the two-model AutoML recommendation engine."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

TaskType = Literal["classification", "regression", "clustering", "unknown"]
ValidationSeverity = Literal["info", "warning", "error"]
ValidationStatus = Literal["passed", "warnings", "failed"]


class DatasetMetaFeatures(BaseModel):
    """Normalized mixed-type dataset metadata consumed by Gower Weighted KNN."""

    n_rows: int = Field(ge=0)
    n_features: int = Field(ge=0)
    n_rows_log: float = Field(ge=0.0)
    n_features_log: float = Field(ge=0.0)
    numeric_count: int = Field(ge=0)
    categorical_count: int = Field(ge=0)
    datetime_count: int = Field(ge=0)
    text_count: int = Field(ge=0)
    boolean_count: int = Field(ge=0)
    numeric_ratio: float = Field(ge=0.0, le=1.0)
    categorical_ratio: float = Field(ge=0.0, le=1.0)
    missing_ratio: float = Field(ge=0.0, le=1.0)
    max_missing_col_ratio: float = Field(ge=0.0, le=1.0)
    duplicate_ratio: float = Field(ge=0.0, le=1.0)
    constant_col_count: int = Field(ge=0)
    high_cardinality_count: int = Field(ge=0)
    mean_abs_skewness: float = Field(ge=0.0)
    skewed_ratio: float = Field(ge=0.0, le=1.0)
    outlier_ratio: float = Field(ge=0.0, le=1.0)
    mean_abs_correlation: float = Field(ge=0.0, le=1.0)
    high_corr_pair_count: int = Field(ge=0)
    class_imbalance_ratio: float | None = Field(default=None, ge=1.0)
    n_classes: int | None = Field(default=None, ge=1)
    has_missing: bool = False
    has_outliers: bool = False
    has_high_cardinality: bool = False
    has_text_columns: bool = False
    has_datetime_columns: bool = False
    task_type: TaskType = "unknown"
    target_column: str | None = None
    extractor_sources: list[str] = Field(default_factory=lambda: ["custom"])
    pymfe_available: bool = False
    pymfe_features: dict[str, float] = Field(default_factory=dict)


class PipelineStepSpec(BaseModel):
    """Single deterministic preprocessing step inside a workflow candidate."""

    step_id: str
    category: str
    label: str
    automl_node: str
    params: dict[str, Any] = Field(default_factory=dict)
    fit_on_train_only: bool = False
    description: str = ""


class HistoricalDatasetEntry(BaseModel):
    """Historical dataset entry in the meta-learning knowledge base."""

    id: str
    name: str
    domain: str
    description: str
    meta_features: dict[str, Any]
    workflow_id: str
    workflow_name: str
    steps: list[PipelineStepSpec]
    cv_score: float = Field(ge=0.0, le=1.0)
    primary_metric: str
    model_family: str
    notes: str = ""


class NeighborMatch(BaseModel):
    """One retrieved historical dataset neighbor ranked by Gower similarity."""

    dataset_id: str
    name: str
    domain: str
    workflow_id: str
    workflow_name: str
    distance: float = Field(ge=0.0, le=1.0)
    similarity: float = Field(ge=0.0, le=1.0)
    weight: float = Field(ge=0.0)
    cv_score: float = Field(ge=0.0, le=1.0)
    primary_metric: str
    model_family: str
    top_matching_features: list[str] = Field(default_factory=list)
    top_differing_features: list[str] = Field(default_factory=list)


class ValidationCheck(BaseModel):
    """One deterministic validation rule outcome."""

    rule_id: str
    category: Literal["ordering", "compatibility", "leakage", "applicability"]
    severity: ValidationSeverity
    passed: bool
    message: str
    step_id: str | None = None


class WorkflowValidationResult(BaseModel):
    """Aggregated deterministic validator verdict for a workflow candidate."""

    is_valid: bool
    leakage_safe: bool
    status: ValidationStatus
    checks: list[ValidationCheck] = Field(default_factory=list)
    warnings_count: int = 0
    errors_count: int = 0


class StepExplanation(BaseModel):
    """Grounded explanation for one step in a workflow (produced by Qwen3.5-4B or fallback)."""

    step_id: str
    why_recommended: str
    benefits: list[str] = Field(default_factory=list)
    alternatives: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)


class WorkflowExplanation(BaseModel):
    """Reasoning output explaining a validated workflow candidate."""

    summary: str
    step_explanations: list[StepExplanation] = Field(default_factory=list)
    alternatives_summary: list[str] = Field(default_factory=list)
    risks_summary: list[str] = Field(default_factory=list)
    explanation_source: Literal["groq", "qwen3.5-4b", "deterministic_fallback"]
    model_id: str = "qwen/qwen3.8-27b"
    llm_used: bool = False
    fallback_reason: str | None = None
    guardrail_notes: list[str] = Field(default_factory=list)


class WorkflowCandidate(BaseModel):
    """Ranked complete preprocessing workflow candidate."""

    rank: int = Field(ge=1)
    workflow_id: str
    workflow_name: str
    steps: list[PipelineStepSpec]
    weighted_score: float = Field(ge=0.0, le=1.0)
    avg_cv_score: float = Field(ge=0.0, le=1.0)
    total_neighbor_weight: float = Field(ge=0.0)
    primary_metric: str
    model_family: str
    supporting_neighbors: list[str] = Field(default_factory=list)
    validation: WorkflowValidationResult
    explanation: WorkflowExplanation | None = None


class RecommendationRequest(BaseModel):
    """Input payload for running the two-model recommendation pipeline."""

    dataset_id: str | None = None
    records: list[dict[str, Any]] | None = Field(
        default=None,
        description="Optional inline dataset sample rows (used when dataset_id is omitted).",
    )
    meta_features: dict[str, Any] | None = Field(
        default=None,
        description="Optional pre-extracted meta-features.",
    )
    target_column: str | None = None
    task_type: TaskType | None = None
    k: int = Field(default=5, ge=1, le=20)
    top_n_workflows: int = Field(default=5, ge=1, le=10)
    include_explanations: bool = True
    use_llm: bool = True
    feature_weights: dict[str, float] | None = None


class RecommendationResponse(BaseModel):
    """Full structured output of the two-model AutoML recommendation flow."""

    meta_features: DatasetMetaFeatures
    neighbors: list[NeighborMatch]
    workflows: list[WorkflowCandidate]
    recommendation_engine: str = "Weighted KNN (Gower distance)"
    reasoning_engine: str = "qwen/qwen3.8-27b"
    validator_engine: str = "Deterministic rule-based validator"
    llm_used: bool = False
    explanation_source: Literal["groq", "qwen3.5-4b", "deterministic_fallback", "skipped"] = "skipped"
    future_upgrade_note: str = "MetaML-style multi-label learning planned for multi-pipeline scoring."


class ChatMessage(BaseModel):
    """Single message in the AI Assistant conversation history."""

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=12000)


class AIChatRequest(BaseModel):
    """Request payload for Groq-powered metadata-grounded AI chat."""

    message: str = Field(min_length=1, max_length=4000)
    dataset_id: str | None = None
    target_column: str | None = None
    task_type: TaskType | None = None
    history: list[ChatMessage] = Field(default_factory=list, max_length=20)
    include_recommendations: bool = True
    k: int = Field(default=5, ge=1, le=20)
    top_n_workflows: int = Field(default=5, ge=1, le=10)


class AIChatResponse(BaseModel):
    """Structured reply from the Groq AI Assistant with grounded metadata & workflows."""

    reply: str
    model_id: str
    llm_used: bool = False
    provider: Literal["groq", "deterministic_fallback"]
    fallback_reason: str | None = None
    dataset_summary: dict[str, Any] = Field(default_factory=dict)
    meta_features: DatasetMetaFeatures | None = None
    data_quality: dict[str, Any] = Field(default_factory=dict)
    model_candidates: list[ModelCandidate] = Field(default_factory=list)
    workflows: list[WorkflowCandidate] = Field(default_factory=list)
    metadata_fields_sent: list[str] = Field(default_factory=list)


class ModelCandidate(BaseModel):
    """Single dataset-specific recommended ML model candidate (no invented scores)."""

    name: str
    family: str
    complexity: Literal["Low", "Medium", "High"]
    interpretability: Literal["High", "Medium", "Low"]
    validation: str
    rationale: str
    preprocessing_hint: str = ""


class ModelRecommendationRequest(BaseModel):
    """Input payload for dynamic dataset-driven model recommendations."""

    dataset_id: str | None = None
    target_column: str | None = None
    task_type: TaskType | None = None


class ModelRecommendationResponse(BaseModel):
    """Structured model shortlist generated from actual dataset metadata + Groq AI."""

    summary: str
    candidates: list[ModelCandidate]
    meta_features: DatasetMetaFeatures
    dataset_summary: dict[str, Any] = Field(default_factory=dict)
    provider: Literal["groq", "deterministic_fallback"]
    model_id: str
    llm_used: bool = False
    fallback_reason: str | None = None


class CanvasIssuePayload(BaseModel):
    """Single validation issue reported by the Pipeline Canvas."""

    node_id: str
    node_type: str = ""
    node_label: str
    category: str
    field: str | None = None
    message: str


class CanvasFixAction(BaseModel):
    """Single permission-gated action the user must explicitly approve on Canvas."""

    action_id: str
    type: Literal["update_node_data", "connect_nodes", "add_downstream_node", "remove_node"]
    node_id: str
    node_label: str
    title: str
    question: str
    reason: str
    patch: dict[str, Any] = Field(default_factory=dict)
    source_node_id: str | None = None
    source_handle: str | None = None
    target_handle: str | None = None
    preview_lines: list[str] = Field(default_factory=list)


class CanvasAssistRequest(BaseModel):
    """Request payload for AI Assist repairing a Canvas validation issue."""

    dataset_id: str | None = None
    issue: CanvasIssuePayload
    node_config: dict[str, Any] = Field(default_factory=dict)
    available_columns: list[str] = Field(default_factory=list)
    numeric_columns: list[str] = Field(default_factory=list)
    categorical_columns: list[str] = Field(default_factory=list)
    target_column: str | None = None
    upstream_node_id: str | None = None
    upstream_output_handle: str | None = None
    dataset_node_id: str | None = None


class CanvasAssistResponse(BaseModel):
    """Proposed canvas repair actions requiring explicit user permission per action."""

    summary: str
    provider: Literal["groq", "deterministic_fallback"]
    model_id: str
    llm_used: bool = False
    actions: list[CanvasFixAction] = Field(default_factory=list)
