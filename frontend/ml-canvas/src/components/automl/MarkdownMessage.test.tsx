import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkdownMessage } from './MarkdownMessage';

describe('MarkdownMessage', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('streams markdown progressively and invokes onComplete once finished', () => {
    vi.useFakeTimers();
    const onProgress = vi.fn();
    const onComplete = vi.fn();
    const text = '### Summary\n**Clean** data with `0` nulls.';

    const { container } = render(
      <MarkdownMessage
        content={text}
        animate
        charsPerTick={5}
        tickMs={20}
        onProgress={onProgress}
        onComplete={onComplete}
      />,
    );

    // Starts empty before first tick so streaming effect is clearly visible
    expect(container.textContent).toBe('');
    expect(onComplete).not.toHaveBeenCalled();

    // Midway through generation — partial content only
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(container.textContent?.length).toBeGreaterThan(0);
    expect(container.textContent?.length).toBeLessThan(text.length);
    expect(onComplete).not.toHaveBeenCalled();

    // Finish stream
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('Clean')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(onProgress).toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('renders formatted blocks safely without HTML injection', () => {
    const content = [
      '### Heading',
      '* **Item A:** value `x`',
      '   * Nested detail',
      '1. First step',
      '<script>alert(1)</script>',
    ].join('\n');

    const { container } = render(<MarkdownMessage content={content} animate={false} />);

    expect(screen.getByText('Heading')).toBeInTheDocument();
    expect(screen.getByText('Item A:')).toBeInTheDocument();
    expect(screen.getByText('x').tagName).toBe('CODE');
    expect(screen.getByText('Nested detail')).toBeInTheDocument();
    expect(screen.getByText('1.')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
  });

  it('shows full text immediately and fires onComplete under prefers-reduced-motion', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const onComplete = vi.fn();
    render(<MarkdownMessage content="Instant reply" animate onComplete={onComplete} />);

    expect(screen.getByText('Instant reply')).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
