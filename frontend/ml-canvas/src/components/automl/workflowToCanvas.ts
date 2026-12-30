import type { PipelineStepSpec, WorkflowCandidate } from '../../core/api/recommendations';

export interface CanvasBuildStep {
  id: string;
  nodeType: string;
  label: string;
  subtitle: string;
  inputHandle: string | null;
  outputHandle: string;
  position: { x: number; y: number };
  configOverrides: Record<string, unknown>;
}

export interface CanvasBuildContext {
  datasetId?: string | null | undefined;
  datasetName?: string | null | undefined;
  targetColumn?: string | null | undefined;
}

const NODE_GAP_X = 290;
const START_X = 80;
const BASE_Y = 180;

interface MappedNodeSpec {
  nodeType: string;
  inputHandle: string;
  outputHandle: string;
  configOverrides: Record<string, unknown>;
}

/**
 * Maps a recommendation backend `automl_node` name and params into a real
 * registered AutoML Canvas NodeDefinition type, handles, and config defaults.
 */
function mapStep(step: PipelineStepSpec, ctx: CanvasBuildContext): MappedNodeSpec | null {
  const params = step.params ?? {};

  switch (step.automl_node) {
    case 'TrainTestSplitter':
      return {
        nodeType: 'TrainTestSplitter',
        inputHandle: 'in',
        outputHandle: 'train',
        configOverrides: {
          ...(ctx.datasetId ? { datasetId: ctx.datasetId } : {}),
          ...(ctx.targetColumn ? { target_column: ctx.targetColumn } : {}),
          test_size: typeof params.test_size === 'number' ? params.test_size : 0.2,
          stratify: typeof params.stratify === 'boolean' ? params.stratify : true,
        },
      };

    case 'Deduplicate':
      return {
        nodeType: 'deduplicate',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          keep: params.keep === 'last' ? 'last' : 'first',
        },
      };

    case 'DropMissingColumns': {
      const ratio = typeof params.max_missing_ratio === 'number' ? params.max_missing_ratio : 0.6;
      return {
        nodeType: 'drop_missing_columns',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          missing_threshold: Math.round(ratio > 1 ? ratio : ratio * 100),
        },
      };
    }

    case 'SimpleImputer': {
      const strategy =
        params.strategy === 'mean' ||
        params.strategy === 'median' ||
        params.strategy === 'most_frequent' ||
        params.strategy === 'constant'
          ? params.strategy
          : 'median';
      return {
        nodeType: 'imputation_node',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          method: 'simple',
          strategy,
          ...(params.fill_value !== undefined ? { fill_value: params.fill_value } : {}),
        },
      };
    }

    case 'StandardScaler':
      return {
        nodeType: 'scale_numeric_features',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: { method: 'standard' },
      };

    case 'RobustScaler':
      return {
        nodeType: 'scale_numeric_features',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: { method: 'robust' },
      };

    case 'MinMaxScaler':
      return {
        nodeType: 'scale_numeric_features',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: { method: 'minmax' },
      };

    case 'OutlierHandler':
      return {
        nodeType: 'outlier',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          method: typeof params.method === 'string' ? params.method : 'iqr',
          multiplier: typeof params.factor === 'number' ? params.factor : 1.5,
        },
      };

    case 'OneHotEncoder':
      return {
        nodeType: 'encoding',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          method: 'onehot',
          handle_unknown: typeof params.handle_unknown === 'string' ? params.handle_unknown : 'ignore',
        },
      };

    case 'FrequencyEncoder':
      return {
        nodeType: 'encoding',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          method: 'frequency',
        },
      };

    case 'Oversampling':
      return {
        nodeType: 'ResamplingNode',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          type: 'oversampling',
          method: typeof params.method === 'string' ? params.method : 'smote',
        },
      };

    case 'PowerTransformer': {
      const method = params.method === 'log1p' || params.method === 'log' ? 'log' : 'yeo-johnson';
      return {
        nodeType: 'TransformationNode',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          transformations: [{ columns: [], method, params: {} }],
        },
      };
    }

    case 'DateTimeFeatures': {
      const parts = Array.isArray(params.parts)
        ? params.parts.filter((p): p is string => typeof p === 'string')
        : ['year', 'month', 'dayofweek'];
      return {
        nodeType: 'TimeSeriesNode',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          method: 'date',
          features: parts,
        },
      };
    }

    case 'TextCleaning':
      return {
        nodeType: 'TextCleaning',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {},
      };

    case 'TfidfVectorizer':
      return {
        nodeType: 'tfidf_vectorizer',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          drop_original: true,
        },
      };

    case 'CorrelationFilter':
      return {
        nodeType: 'feature_selection',
        inputHandle: 'in',
        outputHandle: 'out',
        configOverrides: {
          method: 'correlation_threshold',
          threshold: typeof params.threshold === 'number' ? params.threshold : 0.9,
        },
      };

    default:
      return null;
  }
}

/**
 * Builds an ordered list of canvas nodes (starting with the Dataset source
 * node) ready to be materialized step-by-step on the Pipeline Canvas.
 */
export function buildCanvasPlan(
  workflow: WorkflowCandidate,
  ctx: CanvasBuildContext,
): CanvasBuildStep[] {
  const steps: CanvasBuildStep[] = [];

  steps.push({
    id: 'dataset-source',
    nodeType: 'dataset_node',
    label: ctx.datasetName || 'Dataset',
    subtitle: 'Source data',
    inputHandle: null,
    outputHandle: 'data',
    position: { x: START_X, y: BASE_Y },
    configOverrides: {
      ...(ctx.datasetId ? { datasetId: ctx.datasetId } : {}),
      ...(ctx.datasetName ? { datasetName: ctx.datasetName } : {}),
    },
  });

  for (const step of workflow.steps) {
    const mapped = mapStep(step, ctx);
    if (!mapped) continue;
    const idx = steps.length;
    steps.push({
      id: `${step.step_id}-${idx}`,
      nodeType: mapped.nodeType,
      label: step.label || step.automl_node,
      subtitle: step.automl_node,
      inputHandle: mapped.inputHandle,
      outputHandle: mapped.outputHandle,
      position: { x: START_X + idx * NODE_GAP_X, y: BASE_Y },
      configOverrides: mapped.configOverrides,
    });
  }

  return steps;
}
