export interface DatasetMetaFeatures {
  n_rows: number;
  n_features: number;
  numeric_count: number;
  categorical_count: number;
  datetime_count: number;
  text_count: number;
  boolean_count: number;
  numeric_ratio: number;
  categorical_ratio: number;
  missing_ratio: number;
  max_missing_col_ratio: number;
  duplicate_ratio: number;
  constant_col_count: number;
  high_cardinality_count: number;
  mean_abs_skewness: number;
  skewed_ratio: number;
  outlier_ratio: number;
  mean_abs_correlation: number;
  high_corr_pair_count: number;
  class_imbalance_ratio: number | null;
  n_classes: number | null;
  has_missing: boolean;
  has_outliers: boolean;
  has_high_cardinality: boolean;
  has_text_columns: boolean;
  has_datetime_columns: boolean;
  task_type: 'classification' | 'regression' | 'clustering' | 'unknown';
  target_column: string | null;
  extractor_sources: string[];
  pymfe_available: boolean;
}

export interface PipelineStepSpec {
  step_id: string;
  category: string;
  label: string;
  automl_node: string;
  params: Record<string, unknown>;
  fit_on_train_only: boolean;
  description: string;
}

export interface NeighborMatch {
  dataset_id: string;
  name: string;
  domain: string;
  workflow_id: string;
  workflow_name: string;
  distance: number;
  similarity: number;
  weight: number;
  cv_score: number;
  primary_metric: string;
  model_family: string;
  top_matching_features: string[];
  top_differing_features: string[];
}

export interface ValidationCheck {
  rule_id: string;
  category: 'ordering' | 'compatibility' | 'leakage' | 'applicability';
  severity: 'info' | 'warning' | 'error';
  passed: boolean;
  message: string;
  step_id: string | null;
}

export interface WorkflowValidationResult {
  is_valid: boolean;
  leakage_safe: boolean;
  status: 'passed' | 'warnings' | 'failed';
  checks: ValidationCheck[];
  warnings_count: number;
  errors_count: number;
}

export interface StepExplanation {
  step_id: string;
  why_recommended: string;
  benefits: string[];
  alternatives: string[];
  risks: string[];
}

export interface WorkflowExplanation {
  summary: string;
  step_explanations: StepExplanation[];
  alternatives_summary: string[];
  risks_summary: string[];
  explanation_source: 'groq' | 'qwen3.5-4b' | 'deterministic_fallback';
  model_id: string;
  llm_used: boolean;
  fallback_reason: string | null;
  guardrail_notes: string[];
}

export interface WorkflowCandidate {
  rank: number;
  workflow_id: string;
  workflow_name: string;
  steps: PipelineStepSpec[];
  weighted_score: number;
  avg_cv_score: number;
  total_neighbor_weight: number;
  primary_metric: string;
  model_family: string;
  supporting_neighbors: string[];
  validation: WorkflowValidationResult;
  explanation: WorkflowExplanation | null;
}

export interface RecommendationResponse {
  meta_features: DatasetMetaFeatures;
  neighbors: NeighborMatch[];
  workflows: WorkflowCandidate[];
  recommendation_engine: string;
  reasoning_engine: string;
  validator_engine: string;
  llm_used: boolean;
  explanation_source: 'groq' | 'qwen3.5-4b' | 'deterministic_fallback' | 'skipped';
  future_upgrade_note: string;
}

export interface RecommendationStatus {
  recommendation_engine: string;
  reasoning_engine: string;
  provider?: string;
  groq_configured?: boolean;
  groq_model?: string;
  qwen_endpoint_configured: boolean;
  qwen_use_transformers: boolean;
  pymfe_available: boolean;
  knowledge_base_size: number;
  validator_engine: string;
  future_upgrade: string;
}

export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface TargetSummary {
  column?: string | null;
  task_type?: string;
  missing_count?: number;
  unique_count?: number;
  class_distribution?: Record<string, number>;
  quantiles?: {
    min: number | null;
    q25: number | null;
    median: number | null;
    q75: number | null;
    max: number | null;
  };
}

export interface DataQualitySummary {
  exact_duplicate_rows?: number;
  columns_with_missing?: Array<{ column: string; missing_count: number; missing_pct: number }>;
  columns_with_outliers?: Array<{ column: string; outlier_count: number }>;
  high_cardinality_columns?: Array<{ column: string; unique_count: number }>;
  constant_columns?: string[];
  whitespace_or_casing_issues?: Array<{
    column: string;
    raw_unique: number;
    normalized_unique: number;
    whitespace_rows: number;
  }>;
  top_correlations?: Array<{ col_a: string; col_b: string; pearson_r: number }>;
  target_summary?: TargetSummary | null;
}

export interface AIChatResponse {
  reply: string;
  model_id: string;
  llm_used: boolean;
  provider: 'groq' | 'deterministic_fallback';
  fallback_reason: string | null;
  dataset_summary: {
    name?: string | null;
    rows?: number;
    columns?: number;
    missing_pct?: number;
    duplicate_rows?: number;
    outlier_cols?: number;
    casing_issue_cols?: number;
    task_type?: string;
    target_column?: string | null;
  };
  meta_features: DatasetMetaFeatures | null;
  data_quality?: DataQualitySummary;
  model_candidates?: ModelCandidate[];
  workflows: WorkflowCandidate[];
  metadata_fields_sent: string[];
}

export interface ModelCandidate {
  name: string;
  family: string;
  complexity: 'Low' | 'Medium' | 'High';
  interpretability: 'High' | 'Medium' | 'Low';
  validation: string;
  rationale: string;
  preprocessing_hint: string;
}

export interface ModelRecommendationResponse {
  summary: string;
  candidates: ModelCandidate[];
  meta_features: DatasetMetaFeatures;
  dataset_summary: {
    name?: string | null;
    rows?: number;
    columns?: number;
    numeric_count?: number;
    categorical_count?: number;
    datetime_count?: number;
    missing_pct?: number;
    duplicate_rows?: number;
    outlier_cols?: number;
    high_cardinality_cols?: number;
    casing_issue_cols?: number;
    class_imbalance_ratio?: number | null;
    n_classes?: number | null;
    task_type?: string;
    target_column?: string | null;
  };
  provider: 'groq' | 'deterministic_fallback';
  model_id: string;
  llm_used: boolean;
  fallback_reason: string | null;
}

const API_BASE = '/api/recommendations';

export const RecommendationService = {
  getStatus: async (): Promise<RecommendationStatus> => {
    const res = await fetch(`${API_BASE}/status`);
    if (!res.ok) throw new Error('Failed to load recommendation engine status');
    return (await res.json()) as RecommendationStatus;
  },

  recommend: async (payload: {
    dataset_id: string;
    target_column?: string | undefined;
    task_type?: 'classification' | 'regression' | undefined;
    k?: number;
    top_n_workflows?: number;
    use_llm?: boolean;
  }): Promise<RecommendationResponse> => {
    const res = await fetch(`${API_BASE}/recommend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dataset_id: payload.dataset_id,
        target_column: payload.target_column || null,
        task_type: payload.task_type || null,
        k: payload.k ?? 5,
        top_n_workflows: payload.top_n_workflows ?? 5,
        include_explanations: true,
        use_llm: payload.use_llm ?? true,
      }),
    });
    if (!res.ok) {
      let detail = 'Failed to generate workflow recommendations';
      try {
        const body = (await res.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(detail);
    }
    return (await res.json()) as RecommendationResponse;
  },

  chat: async (payload: {
    message: string;
    dataset_id?: string | undefined;
    target_column?: string | undefined;
    history?: ChatHistoryMessage[];
    include_recommendations?: boolean;
    signal?: AbortSignal | undefined;
  }): Promise<AIChatResponse> => {
    const res = await fetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      ...(payload.signal ? { signal: payload.signal } : {}),
      body: JSON.stringify({
        message: payload.message,
        dataset_id: payload.dataset_id || null,
        target_column: payload.target_column || null,
        history: payload.history ?? [],
        include_recommendations: payload.include_recommendations ?? true,
        k: 5,
        top_n_workflows: 5,
      }),
    });
    if (!res.ok) {
      let detail = 'Failed to get AI response';
      try {
        const body = (await res.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(detail);
    }
    return (await res.json()) as AIChatResponse;
  },

  recommendModels: async (payload: {
    dataset_id: string;
    target_column?: string | undefined;
    task_type?: 'classification' | 'regression' | undefined;
  }): Promise<ModelRecommendationResponse> => {
    const res = await fetch(`${API_BASE}/models`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dataset_id: payload.dataset_id,
        target_column: payload.target_column || null,
        task_type: payload.task_type || null,
      }),
    });
    if (!res.ok) {
      let detail = 'Failed to generate model recommendations';
      try {
        const body = (await res.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(detail);
    }
    return (await res.json()) as ModelRecommendationResponse;
  },
};
