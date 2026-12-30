import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AIAssistantWidget } from './AIAssistantWidget';
import { RecommendationService } from '../../core/api/recommendations';
import { DatasetService } from '../../core/api/datasets';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';

vi.mock('../../core/api/datasets', () => ({
  DatasetService: {
    getUsable: vi.fn(),
    getProfile: vi.fn(),
  },
}));

vi.mock('../../core/api/recommendations', () => ({
  RecommendationService: {
    getStatus: vi.fn(),
    chat: vi.fn(),
  },
}));

describe('AIAssistantWidget streaming & scroll lock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useWorkspaceStore.setState({ activeDatasetId: 'iris-demo' });
    vi.mocked(DatasetService.getUsable).mockResolvedValue([
      { id: '1', source_id: 'iris-demo', name: 'Iris Flower Dataset' } as never,
    ]);
    vi.mocked(DatasetService.getProfile).mockResolvedValue({
      columns: [{ name: 'sepal length (cm)' }, { name: 'species' }],
    } as never);
    vi.mocked(RecommendationService.getStatus).mockResolvedValue({
      recommendation_engine: 'Weighted KNN (Gower distance)',
      reasoning_engine: 'qwen/qwen3.8-27b',
      groq_configured: true,
      groq_model: 'qwen/qwen3.8-27b',
      qwen_endpoint_configured: false,
      qwen_use_transformers: false,
      pymfe_available: false,
      knowledge_base_size: 8,
      validator_engine: 'Deterministic rule-based validator',
      future_upgrade: '',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stops auto-scrolling when the user scrolls up during streaming and defers workflows until complete', async () => {
    const longReply = '### Assessment\n' + 'Clean dataset with balanced classes. '.repeat(8);
    vi.mocked(RecommendationService.chat).mockResolvedValue({
      reply: longReply,
      model_id: 'qwen/qwen3.8-27b',
      llm_used: true,
      provider: 'groq',
      fallback_reason: null,
      dataset_summary: {},
      meta_features: null,
      metadata_fields_sent: ['dataset_info', 'meta_features'],
      workflows: [
        {
          rank: 1,
          workflow_id: 'wf-1',
          workflow_name: 'Minimal Standard Scaling',
          weighted_score: 0.97,
          avg_cv_score: 0.96,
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
          steps: [
            {
              step_id: 'split',
              category: 'split',
              label: 'Split',
              automl_node: 'TrainTestSplitter',
              params: {},
              fit_on_train_only: false,
              description: '',
            },
          ],
        },
      ],
    });

    render(
      <MemoryRouter>
        <AIAssistantWidget />
      </MemoryRouter>,
    );

    // Open widget
    fireEvent.click(screen.getByRole('button', { name: 'Open AI assistant' }));
    await act(async () => {
      await Promise.resolve();
    });

    const scroller = screen.getByTestId('ai-chat-scroll');
    let scrollTopValue = 400;
    Object.defineProperty(scroller, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(scroller, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(scroller, 'scrollTop', {
      get: () => scrollTopValue,
      set: (v: number) => {
        scrollTopValue = v;
      },
      configurable: true,
    });
    scroller.scrollTo = vi.fn(({ top }: ScrollToOptions) => {
      if (typeof top === 'number') scrollTopValue = top;
    }) as never;

    // Trigger chat prompt
    fireEvent.click(screen.getByRole('button', { name: 'Check data quality' }));
    await act(async () => {
      await Promise.resolve();
    });

    // Advance slightly so streaming has begun
    act(() => {
      vi.advanceTimersByTime(120);
    });

    // Workflows should NOT jump in before streaming finishes
    expect(screen.queryByText('Validated Workflows')).not.toBeInTheDocument();

    // User scrolls UP via wheel + scroll position
    scrollTopValue = 120;
    fireEvent.wheel(scroller, { deltaY: -120 });
    fireEvent.scroll(scroller);

    // "Follow stream" button appears
    expect(screen.getByRole('button', { name: 'Scroll to latest message' })).toHaveTextContent(
      'Follow stream',
    );

    // Advance streaming several ticks — MUST NOT yank user back to bottom (1000)
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(scrollTopValue).toBe(120);

    // Finish streaming — workflows now appear cleanly and scrollTop stays at 120!
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByText('Validated Workflows')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Implement on Canvas' })).toBeInTheDocument();
    expect(scrollTopValue).toBe(120);

    // Clicking "Latest" resumes and scrolls to bottom
    fireEvent.click(screen.getByRole('button', { name: 'Scroll to latest message' }));
    expect(scrollTopValue).toBe(1000);
  });

  it('scrolls to and highlights the latest reply when View reply is clicked on RunCard', async () => {
    vi.mocked(RecommendationService.chat).mockResolvedValue({
      reply: 'Here is your detailed dataset assessment.',
      model_id: 'qwen/qwen3.8-27b',
      llm_used: true,
      provider: 'groq',
      fallback_reason: null,
      dataset_summary: {},
      meta_features: null,
      metadata_fields_sent: ['dataset_info'],
      workflows: [],
    });

    render(
      <MemoryRouter>
        <AIAssistantWidget />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open AI assistant' }));
    await act(async () => {
      await Promise.resolve();
    });

    const scroller = screen.getByTestId('ai-chat-scroll');
    let scrollTopValue = 650;
    Object.defineProperty(scroller, 'scrollHeight', { value: 1100, configurable: true });
    Object.defineProperty(scroller, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(scroller, 'scrollTop', {
      get: () => scrollTopValue,
      set: (v: number) => {
        scrollTopValue = v;
      },
      configurable: true,
    });
    scroller.getBoundingClientRect = () =>
      ({ top: 100, bottom: 500, left: 0, right: 400, width: 400, height: 400 }) as DOMRect;
    const scrollToSpy = vi.fn(({ top }: ScrollToOptions) => {
      if (typeof top === 'number') scrollTopValue = top;
    });
    scroller.scrollTo = scrollToSpy as never;

    fireEvent.click(screen.getByRole('button', { name: 'Check data quality' }));
    await act(async () => {
      await Promise.resolve();
    });
    // Wait for RunCard buttons delay + stream completion
    act(() => {
      vi.advanceTimersByTime(2500);
    });

    const replyNode = scroller.querySelector<HTMLElement>('[data-message-id^="a-"]');
    expect(replyNode).not.toBeNull();
    replyNode!.getBoundingClientRect = () =>
      ({ top: -150, bottom: 250, left: 0, right: 380, width: 380, height: 400 }) as DOMRect;

    const viewReplyBtn = screen.getByRole('button', { name: 'View reply' });
    fireEvent.click(viewReplyBtn);

    // Target = max(0, scrollTop(1100) + (-150 - 100) - 12) = 838 (scrolled UP from bottom!)
    expect(scrollToSpy).toHaveBeenCalled();
    const lastCall = scrollToSpy.mock.calls[scrollToSpy.mock.calls.length - 1]?.[0] as ScrollToOptions;
    expect(lastCall.top).toBeLessThan(1100);
    expect(lastCall.behavior).toBe('smooth');
  });

  it('synchronizes RunCard Pause, Resume, Stop, and Finished strictly with streaming generation', async () => {
    const replyText =
      'Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon. '.repeat(
        5,
      );
    vi.mocked(RecommendationService.chat).mockResolvedValue({
      reply: replyText,
      model_id: 'qwen/qwen3.8-27b',
      llm_used: true,
      provider: 'groq',
      fallback_reason: null,
      dataset_summary: {},
      meta_features: null,
      metadata_fields_sent: ['dataset_info'],
      workflows: [],
    });

    render(
      <MemoryRouter>
        <AIAssistantWidget />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open AI assistant' }));
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Check data quality' }));
    await act(async () => {
      await Promise.resolve();
    });

    // Advance enough for RunCard Pause/Stop controls to appear while still streaming
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View reply' })).not.toBeInTheDocument();

    const scroller = screen.getByTestId('ai-chat-scroll');
    const getReplyLen = () =>
      scroller.querySelector<HTMLElement>('[data-message-id^="a-"] p')?.textContent?.length ?? 0;

    // Still streaming: must be Pause/Stop (NOT Finished yet!)
    const lenBeforePause = getReplyLen();
    expect(lenBeforePause).toBeGreaterThan(0);
    expect(lenBeforePause).toBeLessThan(replyText.length);

    // Pause freezes text at exact character
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(getReplyLen()).toBe(lenBeforePause);
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();

    // Resume continues from exact paused character
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    const lenAfterResume = getReplyLen();
    expect(lenAfterResume).toBeGreaterThan(lenBeforePause);
    expect(lenAfterResume).toBeLessThan(replyText.length);

    // Stop freezes text permanently and marks run stopped
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(getReplyLen()).toBe(lenAfterResume);
    expect(screen.getByRole('status')).toHaveTextContent(/Stopped/i);
    expect(screen.getByText(/Groq · stopped/i)).toBeInTheDocument();
  });

  it('renders tailored data visualizations for quality, workflow, and model quick prompts', async () => {
    const mockMeta = {
      n_rows: 150,
      n_features: 4,
      numeric_count: 4,
      categorical_count: 0,
      datetime_count: 0,
      text_count: 0,
      boolean_count: 0,
      numeric_ratio: 1,
      categorical_ratio: 0,
      missing_ratio: 0.05,
      max_missing_col_ratio: 0.1,
      duplicate_ratio: 0.01,
      constant_col_count: 0,
      high_cardinality_count: 0,
      mean_abs_skewness: 0.3,
      skewed_ratio: 0,
      outlier_ratio: 0.02,
      mean_abs_correlation: 0.6,
      high_corr_pair_count: 1,
      class_imbalance_ratio: 1.0,
      n_classes: 3,
      has_missing: true,
      has_outliers: true,
      has_high_cardinality: false,
      has_text_columns: false,
      has_datetime_columns: false,
      task_type: 'classification' as const,
      target_column: 'species',
      extractor_sources: ['custom'],
      pymfe_available: false,
    };

    const mockWorkflow = {
      rank: 1,
      workflow_id: 'wf-1',
      workflow_name: 'Minimal Standard Scaling',
      weighted_score: 0.974,
      avg_cv_score: 0.96,
      total_neighbor_weight: 1,
      primary_metric: 'accuracy',
      model_family: 'Logistic Regression',
      supporting_neighbors: [],
      explanation: null,
      validation: {
        is_valid: true,
        leakage_safe: true,
        status: 'passed' as const,
        checks: [],
        warnings_count: 0,
        errors_count: 0,
      },
      steps: [
        {
          step_id: 'split',
          category: 'split',
          label: 'Split',
          automl_node: 'TrainTestSplitter',
          params: {},
          fit_on_train_only: false,
          description: '',
        },
      ],
    };

    vi.mocked(RecommendationService.chat).mockResolvedValue({
      reply: 'Summary ready.',
      model_id: 'qwen/qwen3.8-27b',
      llm_used: true,
      provider: 'groq',
      fallback_reason: null,
      dataset_summary: { rows: 150, columns: 4 },
      meta_features: mockMeta,
      data_quality: {
        exact_duplicate_rows: 1,
        columns_with_missing: [{ column: 'sepal width (cm)', missing_count: 7, missing_pct: 4.7 }],
        columns_with_outliers: [{ column: 'sepal width (cm)', outlier_count: 4 }],
        high_cardinality_columns: [],
        constant_columns: [],
        whitespace_or_casing_issues: [],
        top_correlations: [{ col_a: 'petal length (cm)', col_b: 'petal width (cm)', pearson_r: 0.96 }],
        target_summary: {
          column: 'species',
          task_type: 'classification',
          missing_count: 0,
          unique_count: 3,
          class_distribution: { setosa: 50, versicolor: 50, virginica: 50 },
        },
      },
      model_candidates: [
        {
          name: 'Logistic Regression (multinomial)',
          family: 'Linear baseline',
          complexity: 'Low',
          interpretability: 'High',
          validation: 'Stratified 5-fold CV',
          rationale: 'Clear baseline.',
          preprocessing_hint: 'Scale numeric features.',
        },
      ],
      workflows: [mockWorkflow],
      metadata_fields_sent: ['data_quality_summary', 'meta_features'],
    });

    render(
      <MemoryRouter>
        <AIAssistantWidget />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open AI assistant' }));
    await act(async () => {
      await Promise.resolve();
    });

    // 1. Check data quality -> DataQualityVisual
    fireEvent.click(screen.getByRole('button', { name: 'Check data quality' }));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('visual-data-quality')).toBeInTheDocument();
    expect(screen.getByText('Data Quality Overview')).toBeInTheDocument();
    expect(screen.getByText('Missing Values by Column')).toBeInTheDocument();
    expect(screen.getByText('Top Correlations')).toBeInTheDocument();

    // 2. Recommend top workflows -> WorkflowRankingVisual
    fireEvent.click(screen.getByRole('button', { name: 'Recommend top workflows' }));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('visual-workflow-ranking')).toBeInTheDocument();
    expect(screen.getByText('Workflow Score Comparison')).toBeInTheDocument();

    // 3. Best model & validation -> ModelValidationVisual
    fireEvent.click(screen.getByRole('button', { name: 'Best model & validation' }));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('visual-model-validation')).toBeInTheDocument();
    expect(screen.getByText('Model Fit & Validation Map')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Model Recommendations' })).toBeInTheDocument();
  });

  it('places RunCard directly below the latest prompt and keeps Follow stream active across smooth scroll events', async () => {
    const longReply = 'Detailed streaming line. '.repeat(25);
    vi.mocked(RecommendationService.chat).mockResolvedValue({
      reply: longReply,
      model_id: 'qwen/qwen3.8-27b',
      llm_used: true,
      provider: 'groq',
      fallback_reason: null,
      dataset_summary: {},
      meta_features: null,
      workflows: [],
      metadata_fields_sent: ['dataset_info'],
    });

    render(
      <MemoryRouter>
        <AIAssistantWidget />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open AI assistant' }));
    await act(async () => {
      await Promise.resolve();
    });

    const scroller = screen.getByTestId('ai-chat-scroll');
    let scrollTopValue = 600;
    Object.defineProperty(scroller, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(scroller, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(scroller, 'scrollTop', {
      get: () => scrollTopValue,
      set: (v: number) => {
        scrollTopValue = v;
      },
      configurable: true,
    });
    // Simulate smooth scroll starting asynchronously (scrollTop doesn't reach 1200 instantly)
    scroller.scrollTo = vi.fn(({ top }: ScrollToOptions) => {
      if (typeof top === 'number') scrollTopValue = Math.min(top, 350);
    }) as never;

    fireEvent.click(screen.getByRole('button', { name: 'Check data quality' }));
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Verify DOM order: user prompt -> RunCard -> assistant reply
    const userMsg = scroller.querySelector<HTMLElement>('[data-message-id^="u-"]');
    const runSlot = screen.getByTestId('ai-run-card-slot');
    const assistantMsg = scroller.querySelector<HTMLElement>('[data-message-id^="a-"]');
    expect(userMsg).not.toBeNull();
    expect(assistantMsg).not.toBeNull();
    expect(Boolean(userMsg!.compareDocumentPosition(runSlot) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(Boolean(runSlot.compareDocumentPosition(assistantMsg!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    // User scrolls up during streaming -> Follow stream appears
    scrollTopValue = 100;
    fireEvent.wheel(scroller, { deltaY: -100 });
    fireEvent.scroll(scroller);
    const followBtn = screen.getByRole('button', { name: 'Scroll to latest message' });
    expect(followBtn).toHaveTextContent('Follow stream');

    // Click Follow stream -> intermediate smooth scroll event MUST NOT cancel auto-scroll
    fireEvent.click(followBtn);
    scrollTopValue = 350;
    fireEvent.scroll(scroller);
    expect(screen.queryByRole('button', { name: 'Scroll to latest message' })).not.toBeInTheDocument();

    // Next streaming tick continues auto-scrolling down to bottom (1200)
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(scrollTopValue).toBe(1200);
  });
});
