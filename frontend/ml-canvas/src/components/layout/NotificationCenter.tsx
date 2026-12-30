/**
 * Bell icon + Popover notification center for the header/navbar.
 * Uses the slide-to-reveal action pattern (GripVertical -> Archive / Delete / Close)
 * powered by Popover, Card, Badge, and framer-motion, backed by `useNotificationsStore`.
 */

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  X,
  AlertTriangle,
  Info,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
  GripVertical,
  Archive,
  Trash2,
  ChevronRight,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  useNotificationsStore,
  type StoredNotification,
} from '../../core/store/useNotificationsStore';
import { useModalFocus } from '../shared/useModalFocus';
import { RunFeedback } from '../shared/RunFeedback';
import { useViewStore } from '../../core/store/useViewStore';

const formatTime = (ts: number): string => {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatDateTime = (ts: number): string => {
  const d = new Date(ts);
  return d.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

const LevelIcon: React.FC<{ level: string }> = ({ level }) => {
  const l = level.toLowerCase();
  if (l === 'success') return <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400 shrink-0" />;
  if (l === 'error') return <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />;
  if (l === 'warning' || l === 'warn') return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
  return <Info className="w-4 h-4 text-blue-500 shrink-0" />;
};

// ---------------------------------------------------------------------------
// Detail modal
// ---------------------------------------------------------------------------
const NotificationDetailModal: React.FC<{
  item: StoredNotification;
  onClose: () => void;
  onViewErrorLog: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}> = ({ item, onClose, onViewErrorLog, returnFocusRef }) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalFocus({
    isOpen: true,
    containerRef: dialogRef,
    ...(returnFocusRef ? { returnFocusRef } : {}),
  });

  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const levelColour =
    item.level.toLowerCase() === 'error'
      ? 'text-red-600 dark:text-red-400 bg-red-500/10'
      : item.level.toLowerCase().startsWith('warn')
        ? 'text-amber-700 dark:text-amber-400 bg-amber-500/10'
        : 'text-blue-600 dark:text-blue-400 bg-blue-500/10';

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close notification details backdrop"
        className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/40 backdrop-blur-[2px] cursor-default"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${item.node_type ?? 'Pipeline notification'} details`}
        className="relative w-full max-w-lg mx-4 bg-card border rounded-xl shadow-2xl flex flex-col max-h-[80vh]"
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b">
          <LevelIcon level={item.level} />
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold truncate">
              {item.node_type ?? 'Pipeline notification'}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">{formatDateTime(item.ts)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail"
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-semibold px-2 py-0.5 rounded ${levelColour}`}>
              {item.level.toUpperCase()}
            </span>
            {item.logger && (
              <span className="text-xs text-muted-foreground font-mono">{item.logger}</span>
            )}
          </div>

          <div>
            <p className="text-xs font-medium text-muted-foreground mb-1">Message</p>
            <div className="bg-muted/50 rounded-md px-3 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap font-mono">
              {item.message}
            </div>
          </div>

          <NotificationNodeInfo item={item} />
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-sm bg-secondary hover:bg-secondary/80 rounded-md transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onViewErrorLog}
            className="flex items-center gap-1.5 px-4 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors border border-red-200 dark:border-red-800"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View in Error Log
          </button>
        </div>
      </div>
    </>
  );
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export const NotificationCenter: React.FC = () => {
  const items = useNotificationsStore((s) => s.items);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);
  const dismiss = useNotificationsStore((s) => s.dismiss);
  const clear = useNotificationsStore((s) => s.clear);

  const navigate = useNavigate();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<StoredNotification | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [archivedIds, setArchivedIds] = useState<string[]>([]);
  const bellRef = useRef<HTMLButtonElement | null>(null);
  const openingModalRef = useRef(false);

  const visibleItems = items.filter((it) => !archivedIds.includes(it.id));

  useEffect(() => {
    if (open) {
      markAllRead();
    } else {
      setActiveId(null);
    }
  }, [markAllRead, open]);

  const openCanvas = (): void => {
    setOpen(false);
    useViewStore.getState().setView('canvas');
    if (location.pathname !== '/canvas') navigate('/canvas');
  };

  const handleArchive = (id: string): void => {
    setArchivedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setActiveId(null);
  };

  const handleDelete = (id: string): void => {
    dismiss(id);
    setActiveId(null);
  };

  const handleClearAll = (): void => {
    clear();
    setArchivedIds([]);
    setActiveId(null);
  };

  return (
    <>
      <span
        className="sr-only"
        aria-live="polite"
        aria-atomic="true"
        data-testid="notification-announcement"
      >
        {items.find((item) => !item.read)?.message ?? ''}
      </span>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            ref={bellRef}
            type="button"
            title="Pipeline notifications"
            aria-label={`Notifications${visibleItems.length > 0 ? ` (${visibleItems.length})` : ''}`}
            className="relative inline-flex items-center justify-center rounded-full p-2 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-ring"
          >
            <Bell className="h-4 w-4" />
            {visibleItems.length > 0 && (
              <Badge
                variant="default"
                className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 py-0 text-[10px] leading-none flex items-center justify-center"
                aria-hidden="true"
              >
                {visibleItems.length > 99 ? '99+' : visibleItems.length}
              </Badge>
            )}
          </button>
        </PopoverTrigger>

        <PopoverContent
          className="w-96 max-w-[calc(100vw-2rem)] p-0"
          align="end"
          side="bottom"
          onCloseAutoFocus={(ev) => {
            if (openingModalRef.current) {
              ev.preventDefault();
              openingModalRef.current = false;
            }
          }}
        >
          <Card className="border-none shadow-none rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border bg-muted/30">
              <span className="text-sm font-medium text-foreground">Notifications</span>
              <div className="flex items-center gap-2">
                {visibleItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Clear all
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto">
              {visibleItems.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground text-center">
                  No notifications
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {visibleItems.map((it) => {
                    const isActive = activeId === it.id;
                    const isExecution = Boolean(it.action || it.logger === 'app');

                    return (
                      <li
                        key={it.id}
                        className="flex items-center justify-between px-3.5 py-3 hover:bg-muted/50 transition overflow-hidden"
                      >
                        <motion.div
                          animate={{ x: isActive ? -36 : 0 }}
                          transition={{ duration: 0.2 }}
                          className="flex-1 min-w-0"
                        >
                          {isExecution ? (
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-foreground">
                                  <LevelIcon level={it.level} />
                                  {it.action?.type === 'jobs' ? it.action.run.label : it.level}
                                </span>
                                <span className="text-[11px] text-muted-foreground shrink-0">
                                  {formatTime(it.ts)}
                                </span>
                              </div>
                              {it.action?.type === 'jobs' ? (
                                <RunFeedback run={it.action.run} onOpen={openCanvas} />
                              ) : (
                                <>
                                  <p className="text-xs text-muted-foreground leading-relaxed break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                                    {it.message}
                                  </p>
                                  {it.action?.type === 'preview' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        openCanvas();
                                        useViewStore.getState().setResultsPanelExpanded(true);
                                        bellRef.current?.focus();
                                      }}
                                      className="rounded text-xs text-primary underline underline-offset-2 focus-ring"
                                    >
                                      Review preview results
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                openingModalRef.current = true;
                                setSelected(it);
                                setOpen(false);
                              }}
                              className="w-full min-w-0 text-left"
                            >
                              <div className="flex items-center gap-2 mb-1">
                                <LevelIcon level={it.level} />
                                <span className="font-medium text-xs text-foreground truncate">
                                  {it.node_type ?? it.level}
                                </span>
                                <span className="ml-auto text-[11px] text-muted-foreground shrink-0">
                                  {formatTime(it.ts)}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2 break-words">
                                {it.message}
                              </p>
                              {it.node_id && (
                                <p className="mt-0.5 text-[10px] text-muted-foreground font-mono truncate">
                                  {it.node_id}
                                </p>
                              )}
                            </button>
                          )}
                        </motion.div>

                        <div className="ml-2 flex items-center shrink-0">
                          {isActive ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                className="p-1 rounded-md hover:bg-muted transition-colors"
                                aria-label="Archive"
                                title="Archive"
                                onClick={() => handleArchive(it.id)}
                              >
                                <Archive className="h-4 w-4 text-muted-foreground" />
                              </button>
                              <button
                                type="button"
                                className="p-1 rounded-md hover:bg-muted transition-colors"
                                aria-label="Dismiss"
                                title="Delete"
                                onClick={() => handleDelete(it.id)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </button>
                              <button
                                type="button"
                                className="p-1 rounded-md hover:bg-muted transition-colors"
                                aria-label="Close actions"
                                title="Close actions"
                                onClick={() => setActiveId(null)}
                              >
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="p-1 rounded-md hover:bg-muted transition-colors"
                              aria-label="Notification actions"
                              title="Actions"
                              onClick={() => setActiveId(it.id)}
                            >
                              <GripVertical className="h-4 w-4 text-muted-foreground" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>
        </PopoverContent>
      </Popover>

      {selected &&
        createPortal(
          <NotificationDetailModal
            item={selected}
            onClose={() => setSelected(null)}
            onViewErrorLog={() => {
              setSelected(null);
              setOpen(false);
              navigate('/errors');
            }}
            returnFocusRef={bellRef as React.RefObject<HTMLElement | null>}
          />,
          document.body,
        )}
    </>
  );
};

/** Show the available node provenance without adding placeholders for missing fields. */
function NotificationNodeInfo({ item }: { item: StoredNotification }) {
  return (
    <>
      {(item.node_id || item.node_type) && (
        <div className="grid grid-cols-2 gap-3">
          {item.node_type && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">Node type</p>
              <p className="text-sm font-mono bg-muted/50 rounded px-2 py-1">{item.node_type}</p>
            </div>
          )}
          {item.node_id && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">Node ID</p>
              <p
                className="text-xs font-mono bg-muted/50 rounded px-2 py-1 truncate"
                title={item.node_id}
              >
                {item.node_id}
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
