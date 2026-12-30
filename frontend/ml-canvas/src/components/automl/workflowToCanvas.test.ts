import { describe, expect, it } from 'vitest';
import { initializeRegistry } from '../../core/registry/init';
import { registry } from '../../core/registry/NodeRegistry';
import { buildCanvasPlan } from './workflowToCanvas';
import type { WorkflowCandidate } from '../../core/api/recommendations';

initializeRegistry();

const ALL_BACKEND_NODES = [
  'TrainTestSplitter',
  'Deduplicate',
  'DropMissingColumns',
  'SimpleImputer',
  'StandardScaler',
  'RobustScaler',
  'MinMaxScaler',
  'OutlierHandler',
  'OneHotEncoder',
  'FrequencyEncoder',
  'Oversampling',
  'PowerTransformer',
  'DateTimeFeatures',
  'TextCleaning',
  'TfidfVectorizer',
  'CorrelationFilter',
];

function makeWorkflow(nodes: string[]): WorkflowCandidate {
  return {
    rank: 1,
    workflow_id: 'wf-test',
    workflow_name: 'Test Workflow',
    weighted_score: 0.9,
    avg_cv_score: 0.9,
    total_neighbor_weight: 1,
    primary_metric: 'accuracy',
    model_family: 'LogisticRegression',
    supporting_neighbors: [],
    explanation: null,
    validation: {
      is_valid: true,
      leakage_safe: true,
      status: 'passed',
      checks: [],
      warnings_count: 0,
      errors_count: 0,
    },
    steps: nodes.map((automl_node, i) => ({
      step_id: `step-${i}`,
      category: 'preprocessing',
      label: automl_node,
      automl_node,
      params: {},
      fit_on_train_only: true,
      description: '',
    })),
  };
}

describe('buildCanvasPlan', () => {
  it('maps every backend workflow node to a registered canvas node with valid handles', () => {
    const plan = buildCanvasPlan(makeWorkflow(ALL_BACKEND_NODES), {
      datasetId: 'iris-demo',
      datasetName: 'Iris Flower Dataset',
      targetColumn: 'species',
    });

    expect(plan).toHaveLength(ALL_BACKEND_NODES.length + 1);
    expect(plan[0]?.nodeType).toBe('dataset_node');
    expect(plan[0]?.outputHandle).toBe('data');
    expect(plan[0]?.configOverrides).toEqual({
      datasetId: 'iris-demo',
      datasetName: 'Iris Flower Dataset',
    });

    for (let i = 1; i < plan.length; i++) {
      const step = plan[i]!;
      const def = registry.get(step.nodeType);
      expect(def, `Missing registered node type: ${step.nodeType}`).toBeDefined();
      expect(def?.inputs?.some((p) => p.id === step.inputHandle)).toBe(true);
      expect(def?.outputs?.some((p) => p.id === step.outputHandle)).toBe(true);
      expect(step.position.x).toBeGreaterThan(plan[i - 1]!.position.x);
    }
  });

  it('uses train output handle for TrainTestSplitter and passes target column', () => {
    const plan = buildCanvasPlan(makeWorkflow(['TrainTestSplitter', 'StandardScaler']), {
      datasetId: 'iris-demo',
      datasetName: 'Iris',
      targetColumn: 'species',
    });

    const split = plan[1]!;
    expect(split.nodeType).toBe('TrainTestSplitter');
    expect(split.outputHandle).toBe('train');
    expect(split.configOverrides.target_column).toBe('species');
    expect(split.configOverrides.datasetId).toBe('iris-demo');
  });
});
