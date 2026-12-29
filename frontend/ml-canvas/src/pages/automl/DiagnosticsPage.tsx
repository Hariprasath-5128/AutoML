import React, { useState } from 'react';
import { Bug, Timer } from 'lucide-react';
import { ErrorLogPage } from '../ErrorLogPage';
import { SlowNodesPage } from '../SlowNodesPage';

/** Unified Diagnostics workspace combining Error Log and Slow Nodes performance tabs. */
export const DiagnosticsPage: React.FC = () => {
  const [tab, setTab] = useState<'errors' | 'performance'>('errors');

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-6 pt-4 border-b border-border bg-card flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('errors')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
            tab === 'errors'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Bug size={14} /> Errors
        </button>
        <button
          type="button"
          onClick={() => setTab('performance')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
            tab === 'performance'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Timer size={14} /> Performance
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        {tab === 'errors' ? <ErrorLogPage /> : <SlowNodesPage />}
      </div>
    </div>
  );
};
