import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  Send,
  Sparkles,
  Target,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from '@/components/ui/bubble';
import { RunCard, RunCardStatus, RunCardStep } from '@/components/ui/run-card';
import { MarkdownMessage } from './MarkdownMessage';
import { buildCanvasPlan } from './workflowToCanvas';
import { DatasetService } from '../../core/api/datasets';
import {
  AIChatResponse,
  RecommendationService,
  RecommendationStatus,
  WorkflowCandidate,
} from '../../core/api/recommendations';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { useViewStore } from '../../core/store/useViewStore';
import { useWorkflowBuildStore } from '../../core/store/useWorkflowBuildStore';

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: 'groq' | 'deterministic_fallback';
  modelId?: string;
  workflows?: WorkflowCandidate[];
  metadataCount?: number;
  datasetId?: string | null;
  targetColumn?: string | null;
  stopped?: boolean;
}

const ANALYSIS_STEPS: RunCardStep[] = [
  { id: 'extract', title: 'Extracting full metadata', icon: 'search' },
  { id: 'knn', title: 'Matching similar datasets', icon: 'spark' },
  { id: 'validate', title: 'Validating leakage & rules', icon: 'lock' },
  { id: 'explain', title: 'Generating Groq response', icon: 'chat' },
];

const QUICK_PROMPTS = [
  'Check data quality',
  'Recommend top workflows',
  'Best model & validation',
];

const STEP_ADVANCE_MS = 450;

const RUN_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", system-ui, sans-serif';

function useIsDarkMode(): boolean {
  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setDark(document.documentElement.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  return dark;
}

/** Floating bottom-right AI Assistant styled as a single cohesive family with RunCard. */
export const AIAssistantWidget: React.FC = () => {
  const navigate = useNavigate();
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();
  const isDark = useIsDarkMode();
  const [open, setOpen] = useState(false);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [status, setStatus] = useState<RecommendationStatus | null>(null);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Select a dataset and ask anything about data quality, cleaning, features, pipelines, or model choices.',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // RunCard controlled state
  const [runStatus, setRunStatus] = useState<RunCardStatus>('idle');
  const [runSteps, setRunSteps] = useState<RunCardStep[]>(ANALYSIS_STEPS);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [runResult, setRunResult] = useState('');
  const runIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const runStatusRef = useRef<RunCardStatus>('idle');
  runStatusRef.current = runStatus;
  const stepStartRef = useRef<number>(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const errorRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const autoScrollRef = useRef(true);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const cardWrapRef = useRef<HTMLDivElement | null>(null);
  const [cardScale, setCardScale] = useState(1.0);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const isNearBottom = (el: HTMLElement, threshold = 56) =>
    el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;

  const scrollToBottom = (behavior: ScrollBehavior = 'auto') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (behavior === 'smooth' && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  };

  const handleChatScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const atBottom = isNearBottom(el);
    autoScrollRef.current = atBottom;
    setShowScrollBottom((prev) => (prev === !atBottom ? prev : !atBottom));
  };

  const handleWheelScroll = (e: React.WheelEvent<HTMLDivElement>) => {
    // Immediately release auto-scroll on upward wheel intent so streaming never fights the user.
    if (e.deltaY < 0) {
      autoScrollRef.current = false;
      setShowScrollBottom(true);
    }
  };

  const handleTouchMove = () => {
    const el = scrollContainerRef.current;
    if (el && !isNearBottom(el)) {
      autoScrollRef.current = false;
      setShowScrollBottom(true);
    }
  };

  const handleJumpToLatest = () => {
    autoScrollRef.current = true;
    setShowScrollBottom(false);
    scrollToBottom('smooth');
  };

  useEffect(() => {
    if (!open) return;
    DatasetService.getUsable()
      .then((list) => {
        setDatasets(list);
        if (!activeDatasetId && list[0]) setActiveDataset(list[0].source_id || list[0].id);
      })
      .catch(() => undefined);
    RecommendationService.getStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, [open, activeDatasetId, setActiveDataset]);

  useEffect(() => {
    if (!open || !activeDatasetId) {
      setColumns([]);
      setTarget('');
      return;
    }
    const matched = datasets.find((d) => (d.source_id || d.id) === activeDatasetId);
    const profileKey = matched?.id || activeDatasetId;
    DatasetService.getProfile(profileKey)
      .then((profile) => {
        const cols = profile.columns.map((c) => c.name);
        setColumns(cols);
        setTarget(cols[cols.length - 1] ?? '');
      })
      .catch(() => setColumns([]));
  }, [open, activeDatasetId, datasets]);

  useEffect(() => {
    const el = cardWrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setCardScale(Math.max(0.82, Math.min(1.0, (w - 4) / 260)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, runStatus]);

  useEffect(() => {
    if (!autoScrollRef.current) return;
    scrollToBottom('auto');
  }, [messages.length, runStatus]);

  useEffect(() => {
    if (runStatus !== 'running' || !loading) return;
    // Step 3 ("Generating response") completes only when streaming finishes.
    if (activeStepIdx >= ANALYSIS_STEPS.length - 2) return;

    const timer = window.setTimeout(() => {
      const now = performance.now();
      const elapsedSec = Math.max(0.1, Math.round(((now - stepStartRef.current) / 1000) * 10) / 10);
      stepStartRef.current = now;
      const nextIdx = activeStepIdx + 1;
      setRunSteps((prev) =>
        prev.map((s, i) => {
          if (i === activeStepIdx) return { ...s, state: 'done', duration: elapsedSec };
          if (i === nextIdx) return { ...s, state: 'running' };
          return s;
        }),
      );
      setActiveStepIdx(nextIdx);
    }, STEP_ADVANCE_MS);

    return () => window.clearTimeout(timer);
  }, [runStatus, loading, activeStepIdx]);

  const sendPrompt = async (promptText: string) => {
    const text = promptText.trim();
    if (!text || loading || streamingMsgId !== null) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const runId = ++runIdRef.current;
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: text }]);
    autoScrollRef.current = true;
    setShowScrollBottom(false);
    setStreamingMsgId(null);
    setHighlightedMsgId(null);
    setDraft('');
    setLoading(true);
    setError(null);
    setRunResult('');
    stepStartRef.current = performance.now();
    setActiveStepIdx(0);
    setRunSteps(
      ANALYSIS_STEPS.map((s, i) => ({
        ...s,
        state: i === 0 ? 'running' : 'pending',
        duration: undefined,
      })),
    );
    setRunStatus('running');

    try {
      const resp: AIChatResponse = await RecommendationService.chat({
        message: text,
        dataset_id: activeDatasetId || undefined,
        target_column: target || undefined,
        history: historyPayload,
        include_recommendations: Boolean(activeDatasetId),
        signal: controller.signal,
      });
      if (runIdRef.current !== runId) return;

      const fetchElapsed = Math.max(
        0.1,
        Math.round(((performance.now() - stepStartRef.current) / 1000) * 10) / 10,
      );
      stepStartRef.current = performance.now();

      // Mark prep steps (0..2) done and hand step 3 ("Generating response") to live streaming.
      setRunSteps((prev) =>
        prev.map((s, i) => {
          if (i < ANALYSIS_STEPS.length - 1) {
            return s.state === 'done'
              ? s
              : { ...s, state: 'done', duration: s.state === 'running' ? fetchElapsed : 0.1 };
          }
          return { ...s, state: 'running', duration: undefined };
        }),
      );
      setActiveStepIdx(ANALYSIS_STEPS.length - 1);
      setRunResult(
        resp.provider === 'groq'
          ? `${resp.workflows.length ? `${resp.workflows.length} workflows` : 'ready'}`
          : 'fallback',
      );
      // Stay 'paused' if user clicked Pause while awaiting HTTP; otherwise stay 'running' during stream!
      if (runStatusRef.current !== 'paused') {
        setRunStatus('running');
      }

      const assistantId = `a-${Date.now()}`;
      setStreamingMsgId(assistantId);
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: 'assistant',
          content: resp.reply,
          provider: resp.provider,
          modelId: resp.model_id,
          workflows: resp.workflows.slice(0, 3),
          metadataCount: resp.metadata_fields_sent.length,
          datasetId: activeDatasetId || null,
          targetColumn: target || null,
        },
      ]);
    } catch (err) {
      if (runIdRef.current !== runId) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const finalElapsed = Math.max(
        0.1,
        Math.round(((performance.now() - stepStartRef.current) / 1000) * 10) / 10,
      );
      setRunSteps((prev) =>
        prev.map((s) =>
          s.state === 'running' ? { ...s, state: 'failed', duration: finalElapsed } : s,
        ),
      );
      setRunStatus('stopped');
      setError(err instanceof Error ? err.message : 'Failed to run AI assistant.');
    } finally {
      if (runIdRef.current === runId) {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleStreamComplete = (msgId: string) => {
    setStreamingMsgId((curr) => (curr === msgId ? null : curr));
    if (runStatusRef.current === 'stopped') return;
    const streamElapsed = Math.max(
      0.1,
      Math.round(((performance.now() - stepStartRef.current) / 1000) * 10) / 10,
    );
    setRunSteps((prev) =>
      prev.map((s, i) =>
        i === ANALYSIS_STEPS.length - 1 || s.state === 'running'
          ? { ...s, state: 'done', duration: streamElapsed }
          : s,
      ),
    );
    setRunStatus('finished');
  };

  const handlePause = () => {
    if (runStatusRef.current !== 'running') return;
    setRunStatus('paused');
  };
  const handleResume = () => {
    if (!loading && streamingMsgId === null) return;
    stepStartRef.current = performance.now();
    setRunStatus('running');
  };
  const handleStop = () => {
    runIdRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    if (streamingMsgId !== null) {
      const stoppedId = streamingMsgId;
      setMessages((prev) =>
        prev.map((m) => (m.id === stoppedId ? { ...m, stopped: true } : m)),
      );
      setStreamingMsgId(null);
    }
    setRunSteps((prev) =>
      prev.map((s) => (s.state === 'running' ? { ...s, state: 'pending' } : s)),
    );
    setRunStatus('stopped');
  };
  const handleReview = () => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const latestReply = [...messages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.id !== 'welcome');
    const targetEl = latestReply ? messageRefs.current[latestReply.id] : errorRef.current;
    if (!targetEl) return;

    autoScrollRef.current = false;
    const containerRect = container.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const targetTop = Math.max(
      0,
      container.scrollTop + (targetRect.top - containerRect.top) - 12,
    );

    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else {
      container.scrollTop = targetTop;
    }

    if (latestReply) {
      setHighlightedMsgId(latestReply.id);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedMsgId((curr) => (curr === latestReply.id ? null : curr));
      }, 1500);
    }

    const willBeAtBottom = container.scrollHeight - targetTop - container.clientHeight <= 56;
    setShowScrollBottom(!willBeAtBottom);
  };
  const handleClear = () => {
    runIdRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    setRunStatus('idle');
    setStreamingMsgId(null);
    setHighlightedMsgId(null);
    messageRefs.current = {};
    autoScrollRef.current = true;
    setShowScrollBottom(false);
    setError(null);
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: 'Conversation cleared. Ask a question to analyze your selected dataset.',
      },
    ]);
  };

  const handleImplementWorkflow = (wf: WorkflowCandidate, entry: ChatEntry) => {
    const resolvedDatasetId = entry.datasetId ?? activeDatasetId ?? null;
    const matched = datasets.find((d) => (d.source_id || d.id) === resolvedDatasetId);
    const resolvedTarget = entry.targetColumn ?? (target || null);
    const plan = buildCanvasPlan(wf, {
      datasetId: resolvedDatasetId,
      datasetName: matched?.name ?? resolvedDatasetId ?? 'Dataset',
      targetColumn: resolvedTarget,
    });
    if (plan.length === 0) return;
    useViewStore.getState().setView('canvas');
    useWorkflowBuildStore.getState().startBuild(wf.workflow_name, plan);
    setOpen(false);
    navigate('/canvas?view=canvas');
  };

  const lastUserPrompt = [...messages].reverse().find((m) => m.role === 'user')?.content;

  // Exact RunCard palette tokens (light & warm dark)
  const palette = isDark
    ? {
        background: '#171614',
        border: '#2d2c28',
        surface: '#242320',
        idleSurface: '#21201d',
        color: '#f3f2ee',
        muted: '#9b9891',
        iconColor: '#9b9891',
        accent: '#f3f2ee',
        accentText: '#181713',
        secondary: '#242320',
        danger: '#f87171',
        dangerSurface: '#3b1d1c',
        askSurface: '#3a2619',
        askColor: '#f0945d',
        success: '#1cb056',
        successText: '#ffffff',
        shadow: '0 0 0 1px #2d2c28, 0 12px 32px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.28)',
      }
    : {
        background: '#fdfdfd',
        border: '#e6e5e2',
        surface: '#e5e4de',
        idleSurface: '#edece8',
        color: '#181713',
        muted: '#7a7875',
        iconColor: '#82807c',
        accent: '#181713',
        accentText: '#ffffff',
        secondary: '#edece8',
        danger: '#dc3c4e',
        dangerSurface: '#fae8e7',
        askSurface: '#fdeee6',
        askColor: '#dc7440',
        success: '#1cb056',
        successText: '#ffffff',
        shadow:
          '0 0 0 1px #e6e5e2, 0 10px 28px rgba(40, 32, 20, 0.11), 0 2px 6px rgba(40, 32, 20, 0.05)',
      };

  const currentStepId = ANALYSIS_STEPS[activeStepIdx]?.id;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          background: palette.accent,
          color: palette.accentText,
          boxShadow: palette.shadow,
          fontFamily: RUN_FONT,
        }}
        className="fixed bottom-5 right-5 z-40 h-12 w-12 rounded-full flex items-center justify-center transition-transform hover:scale-105 active:scale-95 focus-ring"
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
        title="AI Assistant"
      >
        {open ? <X size={19} /> : <Bot size={20} />}
      </button>

      {open && (
        <aside
          role="dialog"
          aria-label="AI Assistant"
          style={{
            background: palette.background,
            color: palette.color,
            boxShadow: palette.shadow,
            fontFamily: RUN_FONT,
          }}
          className="fixed bottom-20 right-5 z-40 w-[min(430px,calc(100vw-2rem))] h-[min(650px,calc(100vh-7rem))] rounded-[20px] flex flex-col overflow-hidden antialiased"
        >
          {/* Minimal Clean Header Bar */}
          <div
            style={{ borderColor: palette.border }}
            className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                style={{ background: palette.accent, color: palette.accentText }}
                className="h-8 w-8 rounded-[10px] flex items-center justify-center shrink-0"
              >
                <Sparkles size={15} />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold tracking-[-0.01em] truncate leading-tight">
                  AutoML Assistant
                </div>
                <div
                  style={{ color: palette.muted }}
                  className="flex items-center gap-1.5 text-[10.5px] truncate mt-0.5"
                >
                  <span
                    style={{
                      background: status?.groq_configured ? palette.success : palette.askColor,
                    }}
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                  />
                  <span className="truncate font-mono">
                    {status?.groq_configured
                      ? status.groq_model ?? status.reasoning_engine ?? 'qwen/qwen3.8-27b'
                      : 'Metadata fallback'}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={handleClear}
                style={{ color: palette.muted }}
                className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                aria-label="Clear chat"
                title="Clear chat"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{ color: palette.muted }}
                className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                aria-label="Close panel"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Crisp Segmented Context Bar */}
          <div
            style={{
              background: isDark ? '#1d1c19' : '#f7f6f3',
              borderColor: palette.border,
            }}
            className="px-4 py-2.5 border-b shrink-0 space-y-2"
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <label
                  htmlFor="ai-ds"
                  style={{ color: palette.muted }}
                  className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider mb-1"
                >
                  <Database size={10} /> Dataset
                </label>
                <select
                  id="ai-ds"
                  aria-label="Dataset"
                  value={activeDatasetId ?? ''}
                  onChange={(e) => setActiveDataset(e.target.value || null)}
                  style={{
                    backgroundColor: palette.background,
                    color: palette.color,
                    borderColor: palette.border,
                  }}
                  className="w-full h-8 pl-2.5 pr-8 rounded-lg border text-[11.5px] font-medium cursor-pointer focus:outline-none"
                >
                  <option value="">Select dataset…</option>
                  {datasets.map((d) => {
                    const id = d.source_id || d.id;
                    return (
                      <option key={id} value={id}>
                        {d.name}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="ai-target"
                  style={{ color: palette.muted }}
                  className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider mb-1"
                >
                  <Target size={10} /> Target
                </label>
                <select
                  id="ai-target"
                  aria-label="Target Column"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  style={{
                    backgroundColor: palette.background,
                    color: palette.color,
                    borderColor: palette.border,
                  }}
                  className="w-full h-8 pl-2.5 pr-8 rounded-lg border text-[11.5px] font-medium cursor-pointer focus:outline-none"
                >
                  <option value="">Auto-detect</option>
                  {columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div
              style={{ color: palette.muted }}
              className="flex items-center justify-between text-[10.5px]"
            >
              <span>{status ? `${status.knowledge_base_size} KB datasets indexed` : 'Ready'}</span>
              <span>Full metadata context enabled</span>
            </div>
          </div>

          {/* Scrollable Message Stream */}
          <div className="relative flex-1 min-h-0">
          <div
            ref={scrollContainerRef}
            onScroll={handleChatScroll}
            onWheel={handleWheelScroll}
            onTouchMove={handleTouchMove}
            data-testid="ai-chat-scroll"
            className="h-full overflow-y-auto px-4 py-3 space-y-3"
          >
            <BubbleGroup speed="fast" className="gap-2.5">
              {messages.map((m) => {
                const isMsgStreaming = streamingMsgId === m.id;
                const isHighlighted = highlightedMsgId === m.id;
                return (
                <div
                  key={m.id}
                  data-message-id={m.id}
                  ref={(el) => {
                    messageRefs.current[m.id] = el;
                  }}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                <Bubble
                  align={m.role === 'user' ? 'end' : 'start'}
                  variant={m.role === 'user' ? 'default' : 'muted'}
                  className={m.role === 'assistant' ? 'max-w-[96%]' : 'max-w-[85%]'}
                >
                  <BubbleContent
                    style={
                      m.role === 'user'
                        ? { background: palette.accent, color: palette.accentText }
                        : {
                            background: palette.idleSurface,
                            color: palette.color,
                            boxShadow: isHighlighted
                              ? `0 0 0 2px ${palette.success}`
                              : 'none',
                            transition: 'box-shadow 0.25s ease',
                          }
                    }
                    className={
                      m.role === 'user'
                        ? 'whitespace-pre-wrap text-[12.5px] font-medium leading-[1.48] rounded-[18px] px-3.5 py-2.5'
                        : 'text-[12.5px] font-normal leading-[1.52] rounded-[16px] px-4 py-3'
                    }
                  >
                    {m.role === 'assistant' ? (
                      <MarkdownMessage
                        key={m.id}
                        content={m.content}
                        animate={Boolean(m.provider && (isMsgStreaming || m.stopped))}
                        paused={isMsgStreaming && runStatus === 'paused'}
                        stopped={Boolean(m.stopped)}
                        charsPerTick={3}
                        tickMs={18}
                        onProgress={() => {
                          if (autoScrollRef.current) {
                            scrollToBottom('auto');
                          }
                        }}
                        onComplete={() => handleStreamComplete(m.id)}
                      />
                    ) : (
                      m.content
                    )}
                    {!isMsgStreaming && !m.stopped && m.workflows && m.workflows.length > 0 && (
                      <div className="mt-2.5 space-y-1.5">
                        <div
                          style={{ color: palette.muted }}
                          className="text-[10px] font-semibold uppercase tracking-wider"
                        >
                          Validated Workflows
                        </div>
                        {m.workflows.map((wf) => (
                          <div
                            key={wf.workflow_id}
                            style={{
                              background: palette.background,
                              borderColor: palette.border,
                            }}
                            className="rounded-[14px] border px-2.5 py-2 text-[11px] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">
                                #{wf.rank} {wf.workflow_name}
                              </span>
                              {wf.validation.status === 'passed' ? (
                                <CheckCircle2
                                  size={13}
                                  style={{ color: palette.success }}
                                  className="shrink-0"
                                />
                              ) : wf.validation.status === 'warnings' ? (
                                <AlertTriangle
                                  size={13}
                                  style={{ color: palette.askColor }}
                                  className="shrink-0"
                                />
                              ) : (
                                <XCircle
                                  size={13}
                                  style={{ color: palette.danger }}
                                  className="shrink-0"
                                />
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {wf.steps.map((s) => (
                                <span
                                  key={s.step_id}
                                  style={{
                                    background: palette.idleSurface,
                                    color: palette.color,
                                  }}
                                  className="px-2 py-0.5 rounded-full text-[9.5px] font-medium"
                                >
                                  {s.automl_node}
                                </span>
                              ))}
                            </div>
                            <div className="pt-1 flex items-center justify-end">
                              <button
                                type="button"
                                disabled={wf.validation.status === 'failed'}
                                onClick={() => handleImplementWorkflow(wf, m)}
                                style={
                                  wf.validation.status === 'failed'
                                    ? {
                                        background: palette.idleSurface,
                                        color: palette.muted,
                                      }
                                    : wf.rank === 1
                                      ? {
                                          background: palette.accent,
                                          color: palette.accentText,
                                        }
                                      : {
                                          background: palette.background,
                                          color: palette.color,
                                          borderColor: palette.border,
                                        }
                                }
                                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[10.5px] font-semibold transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
                                  wf.rank === 1 || wf.validation.status === 'failed'
                                    ? ''
                                    : 'border hover:opacity-85'
                                }`}
                              >
                                {wf.validation.status === 'failed' ? (
                                  'Validation failed'
                                ) : (
                                  <>
                                    <span>Implement on Canvas</span>
                                    <ArrowRight size={11} />
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </BubbleContent>
                  {m.role === 'assistant' && m.provider && !isMsgStreaming && (
                    <BubbleReactions
                      align="start"
                      side="bottom"
                      className="!shadow-none border"
                    >
                      <span
                        style={{
                          background: palette.background,
                          color: palette.muted,
                        }}
                        className="inline-flex items-center gap-1 rounded-full px-1 text-[9.5px] font-medium"
                      >
                        <Sparkles size={9} style={{ color: palette.iconColor }} />
                        {m.provider === 'groq' ? 'Groq' : 'Fallback'}
                        {m.stopped
                          ? ' · stopped'
                          : m.metadataCount
                            ? ` · ${m.metadataCount} groups`
                            : ''}
                      </span>
                    </BubbleReactions>
                  )}
                </Bubble>
                </div>
                );
              })}
            </BubbleGroup>

            {runStatus !== 'idle' && (
              <div ref={cardWrapRef} className="w-full pt-0.5 flex justify-start">
                <div style={{ width: Math.ceil(260 * cardScale), maxWidth: '100%' }}>
                  <RunCard
                    steps={runSteps}
                    status={runStatus}
                    current={currentStepId}
                    result={runResult}
                    size={cardScale}
                    maxRows={4}
                    title="Groq analysis run"
                    labels={{
                      idle: 'Ready to analyze',
                      finished: 'Finished',
                      stopped: 'Stopped',
                      review: 'View reply',
                      rerun: 'Run again',
                    }}
                    onPause={handlePause}
                    onResume={handleResume}
                    onStop={handleStop}
                    onReview={handleReview}
                    onRerun={() => {
                      if (lastUserPrompt) void sendPrompt(lastUserPrompt);
                    }}
                    background={palette.background}
                    border={palette.border}
                    surface={palette.surface}
                    idleSurface={palette.idleSurface}
                    color={palette.color}
                    muted={palette.muted}
                    iconColor={palette.iconColor}
                    accent={palette.accent}
                    accentText={palette.accentText}
                    secondary={palette.secondary}
                    danger={palette.danger}
                    dangerSurface={palette.dangerSurface}
                    askSurface={palette.askSurface}
                    askColor={palette.askColor}
                    success={palette.success}
                    successText={palette.successText}
                    font={RUN_FONT}
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                ref={errorRef}
                style={{
                  background: palette.dangerSurface,
                  color: palette.danger,
                }}
                className="flex items-center gap-2 rounded-[16px] px-3.5 py-2.5 text-[12px] font-medium"
              >
                <AlertCircle size={14} className="shrink-0" />
                <span className="break-words">{error}</span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {showScrollBottom && (
            <button
              type="button"
              onClick={handleJumpToLatest}
              aria-label="Scroll to latest message"
              style={{
                background: palette.background,
                color: palette.color,
                borderColor: palette.border,
                boxShadow: '0 4px 12px rgba(0,0,0,0.14)',
              }}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 h-7 px-3 rounded-full border text-[11px] font-semibold hover:opacity-90 active:scale-95 transition-all"
            >
              <ArrowDown size={12} />
              <span>{streamingMsgId ? 'Follow stream' : 'Latest'}</span>
            </button>
          )}
          </div>

          {/* Quick Prompt Pills & Composer */}
          <div
            style={{
              background: isDark ? '#1d1c19' : '#f7f6f3',
              borderColor: palette.border,
            }}
            className="px-4 py-3 border-t space-y-2.5 shrink-0"
          >
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading || streamingMsgId !== null}
                  onClick={() => void sendPrompt(q)}
                  style={{
                    background: palette.background,
                    color: palette.color,
                    borderColor: palette.border,
                  }}
                  className="h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:opacity-80 active:scale-95 transition-all disabled:opacity-45"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendPrompt(draft);
              }}
              style={{
                background: palette.background,
                borderColor: palette.border,
              }}
              className="flex items-center gap-1.5 rounded-xl border p-1 pl-3"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask about this dataset…"
                aria-label="Ask AI Assistant"
                disabled={loading || streamingMsgId !== null}
                style={{ color: palette.color }}
                className="flex-1 bg-transparent border-0 p-0 text-[12.5px] font-medium placeholder:opacity-55 focus:outline-none focus:ring-0 focus:shadow-none"
              />
              <button
                type="submit"
                disabled={!draft.trim() || loading || streamingMsgId !== null}
                aria-label="Send message"
                style={{
                  background: palette.accent,
                  color: palette.accentText,
                }}
                className="h-8 w-8 shrink-0 rounded-lg flex items-center justify-center active:scale-95 transition-transform disabled:opacity-35"
              >
                <Send size={13} />
              </button>
            </form>
          </div>
        </aside>
      )}
    </>
  );
};
