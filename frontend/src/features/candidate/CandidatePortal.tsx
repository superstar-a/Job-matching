import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Mail,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { applicationsApi, cvsApi, jobsApi, usersApi } from '../../api/endpoints';
import type {
  ApplicationItem,
  AuthUser,
  CvItem,
  JobItem,
  MatchResultItem,
  OutreachDraft,
  WorkMode,
} from '../../types';

interface CandidatePortalProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
}

type Tab = 'jobs' | 'cv-ai' | 'applications' | 'profile';

function formatSalary(min: number | null, max: number | null, currency: string): string {
  if (!min && !max) return 'Thỏa thuận';
  const fmt = (n: number) =>
    currency === 'VND' ? `${Math.round(n / 1_000_000)} triệu` : `${n.toLocaleString()} ${currency}`;
  if (min && max) return `${fmt(min)} - ${fmt(max)}`;
  return min ? `Từ ${fmt(min)}` : `Đến ${fmt(max!)}`;
}

export default function CandidatePortal({ user, onUserUpdated }: CandidatePortalProps) {
  const [tab, setTab] = useState<Tab>('jobs');
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [cvs, setCvs] = useState<CvItem[]>([]);
  const [selectedCvId, setSelectedCvId] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchResultItem[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);

  // Search filters
  const [query, setQuery] = useState('');
  const [workMode, setWorkMode] = useState<WorkMode | ''>('');
  const [skillFilter, setSkillFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');

  // AI Matches & Applications filters (instant client-side, zero extra API load)
  const [matchQuery, setMatchQuery] = useState('');
  const [matchSource, setMatchSource] = useState('');
  const [matchLevel, setMatchLevel] = useState('');
  const [matchWorkMode, setMatchWorkMode] = useState<WorkMode | ''>('');
  const [appQuery, setAppQuery] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState('');

  // Modals (Job detail, Application detail, AI Outreach Review)
  const [detailJob, setDetailJob] = useState<JobItem | null>(null);
  const [detailApp, setDetailApp] = useState<ApplicationItem | null>(null);
  const [outreachDraft, setOutreachDraft] = useState<OutreachDraft | null>(null);
  const [outreachEmail, setOutreachEmail] = useState('');
  const [outreachSubject, setOutreachSubject] = useState('');
  const [outreachBody, setOutreachBody] = useState('');
  const [outreachTailoredCv, setOutreachTailoredCv] = useState('');
  const [outreachLoading, setOutreachLoading] = useState(false);
  const [lastMailtoUrl, setLastMailtoUrl] = useState<string | null>(null);

  // Status feedback
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Profile editor state
  const [fullName, setFullName] = useState(user.fullName);
  const [headline, setHeadline] = useState(user.candidateProfile?.headline ?? '');
  const [yearsExperience, setYearsExperience] = useState(user.candidateProfile?.yearsExperience ?? 0);
  const [location, setLocation] = useState(user.candidateProfile?.location ?? '');

  const loadJobs = useCallback(async () => {
    try {
      const res = await jobsApi.search({
        q: query,
        workMode,
        skill: skillFilter,
        location: locationFilter,
        sourceName: sourceFilter,
      });
      setJobs(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách việc làm.');
    }
  }, [query, workMode, skillFilter, locationFilter, sourceFilter]);

  const loadCvs = useCallback(async (preferredId?: string | null) => {
    try {
      const list = await cvsApi.listMine();
      setCvs(list);
      setSelectedCvId((current) => {
        const target = preferredId ?? current;
        if (target && list.some((c) => c.id === target)) {
          return target;
        }
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách CV.');
    }
  }, []);

  const loadSavedAndApps = useCallback(async () => {
    try {
      const [saved, apps] = await Promise.all([jobsApi.listSaved(), applicationsApi.listMine()]);
      setSavedIds(new Set(saved.map((s) => s.job.id)));
      setApplications(apps);
    } catch {
      // Non-fatal background load
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    void loadCvs();
    void loadSavedAndApps();
  }, [loadCvs, loadSavedAndApps]);

  const activeCv = cvs.find((c) => c.id === selectedCvId) ?? null;
  const activeCvStatus = activeCv?.parseStatus ?? null;
  const hasPendingCv = cvs.some((c) => c.parseStatus === 'PENDING' || c.parseStatus === 'PROCESSING');

  const filteredMatches = matches.filter((m) => {
    if (matchQuery.trim()) {
      const q = matchQuery.trim().toLowerCase();
      const hay = `${m.job.title} ${m.job.company.name} ${m.job.location} ${(m.explanation.matched_skills ?? []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (matchSource) {
      if (matchSource === 'manual' ? m.job.sourceType !== 'MANUAL' : m.job.sourceName !== matchSource) {
        return false;
      }
    }
    if (matchLevel && m.explanation.recommendation !== matchLevel) return false;
    if (matchWorkMode && m.job.workMode !== matchWorkMode) return false;
    return true;
  });

  const filteredApplications = applications.filter((app) => {
    if (appQuery.trim()) {
      const q = appQuery.trim().toLowerCase();
      const hay = `${app.job?.title ?? ''} ${app.job?.company.name ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (appStatusFilter && app.status !== appStatusFilter) return false;
    return true;
  });

  useEffect(() => {
    if (!selectedCvId) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    void cvsApi
      .getMatches(selectedCvId)
      .then((matchList) => {
        if (!cancelled) {
          setMatches(matchList);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không thể tải danh sách gợi ý AI.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCvId, activeCvStatus]);

  // Poll automatically while any CV is PENDING or PROCESSING (3s interval avoids rate-limit bursts)
  useEffect(() => {
    if (!hasPendingCv) return;
    const timer = window.setInterval(() => {
      void loadCvs();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [hasPendingCv, loadCvs]);

  const handleUploadCv = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    setUploading(true);
    try {
      const uploaded = await cvsApi.upload(file);
      setNotice('Đã tải CV lên RustFS và đưa vào hàng đợi AI BullMQ! Đang phân tích...');
      await loadCvs(uploaded.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload CV thất bại.');
    } finally {
      setUploading(false);
    }
  };

  const handleOpenOutreachDraft = async (jobId: string) => {
    setError(null);
    setNotice(null);
    setLastMailtoUrl(null);
    setOutreachLoading(true);
    try {
      const draft = await applicationsApi.draftOutreach({
        jobId,
        cvId: selectedCvId ?? undefined,
      });
      setOutreachDraft(draft);
      setOutreachEmail(draft.recipientEmail ?? '');
      setOutreachSubject(draft.subject);
      setOutreachBody(draft.emailBody);
      setOutreachTailoredCv(draft.tailoredCvSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo bản nháp đơn ứng tuyển.');
    } finally {
      setOutreachLoading(false);
    }
  };

  const handleConfirmSendOutreach = async () => {
    if (!outreachDraft) return;
    if (!outreachEmail.trim()) {
      setError('Chưa có email nhà tuyển dụng. Vui lòng nhập email hoặc mở bài đăng gốc để nộp.');
      return;
    }
    setError(null);
    setOutreachLoading(true);
    try {
      const res = await applicationsApi.sendOutreach({
        jobId: outreachDraft.jobId,
        cvId: outreachDraft.cvId ?? undefined,
        recipientEmail: outreachEmail.trim(),
        subject: outreachSubject.trim(),
        emailBody: outreachBody.trim(),
        tailoredCvSummary: outreachTailoredCv.trim(),
      });
      setNotice(res.message);
      setLastMailtoUrl(res.mailtoUrl);
      setOutreachDraft(null);
      await loadSavedAndApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gửi đơn ứng tuyển thất bại.');
    } finally {
      setOutreachLoading(false);
    }
  };

  const handleApply = async (jobId: string) => {
    setError(null);
    setNotice(null);
    try {
      await applicationsApi.apply({ jobId, cvId: selectedCvId ?? undefined });
      setNotice('Đã nộp đơn ứng tuyển thành công!');
      await loadSavedAndApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể ứng tuyển.');
    }
  };

  const handleToggleSave = async (jobId: string) => {
    try {
      if (savedIds.has(jobId)) {
        await jobsApi.unsave(jobId);
      } else {
        await jobsApi.save(jobId);
      }
      await loadSavedAndApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật việc đã lưu.');
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const updated = await usersApi.updateMyProfile({
        fullName,
        headline,
        yearsExperience: Number(yearsExperience),
        location,
      });
      onUserUpdated(updated);
      setNotice('Đã cập nhật hồ sơ cá nhân thành công.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cập nhật hồ sơ thất bại.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'jobs' as const, label: 'Tìm việc làm', icon: Briefcase },
          { id: 'cv-ai' as const, label: 'CV & Gợi ý AI', icon: Sparkles },
          { id: 'applications' as const, label: `Theo dõi ứng tuyển (${applications.length})`, icon: CheckCircle2 },
          { id: 'profile' as const, label: 'Hồ sơ cá nhân', icon: User },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              setError(null);
              setNotice(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              tab === id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2">
          <span>{notice}</span>
          {lastMailtoUrl && (
            <a
              href={lastMailtoUrl}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              <Mail className="w-3.5 h-3.5" /> Mở Email gửi ngay
            </a>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {/* TAB 1: JOBS */}
      {tab === 'jobs' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm theo chức danh, công ty, mô tả..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              placeholder="Kỹ năng (NestJS, Python...)"
              className="px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
            <input
              type="text"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="Địa điểm (HCM, Hà Nội...)"
              className="px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
            <select
              aria-label="Lọc hình thức làm việc"
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value as WorkMode | '')}
              className="px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              <option value="">Tất cả hình thức</option>
              <option value="ONSITE">Onsite</option>
              <option value="HYBRID">Hybrid</option>
              <option value="REMOTE">Remote</option>
            </select>
            <select
              aria-label="Lọc nguồn tuyển dụng"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              <option value="">Tất cả nguồn JD</option>
              <option value="uit-forum">UIT Forum</option>
              <option value="fit-hcmus">FIT HCMUS</option>
              <option value="remotive">Remotive</option>
              <option value="arbeitnow">Arbeitnow</option>
              <option value="manual">HR đăng trực tiếp</option>
            </select>
          </div>

          {jobs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
              Chưa tìm thấy việc làm phù hợp bộ lọc.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {jobs.map((job) => {
                const applied = applications.some((a) => a.jobId === job.id);
                const saved = savedIds.has(job.id);
                return (
                  <article
                    key={job.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-slate-900">{job.title}</h3>
                          <p className="text-xs text-slate-500">
                            {job.company.name} • {job.location} • {job.workMode}
                          </p>
                        </div>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 whitespace-nowrap">
                          {formatSalary(job.salaryMin, job.salaryMax, job.currency)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 line-clamp-2">{job.description}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {job.jobSkills.map((js) => (
                          <span
                            key={js.skill.id}
                            className={`text-xs px-2 py-0.5 rounded-md font-medium ${
                              js.isRequired
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {js.skill.name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleSave(job.id)}
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border transition ${
                            saved
                              ? 'bg-amber-50 border-amber-300 text-amber-700'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          {saved ? 'Đã lưu' : 'Lưu tin'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailJob(job)}
                          className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="w-3.5 h-3.5" /> Chi tiết JD
                        </button>
                        {job.sourceUrl && (
                          <a
                            href={job.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Bài gốc
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={outreachLoading}
                          onClick={() => void handleOpenOutreachDraft(job.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition"
                        >
                          <Mail className="w-3.5 h-3.5" /> AI Soạn & Gửi CV
                        </button>
                        <button
                          type="button"
                          disabled={applied}
                          onClick={() => void handleApply(job.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition"
                        >
                          {applied ? 'Đã nộp' : 'Lưu theo dõi'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CV UPLOAD & EXPLAINABLE AI MATCHES */}
      {tab === 'cv-ai' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-600" /> Tải lên CV (PDF / DOCX)
              </h2>
              <p className="text-xs text-slate-500">
                File được kiểm tra Magic Bytes, lưu vào RustFS local và đưa vào hàng đợi AI BullMQ.
              </p>
              <label className="block w-full cursor-pointer rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 hover:bg-indigo-50 p-4 text-center text-sm font-semibold text-indigo-700 transition">
                {uploading ? 'Đang tải lên...' : 'Chọn tệp PDF hoặc DOCX (≤ 5MB)'}
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => {
                    const selectedFile = e.target.files?.[0];
                    e.target.value = '';
                    void handleUploadCv(selectedFile);
                  }}
                />
              </label>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-bold text-slate-900 text-sm">Danh sách CV của tôi</h3>
              {cvs.length === 0 ? (
                <p className="text-xs text-slate-500">Bạn chưa tải lên CV nào.</p>
              ) : (
                <div className="space-y-2">
                  {cvs.map((cv) => (
                    <div
                      key={cv.id}
                      onClick={() => setSelectedCvId(cv.id)}
                      className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between gap-2 ${
                        selectedCvId === cv.id
                          ? 'border-indigo-500 bg-indigo-50/50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          {cv.originalFilename}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Trạng thái:{' '}
                          <span className="font-semibold text-indigo-700">{cv.parseStatus}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Xóa CV"
                        onClick={(e) => {
                          e.stopPropagation();
                          void cvsApi.remove(cv.id).then(() => loadCvs());
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-2 space-y-4">
            {activeCv && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-sm">
                    Kỹ năng NLP bóc tách từ {activeCv.originalFilename}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      void cvsApi
                        .rematch(activeCv.id)
                        .then(() => setNotice('Đã xếp hàng chấm điểm lại!'))
                        .then(() => loadCvs(activeCv.id))
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Chấm điểm lại
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeCv.cvSkills?.map((cs) => (
                    <span
                      key={cs.skill.id}
                      className="text-xs px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-medium"
                    >
                      {cs.skill.name}
                    </span>
                  ))}
                </div>
                {activeCv.parsedMetadata?.recommendedAdjacentSkills &&
                  activeCv.parsedMetadata.recommendedAdjacentSkills.length > 0 && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold">Gợi ý kỹ năng nên học thêm (Association Rules):</span>{' '}
                      {activeCv.parsedMetadata.recommendedAdjacentSkills.join(', ')}
                    </p>
                  )}
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900">
                  Việc làm AI gợi ý (Explainable Matching — {filteredMatches.length}/{matches.length})
                </h3>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-white p-3.5 rounded-2xl border border-slate-200">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={matchQuery}
                    onChange={(e) => setMatchQuery(e.target.value)}
                    placeholder="Tìm vị trí, công ty, kỹ năng..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Lọc nguồn gợi ý AI"
                  value={matchSource}
                  onChange={(e) => setMatchSource(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">Tất cả nguồn JD</option>
                  <option value="uit-forum">UIT Forum</option>
                  <option value="fit-hcmus">FIT HCMUS</option>
                  <option value="remotive">Remotive</option>
                  <option value="arbeitnow">Arbeitnow</option>
                  <option value="manual">HR đăng trực tiếp</option>
                </select>
                <select
                  aria-label="Lọc mức độ phù hợp AI"
                  value={matchLevel}
                  onChange={(e) => setMatchLevel(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">Tất cả mức phù hợp</option>
                  <option value="HIGH_FIT">Rất phù hợp (HIGH_FIT)</option>
                  <option value="MODERATE_FIT">Khá phù hợp (MODERATE_FIT)</option>
                  <option value="LOW_FIT">Ít phù hợp (LOW_FIT)</option>
                </select>
                <select
                  aria-label="Lọc hình thức làm việc gợi ý AI"
                  value={matchWorkMode}
                  onChange={(e) => setMatchWorkMode(e.target.value as WorkMode | '')}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">Tất cả hình thức</option>
                  <option value="ONSITE">Onsite</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="REMOTE">Remote</option>
                </select>
              </div>

              {filteredMatches.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  {matches.length === 0
                    ? 'Tải lên CV để AI phân tích và xếp hạng các việc làm phù hợp nhất với giải thích chi tiết.'
                    : 'Không có việc làm gợi ý nào khớp bộ lọc hiện tại.'}
                </div>
              ) : (
                filteredMatches.map((m) => (
                  <div
                    key={m.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h4 className="font-bold text-slate-900">{m.job.title}</h4>
                        <p className="text-xs text-slate-500">
                          {m.job.company.name} • {m.job.location} • Model: {m.modelVersion}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xl font-extrabold text-indigo-600">
                          {m.matchScore}%
                        </span>
                        <p className="text-[11px] font-semibold text-slate-500">
                          {m.explanation.recommendation}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {m.explanation.matched_skills?.map((s) => (
                        <span
                          key={`m-${s}`}
                          className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium"
                        >
                          ✓ {s}
                        </span>
                      ))}
                      {m.explanation.missing_required_skills?.map((s) => (
                        <span
                          key={`x-${s}`}
                          className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-medium"
                        >
                          ✗ Thiếu (bắt buộc): {s}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailJob(m.job)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="w-3.5 h-3.5" /> Xem JD
                      </button>
                      {m.job.sourceUrl && (
                        <a
                          href={m.job.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Bài gốc
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={outreachLoading}
                        onClick={() => void handleOpenOutreachDraft(m.jobId)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <Mail className="w-3.5 h-3.5" /> AI Soạn đơn & Sửa CV
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleApply(m.jobId)}
                        className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                        Ứng tuyển bằng CV này
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: JOB TRACKER */}
      {tab === 'applications' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <div className="sm:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={appQuery}
                onChange={(e) => setAppQuery(e.target.value)}
                placeholder="Tìm theo vị trí hoặc tên công ty đã nộp..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <select
              aria-label="Lọc trạng thái ứng tuyển"
              value={appStatusFilter}
              onChange={(e) => setAppStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="APPLIED">Đã nộp (APPLIED)</option>
              <option value="REVIEWING">Đang xem xét (REVIEWING)</option>
              <option value="INTERVIEW">Phỏng vấn (INTERVIEW)</option>
              <option value="OFFER">Nhận Offer (OFFER)</option>
              <option value="REJECTED">Từ chối (REJECTED)</option>
              <option value="WITHDRAWN">Đã rút đơn (WITHDRAWN)</option>
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {filteredApplications.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                {applications.length === 0
                  ? 'Bạn chưa nộp đơn ứng tuyển nào.'
                  : 'Không có đơn ứng tuyển nào khớp bộ lọc.'}
              </p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Vị trí / Công ty</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Ghi chú HR</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredApplications.map((app) => (
                  <tr key={app.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{app.job?.title}</p>
                      <p className="text-xs text-slate-500">{app.job?.company.name}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                        {app.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{app.recruiterNote || '—'}</td>
                    <td className="px-4 py-3 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => setDetailApp(app)}
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        Xem chi tiết
                      </button>
                      {app.status !== 'WITHDRAWN' && (
                        <button
                          type="button"
                          onClick={() =>
                            void applicationsApi
                              .updateStatus(app.id, 'WITHDRAWN')
                              .then(loadSavedAndApps)
                          }
                          className="text-xs font-semibold text-rose-600 hover:underline"
                        >
                          Rút đơn
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          </div>
        </div>
      )}

      {/* TAB 4: PROFILE */}
      {tab === 'profile' && (
        <form
          onSubmit={handleProfileSave}
          className="max-w-xl bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
        >
          <h2 className="font-bold text-slate-900">Cập nhật hồ sơ ứng viên</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Chức danh mong muốn</label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="VD: Junior Full-Stack Developer"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số năm kinh nghiệm</label>
              <input
                type="number"
                min={0}
                max={40}
                value={yearsExperience}
                onChange={(e) => setYearsExperience(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Khu vực</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="TP. Hồ Chí Minh"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
          >
            Lưu thay đổi
          </button>
        </form>
      )}

      {/* MODAL 1: JOB DETAIL */}
      {detailJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{detailJob.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {detailJob.company.name} • {detailJob.location} • {detailJob.workMode} • Nguồn:{' '}
                  <span className="font-semibold">{detailJob.sourceName}</span>
                </p>
                {detailJob.expiresAt && (
                  <p className="text-xs text-amber-700 mt-0.5">
                    Hạn tuyển: {new Date(detailJob.expiresAt).toLocaleDateString('vi-VN')}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setDetailJob(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm text-slate-700">
              <div>
                <h4 className="font-semibold text-slate-900 mb-1.5">Mô tả công việc & Liên hệ</h4>
                <div className="whitespace-pre-line text-sm leading-6 bg-slate-50 p-4 rounded-xl border border-slate-200 font-normal">
                  {detailJob.description}
                </div>
              </div>
              {detailJob.requirements &&
                !detailJob.description.startsWith(detailJob.requirements.slice(0, 80)) && (
                  <div>
                    <h4 className="font-semibold text-slate-900 mb-1.5">Yêu cầu ứng viên</h4>
                    <div className="whitespace-pre-line text-sm leading-6 bg-slate-50 p-4 rounded-xl border border-slate-200 font-normal">
                      {detailJob.requirements}
                    </div>
                  </div>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
              {detailJob.sourceUrl ? (
                <a
                  href={detailJob.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Mở bài tuyển dụng gốc
                </a>
              ) : (
                <span className="text-xs text-slate-400">Tin đăng trực tiếp trên hệ thống</span>
              )}
              <button
                type="button"
                onClick={() => {
                  const id = detailJob.id;
                  setDetailJob(null);
                  void handleOpenOutreachDraft(id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <Mail className="w-3.5 h-3.5" /> AI Soạn đơn & Sửa CV theo JD này
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: APPLICATION TRACKER DETAIL */}
      {detailApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{detailApp.job?.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {detailApp.job?.company.name} • Trạng thái:{' '}
                  <span className="font-semibold text-indigo-700">{detailApp.status}</span> • Ngày nộp:{' '}
                  {new Date(detailApp.appliedAt).toLocaleString('vi-VN')}
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setDetailApp(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <p>
                <span className="font-semibold text-slate-900">CV đã nộp:</span>{' '}
                {detailApp.cv?.originalFilename || 'Chưa đính kèm'}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Ghi chú từ HR:</span>{' '}
                {detailApp.recruiterNote || 'Chưa có phản hồi từ nhà tuyển dụng.'}
              </p>
              {detailApp.coverLetter && (
                <div>
                  <h4 className="font-semibold text-slate-900 mb-1">
                    Nội dung thư ứng tuyển & CV tinh chỉnh đã gửi
                  </h4>
                  <pre className="whitespace-pre-wrap font-sans bg-slate-50 p-3 rounded-xl border border-slate-200 leading-relaxed">
                    {detailApp.coverLetter}
                  </pre>
                </div>
              )}
              {detailApp.job?.sourceUrl && (
                <a
                  href={detailApp.job.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Mở bài tuyển dụng gốc
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: AI OUTREACH DRAFT & CV TAILORING REVIEW */}
      {outreachDraft && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  Duyệt thư ứng tuyển & CV tinh chỉnh trước khi gửi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {outreachDraft.jobTitle} — {outreachDraft.companyName} (CV gốc:{' '}
                  {outreachDraft.cvFilename || 'Chưa chọn'})
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setOutreachDraft(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {outreachDraft.contactWarning && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2.5 text-xs space-y-1">
                <p className="font-semibold">⚠ {outreachDraft.contactWarning}</p>
                {outreachDraft.sourceUrl && (
                  <a
                    href={outreachDraft.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-700 font-semibold hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Mở bài đăng gốc để xem thông tin liên hệ
                  </a>
                )}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Email nhà tuyển dụng {outreachDraft.hasContactEmail ? '(AI tự trích xuất)' : '(nhập thủ công)'}
                </label>
                <input
                  type="email"
                  value={outreachEmail}
                  onChange={(e) => setOutreachEmail(e.target.value)}
                  placeholder="hr@company.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tiêu đề email</label>
                <input
                  type="text"
                  value={outreachSubject}
                  onChange={(e) => setOutreachSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nội dung thư ứng tuyển (có thể chỉnh sửa trước khi gửi)
                </label>
                <textarea
                  rows={7}
                  value={outreachBody}
                  onChange={(e) => setOutreachBody(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bản tinh chỉnh CV theo yêu cầu công ty (AI đề xuất)
                </label>
                <textarea
                  rows={5}
                  value={outreachTailoredCv}
                  onChange={(e) => setOutreachTailoredCv(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 leading-relaxed"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setOutreachDraft(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={outreachLoading || !outreachEmail.trim()}
                onClick={() => void handleConfirmSendOutreach()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <Mail className="w-3.5 h-3.5" />
                {outreachLoading ? 'Đang gửi...' : 'Xác nhận & Gửi ứng tuyển'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
