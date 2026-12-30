import React, { memo, useId, forwardRef } from 'react';
import { motion, LazyMotion, domAnimation, type Variants } from 'framer-motion';
import { cn } from '@/lib/utils';

type EmptyStateTheme = 'light' | 'dark' | 'neutral';
type EmptyStateVariant = 'default' | 'subtle' | 'error';
type EmptyStateSize = 'sm' | 'default' | 'lg';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  disabled?: boolean | undefined;
  icon?: React.ReactNode | undefined;
}

export interface EmptyStateProps {
  title: string;
  description?: React.ReactNode | undefined;
  icons?: [React.ReactNode, React.ReactNode, React.ReactNode] | React.ReactNode[] | undefined;
  action?: EmptyStateAction | undefined;
  children?: React.ReactNode | undefined;
  variant?: EmptyStateVariant | undefined;
  size?: EmptyStateSize | undefined;
  theme?: EmptyStateTheme | undefined;
  isIconAnimated?: boolean | undefined;
  className?: string | undefined;
  onDragEnter?: React.DragEventHandler<HTMLElement> | undefined;
  onDragLeave?: React.DragEventHandler<HTMLElement> | undefined;
  onDragOver?: React.DragEventHandler<HTMLElement> | undefined;
  onDrop?: React.DragEventHandler<HTMLElement> | undefined;
}

const ICON_VARIANTS: Record<'left' | 'center' | 'right', Variants> = {
  left: {
    initial: { scale: 0.8, opacity: 0, x: 0, y: 0, rotate: 0 },
    animate: {
      scale: 1,
      opacity: 1,
      x: 0,
      y: 0,
      rotate: -6,
      transition: { duration: 0.4, delay: 0.1 },
    },
    hover: {
      x: -22,
      y: -5,
      rotate: -15,
      scale: 1.1,
      transition: { duration: 0.2 },
    },
  },
  center: {
    initial: { scale: 0.8, opacity: 0 },
    animate: {
      scale: 1,
      opacity: 1,
      transition: { duration: 0.4, delay: 0.2 },
    },
    hover: { y: -10, scale: 1.15, transition: { duration: 0.2 } },
  },
  right: {
    initial: { scale: 0.8, opacity: 0, x: 0, y: 0, rotate: 0 },
    animate: {
      scale: 1,
      opacity: 1,
      x: 0,
      y: 0,
      rotate: 6,
      transition: { duration: 0.4, delay: 0.3 },
    },
    hover: {
      x: 22,
      y: -5,
      rotate: 15,
      scale: 1.1,
      transition: { duration: 0.2 },
    },
  },
};

const CONTENT_VARIANTS: Variants = {
  initial: { y: 20, opacity: 0 },
  animate: { y: 0, opacity: 1, transition: { duration: 0.4, delay: 0.2 } },
};

const BUTTON_VARIANTS: Variants = {
  initial: { y: 20, opacity: 0 },
  animate: { y: 0, opacity: 1, transition: { duration: 0.4, delay: 0.3 } },
};

interface IconContainerProps {
  children: React.ReactNode;
  variant: 'left' | 'center' | 'right';
  className?: string;
  theme: EmptyStateTheme;
}

const IconContainer = memo(({ children, variant, className = '', theme }: IconContainerProps) => (
  <motion.div
    variants={ICON_VARIANTS[variant]}
    className={cn(
      'w-12 h-12 rounded-xl flex items-center justify-center relative shadow-lg transition-all duration-300',
      theme === 'dark' &&
        'bg-neutral-800 border border-neutral-700 group-hover:shadow-xl group-hover:border-neutral-600',
      theme === 'neutral' &&
        'bg-stone-100 border border-stone-200 group-hover:shadow-xl group-hover:border-stone-300',
      theme === 'light' &&
        'bg-white border border-gray-200 group-hover:shadow-xl group-hover:border-gray-300',
      className,
    )}
  >
    <div
      className={cn(
        'text-sm transition-colors duration-300',
        theme === 'dark' && 'text-neutral-400 group-hover:text-neutral-200',
        theme === 'neutral' && 'text-stone-500 group-hover:text-stone-700',
        theme === 'light' && 'text-gray-500 group-hover:text-gray-700',
      )}
    >
      {children}
    </div>
  </motion.div>
));
IconContainer.displayName = 'IconContainer';

const MultiIconDisplay = memo(
  ({ icons, theme }: { icons: React.ReactNode[]; theme: EmptyStateTheme }) => {
    if (icons.length < 3) return null;
    return (
      <div className="flex justify-center isolate relative">
        <IconContainer variant="left" className="left-2 top-1 z-10" theme={theme}>
          {icons[0]}
        </IconContainer>
        <IconContainer variant="center" className="z-20" theme={theme}>
          {icons[1]}
        </IconContainer>
        <IconContainer variant="right" className="right-2 top-1 z-10" theme={theme}>
          {icons[2]}
        </IconContainer>
      </div>
    );
  },
);
MultiIconDisplay.displayName = 'MultiIconDisplay';

const Background = () => (
  <div
    aria-hidden="true"
    className="absolute inset-0 opacity-0 group-hover:opacity-[0.02] transition-opacity duration-500 pointer-events-none"
    style={{
      backgroundImage: 'radial-gradient(circle at 2px 2px, currentColor 1px, transparent 1px)',
      backgroundSize: '24px 24px',
    }}
  />
);

const SIZE_CLASSES: Record<EmptyStateSize, string> = {
  sm: 'p-6',
  default: 'p-8',
  lg: 'p-12',
};

const VARIANT_CLASSES: Record<EmptyStateVariant, Record<EmptyStateTheme, string>> = {
  default: {
    light:
      'bg-white border-dashed border-2 border-gray-300 hover:border-gray-400 hover:bg-gray-50/50',
    dark: 'bg-neutral-900 border-dashed border-2 border-neutral-700 hover:border-neutral-600 hover:bg-neutral-800/50',
    neutral:
      'bg-stone-50 border-dashed border-2 border-stone-300 hover:border-stone-400 hover:bg-stone-100/50',
  },
  subtle: {
    light: 'bg-white border border-transparent hover:bg-gray-50/30',
    dark: 'bg-neutral-900 border border-transparent hover:bg-neutral-800/30',
    neutral: 'bg-stone-50 border border-transparent hover:bg-stone-100/30',
  },
  error: {
    light: 'bg-red-50/50 border border-red-200 hover:bg-red-50/80',
    dark: 'bg-red-950/50 border border-red-800 hover:bg-red-950/80',
    neutral: 'bg-red-50/50 border border-red-300 hover:bg-red-50/80',
  },
};

const TITLE_SIZE: Record<EmptyStateSize, string> = {
  sm: 'text-base',
  default: 'text-lg',
  lg: 'text-xl',
};

const DESC_SIZE: Record<EmptyStateSize, string> = {
  sm: 'text-xs',
  default: 'text-sm',
  lg: 'text-base',
};

const TITLE_COLOR: Record<EmptyStateTheme, string> = {
  light: 'text-gray-900',
  dark: 'text-neutral-100',
  neutral: 'text-stone-900',
};

const DESC_COLOR: Record<EmptyStateTheme, string> = {
  light: 'text-gray-600',
  dark: 'text-neutral-400',
  neutral: 'text-stone-600',
};

const BUTTON_SIZE: Record<EmptyStateSize, string> = {
  sm: 'text-xs px-3 py-1.5',
  default: 'text-sm px-4 py-2',
  lg: 'text-base px-6 py-3',
};

const BUTTON_THEME: Record<EmptyStateTheme, string> = {
  light: 'border-gray-300 bg-white hover:bg-gray-50 text-gray-700',
  dark: 'border-neutral-600 bg-neutral-800 hover:bg-neutral-700 text-neutral-200',
  neutral: 'border-stone-300 bg-stone-100 hover:bg-stone-200 text-stone-700',
};

export const EmptyState = forwardRef<HTMLElement, EmptyStateProps>(
  (
    {
      title,
      description,
      icons,
      action,
      children,
      variant = 'default',
      size = 'default',
      theme = 'light',
      isIconAnimated = true,
      className = '',
      onDragEnter,
      onDragLeave,
      onDragOver,
      onDrop,
    },
    ref,
  ) => {
    const titleId = useId();
    const descriptionId = useId();

    return (
      <LazyMotion features={domAnimation}>
        <motion.section
          ref={ref}
          role="region"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          onDragEnter={onDragEnter}
          onDragLeave={onDragLeave}
          onDragOver={onDragOver}
          onDrop={onDrop}
          className={cn(
            'group transition-all duration-300 rounded-xl relative overflow-hidden text-center flex flex-col items-center justify-center',
            SIZE_CLASSES[size],
            VARIANT_CLASSES[variant][theme],
            className,
          )}
          initial="initial"
          animate="animate"
          whileHover={isIconAnimated ? 'hover' : 'animate'}
        >
          <Background />
          <div className="relative z-10 flex flex-col items-center w-full">
            {icons && icons.length >= 3 && (
              <div className="mb-6">
                <MultiIconDisplay icons={icons} theme={theme} />
              </div>
            )}

            <motion.div variants={CONTENT_VARIANTS} className="space-y-2 mb-5">
              <h2
                id={titleId}
                className={cn(
                  TITLE_SIZE[size],
                  TITLE_COLOR[theme],
                  'font-semibold transition-colors duration-200',
                )}
              >
                {title}
              </h2>
              {description && (
                <div
                  id={descriptionId}
                  className={cn(
                    DESC_SIZE[size],
                    DESC_COLOR[theme],
                    'max-w-md mx-auto leading-relaxed transition-colors duration-200',
                  )}
                >
                  {description}
                </div>
              )}
            </motion.div>

            {action && (
              <motion.div variants={BUTTON_VARIANTS}>
                <motion.button
                  type="button"
                  onClick={action.onClick}
                  disabled={action.disabled}
                  className={cn(
                    'inline-flex items-center gap-2 border rounded-md font-medium shadow-sm hover:shadow-md transition-all duration-200 relative overflow-hidden group/button disabled:opacity-50 disabled:cursor-not-allowed',
                    BUTTON_SIZE[size],
                    BUTTON_THEME[theme],
                  )}
                  whileTap={{ scale: 0.98 }}
                >
                  {action.icon && <span className="inline-flex shrink-0">{action.icon}</span>}
                  <span className="relative z-10">{action.label}</span>
                </motion.button>
              </motion.div>
            )}

            {children}
          </div>
        </motion.section>
      </LazyMotion>
    );
  },
);
EmptyState.displayName = 'EmptyState';

export default EmptyState;
