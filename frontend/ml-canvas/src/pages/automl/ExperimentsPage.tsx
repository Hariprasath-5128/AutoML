import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlaskConical, GitBranch } from 'lucide-react';
import { jobsApi, JobInfo } from '../../core/api/jobs';
import { PageHeader } from '../../components/automl/PageHeader';

/** Standalone Experiments comparison page backed by real completed/active jobs from the backend. */
export const ExperimentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<JobInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'metrics' | 'parameters'>('overview');

  useEffect(() => {
    jobsApi
      .getJobs(50, 0)
      .then((res) => setJobs(Array.isArray(res) ? res : []))
      .catch(() => setJobs([]))
      .finally(() => setLoading(false));
  }, []);

  const trainingRuns = jobs.filter((j) => j.job_type === 'training' || j.job_type === 'tuning');

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <PageHeader
        section="02 · Model Training"
        title="Experiments"
        description="Compare training and tuning runs, metrics, and hyperparameter configurations across datasets."
        actions={
          <button
            type="button"
            onClick={() => navigate('/pipeline')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
          >
            <GitBranch size={15} /> New Run in Pipeline Builder
          </button>
        }
      />

      <div className="flex items-center gap-1 border-b border-border mb-4">
        {(['overview', 'metrics', 'parameters'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-xs font-medium capitalize border-b-2 transition-colors ${
              tab === t
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">Loading experiment runs…</div>
        ) : trainingRuns.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FlaskConical size={24} className="mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">No experiments recorded yet</p>
            <p className="text-xs text-muted-foreground">
              Run a training or tuning job in Pipeline Builder to compare runs here.
            </p>
          </div>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Run ID</th>
                <th className="px-4 py-3">Model</th>
                <th className="px-4 py-3">Dataset</th>
                <th className="px-4 py-3">Status</th>
                {tab === 'metrics' && <th className="px-4 py-3">Metrics</th>}
                {tab === 'parameters' && <th className="px-4 py-3">Hyperparameters</th>}
                {tab === 'overview' && <th className="px-4 py-3">Created</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {trainingRuns.map((run) => (
                <tr key={run.job_id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-primary">{run.job_id.slice(0, 10)}</td>
                  <td className="px-4 py-3 font-medium text-foreground">{run.model_type || '—'}</td>
                  <td className="px-4 py-3 text-muted-foreground">{run.dataset_name || run.dataset_id || '—'}</td>
                  <td className="px-4 py-3 capitalize">{run.status}</td>
                  {tab === 'metrics' && (
                    <td className="px-4 py-3 font-mono text-muted-foreground">
                      {run.metrics ? Object.entries(run.metrics).slice(0, 3).map(([k, v]) => `${k}: ${Number(v).toFixed(4)}`).join(' · ') : '—'}
                    </td>
                  )}
                  {tab === 'parameters' && (
                    <td className="px-4 py-3 font-mono text-muted-foreground max-w-md truncate">
                      {run.hyperparameters ? JSON.stringify(run.hyperparameters) : '—'}
                    </td>
                  )}
                  {tab === 'overview' && (
                    <td className="px-4 py-3 text-muted-foreground">
                      {run.created_at ? new Date(run.created_at).toLocaleString() : '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
