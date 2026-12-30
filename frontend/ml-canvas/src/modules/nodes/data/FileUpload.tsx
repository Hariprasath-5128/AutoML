import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Upload, FileSpreadsheet, Database, AlertCircle, X } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { useUploadDataset } from '../../../core/hooks/useDatasets';
import { useUploadConfig } from '../../../core/hooks/useUploadConfig';
import { formatBytes } from '../../../core/utils/format';

// Display labels for configured extensions; unknown ones render as their
// uppercase suffix. The values themselves come exclusively from `GET /api/config`.
const EXTENSION_LABELS: Record<string, string> = {
  '.csv': 'CSV',
  '.xlsx': 'Excel',
  '.xls': 'Excel',
  '.parquet': 'Parquet',
  '.json': 'JSON',
  '.txt': 'TXT',
  '.feather': 'Feather',
};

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

interface FileUploadProps {
  onUploadComplete: (datasetId: string, datasetName: string) => void;
  onCancel: () => void;
}

export const FileUpload: React.FC<FileUploadProps> = ({ onUploadComplete, onCancel }) => {
  const isDark = useIsDarkMode();
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fileInputRef.current?.focus();
  }, []);

  const uploadMutation = useUploadDataset();
  const uploading = uploadMutation.isPending;

  const { data: uploadConfig } = useUploadConfig();
  const maxSizeBytes = uploadConfig?.max_upload_size_bytes;
  const allowedExtensions = uploadConfig?.allowed_extensions;

  const handleFiles = useCallback(
    async (file: File) => {
      setError(null);
      setProgress(0);

      if (maxSizeBytes !== undefined && file.size > maxSizeBytes) {
        setError(
          `File is too large (${formatBytes(file.size)}). Maximum size is ${formatBytes(maxSizeBytes)}.`,
        );
        return;
      }

      try {
        const response = await uploadMutation.mutateAsync({ file, onProgress: setProgress });
        onUploadComplete(response.job_id, file.name);
      } catch (err: unknown) {
        console.error('Upload failed:', err);
        setError((err as Error).message || 'Failed to upload file. Please try again.');
      }
    },
    [maxSizeBytes, uploadMutation, onUploadComplete],
  );

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragging(true);
    } else if (e.type === 'dragleave') {
      setIsDragging(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        void handleFiles(e.dataTransfer.files[0]);
      }
    },
    [handleFiles],
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      void handleFiles(e.target.files[0]);
    }
  };

  const supportedLabel = allowedExtensions
    ? `Supports ${[...new Set(allowedExtensions.map((ext) => EXTENSION_LABELS[ext] ?? ext.toUpperCase().slice(1)))].join(', ')}`
    : null;

  return (
    <div className="p-4 border rounded-lg bg-slate-50 dark:bg-slate-900 dark:border-slate-700 relative">
      <button
        type="button"
        aria-label="Close dataset upload"
        title="Close dataset upload"
        onClick={onCancel}
        className="absolute top-2.5 right-2.5 z-20 p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full text-slate-500 dark:text-slate-400 focus-ring"
      >
        <X size={16} />
      </button>

      <h3 className="font-medium mb-4 flex items-center gap-2 text-slate-900 dark:text-slate-100">
        <Upload size={18} className="text-primary dark:text-sky-400" />
        Upload New Dataset
      </h3>

      {uploading ? (
        <div className="border-2 border-dashed border-primary/40 rounded-xl p-10 text-center bg-white dark:bg-neutral-900 space-y-3">
          <div className="w-full max-w-md mx-auto bg-slate-200 dark:bg-slate-700 rounded-full h-2.5">
            <div
              className="bg-primary h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">Uploading... {progress}%</p>
        </div>
      ) : (
        <EmptyState
          theme={isDark ? 'dark' : 'light'}
          size="default"
          title="Upload a dataset"
          description={
            <>
              <p>Drag and drop your file here, or choose a file from your computer.</p>
              {supportedLabel && (
                <p className="mt-1.5 text-xs text-slate-400 dark:text-neutral-500">
                  {supportedLabel}
                </p>
              )}
            </>
          }
          icons={[
            <FileSpreadsheet key="sheet" className="h-5 w-5" />,
            <Upload key="upload" className="h-5 w-5 text-primary dark:text-sky-400" />,
            <Database key="db" className="h-5 w-5" />,
          ]}
          action={{
            label: 'Browse file',
            icon: <Upload className="h-4 w-4" />,
            onClick: () => fileInputRef.current?.click(),
          }}
          className={
            isDragging
              ? '!border-primary !bg-accent/50 dark:!border-sky-500 dark:!bg-sky-950/30'
              : ''
          }
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <label className="sr-only">
            Browse dataset file
            <input
              ref={fileInputRef}
              aria-label="Browse dataset file"
              type="file"
              className="sr-only"
              accept={allowedExtensions?.join(',') ?? ''}
              onChange={handleChange}
            />
          </label>
        </EmptyState>
      )}

      {error && (
        <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 text-sm rounded-md flex items-start gap-2">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
