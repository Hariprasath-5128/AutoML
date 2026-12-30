import type React from 'react';
import { useEffect, useRef, useState } from 'react';

function useReducedMotion(): boolean {
  const [shouldReduceMotion, setShouldReduceMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setShouldReduceMotion(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setShouldReduceMotion(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return shouldReduceMotion;
}

export interface TypewriterTextProps {
  children: string;
  className?: string | undefined;
  loop?: boolean | undefined;
  /** Milliseconds per tick (matches MarkdownMessage: 18ms). */
  speed?: number | undefined;
  /** Characters revealed per tick (matches MarkdownMessage: 3 chars/tick). */
  charsPerTick?: number | undefined;
}

const LOOP_RESTART_DELAY_MS = 1000;

export const TypewriterText: React.FC<TypewriterTextProps> = ({
  children,
  speed = 18,
  charsPerTick = 3,
  loop = false,
  className = '',
}) => {
  const [displayed, setDisplayed] = useState('');
  const index = useRef(0);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (shouldReduceMotion || !children) {
      setDisplayed(children);
      return;
    }

    setDisplayed('');
    index.current = 0;

    function type() {
      const next = Math.min(children.length, index.current + charsPerTick);
      index.current = next;
      setDisplayed(children.slice(0, next));
      if (next < children.length) {
        timeout.current = setTimeout(type, speed);
      } else if (loop) {
        timeout.current = setTimeout(() => {
          setDisplayed('');
          index.current = 0;
          type();
        }, LOOP_RESTART_DELAY_MS);
      }
    }

    type();
    return () => {
      if (timeout.current) {
        clearTimeout(timeout.current);
      }
    };
  }, [children, speed, charsPerTick, loop, shouldReduceMotion]);

  const isTyping = !shouldReduceMotion && displayed.length < children.length;

  return (
    <span className={className}>
      {displayed}
      {isTyping && (
        <span
          aria-hidden="true"
          className="inline-block h-3.5 w-1.5 ml-0.5 align-middle rounded-[1px] bg-current opacity-60 animate-pulse"
        />
      )}
    </span>
  );
};

export default TypewriterText;
