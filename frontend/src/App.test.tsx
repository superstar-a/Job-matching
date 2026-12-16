import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { authApi, jobsApi, usersApi } from './api/endpoints';
import * as healthApi from './api/healthApi';
import App from './App';

describe('App session & portal routing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders AuthView when refresh cookie is absent', async () => {
    vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('Unauthorized'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Phân Tích CV & Gợi Ý Việc Làm Thông Minh/i)).toBeInTheDocument();
    });
  });

  it('routes authenticated ADMIN to AdminPortal', async () => {
    vi.spyOn(authApi, 'refresh').mockResolvedValue({
      accessToken: 'tok',
      user: { id: 'a1', email: 'admin@jobmatching.local', fullName: 'Admin', role: 'ADMIN' },
    });
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    vi.spyOn(healthApi, 'fetchBackendHealth').mockResolvedValue({
      status: 'ok',
      service: 'job-matching-backend',
      checks: { database: 'up', redis: 'up' },
    });
    vi.spyOn(jobsApi, 'getCrawlerSchedule').mockResolvedValue({
      enabled: true,
      cron: '0 */6 * * *',
      defaultSource: 'remotive',
      availableSources: ['vn-jobboard', 'remotive', 'arbeitnow'],
      lastSyncAt: null,
    });
    vi.spyOn(jobsApi, 'runAdminCrawler').mockResolvedValue({
      sourceName: 'vn-jobboard',
      totalScraped: 3,
      createdCount: 3,
      updatedCount: 0,
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Cổng Quản trị viên/i)).toBeInTheDocument();
      expect(screen.getByText(/AI Job Crawler/i)).toBeInTheDocument();
    });
  });
});
