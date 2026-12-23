import type {
  AccountStatus,
  ApplicationItem,
  ApplicationStatus,
  AuthUser,
  Company,
  CvItem,
  JobItem,
  MatchResultItem,
  OutreachDraft,
  PaginationMeta,
  SendOutreachResult,
  WorkMode,
} from '../types';
import { apiRequest, setAccessToken } from './client';

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

export const authApi = {
  async register(input: {
    email: string;
    fullName: string;
    password: string;
    role: 'CANDIDATE' | 'RECRUITER';
  }): Promise<AuthResponse> {
    const { data } = await apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setAccessToken(data.accessToken);
    return data;
  },

  async login(input: { email: string; password: string }): Promise<AuthResponse> {
    const { data } = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setAccessToken(data.accessToken);
    return data;
  },

  async refresh(): Promise<AuthResponse> {
    const { data } = await apiRequest<AuthResponse>('/auth/refresh', { method: 'POST' }, false);
    setAccessToken(data.accessToken);
    return data;
  },

  async logout(): Promise<void> {
    await apiRequest('/auth/logout', { method: 'POST' }, false).catch(() => undefined);
    setAccessToken(null);
  },

  async me(): Promise<AuthUser> {
    const { data } = await apiRequest<AuthUser>('/auth/me');
    return data;
  },
};

export const usersApi = {
  async getMyProfile(): Promise<AuthUser> {
    const { data } = await apiRequest<AuthUser>('/users/me/profile');
    return data;
  },

  async updateMyProfile(input: {
    fullName?: string;
    headline?: string;
    yearsExperience?: number;
    location?: string;
    expectedSalaryMin?: number;
    expectedSalaryMax?: number;
  }): Promise<AuthUser> {
    const { data } = await apiRequest<AuthUser>('/users/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return data;
  },

  async listUsers(page = 1): Promise<{ data: AuthUser[]; meta: PaginationMeta }> {
    const res = await apiRequest<AuthUser[]>(`/users?page=${page}&limit=20`);
    return {
      data: res.data,
      meta: (res.meta as unknown as PaginationMeta) ?? {
        page: 1,
        limit: 20,
        total: res.data.length,
        totalPages: 1,
      },
    };
  },

  async updateUserStatus(userId: string, status: AccountStatus): Promise<AuthUser> {
    const { data } = await apiRequest<AuthUser>(`/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return data;
  },
};

export const companiesApi = {
  async listMine(): Promise<Company[]> {
    const { data } = await apiRequest<Company[]>('/companies/mine');
    return data;
  },

  async create(input: {
    name: string;
    location?: string;
    website?: string;
    description?: string;
  }): Promise<Company> {
    const { data } = await apiRequest<Company>('/companies', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data;
  },
};

export const jobsApi = {
  async search(params: {
    q?: string;
    workMode?: WorkMode | '';
    skill?: string;
    location?: string;
    sourceName?: string;
  }): Promise<{ data: JobItem[]; meta: PaginationMeta }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.workMode) qs.set('workMode', params.workMode);
    if (params.skill) qs.set('skill', params.skill);
    if (params.location) qs.set('location', params.location);
    if (params.sourceName) qs.set('sourceName', params.sourceName);
    const res = await apiRequest<JobItem[]>(`/jobs?${qs.toString()}`);
    return {
      data: res.data,
      meta: (res.meta as unknown as PaginationMeta) ?? {
        page: 1,
        limit: 20,
        total: res.data.length,
        totalPages: 1,
      },
    };
  },

  async listMine(): Promise<JobItem[]> {
    const { data } = await apiRequest<JobItem[]>('/jobs/mine');
    return data;
  },

  async create(input: {
    companyId: string;
    title: string;
    description: string;
    requirements: string;
    location: string;
    workMode: WorkMode;
    salaryMin?: number;
    salaryMax?: number;
    minYearsExp?: number;
    requiredSkills: string[];
    preferredSkills: string[];
  }): Promise<JobItem> {
    const { data } = await apiRequest<JobItem>('/jobs', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data;
  },

  async remove(jobId: string): Promise<void> {
    await apiRequest(`/jobs/${jobId}`, { method: 'DELETE' });
  },

  async listSaved(): Promise<Array<{ savedAt: string; job: JobItem }>> {
    const { data } = await apiRequest<Array<{ savedAt: string; job: JobItem }>>('/jobs/saved/me');
    return data;
  },

  async save(jobId: string): Promise<void> {
    await apiRequest(`/jobs/${jobId}/save`, { method: 'POST' });
  },

  async unsave(jobId: string): Promise<void> {
    await apiRequest(`/jobs/${jobId}/save`, { method: 'DELETE' });
  },

  async getCrawlerSchedule(): Promise<{
    enabled: boolean;
    cron: string;
    defaultSource: string;
    availableSources: string[];
    lastSyncAt: string | null;
  }> {
    const { data } = await apiRequest<{
      enabled: boolean;
      cron: string;
      defaultSource: string;
      availableSources: string[];
      lastSyncAt: string | null;
    }>('/admin/crawler/schedule');
    return data;
  },

  async runAdminCrawler(sourceName = 'vn-jobboard'): Promise<{
    sourceName: string;
    totalScraped: number;
    createdCount: number;
    updatedCount: number;
  }> {
    const { data } = await apiRequest<{
      sourceName: string;
      totalScraped: number;
      createdCount: number;
      updatedCount: number;
    }>('/admin/crawler/run', {
      method: 'POST',
      body: JSON.stringify({ sourceName, limit: 15 }),
    });
    return data;
  },
};

export const cvsApi = {
  async upload(file: File): Promise<CvItem> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiRequest<CvItem>('/cvs', {
      method: 'POST',
      body: formData,
    });
    return data;
  },

  async listMine(): Promise<CvItem[]> {
    const { data } = await apiRequest<CvItem[]>('/cvs');
    return data;
  },

  async remove(cvId: string): Promise<void> {
    await apiRequest(`/cvs/${cvId}`, { method: 'DELETE' });
  },

  async getMatches(cvId: string): Promise<MatchResultItem[]> {
    const { data } = await apiRequest<MatchResultItem[]>(`/cvs/${cvId}/matches`);
    return data;
  },

  async rematch(cvId: string): Promise<void> {
    await apiRequest(`/cvs/${cvId}/rematch`, { method: 'POST' });
  },
};

export const applicationsApi = {
  async apply(input: { jobId: string; cvId?: string; coverLetter?: string }): Promise<ApplicationItem> {
    const { data } = await apiRequest<ApplicationItem>('/applications', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data;
  },

  async draftOutreach(input: { jobId: string; cvId?: string }): Promise<OutreachDraft> {
    const { data } = await apiRequest<OutreachDraft>('/applications/outreach/draft', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data;
  },

  async sendOutreach(input: {
    jobId: string;
    cvId?: string;
    recipientEmail: string;
    subject: string;
    emailBody: string;
    tailoredCvSummary?: string;
  }): Promise<SendOutreachResult> {
    const { data } = await apiRequest<SendOutreachResult>('/applications/outreach/send', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data;
  },

  async listMine(): Promise<ApplicationItem[]> {
    const { data } = await apiRequest<ApplicationItem[]>('/applications/me');
    return data;
  },

  async listForJob(jobId: string): Promise<ApplicationItem[]> {
    const { data } = await apiRequest<ApplicationItem[]>(`/applications/job/${jobId}`);
    return data;
  },

  async updateStatus(
    applicationId: string,
    status: ApplicationStatus,
    recruiterNote?: string,
  ): Promise<ApplicationItem> {
    const { data } = await apiRequest<ApplicationItem>(`/applications/${applicationId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, recruiterNote }),
    });
    return data;
  },
};
