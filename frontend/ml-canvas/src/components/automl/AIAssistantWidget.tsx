import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from '@/components/ui/bubble';
import { RunCard, RunCardStatus, RunCardStep } from '@/components/ui/run-card';
import { DatasetService } from '../../core/api/datasets';
import {
  AIChatResponse,
  RecommendationService,
  RecommendationStatus,
  WorkflowCandidate,
} from '../../core/api/recommendations';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: 'groq' | 'deterministic_fallback';
  modelId?: string;
  workflows?: WorkflowCandidate[];
  metadataCount?: number;
}

const ANALYSIS_STEPS: RunCardStep[] = [
  { id: 'extract', title: 'Extracting full metadata', icon: 'search' },
  { id: 'knn', title: 'Matching similar datasets', icon: 'spark' },
  { id: 'validate', title: 'Validating leakage & rules', icon: 'lock' },
  { id: 'explain', title: 'Generating Groq response', icon: 'chat' },
];

const QUICK_PROMPTS = [
  'Check data quality & cleaning steps',
  'Recommend top workflows',
  'Best model & validation strategy',
];

const STEP_ADVANCE_MS = 450;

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

/** Floating bottom-right Groq AI chat assistant with Bubble UI and animated RunCard progress. */
export const AIAssistantWidget: React.FC = () => {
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
        'Select a dataset and ask anything about data quality, cleaning, feature engineering, pipelines, or model choices. I send full dataset metadata to Groq AI for grounded answers.',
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
  const stepStartRef = useRef<number>(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const cardWrapRef = useRef<HTMLDivElement | null>(null);
  const [cardScale, setCardScale] = useState(1.18);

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
    if (!open || !activeDatasetId) return;
    DatasetService.getProfile(activeDatasetId)
      .then((profile) => {
        const cols = profile.columns.map((c) => c.name);
        setColumns(cols);
        setTarget(cols[cols.length - 1] ?? '');
      })
      .catch(() => setColumns([]));
  }, [open, activeDatasetId]);

  useEffect(() => {
    const el = cardWrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setCardScale(Math.max(0.92, Math.min(1.36, (w - 4) / 260)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, runStatus]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, runStatus]);

  useEffect(() => {
    if (runStatus !== 'running' || !loading) return;
    if (activeStepIdx >= ANALYSIS_STEPS.length - 1) return;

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
    if (!text || loading) return;

    const runId = ++runIdRef.current;
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: text }]);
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
      });
      if (runIdRef.current !== runId) return;

      const finalElapsed = Math.max(
        0.1,
        Math.round(((performance.now() - stepStartRef.current) / 1000) * 10) / 10,
      );
      setRunSteps((prev) =>
        prev.map((s) =>
          s.state === 'done'
            ? s
            : { ...s, state: 'done', duration: s.state === 'running' ? finalElapsed : 0.1 },
        ),
      );
      setRunResult(
        resp.provider === 'groq'
          ? `${resp.workflows.length ? `${resp.workflows.length} workflows` : 'ready'}`
          : 'fallback',
      );
      setRunStatus('finished');

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: resp.reply,
          provider: resp.provider,
          modelId: resp.model_id,
          workflows: resp.workflows.slice(0, 3),
          metadataCount: resp.metadata_fields_sent.length,
        },
      ]);
    } catch (err) {
      if (runIdRef.current !== runId) return;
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
        setLoading(false);
      }
    }
  };

  const handlePause = () => setRunStatus('paused');
  const handleResume = () => {
    if (!loading) return;
    stepStartRef.current = performance.now();
    setRunStatus('running');
  };
  const handleStop = () => {
    runIdRef.current += 1;
    setLoading(false);
    setRunSteps((prev) => prev.map((s) => (s.state === 'running' ? { ...s, state: 'pending' } : s)));
    setRunStatus('stopped');
  };
  const handleReview = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };
  const handleClear = () => {
    runIdRef.current += 1;
    setLoading(false);
    setRunStatus('idle');
    setError(null);
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: 'Conversation cleared. Select a dataset and ask a question to analyze it with Groq AI.',
      },
    ]);
  };

  const lastUserPrompt = [...messages].reverse().find((m) => m.role === 'user')?.content;

  const cardThemeProps = isDark
    ? {
        background: '#0f172a',
        border: '#334155',
        surface: '#1e293b',
        idleSurface: '#1e293b',
        color: '#f1f5f9',
        muted: '#94a3b8',
        iconColor: '#94a3b8',
        accent: '#2563a6',
        accentText: '#ffffff',
        secondary: '#1e293b',
        danger: '#f87171',
        dangerSurface: '#450a0a',
        askSurface: '#431407',
        askColor: '#fb923c',
        success: '#15803d',
        successText: '#ffffff',
      }
    : {
        background: '#ffffff',
        border: '#e5e7eb',
        surface: '#eaf1f8',
        idleSurface: '#f1f5f9',
        color: '#1f2937',
        muted: '#64748b',
        iconColor: '#64748b',
        accent: '#2563a6',
        accentText: '#ffffff',
        secondary: '#f1f5f9',
        danger: '#b91c1c',
        dangerSurface: '#fef2f2',
        askSurface: '#fff7ed',
        askColor: '#b45309',
        success: '#15803d',
        successText: '#ffffff',
      };

  const currentStepId = ANALYSIS_STEPS[activeStepIdx]?.id;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="fixed bottom-5 right-5 z-40 h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 flex items-center justify-center transition-colors focus-ring"
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
        title="AI Assistant (Groq)"
      >
        {open ? <X size={20} /> : <Bot size={22} />}
      </button>

      {open && (
        <aside
          role="dialog"
          aria-label="AI Assistant"
          className="fixed bottom-20 right-5 z-40 w-[min(440px,calc(100vw-2rem))] h-[min(660px,calc(100vh-7rem))] rounded-xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-border bg-muted/40 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="p-1.5 rounded-md bg-primary/10 text-primary shrink-0">
                <Bot size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-foreground truncate">AutoML AI Chat</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {status?.groq_configured
                    ? `Groq (${status.groq_model ?? status.reasoning_engine}) · Gower KNN`
                    : 'Groq fallback · Gower KNN'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClear}
                className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted"
                aria-label="Clear chat"
                title="Clear chat"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted"
                aria-label="Close panel"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Dataset context strip */}
          <div className="px-3.5 py-2.5 border-b border-border bg-background/60 shrink-0 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ai-ds" className="sr-only">Dataset</label>
                <select
                  id="ai-ds"
                  value={activeDatasetId ?? ''}
                  onChange={(e) => setActiveDataset(e.target.value || null)}
                  className="w-full h-8 pl-2.5 pr-8 rounded-md border border-border bg-background text-[11px]"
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
              <div>
                <label htmlFor="ai-target" className="sr-only">Target Column</label>
                <select
                  id="ai-target"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="w-full h-8 pl-2.5 pr-8 rounded-md border border-border bg-background text-[11px]"
                >
                  <option value="">Target: auto/none</option>
                  {columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck size={12} className="text-emerald-600" />
                {status ? `${status.knowledge_base_size} KB datasets · Full metadata sent` : 'Ready'}
              </span>
              <span className="font-mono">
                {status?.groq_configured ? 'Groq live' : 'Fallback'}
              </span>
            </div>
          </div>

          {/* Chat messages using Bubble */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4">
            <BubbleGroup speed="fast" className="gap-3">
              {messages.map((m) => (
                <Bubble
                  key={m.id}
                  align={m.role === 'user' ? 'end' : 'start'}
                  variant={m.role === 'user' ? 'default' : 'muted'}
                >
                  <BubbleContent className="whitespace-pre-wrap leading-relaxed text-[12.5px]">
                    {m.content}
                    {m.workflows && m.workflows.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-border/60 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Validated KNN Workflows
                        </div>
                        {m.workflows.map((wf) => (
                          <div
                            key={wf.workflow_id}
                            className="rounded-md border border-border bg-card px-2.5 py-1.5 text-[11px] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-foreground truncate">
                                #{wf.rank} {wf.workflow_name}
                              </span>
                              {wf.validation.status === 'passed' ? (
                                <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                              ) : wf.validation.status === 'warnings' ? (
                                <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                              ) : (
                                <XCircle size={13} className="text-red-600 shrink-0" />
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {wf.steps.map((s) => (
                                <span
                                  key={s.step_id}
                                  className="px-1 py-0.5 rounded bg-muted font-mono text-[9.5px] text-foreground"
                                >
                                  {s.automl_node}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </BubbleContent>
                  {m.role === 'assistant' && m.provider && (
                    <BubbleReactions align="start" side="bottom">
                      <Sparkles size={10} className="text-primary" />
                      <span>
                        {m.provider === 'groq' ? 'Groq' : 'Fallback'}
                        {m.metadataCount ? ` · ${m.metadataCount} meta groups` : ''}
                      </span>
                    </BubbleReactions>
                  )}
                </Bubble>
              ))}
            </BubbleGroup>

            {runStatus !== 'idle' && (
              <div ref={cardWrapRef} className="w-full pt-2">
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
                  {...cardThemeProps}
                />
              </div>
            )}

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:border-red-800 dark:text-red-300">
                {error}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Quick prompts & composer */}
          <div className="border-t border-border bg-background/80 p-3 space-y-2 shrink-0">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(q)}
                  className="px-2 py-1 rounded-full border border-border bg-card text-[10.5px] text-foreground hover:bg-accent hover:border-primary/40 transition-colors disabled:opacity-50"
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
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask Groq about this dataset…"
                aria-label="Ask AI Assistant"
                disabled={loading}
                className="flex-1 h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <button
                type="submit"
                disabled={!draft.trim() || loading}
                aria-label="Send message"
                className="h-9 w-9 shrink-0 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center transition-colors"
              >
                <Send size={15} />
              </button>
            </form>
          </div>
        </aside>
      )}
    </>
  );
};
