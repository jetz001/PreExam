import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  Landmark,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import publicService from '../services/publicService';
import userService from '../services/userService';
import authService from '../services/authService';
import '../assets/css/news.css';

const DEFAULT_LEVELS = [
  { id: 1, level: 'ปวช.' },
  { id: 2, level: 'ปวท.' },
  { id: 3, level: 'ปวส.' },
  { id: 4, level: 'ประกาศนียบัตร' },
  { id: 5, level: 'ประกาศนียบัตรบัณฑิต' },
  { id: 6, level: 'ประกาศนียบัตรบัณฑิตชั้นสูง' },
  { id: 7, level: 'อนุปริญญา' },
  { id: 8, level: 'ป.ตรี' },
  { id: 9, level: 'ป.โท' },
  { id: 10, level: 'ป.เอก' },
];

const getPositionTypeBadge = (job) => {
  const raw = String(job?.position_type || '').trim();
  const catId = Number(job?.job_category_id) || 0;
  if (catId === 1 || raw === 'ข้าราชการพลเรือน') {
    return {
      key: 'civil',
      label: raw || 'ข้าราชการพลเรือน',
      className: 'bg-[#ffcc00] text-[#1a0533]',
      Icon: Landmark,
    };
  }
  if (catId === 2 || raw === 'พนักงานราชการ') {
    return {
      key: 'employee',
      label: raw || 'พนักงานราชการ',
      className: 'bg-sky-500 text-white',
      Icon: Briefcase,
    };
  }
  return {
    key: 'other',
    label: raw || 'อื่นๆ',
    className: 'bg-fuchsia-500/90 text-white',
    Icon: Users,
  };
};

const getMatchTypeBadge = (matchType) => {
  if (matchType === 'exact') {
    return { label: 'ตรงสาขา/ทาง', className: 'bg-emerald-500 text-white' };
  }
  if (matchType === 'all_majors') {
    return { label: 'รับทุกสาขา', className: 'bg-teal-400 text-slate-950' };
  }
  return { label: 'เช็กประกาศแนบ (ตรงระดับวุฒิ)', className: 'bg-amber-400 text-slate-900' };
};

export default function Accreditation() {
  const [levels, setLevels] = useState(DEFAULT_LEVELS);
  const [level, setLevel] = useState(8);
  const [branch, setBranch] = useState('');
  const [university, setUniversity] = useState('');
  const [degree, setDegree] = useState('');
  const [isGov, setIsGov] = useState(true);
  const [isPrivate, setIsPrivate] = useState(true);

  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  const [selectedItem, setSelectedItem] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [matchedJobs, setMatchedJobs] = useState([]);
  const [jobTypeFilter, setJobTypeFilter] = useState('all');
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [savingQual, setSavingQual] = useState(false);
  const [savedQualIds, setSavedQualIds] = useState([]);

  useEffect(() => {
    const currentUser = authService.getCurrentUser();
    if (!currentUser) return;
    userService
      .getQualification()
      .then((res) => {
        if (res?.success && Array.isArray(res.qualifications)) {
          setSavedQualIds(res.qualifications.map((q) => String(q.id || q.uid || '')).filter(Boolean));
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveQualification = async () => {
    const currentUser = authService.getCurrentUser();
    if (!currentUser) {
      toast.error('กรุณาเข้าสู่ระบบก่อนบันทึกวุฒิการศึกษา');
      return;
    }
    const source = detailData || selectedItem;
    if (!source) return;
    setSavingQual(true);
    try {
      const targetId = source.id || selectedItem?.id;
      const res = await userService.saveQualification({
        id: targetId,
        level: source.level || selectedItem?.level || '',
        degree: source.degree || selectedItem?.degree || '',
        branch: source.branch || selectedItem?.branch || '',
        university: source.university || selectedItem?.university || '',
        faculty: source.faculty || selectedItem?.faculty || '',
        majorField: source.majorField || '',
        tracks: Array.isArray(source.tracks) ? source.tracks : [],
        letterNo: source.letterNo || '',
        letterDate: source.letterDate || '',
        cert: Boolean(source.cert),
      });
      if (res?.success) {
        if (Array.isArray(res.qualifications)) {
          setSavedQualIds(res.qualifications.map((q) => String(q.id || q.uid || '')).filter(Boolean));
        } else if (targetId) {
          setSavedQualIds((prev) => Array.from(new Set([...prev, String(targetId)])));
        }
        toast.success('เพิ่มวุฒิเรียบร้อย! ระบบจะแจ้งเตือนเมื่องานใหม่ตรงกับวุฒิของคุณ');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'บันทึกวุฒิไม่สำเร็จ');
    } finally {
      setSavingQual(false);
    }
  };

  useEffect(() => {
    publicService
      .getAccreditationLevels()
      .then((res) => {
        if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
          setLevels(res.data);
        }
      })
      .catch(() => {});
  }, []);

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    if (!branch.trim() && !university.trim() && !degree.trim()) {
      setErrorMsg('กรุณากรอกชื่อสาขาวิชา มหาวิทยาลัย หรือชื่อปริญญาอย่างน้อย 1 ช่อง');
      return;
    }
    setErrorMsg('');
    setSearching(true);
    setHasSearched(true);
    setSelectedItem(null);
    setDetailData(null);
    setMatchedJobs([]);

    try {
      const res = await publicService.searchAccreditation({
        isGov,
        isPrivate,
        level: Number(level) || 8,
        university: university.trim(),
        faculty: '',
        degree: degree.trim(),
        branch: branch.trim(),
        isLetter: false,
      });
      if (res?.success) {
        setResults(Array.isArray(res.data) ? res.data : []);
      } else {
        setErrorMsg(res?.message || 'ไม่สามารถค้นหาข้อมูลจาก ก.พ. ได้ในขณะนี้');
        setResults([]);
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ ก.พ.');
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectCurriculum = async (item) => {
    setSelectedItem(item);
    setDetailData(null);
    setMatchedJobs([]);
    setJobTypeFilter('all');
    setLoadingDetail(true);
    setLoadingJobs(true);

    try {
      let detail = item;
      if (item.cert) {
        const detailRes = await publicService.getAccreditationDetail(item.id);
        const fetched = detailRes?.success ? detailRes.data : null;
        if (
          fetched &&
          (!fetched.university || fetched.university === item.university) &&
          (!fetched.branch || fetched.branch === item.branch)
        ) {
          detail = fetched;
        }
      }
      setDetailData(detail);
      setLoadingDetail(false);

      const jobsRes = await publicService.matchJobsByQualification({
        level: detail?.level || item.level || '',
        major: detail?.majorField || '',
        tracks: Array.isArray(detail?.tracks) ? detail.tracks.join(',') : '',
        branch: detail?.branch || item.branch || '',
      });
      if (jobsRes?.success) {
        setMatchedJobs(Array.isArray(jobsRes.data) ? jobsRes.data : []);
      }
    } catch {
      setDetailData(item);
    } finally {
      setLoadingDetail(false);
      setLoadingJobs(false);
    }
  };

  const quickFillBranch = (kw) => {
    setBranch(kw);
  };

  return (
    <div className="news-page min-h-screen">
      <div className="news-page-container relative z-10 space-y-8 max-w-6xl mx-auto">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <Link
            to="/news"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs sm:text-sm font-bold text-white backdrop-blur-md hover:bg-white/20 transition-all"
          >
            <ArrowLeft size={16} />
            <span>กลับหน้าข่าวสาร &amp; งานราชการ</span>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs sm:text-sm font-bold text-white/90 backdrop-blur-md hover:bg-white/20 transition-all"
          >
            <span>หน้าแรก PreExam</span>
          </Link>
        </div>

        {/* Hero Header */}
        <section className="rounded-3xl border border-white/20 bg-white/10 p-6 sm:p-8 backdrop-blur-xl shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 border border-amber-300/40 px-3.5 py-1 text-xs font-extrabold text-amber-200 mb-3">
                <Award size={14} />
                <span>เชื่อมต่อระบบรับรองคุณวุฒิ ก.พ. (OCSC e-Accreditation)</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                เช็กวุฒิ ก.พ. (สาขาวิชา &amp; ทาง) + จับคู่งานราชการ
              </h1>
              <p className="text-sm text-white/80 mt-1.5">
                ตรวจสอบว่าหลักสูตรที่จบได้รับการรับรองเป็น <strong className="text-amber-300">สาขาวิชา</strong> และ <strong className="text-sky-300">ทาง</strong> อะไร พร้อมจับคู่งานราชการที่กำลังเปิดรับสมัครทันที
              </p>
            </div>
          </div>

          {/* Search Form */}
          <form onSubmit={handleSearch} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-white/85 mb-1.5">
                  ระดับการศึกษา
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  {levels.map((lv) => (
                    <option key={lv.id} value={lv.id}>
                      {lv.level}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-white/85 mb-1.5">
                  สาขาวิชา / วิชาเอก
                </label>
                <input
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  placeholder="เช่น วิทยาการคอมพิวเตอร์, นิติศาสตร์"
                  className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-white/85 mb-1.5">
                  สถาบันการศึกษา (ไม่บังคับ)
                </label>
                <input
                  type="text"
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  placeholder="เช่น จุฬาลงกรณ์, สุโขทัยธรรมาธิราช"
                  className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-white/85 mb-1.5">
                  ชื่อปริญญา (ไม่บังคับ)
                </label>
                <input
                  type="text"
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                  placeholder="เช่น วิทยาศาสตรบัณฑิต"
                  className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-white font-semibold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isGov}
                    onChange={(e) => setIsGov(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-400"
                  />
                  <span>สถาบันของรัฐ</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-400"
                  />
                  <span>สถาบันเอกชน</span>
                </label>

                <div className="hidden md:flex items-center gap-1.5 text-xs text-white/75">
                  <span>ตัวอย่าง:</span>
                  {['วิทยาการคอมพิวเตอร์', 'นิติศาสตร์', 'การบัญชี', 'รัฐประศาสนศาสตร์'].map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => quickFillBranch(kw)}
                      className="rounded-full bg-white/10 hover:bg-white/20 px-2.5 py-1 text-white/90 transition-colors cursor-pointer"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#fde047] to-[#f59e0b] px-6 py-3 text-sm font-black text-[#1a0533] shadow-lg hover:brightness-105 disabled:opacity-60 cursor-pointer"
              >
                <Search size={17} />
                <span>{searching ? 'กำลังค้นหาจาก ก.พ....' : 'ตรวจสอบคุณวุฒิ'}</span>
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-300/50 bg-rose-500/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-rose-100">
                {errorMsg}
              </div>
            )}
          </form>
        </section>

        {/* Results + Selected Detail & Matched Jobs */}
        {hasSearched && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Curriculum Results List */}
            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between text-white">
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <GraduationCap size={20} className="text-amber-300" />
                  <span>ผลการค้นหาหลักสูตร ({results.length} รายการ)</span>
                </h2>
              </div>

              {searching ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="n-card h-28 animate-pulse" />
                  ))}
                </div>
              ) : results.length === 0 ? (
                <div className="rounded-2xl border border-white/15 bg-white/10 p-8 text-center text-white/80 text-sm">
                  ไม่พบหลักสูตรที่ตรงกับเงื่อนไข ลองลดคำค้นหาให้สั้นลง (เช่น พิมพ์แค่ชื่อสาขา)
                </div>
              ) : (
                <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
                  {results.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCurriculum(item)}
                        className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-amber-300 bg-white text-slate-900 shadow-xl'
                            : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                              isSelected
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-white/15 text-amber-200'
                            }`}
                          >
                            {item.level} • {item.category}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              isSelected ? 'text-indigo-600' : 'text-amber-300'
                            }`}
                          >
                            คลิกดูสาขา / ทาง &amp; งานที่รับ →
                          </span>
                        </div>

                        <div className="font-extrabold text-sm sm:text-base leading-snug">
                          {item.degree} ({item.branch})
                        </div>
                        <div
                          className={`text-xs mt-1 ${
                            isSelected ? 'text-slate-600' : 'text-white/80'
                          }`}
                        >
                          {item.university} {item.faculty ? `• ${item.faculty}` : ''}
                        </div>
                        {item.accreditation1 && (
                          <div
                            className={`text-xs mt-2 line-clamp-2 ${
                              isSelected ? 'text-emerald-700 font-semibold' : 'text-emerald-200'
                            }`}
                          >
                            {item.accreditation1}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Official OCSC Classification + Matched Jobs */}
            <div className="lg:col-span-6 space-y-5">
              {!selectedItem ? (
                <div className="rounded-3xl border border-dashed border-white/25 bg-white/5 p-10 text-center text-white/75">
                  <Sparkles size={28} className="mx-auto mb-3 text-amber-300" />
                  <div className="font-bold text-base text-white mb-1">
                    เลือกหลักสูตรทางซ้ายเพื่อดูรายละเอียด
                  </div>
                  <p className="text-xs sm:text-sm">
                    ระบบจะแยก <strong className="text-amber-300">สาขาวิชา</strong> และ <strong className="text-sky-300">ทาง</strong> ตามหนังสือรับรอง ก.พ. พร้อมจับคู่ตำแหน่งงานราชการที่เปิดรับให้อัตโนมัติ
                  </p>
                </div>
              ) : (
                <>
                  {/* Qualification Detail Card */}
                  <div className="rounded-3xl border border-white/25 bg-white p-5 sm:p-6 text-slate-900 shadow-2xl space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700">
                          <CheckCircle2 size={14} />
                          <span>ผลการรับรองคุณวุฒิ ก.พ.</span>
                        </span>
                        <h3 className="text-lg sm:text-xl font-black text-slate-900 mt-2">
                          {detailData?.degree || selectedItem.degree}
                        </h3>
                        <p className="text-xs sm:text-sm font-semibold text-slate-600">
                          สาขาวิชาที่จบ: {detailData?.branch || selectedItem.branch} • {detailData?.university || selectedItem.university}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={savingQual || loadingDetail}
                          onClick={handleSaveQualification}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 size={14} />
                          <span>
                            {savingQual
                              ? 'กำลังบันทึก...'
                              : savedQualIds.includes(String(selectedItem.id))
                                ? 'บันทึกวุฒินี้แล้ว'
                                : savedQualIds.length > 0
                                  ? 'เพิ่มเป็นวุฒิของฉัน'
                                  : 'บันทึกเป็นวุฒิของฉัน'}
                          </span>
                        </button>

                        {(savedQualIds.includes(String(selectedItem.id)) || savedQualIds.length > 0) && (
                          <Link
                            to="/profile/eligible-jobs"
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-100 border border-amber-300 px-3 py-2 text-xs font-extrabold text-amber-950 hover:bg-amber-200 transition-colors"
                          >
                            <Briefcase size={13} />
                            <span>ดูวุฒิทั้งหมด ({savedQualIds.length})</span>
                          </Link>
                        )}

                        {detailData?.cert && (
                          <a
                            href={`https://accreditation.ocsc.go.th/accreditation/cert/${selectedItem.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition-colors"
                          >
                            <FileCheck2 size={14} />
                            <span>เปิดใบรับรอง ก.พ.</span>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </div>

                    {loadingDetail ? (
                      <div className="text-xs text-slate-500 py-3">กำลังโหลดรายละเอียดสาขาวิชาและทาง...</div>
                    ) : (
                      <div className="space-y-3 rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                            เป็นคุณวุฒิ (สาขาวิชา &amp; ทาง)
                          </div>
                          {detailData?.majorField || (detailData?.tracks && detailData.tracks.length > 0) ? (
                            <div className="flex flex-wrap gap-2">
                              {detailData.majorField && (
                                <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 border border-amber-300 px-3 py-1.5 text-xs sm:text-sm font-extrabold text-amber-950">
                                  <BookOpen size={14} className="text-amber-700" />
                                  {detailData.majorField}
                                </span>
                              )}
                              {(detailData.tracks || []).map((t, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 rounded-xl bg-sky-100 border border-sky-300 px-3 py-1.5 text-xs sm:text-sm font-extrabold text-sky-950"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <div className="text-xs sm:text-sm font-semibold text-slate-700">
                              {detailData?.accreditation1 || selectedItem.accreditation1 || 'อยู่ระหว่างจัดทำหนังสือเวียน'}
                            </div>
                          )}
                        </div>

                        {(detailData?.letterNo || detailData?.letterDate) && (
                          <div className="text-xs text-slate-600 pt-2 border-t border-slate-200/80">
                            <strong>หนังสือสำนักงาน ก.พ.:</strong> {detailData.letterNo}{' '}
                            {detailData.letterDate ? `ลงวันที่ ${detailData.letterDate}` : ''}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Matched Jobs from PreExam D1 */}
                  {(() => {
                    const typeCounts = { all: matchedJobs.length, civil: 0, employee: 0, other: 0 };
                    matchedJobs.forEach((j) => {
                      const b = getPositionTypeBadge(j);
                      typeCounts[b.key] = (typeCounts[b.key] || 0) + 1;
                    });
                    const filteredJobs =
                      jobTypeFilter === 'all'
                        ? matchedJobs
                        : matchedJobs.filter((j) => getPositionTypeBadge(j).key === jobTypeFilter);

                    return (
                  <div className="rounded-3xl border border-white/20 bg-white/10 backdrop-blur-xl p-5 sm:p-6 text-white space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                        <Briefcase size={18} className="text-amber-300" />
                        <span>งานราชการที่เปิดรับตรงวุฒินี้ ({filteredJobs.length})</span>
                      </h3>
                    </div>

                    {matchedJobs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { key: 'all', label: 'ทั้งหมด' },
                          { key: 'civil', label: 'ข้าราชการพลเรือน' },
                          { key: 'employee', label: 'พนักงานราชการ' },
                          { key: 'other', label: 'อื่นๆ' },
                        ].map((tab) => (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setJobTypeFilter(tab.key)}
                            className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-all cursor-pointer border ${
                              jobTypeFilter === tab.key
                                ? 'bg-white text-slate-900 border-white shadow'
                                : 'bg-white/10 text-white/85 border-white/15 hover:bg-white/20'
                            }`}
                          >
                            {tab.label} ({typeCounts[tab.key] || 0})
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-3.5 py-2.5 text-xs text-amber-100 leading-relaxed">
                      <AlertTriangle size={15} className="text-amber-300 shrink-0 mt-0.5" />
                      <span>
                        <strong>หมายเหตุ:</strong> รายการนี้จับคู่ผ่านระบบอัตโนมัติ อาจไม่ถูกต้องครบถ้วน 100% โปรดตรวจสอบรายละเอียดและเงื่อนไขจากประกาศรับสมัครฉบับจริงของหน่วยงานด้วยตนเองอีกครั้งก่อนสมัคร
                      </span>
                    </div>

                    {loadingJobs ? (
                      <div className="text-xs text-white/75 py-4">กำลังจับคู่ตำแหน่งงานราชการในระบบ...</div>
                    ) : filteredJobs.length === 0 ? (
                      <div className="rounded-2xl border border-white/15 bg-white/5 p-6 text-center text-xs sm:text-sm text-white/80">
                        {matchedJobs.length > 0
                          ? 'ไม่พบตำแหน่งในประเภทที่เลือก — ลองกดเลือก "ทั้งหมด" ด้านบน'
                          : (
                            <>
                              ยังไม่พบตำแหน่งที่ระบุตรงสาขานี้ในช่วงเวลานี้ — ลองดูประกาศทั้งหมดใน{' '}
                              <Link to="/news" className="text-amber-300 underline font-bold">
                                หน้าข่าวรับสมัครราชการ
                              </Link>
                            </>
                          )}
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                        {filteredJobs.map((job) => {
                          const posBadge = getPositionTypeBadge(job);
                          const PosIcon = posBadge.Icon;
                          const matchBadge = getMatchTypeBadge(job.match_type);
                          return (
                          <Link
                            key={job.id}
                            to={`/news/${job.id}`}
                            className="block rounded-2xl border border-white/15 bg-white/10 hover:bg-white/20 p-4 transition-all no-underline text-white"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${posBadge.className}`}
                                >
                                  <PosIcon size={11} />
                                  {posBadge.label}
                                </span>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${matchBadge.className}`}
                                >
                                  {matchBadge.label}
                                </span>
                                {job.requires_license && (
                                  <span
                                    title={job.license_name || 'ตำแหน่งนี้ต้องมีใบอนุญาตประกอบวิชาชีพ'}
                                    className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-500/90 text-white"
                                  >
                                    ติดใบประกอบวิชาชีพ
                                  </span>
                                )}
                              </div>
                              {job.vacancy_count > 0 && (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                                  <Users size={13} />
                                  รับ {job.vacancy_count} อัตรา
                                </span>
                              )}
                            </div>

                            <div className="font-extrabold text-sm sm:text-base leading-snug">
                              {job.title}
                            </div>
                            <div className="text-xs text-white/80 mt-1 flex items-center gap-1.5">
                              <Building2 size={12} />
                              <span>{job.agency}</span>
                              {job.application_end && <span>• ปิดรับ {job.application_end}</span>}
                            </div>

                            {job.accepted_majors ? (
                              <div className="text-[11px] text-emerald-200 mt-1.5 line-clamp-1">
                                วุฒิที่ระบุ: {job.accepted_majors}
                              </div>
                            ) : job.education_requirement ? (
                              <div className="text-[11px] text-amber-200/90 mt-1.5 line-clamp-1">
                                คุณสมบัติวุฒิ: {job.education_requirement}
                              </div>
                            ) : null}
                            {job.requires_license && job.license_name && (
                              <div className="text-[11px] text-rose-200 mt-1 line-clamp-1">
                                ต้องมีใบประกอบวิชาชีพ: {job.license_name}
                              </div>
                            )}
                          </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
