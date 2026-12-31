import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { recoverStaleRoute } from './core/staleRoute';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { DataSources } from './pages/DataSources';
import { CanvasPage } from './pages/CanvasPage';
import { JobsPage } from './pages/Jobs';
import { ErrorLogPage } from './pages/ErrorLogPage';
import { PageSkeleton, ErrorBoundary } from './components/shared';

// Heavy / secondary pages are code-split.
const EDAPage = lazy(() => import('./pages/EDAPage').then(m => ({ default: m.EDAPage })));
const DataDriftPage = lazy(() => import('./pages/DataDriftPage').then(m => ({ default: m.DataDriftPage })));
const ModelRegistry = lazy(() => import('./pages/ModelRegistry').then(m => ({ default: m.ModelRegistry })));
const DeploymentsPage = lazy(() => import('./components/pages/DeploymentsPage').then(m => ({ default: m.DeploymentsPage })));
const SlowNodesPage = lazy(() => import('./pages/SlowNodesPage').then(m => ({ default: m.SlowNodesPage })));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage').then(m => ({ default: m.AuditLogPage })));

// AutoML pages
const ProjectsPage = lazy(() => import('./pages/automl/ProjectsPage').then(m => ({ default: m.ProjectsPage })));
const DataCleaningPage = lazy(() => import('./pages/automl/DataCleaningPage').then(m => ({ default: m.DataCleaningPage })));
const TransformationsPage = lazy(() => import('./pages/automl/TransformationsPage').then(m => ({ default: m.TransformationsPage })));
const FeatureEngineeringPage = lazy(() => import('./pages/automl/FeatureEngineeringPage').then(m => ({ default: m.FeatureEngineeringPage })));
const ModelRecommendationsPage = lazy(() => import('./pages/automl/ModelRecommendationsPage').then(m => ({ default: m.ModelRecommendationsPage })));
const TrainingEvaluationPage = lazy(() => import('./pages/automl/TrainingEvaluationPage').then(m => ({ default: m.TrainingEvaluationPage })));
const ExperimentsPage = lazy(() => import('./pages/automl/ExperimentsPage').then(m => ({ default: m.ExperimentsPage })));
const DiagnosticsPage = lazy(() => import('./pages/automl/DiagnosticsPage').then(m => ({ default: m.DiagnosticsPage })));
const SettingsPage = lazy(() => import('./pages/automl/SettingsPage').then(m => ({ default: m.SettingsPage })));
const HelpDocsPage = lazy(() => import('./pages/automl/HelpDocsPage').then(m => ({ default: m.HelpDocsPage })));

const RouteFallback = () => <PageSkeleton />;

// A failed module must not keep the next route in the same error state.
const LazyRoute = ({ children }: { children: React.ReactNode }) => (
  <ErrorBoundary
    key={useLocation().pathname}
    loadingFallback={<RouteFallback />}
    onRecover={recoverStaleRoute}
  >
    <Suspense fallback={<RouteFallback />}>{children}</Suspense>
  </ErrorBoundary>
);

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          {/* Workspace */}
          <Route index element={<Dashboard />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="projects" element={<LazyRoute><ProjectsPage /></LazyRoute>} />

          {/* 01 · Data Preparation */}
          <Route path="datasets" element={<DataSources />} />
          <Route path="data" element={<DataSources />} />
          <Route path="explore" element={<LazyRoute><EDAPage /></LazyRoute>} />
          <Route path="eda" element={<LazyRoute><EDAPage /></LazyRoute>} />
          <Route path="prepare/cleaning" element={<LazyRoute><DataCleaningPage /></LazyRoute>} />
          <Route path="prepare/transformations" element={<LazyRoute><TransformationsPage /></LazyRoute>} />
          <Route path="features" element={<LazyRoute><FeatureEngineeringPage /></LazyRoute>} />
          <Route path="pipeline" element={<CanvasPage />} />
          <Route path="canvas" element={<CanvasPage />} />

          {/* 02 · Model Training */}
          <Route path="models/recommendations" element={<LazyRoute><ModelRecommendationsPage /></LazyRoute>} />
          <Route path="models/train" element={<LazyRoute><TrainingEvaluationPage /></LazyRoute>} />
          <Route path="experiments" element={<LazyRoute><ExperimentsPage /></LazyRoute>} />
          <Route path="jobs" element={<JobsPage />} />
          <Route path="registry" element={<LazyRoute><ModelRegistry /></LazyRoute>} />

          {/* Monitoring & Management */}
          <Route path="monitoring" element={<LazyRoute><DataDriftPage /></LazyRoute>} />
          <Route path="drift" element={<LazyRoute><DataDriftPage /></LazyRoute>} />
          <Route path="activity" element={<LazyRoute><AuditLogPage /></LazyRoute>} />
          <Route path="audit" element={<LazyRoute><AuditLogPage /></LazyRoute>} />
          <Route path="diagnostics" element={<LazyRoute><DiagnosticsPage /></LazyRoute>} />
          <Route path="errors" element={<ErrorLogPage />} />
          <Route path="slow-nodes" element={<LazyRoute><SlowNodesPage /></LazyRoute>} />
          <Route path="deployments" element={<LazyRoute><DeploymentsPage /></LazyRoute>} />

          {/* System */}
          <Route path="settings" element={<LazyRoute><SettingsPage /></LazyRoute>} />
          <Route path="help" element={<LazyRoute><HelpDocsPage /></LazyRoute>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
