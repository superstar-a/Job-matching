import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import App from './App';
import * as healthApi from './api/healthApi';

describe('App foundation shell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders platform title and healthy backend status', async () => {
    vi.spyOn(healthApi, 'fetchBackendHealth').mockResolvedValue({
      status: 'ok',
      service: 'job-matching-backend',
      checks: { database: 'up', redis: 'up' },
    });

    render(<App />);

    expect(
      screen.getByText(/Nền Tảng Phân Tích CV & Gợi Ý Việc Làm Thông Minh/i),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/PostgreSQL: up/i)).toBeInTheDocument();
      expect(screen.getByText(/Redis: up/i)).toBeInTheDocument();
    });
  });

  it('shows friendly error message when backend health check fails', async () => {
    vi.spyOn(healthApi, 'fetchBackendHealth').mockRejectedValue(
      new Error('Health check failed with status 503'),
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Health check failed with status 503/i)).toBeInTheDocument();
    });
  });
});
