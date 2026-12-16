import { useEffect, useState } from 'react';
import { fetchBackendHealth, type SystemHealth } from './api/healthApi';

export default function App() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchBackendHealth()
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không thể kết nối Backend');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="max-w-xl w-full rounded-2xl bg-white shadow-sm border border-slate-200 p-8 space-y-5">
        <div className="space-y-1">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
            Job-Matching v2 — Local-First Enterprise
          </span>
          <h1 className="text-2xl font-bold text-slate-900">
            Nền Tảng Phân Tích CV & Gợi Ý Việc Làm Thông Minh
          </h1>
          <p className="text-sm text-slate-600">
            PostgreSQL 16 • Redis 7 • RustFS • NestJS • FastAPI • React
          </p>
        </div>

        <section
          aria-label="System Status"
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"
        >
          <p className="font-semibold text-slate-800 mb-2">Trạng thái kết nối Backend</p>
          {health ? (
            <ul className="space-y-1 text-emerald-700">
              <li>Backend API: {health.status}</li>
              <li>PostgreSQL: {health.checks?.database ?? 'unknown'}</li>
              <li>Redis: {health.checks?.redis ?? 'unknown'}</li>
            </ul>
          ) : error ? (
            <p className="text-rose-600">{error}</p>
          ) : (
            <p className="text-slate-500">Đang kiểm tra kết nối...</p>
          )}
        </section>
      </div>
    </main>
  );
}
