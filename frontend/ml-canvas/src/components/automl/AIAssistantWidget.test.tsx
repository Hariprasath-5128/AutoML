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
});
