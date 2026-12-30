import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { monitoringApi } from '../core/api/monitoring';
import { useNotificationsStore } from '../core/store/useNotificationsStore';
import { Layout } from './Layout';

vi.mock('../core/api/monitoring', () => ({
  monitoringApi: { getDriftStatus: vi.fn(), getUnresolvedCount: vi.fn() },
}));

const originalWidth = window.innerWidth;

beforeEach(() => {
  vi.useFakeTimers();
  window.innerWidth = 1280;
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  document.documentElement.classList.remove('dark', 'theme-switching');
  localStorage.clear();
  useNotificationsStore.setState({ items: [] });
  vi.mocked(monitoringApi.getDriftStatus).mockReset().mockResolvedValue({
    has_drift: false, drifted_jobs: 0, unacknowledged_critical: 0,
  });
  vi.mocked(monitoringApi.getUnresolvedCount).mockReset().mockResolvedValue(0);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.innerWidth = originalWidth;
  document.documentElement.classList.remove('dark', 'theme-switching');
});

async function renderLayout(path = '/', content = <p>Current page content</p>) {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="*" element={content} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  });
  return view;
}

describe('Dock taskbar and contextual sidebar', () => {
  it('hides the contextual sidebar on Dashboard and shows all top-level items in the Dock', async () => {
    const { container } = await renderLayout('/');
    expect(container.querySelector('#app-sidebar')).toBeNull();
    expect(screen.getByRole('toolbar', { name: 'Application dock' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Projects' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Data Preparation' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Model Training' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Monitoring & Management' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Help & Documentation' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible();
  });

  it('shows only Data Preparation items in the sidebar when Data Preparation is selected', async () => {
    await renderLayout('/datasets');
    const sidebar = screen.getByRole('navigation', { name: '01 · Data Preparation' });
    const links = Array.from(sidebar.querySelectorAll('a')).map((a) => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual([
      ['Data Sources', '/datasets'],
      ['Data Explorer', '/explore'],
      ['Data Cleaning', '/prepare/cleaning'],
      ['Transformations', '/prepare/transformations'],
      ['Feature Engineering', '/features'],
      ['Pipeline Builder', '/pipeline'],
    ]);
    expect(screen.getByRole('link', { name: 'Data Sources' })).toHaveAttribute('aria-current', 'page');
  });

  it('switches contextual sidebar items via the bottom Dock', async () => {
    await renderLayout('/');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Model Training' })));
    expect(screen.getByRole('navigation', { name: '02 · Model Training' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Jobs' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Data Cleaning' })).not.toBeInTheDocument();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Monitoring & Management' })));
    expect(screen.getByRole('navigation', { name: 'Monitoring & Management' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Diagnostics' })).toBeVisible();
  });

  it.each(['/canvas', '/pipeline', '/eda', '/explore'])('collapses the contextual rail on %s and expands it on mobile', async path => {
    const { container } = await renderLayout(path);
    expect(container.querySelector('#app-sidebar')).toHaveClass('w-16');
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();

    window.innerWidth = 390;
    fireEvent.resize(window);
    await act(async () => vi.advanceTimersByTime(32));
    expect(screen.getByRole('dialog', { name: 'Navigation menu' })).toHaveClass('w-60', '-translate-x-full');
  });

  it('keeps outlet state across dock navigation and theme toggle', async () => {
    function StatefulPage() {
      const [count, setCount] = useState(0);
      return <button onClick={() => setCount(count + 1)}>Page count {count}</button>;
    }
    await renderLayout('/', <StatefulPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Page count 0' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Data Preparation' })));
    expect(screen.getByRole('button', { name: 'Page count 1' })).toBeInTheDocument();
  });
});

describe('Layout notifications, monitoring, and theme', () => {
  it('places notifications correctly on standard vs canvas pages', async () => {
    await renderLayout('/');
    expect(screen.queryAllByRole('button', { name: 'Notifications' })).toHaveLength(1);
    cleanup();

    await renderLayout('/canvas');
    expect(screen.queryAllByRole('button', { name: 'Notifications' })).toHaveLength(0);
  });

  it('shows monitoring alert dot in the Dock and persists theme toggle', async () => {
    vi.mocked(monitoringApi.getDriftStatus).mockResolvedValue({
      has_drift: true, drifted_jobs: 1, unacknowledged_critical: 1,
    });
    vi.mocked(monitoringApi.getUnresolvedCount).mockResolvedValue(2);
    await renderLayout('/');
    expect(screen.getByRole('button', { name: 'Monitoring & Management' }).querySelector('.bg-red-600')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('automl-theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.getItem('automl-theme')).toBe('light');
  });

  it('can render without a browser document', () => {
    let html: string;
    vi.stubGlobal('document', undefined);
    try {
      html = renderToString(<MemoryRouter initialEntries={['/canvas']}><Layout /></MemoryRouter>);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(html).toContain('Application dock');
  });
});
