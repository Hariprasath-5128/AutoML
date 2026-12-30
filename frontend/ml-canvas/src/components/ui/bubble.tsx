'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

export type BubbleVariant =
  | 'default'
  | 'secondary'
  | 'muted'
  | 'tinted'
  | 'outline'
  | 'ghost'
  | 'destructive';

export type BubbleAlign = 'start' | 'end';

/** `"fast"` (0.6×), `"normal"` (1×), `"slow"` (1.4×), or any multiplier. */
export type BubbleSpeed = 'fast' | 'normal' | 'slow' | number;

const SPEED_PRESETS = { fast: 0.6, normal: 1, slow: 1.4 } as const;

function resolveSpeed(speed: BubbleSpeed | undefined): number {
  if (speed === undefined) return 1;
  return typeof speed === 'number' ? speed : SPEED_PRESETS[speed];
}

const BubbleContext = React.createContext<{ variant: BubbleVariant; align: BubbleAlign }>({
  variant: 'default',
  align: 'start',
});

const VARIANT_CONTENT_CLASSES: Record<BubbleVariant, string> = {
  default:
    'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_2px_rgba(0,0,0,0.12)]',
  secondary: 'bg-secondary text-secondary-foreground',
  muted:
    'bg-muted text-foreground shadow-[inset_0_0_0_1px_rgba(0,0,0,0.04)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]',
  tinted:
    'bg-primary/10 text-foreground dark:bg-sky-950/60 dark:text-slate-100',
  outline:
    'bg-background text-foreground shadow-[0_0_0_1px_rgba(0,0,0,0.09),0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.12)]',
  ghost: 'max-w-full rounded-none bg-transparent p-0 text-foreground',
  destructive: 'bg-destructive/10 text-destructive dark:bg-destructive/20',
};

export interface BubbleGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  speed?: BubbleSpeed | undefined;
}

export function BubbleGroup({ className, children, ...props }: BubbleGroupProps) {
  return (
    <div
      data-slot="bubble-group"
      className={cn(
        'flex min-w-0 flex-col gap-1.5',
        // Tuck inner corners between consecutive bubbles from the same side
        '[&>[data-align=start]:not(:first-child)>[data-slot=bubble-content]]:rounded-tl-[4px]',
        '[&>[data-align=start]:not(:last-child)>[data-slot=bubble-content]]:rounded-bl-[4px]',
        '[&>[data-align=end]:not(:first-child)>[data-slot=bubble-content]]:rounded-tr-[4px]',
        '[&>[data-align=end]:not(:last-child)>[data-slot=bubble-content]]:rounded-br-[4px]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface BubbleProps {
  variant?: BubbleVariant | undefined;
  align?: BubbleAlign | undefined;
  speed?: BubbleSpeed | undefined;
  className?: string | undefined;
  children?: React.ReactNode | undefined;
}

export function Bubble({
  variant = 'default',
  align = 'start',
  speed,
  className,
  children,
}: BubbleProps) {
  const s = resolveSpeed(speed);
  return (
    <BubbleContext.Provider value={{ variant, align }}>
      <motion.div
        data-slot="bubble"
        data-variant={variant}
        data-align={align}
        initial={{ opacity: 0, y: 8, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28 * s, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          'group/bubble relative flex w-fit max-w-[88%] min-w-0 flex-col gap-1',
          align === 'end'
            ? 'self-end origin-bottom-right'
            : 'self-start origin-bottom-left',
          className,
        )}
      >
        {children}
      </motion.div>
    </BubbleContext.Provider>
  );
}

export interface BubbleContentProps extends React.HTMLAttributes<HTMLDivElement> {}

export function BubbleContent({ className, children, ...props }: BubbleContentProps) {
  const { variant, align } = React.useContext(BubbleContext);
  return (
    <div
      data-slot="bubble-content"
      className={cn(
        'w-fit max-w-full min-w-0 overflow-hidden rounded-[18px] px-3.5 py-2 text-[13px] leading-[1.45] break-words',
        align === 'start' ? 'rounded-bl-[4px]' : 'self-end rounded-br-[4px]',
        VARIANT_CONTENT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface BubbleReactionsProps {
  side?: 'top' | 'bottom' | undefined;
  align?: BubbleAlign | undefined;
  className?: string | undefined;
  children?: React.ReactNode | undefined;
}

export function BubbleReactions({
  side = 'bottom',
  align = 'end',
  className,
  children,
}: BubbleReactionsProps) {
  return (
    <motion.div
      data-slot="bubble-reactions"
      data-side={side}
      data-align={align}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.22, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'absolute z-10 flex h-5 w-fit shrink-0 items-center justify-center gap-1 rounded-full bg-background px-1.5 text-[10px] leading-none tabular-nums text-muted-foreground',
        'shadow-[0_0_0_2px_var(--card,#ffffff),0_0_0_3px_rgba(0,0,0,0.06),0_2px_5px_-1px_rgba(0,0,0,0.12)]',
        'dark:bg-slate-800 dark:shadow-[0_0_0_2px_var(--card,#0f172a),0_0_0_3px_rgba(255,255,255,0.08),0_2px_6px_-1px_rgba(0,0,0,0.5)]',
        side === 'bottom' ? 'bottom-0 translate-y-2/3' : 'top-0 -translate-y-2/3',
        align === 'end' ? 'end-2' : 'start-2',
        className,
      )}
    >
      {children}
    </motion.div>
  );
}

export default Bubble;
