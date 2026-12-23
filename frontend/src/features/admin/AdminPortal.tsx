import { useCallback, useEffect, useState } from 'react';
import { Activity, Bot, Briefcase, Clock, ShieldAlert, Trash2, Users } from 'lucide-react';
import { jobsApi, usersApi } from '../../api/endpoints';
import { fetchBackendHealth, type SystemHealth } from '../../api/healthApi';
import type { AuthUser, JobItem } from '../../types';

interface CrawlerScheduleInfo {
  enabled: boolean;
  cron: string;
  defaultSource: string;
  availableSources: string[];
  lastSyncAt: string | null;
}

export default function AdminPortal() {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [jobQuery, setJobQuery] = useState('');
  const [jobSourceFilter, setJobSourceFilter] = useState('');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [schedule, setSchedule] = useState<CrawlerScheduleInfo | null>(null);
  const [selectedSource, setSelectedSource] = useState('uit-forum');
  const [crawlResult, setCrawlResult] = useState<string | null>(null);
  const [runningCrawler, setRunningCrawler] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      const res = await usersApi.listUsers(1);
      setUsers(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách người dùng.');
    }
  }, []);

  const loadJobs = useCallback(async () => {
    try {
      const res = await jobsApi.search({});
      setJobs(res.data);
    } catch {
      setJobs([]);
    }
  }, []);

  const loadSchedule = useCallback(async () => {
    try {
      const info = await jobsApi.getCrawlerSchedule();
      setSchedule(info);
    } catch {
      setSchedule(null);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
    void loadJobs();
    void loadSchedule();
    void fetchBackendHealth().then(setHealth).catch(() => setHealth(null));
  }, [loadUsers, loadJobs, loadSchedule]);

  const handleCrawler = async () => {
    setError(null);
    setRunningCrawler(true);
    try {
      const res = await jobsApi.runAdminCrawler(selectedSource);
      setCrawlResult(
        `Nguồn ${res.sourceName}: cào ${res.totalScraped} JD — tạo mới ${res.createdCount}, cập nhật chống trùng ${res.updatedCount}.`,
      );
      await Promise.all([loadSchedule(), loadJobs()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chạy AI Crawler thất bại.');
    } finally {
      setRunningCrawler(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">
          {error}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Bot className="w-4 h-4 text-indigo-600" /> AI Job Crawler (Tự động + Upsert chống trùng)
          </h2>
          <p className="text-xs text-slate-500">
            Hỗ trợ chạy tự động theo lịch BullMQ Cron và chạy thủ công theo nguồn (Public API Remotive/Arbeitnow hoặc mẫu nội bộ).
          </p>

          {schedule && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1 text-slate-700">
              <p className="font-semibold flex items-center gap-1.5 text-slate-900">
                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                Lịch tự động (BullMQ Cron):{' '}
                <span className="font-mono text-indigo-700">{schedule.cron}</span>{' '}
                ({schedule.enabled ? 'Đang bật' : 'Đang tắt'})
              </p>
              <p>
                Nguồn mặc định: <span className="font-semibold">{schedule.defaultSource}</span> • Lần đồng bộ gần nhất:{' '}
                <span className="font-semibold">
                  {schedule.lastSyncAt ? new Date(schedule.lastSyncAt).toLocaleString('vi-VN') : 'Chưa chạy'}
                </span>
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Nguồn cào JD"
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
            >
              <option value="uit-forum">UIT Forum Internship (JD thực tập VN)</option>
              <option value="fit-hcmus">FIT HCMUS Tuyển dụng (ĐH KHTN TP.HCM)</option>
              <option value="remotive">Remotive Public API (JD IT thật)</option>
              <option value="arbeitnow">Arbeitnow Public API (JD IT thật)</option>
              <option value="vn-jobboard">vn-jobboard (Mẫu nội bộ)</option>
            </select>

            <button
              type="button"
              disabled={runningCrawler}
              onClick={() => void handleCrawler()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {runningCrawler ? 'Đang chạy Crawler...' : 'Chạy Crawler đồng bộ JD ngay'}
            </button>
          </div>

          {crawlResult && (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              {crawlResult}
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" /> Tình trạng hệ thống (/health/ready)
          </h2>
          {health ? (
            <ul className="text-xs space-y-1 text-slate-700">
              <li>Backend API: <span className="font-semibold text-emerald-700">{health.status}</span></li>
              <li>PostgreSQL 16: <span className="font-semibold text-emerald-700">{health.checks?.database}</span></li>
              <li>Redis 7: <span className="font-semibold text-emerald-700">{health.checks?.redis}</span></li>
            </ul>
          ) : (
            <p className="text-xs text-slate-500">Đang kiểm tra...</p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2 font-bold text-slate-900 text-sm">
          <Users className="w-4 h-4 text-indigo-600" /> Quản lý tài khoản ({users.length})
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Người dùng</th>
              <th className="px-4 py-3">Vai trò</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{u.fullName}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </td>
                <td className="px-4 py-3 text-xs font-semibold">{u.role}</td>
                <td className="px-4 py-3">
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      u.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {u.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {u.role !== 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() =>
                        void usersApi
                          .updateUserStatus(u.id, u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')
                          .then(loadUsers)
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {u.status === 'ACTIVE' ? 'Tạm khóa' : 'Mở khóa'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <Briefcase className="w-4 h-4 text-indigo-600" /> Quản lý tin tuyển dụng ({jobs.length})
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={jobQuery}
              onChange={(e) => setJobQuery(e.target.value)}
              placeholder="Tìm vị trí, công ty..."
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300"
            />
            <select
              aria-label="Lọc nguồn tin tuyển dụng"
              value={jobSourceFilter}
              onChange={(e) => setJobSourceFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
            >
              <option value="">Tất cả nguồn</option>
              <option value="uit-forum">UIT Forum</option>
              <option value="fit-hcmus">FIT HCMUS</option>
              <option value="remotive">Remotive</option>
              <option value="arbeitnow">Arbeitnow</option>
              <option value="manual">HR đăng trực tiếp</option>
            </select>
          </div>
        </div>
        {jobs.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">Chưa có tin tuyển dụng nào.</p>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Vị trí / Công ty</th>
                <th className="px-4 py-3">Nguồn</th>
                <th className="px-4 py-3">Hạn tuyển</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {jobs
                .filter((job) => {
                  if (jobQuery.trim()) {
                    const q = jobQuery.trim().toLowerCase();
                    if (!`${job.title} ${job.company.name}`.toLowerCase().includes(q)) return false;
                  }
                  if (jobSourceFilter) {
                    if (
                      jobSourceFilter === 'manual'
                        ? job.sourceType !== 'MANUAL'
                        : job.sourceName !== jobSourceFilter
                    ) {
                      return false;
                    }
                  }
                  return true;
                })
                .map((job) => (
                <tr key={job.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{job.title}</p>
                    <p className="text-xs text-slate-500">
                      {job.company.name} • {job.location}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-indigo-700">{job.sourceName}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {job.expiresAt ? new Date(job.expiresAt).toLocaleDateString('vi-VN') : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void jobsApi.remove(job.id).then(loadJobs)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Xóa JD
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
