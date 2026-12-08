import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { NotFoundPage } from '@/pages/shared/NotFoundPage';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    isConfigured: true,
  }),
  getHomePathForRole: () => '/student',
}));

describe('NotFoundPage (404 Route Handling)', () => {
  it('renders a clear 404 screen with the unmatched URL path and recovery actions', () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/missing-route-check']}>
          <NotFoundPage />
        </MemoryRouter>
      </ThemeProvider>,
    );

    expect(screen.getByText('ERROR 404')).toBeInTheDocument();
    expect(screen.getByText('Page Not Found')).toBeInTheDocument();
    expect(screen.getByText('/missing-route-check')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In Portal/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Verify an Approved OD QR Pass/i })).toBeInTheDocument();
  });
});
