import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { LoadingLogo } from './LoadingLogo';

afterEach(() => {
  cleanup();
});

it('renders the AutoML placeholder logo mark', () => {
  const { container } = render(<LoadingLogo />);
  expect(container.querySelector('video')).toBeNull();
  const img = screen.getByAltText('');
  expect(img).toHaveAttribute('src', expect.stringMatching(/(logo\.svg|data:image\/svg\+xml)/));
  expect(img).toHaveAttribute('width', '64');
  expect(img).toHaveAttribute('height', '64');
});
