import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, CornerDownLeft } from 'lucide-react';
import { ALL_NAV_ITEMS, NAV_GROUPS } from './navigation';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

/** Keyboard-accessible Ctrl+K command palette for jumping across AutoML pages. */
export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const withGroup = ALL_NAV_ITEMS.map((item) => {
      const group = NAV_GROUPS.find((g) => g.items.some((i) => i.to === item.to));
      return { ...item, groupTitle: group?.title ?? 'System' };
    });
    if (!q) return withGroup;
    return withGroup.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.groupTitle.toLowerCase().includes(q) ||
        (item.keywords ?? '').toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const goTo = (to: string) => {
    navigate(to);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      goTo(items[selectedIndex].to);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-20 px-4">
      <button
        type="button"
        aria-label="Close command palette backdrop"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
        tabIndex={-1}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative w-full max-w-lg rounded-lg border border-border bg-card shadow-lg overflow-hidden"
      >
        <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <Search size={16} className="text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Jump to a page or workspace…"
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-muted-foreground hover:text-foreground rounded"
            aria-label="Close command palette"
          >
            <X size={16} />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto py-1" role="listbox">
          {items.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">
              No matching pages found.
            </li>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === selectedIndex;
              return (
                <li key={item.to}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => goTo(item.to)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-left text-sm transition-colors ${
                      selected
                        ? 'bg-accent text-primary font-medium'
                        : 'text-foreground hover:bg-muted'
                    }`}
                  >
                    <Icon size={16} className="shrink-0 opacity-80" />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate">{item.label}</span>
                      <span className="block text-[11px] text-muted-foreground truncate">
                        {item.groupTitle}
                      </span>
                    </div>
                    {selected && <CornerDownLeft size={14} className="shrink-0 opacity-60" />}
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground bg-muted/40">
          <span>Use ↑↓ to navigate, Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
};
