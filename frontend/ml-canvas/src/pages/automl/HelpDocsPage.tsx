import React from 'react';
import { PageHeader } from '../../components/automl/PageHeader';

const WORKFLOW_STEPS = [
  { step: '1', title: 'Upload Dataset', detail: 'Import CSV, Excel, JSON, or Parquet datasets in Data Sources.' },
  { step: '2', title: 'Explore Data', detail: 'Inspect distributions, missing values, correlations, and alerts in Data Explorer.' },
  { step: '3', title: 'Clean & Transform', detail: 'Stage missing-value, duplicate, outlier, scaling, and encoding steps safely.' },
  { step: '4', title: 'Engineer Features', detail: 'Define formulas, check syntax, and track column lineage in Feature Engineering.' },
  { step: '5', title: 'Build Pipeline', detail: 'Assemble leakage-safe branching workflows and preview nodes in Pipeline Builder.' },
  { step: '6', title: 'Get Recommendations', detail: 'Review a concise shortlist of suitable models based on your dataset profile.' },
  { step: '7', title: 'Train & Evaluate', detail: 'Execute training/tuning jobs and compare metrics in Experiments.' },
  { step: '8', title: 'Register & Export', detail: 'Save model versions, artifacts, and deployable exports in Model Registry.' },
];

/** Help, workflow guide, and keyboard shortcuts. */
export const HelpDocsPage: React.FC = () => (
  <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
    <PageHeader
      section="System"
      title="Help & Documentation"
      description="Quick guide to the AutoML workflow and keyboard shortcuts."
    />

    <section className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="px-5 py-3 border-b border-border bg-muted/40">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          End-to-End AutoML Workflow
        </h2>
      </div>
      <ol className="divide-y divide-border">
        {WORKFLOW_STEPS.map((s) => (
          <li key={s.step} className="px-5 py-3 flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-accent text-primary text-xs font-semibold flex items-center justify-center shrink-0">
              {s.step}
            </span>
            <div>
              <div className="text-sm font-medium text-foreground">{s.title}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{s.detail}</div>
            </div>
          </li>
        ))}
      </ol>
    </section>

    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="text-sm font-semibold text-foreground mb-3">Keyboard Shortcuts</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div className="flex items-center justify-between border border-border rounded px-3 py-2">
          <span className="text-muted-foreground">Open Command Palette</span>
          <kbd className="font-mono px-1.5 py-0.5 rounded bg-muted border border-border">Ctrl+K</kbd>
        </div>
        <div className="flex items-center justify-between border border-border rounded px-3 py-2">
          <span className="text-muted-foreground">Close modal / palette</span>
          <kbd className="font-mono px-1.5 py-0.5 rounded bg-muted border border-border">Esc</kbd>
        </div>
      </div>
    </section>
  </div>
);
