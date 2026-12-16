import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Building2, PlusCircle, Trash2, Users } from 'lucide-react';
import { applicationsApi, companiesApi, jobsApi } from '../../api/endpoints';
import type { ApplicationItem, ApplicationStatus, Company, JobItem, WorkMode } from '../../types';

export default function RecruiterPortal() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [myJobs, setMyJobs] = useState<JobItem[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [applicants, setApplicants] = useState<ApplicationItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Company form
  const [companyName, setCompanyName] = useState('');
  const [companyLocation, setCompanyLocation] = useState('TP. Hồ Chí Minh');

  // Job form
  const [companyId, setCompanyId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [jobLocation, setJobLocation] = useState('TP. Hồ Chí Minh');
  const [workMode, setWorkMode] = useState<WorkMode>('HYBRID');
  const [requiredSkills, setRequiredSkills] = useState('TypeScript, NestJS, PostgreSQL');

  const loadData = useCallback(async () => {
    try {
      const [comps, jobs] = await Promise.all([companiesApi.listMine(), jobsApi.listMine()]);
      setCompanies(comps);
      setMyJobs(jobs);
      if (!companyId && comps[0]) setCompanyId(comps[0].id);
      if (!selectedJobId && jobs[0]) setSelectedJobId(jobs[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu HR.');
    }
  }, [companyId, selectedJobId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedJobId) return;
    void applicationsApi
      .listForJob(selectedJobId)
      .then(setApplicants)
      .catch(() => setApplicants([]));
  }, [selectedJobId]);

  const handleCreateCompany = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await companiesApi.create({ name: companyName, location: companyLocation });
      setCompanyName('');
      setCompanyId(created.id);
      setNotice(`Đã tạo công ty "${created.name}".`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tạo công ty thất bại.');
    }
  };

  const handleCreateJob = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await jobsApi.create({
        companyId,
        title,
        description,
        requirements,
        location: jobLocation,
        workMode,
        requiredSkills: requiredSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        preferredSkills: ['Docker', 'Redis'],
      });
      setTitle('');
      setDescription('');
      setRequirements('');
      setNotice('Đã đăng tin tuyển dụng mới thành công!');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng tin tuyển dụng thất bại.');
    }
  };

  const handleApplicantStatus = async (appId: string, status: ApplicationStatus) => {
    try {
      await applicationsApi.updateStatus(appId, status, `HR cập nhật trạng thái: ${status}`);
      if (selectedJobId) {
        const refreshed = await applicationsApi.listForJob(selectedJobId);
        setApplicants(refreshed);
      }
      setNotice(`Đã chuyển trạng thái hồ sơ sang ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 text-sm">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleCreateCompany}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
        >
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600" /> Tạo hồ sơ công ty ({companies.length})
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              minLength={2}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Tên công ty..."
              className="px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
            <input
              type="text"
              value={companyLocation}
              onChange={(e) => setCompanyLocation(e.target.value)}
              placeholder="Địa điểm..."
              className="px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            Thêm công ty
          </button>
        </form>

        <form
          onSubmit={handleCreateJob}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
        >
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-indigo-600" /> Đăng tin tuyển dụng mới (JD)
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              required
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-300"
            >
              <option value="">-- Chọn công ty --</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value as WorkMode)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-300"
            >
              <option value="HYBRID">Hybrid</option>
              <option value="REMOTE">Remote</option>
              <option value="ONSITE">Onsite</option>
            </select>
          </div>
          <input
            type="text"
            required
            minLength={3}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tiêu đề vị trí (VD: Backend NestJS Developer)"
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
          />
          <textarea
            required
            minLength={10}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả công việc..."
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
          />
          <input
            type="text"
            required
            minLength={5}
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            placeholder="Yêu cầu ứng viên..."
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={requiredSkills}
              onChange={(e) => setRequiredSkills(e.target.value)}
              placeholder="Kỹ năng bắt buộc (phẩy ngăn cách)"
              className="px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
            <input
              type="text"
              value={jobLocation}
              onChange={(e) => setJobLocation(e.target.value)}
              placeholder="Địa điểm làm việc"
              className="px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>
          <button
            type="submit"
            disabled={!companyId}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold"
          >
            Đăng JD
          </button>
        </form>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-slate-900">Tin tuyển dụng của tôi ({myJobs.length})</h3>
          <div className="space-y-2">
            {myJobs.map((j) => (
              <div
                key={j.id}
                onClick={() => setSelectedJobId(j.id)}
                className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between ${
                  selectedJobId === j.id ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{j.title}</p>
                  <p className="text-xs text-slate-500">
                    {j.company.name} • {j._count?.applications ?? 0} ứng viên
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Xóa JD"
                  onClick={(e) => {
                    e.stopPropagation();
                    void jobsApi.remove(j.id).then(loadData);
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" /> Ứng viên nộp hồ sơ ({applicants.length})
          </h3>
          {applicants.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có ứng viên nào cho tin đang chọn.</p>
          ) : (
            <div className="space-y-3">
              {applicants.map((a) => (
                <div key={a.id} className="p-3 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{a.user?.fullName}</p>
                      <p className="text-xs text-slate-500">{a.user?.email}</p>
                    </div>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                      {a.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['REVIEWING', 'INTERVIEW', 'OFFER', 'REJECTED'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleApplicantStatus(a.id, st)}
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-indigo-50 hover:border-indigo-300"
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
