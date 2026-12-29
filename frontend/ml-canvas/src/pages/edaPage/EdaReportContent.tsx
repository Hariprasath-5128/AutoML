import { Loader2, RefreshCw, AlertCircle, BarChart2, Play, HelpCircle } from 'lucide-react';
import { LoadingState, ErrorState } from '../../components/shared';
import { EdaProfileContent } from './EdaProfileContent';
import type { EdaPageModel } from './useEdaPageController';

export function EdaReportContent(props: EdaPageModel) {
  const { loading, report, error, reportQuery, runAnalysis } = props;
  if (loading && !report) {
    return <LoadingState message="Analyzing dataset..." />;
  }

  if (error) {
    return (
      <ErrorState
        error={error}
        onRetry={() => reportQuery.refetch()}
      />
    );
  }

  if (!report) return <AnalysisSetup {...props} />;

  if (report.status === 'PENDING') {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-500 dark:text-gray-400">
        <Loader2 className="w-16 h-16 mb-4 animate-spin text-blue-500" />
        <p>Analysis in progress...</p>
        <p className="text-sm text-gray-400">This may take a few moments.</p>
      </div>
    );
  }

  if (report.status === 'FAILED') {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-red-500">
        <AlertCircle className="w-16 h-16 mb-4" />
        <p>Analysis Failed</p>
        <p className="text-sm text-gray-600 mt-2">{report.error_message}</p>
        <button
          onClick={() => runAnalysis()}
          className="mt-4 flex items-center px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
        >
          <RefreshCw className="w-4 h-4 mr-2" />
          Retry
        </button>
      </div>
    );
  }

  const profile = props.profileForUi;
  if (!profile) return <div>No profile data</div>;

  return <EdaProfileContent {...props} report={report} profile={profile} />;
}

function AnalysisSetup(props: EdaPageModel) {
  const { targetCol, setTargetCol, taskType, setTaskType, existingReport, loadSpecificReport, isLoadingReport, runAnalysis, analyzing } = props;
  return <>
    <div className="flex flex-col items-center justify-center min-h-[340px] px-4 py-10 text-gray-500 dark:text-gray-400">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-sm text-center">
        <BarChart2 className="w-10 h-10 mx-auto mb-3 text-muted-foreground/40" />
        <p className="text-sm font-medium text-foreground mb-1">No analysis found for this dataset.</p>
        <p className="text-xs text-muted-foreground mb-5">
          Optionally specify a target column and task type, then run profiling.
        </p>

        <div className="space-y-3 text-left">
          <div>
            <label htmlFor="eda-setup-target-column" className="block text-xs font-medium text-foreground mb-1">
              Target Column (Optional)
            </label>
            <input
              id="eda-setup-target-column"
              type="text"
              value={targetCol}
              onChange={(e) => setTargetCol(e.target.value)}
              placeholder="Target Column (Optional)"
              className="w-full h-9 px-3 text-sm border border-border rounded-md bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="eda-setup-task-type" className="block text-xs font-medium text-foreground">
                Task Type
              </label>
              <div className="group relative flex items-center">
                <HelpCircle className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
                <div className="absolute right-0 bottom-full mb-2 w-60 p-2 bg-slate-800 text-white text-xs rounded shadow-lg opacity-0 group-hover:opacity-100 transition-opacity z-50 pointer-events-none">
                  Force a specific task type. Useful for ID columns (Classification) or numeric categories (Regression).
                </div>
              </div>
            </div>
            <select
              id="eda-setup-task-type"
              value={taskType}
              onChange={(e) => setTaskType(e.target.value)}
              className="w-full h-9 px-3 pr-8 text-sm border border-border rounded-md bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">Auto-Detect Task</option>
              <option value="Classification">Classification</option>
              <option value="Regression">Regression</option>
            </select>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <button
              onClick={() => runAnalysis()}
              disabled={analyzing}
              className="w-full h-9 flex items-center justify-center px-4 text-sm font-medium action-primary rounded-md disabled:opacity-50"
            >
              {analyzing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
              {existingReport ? 'Run New Analysis' : 'Run Analysis'}
            </button>
            {existingReport && (
              <button
                onClick={() => loadSpecificReport(existingReport.id)}
                disabled={isLoadingReport}
                className="w-full h-9 flex items-center justify-center px-4 text-sm font-medium action-secondary rounded-md disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoadingReport ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                Load Existing ({new Date(existingReport.created_at).toLocaleDateString()})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  </>;
}
