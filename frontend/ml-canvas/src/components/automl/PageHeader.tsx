import React from 'react';

interface PageHeaderProps {
  section?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

/** Shared AutoML page header with optional section tag, description, and primary action. */
export const PageHeader: React.FC<PageHeaderProps> = ({
  section,
  title,
  description,
  actions,
}) => (
  <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4 mb-6">
    <div className="min-w-0">
      {section && (
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
          {section}
        </p>
      )}
      <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground truncate">
        {title}
      </h1>
      {description && (
        <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
          {description}
        </p>
      )}
    </div>
    {actions && (
      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {actions}
      </div>
    )}
  </header>
);
