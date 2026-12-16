import { useEffect, useState } from 'react';
import { LogOut, Sparkles } from 'lucide-react';
import { authApi } from './api/endpoints';
import AdminPortal from './features/admin/AdminPortal';
import AuthView from './features/auth/AuthView';
import CandidatePortal from './features/candidate/CandidatePortal';
import RecruiterPortal from './features/recruiter/RecruiterPortal';
import type { AuthUser } from './types';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    authApi
      .refresh()
      .then((res) => {
        if (active) setUser(res.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    await authApi.logout();
    setUser(null);
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthenticated={setUser} />;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <p className="font-bold text-slate-900 text-sm leading-none">Job-Matching v2</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Cổng {user.role === 'CANDIDATE' ? 'Ứng viên' : user.role === 'RECRUITER' ? 'Nhà tuyển dụng' : 'Quản trị viên'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-slate-900">{user.fullName}</p>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              <LogOut className="w-3.5 h-3.5" /> Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {user.role === 'CANDIDATE' && <CandidatePortal user={user} onUserUpdated={setUser} />}
        {user.role === 'RECRUITER' && <RecruiterPortal />}
        {user.role === 'ADMIN' && <AdminPortal />}
      </main>
    </div>
  );
}
