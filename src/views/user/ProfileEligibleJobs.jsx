import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  Landmark,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import userService from '../../services/userService';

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

const EDUCATION_LEVEL_OPTIONS = [
  'ป.ตรี',
  'ป.โท',
  'ป.เอก',
  'ปวส.',
  'ปวท.',
  'ปวช.',
  'อนุปริญญา',
  'ประกาศนียบัตรบัณฑิต',
  'ประกาศนียบัตรบัณฑิตชั้นสูง',
  'ประกาศนียบัตร',
];

export default function ProfileEligibleJobs() {
  const [loading, setLoading] = useState(true);
  const [qualifications, setQualifications] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [jobTypeFilter, setJobTypeFilter] = useState('all');
  const [hasLicense, setHasLicense] = useState(false);
  const [licenseType, setLicenseType] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    level: 'ป.โท',
    degree: '',
    branch: '',
    university: '',
    majorField: '',
  });

  const loadEligibleJobs = async () => {
    setLoading(true);
    try {
      const res = await userService.getEligibleJobs();
      if (res?.success) {
        const quals = Array.isArray(res.qualifications)
          ? res.qualifications
          : res.qualification
            ? [res.qualification]
            : [];
        setQualifications(quals);
        setHasLicense(Boolean(res.has_license ?? quals[0]?.has_license));
        setLicenseType(String(res.license_type ?? quals[0]?.license_type ?? ''));
        setJobs(Array.isArray(res.data) ? res.data : []);
      }
    } catch (err) {
      console.error('Failed to load eligible jobs:', err);
      toast.error('ไม่สามารถโหลดข้อมูลงานที่สมัครได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEligibleJobs();
  }, []);

  const handleToggleLicense = async (nextHasLicense, nextType = licenseType) => {
    setHasLicense(nextHasLicense);
    if (!nextHasLicense) setLicenseType('');
    const finalType = nextHasLicense ? String(nextType || '').trim() : '';

    try {
      const res = await userService.saveLicense({
        has_license: nextHasLicense,
        license_type: finalType,
      });
      if (res?.success) {
        toast.success(
          nextHasLicense
            ? 'บันทึกสถานะ: มีใบประกอบวิชาชีพลงโปรไฟล์แล้ว'
            : 'บันทึกสถานะ: ไม่มีใบประกอบวิชาชีพลงโปรไฟล์แล้ว'
        );
        await loadEligibleJobs();
      }
    } catch {
      toast.error('บันทึกสถานะใบประกอบวิชาชีพไม่สำเร็จ');
    }
  };

  const handleRemoveQualification = async (qual) => {
    const label = qual?.degree || qual?.branch || 'วุฒินี้';
    if (!window.confirm(`ต้องการลบ "${label}" ออกจากรายการวุฒิที่บันทึกไว้ใช่ไหม?`)) return;
    const targetId = qual?.uid || qual?.id;
    try {
      await userService.clearQualification(targetId);
      toast.success('ลบวุฒิเรียบร้อยแล้ว');
      await loadEligibleJobs();
    } catch {
      toast.error('ลบข้อมูลไม่สำเร็จ');
    }
  };

  const handleClearAllQualifications = async () => {
    if (!window.confirm('ต้องการลบข้อมูลวุฒิที่บันทึกไว้ทั้งหมดใช่ไหม?')) return;
    try {
      await userService.clearQualification();
      setQualifications([]);
      setJobs([]);
      toast.success('ลบข้อมูลวุฒิทั้งหมดเรียบร้อยแล้ว');
    } catch {
      toast.error('ลบข้อมูลไม่สำเร็จ');
    }
  };

  const handleSaveManualQualification = async (e) => {
    e.preventDefault();
    if (!manualForm.degree.trim() && !manualForm.branch.trim() && !manualForm.majorField.trim()) {
      toast.error('กรุณากรอกชื่อปริญญา หรือสาขาวิชาอย่างน้อย 1 ช่อง');
      return;
    }
    setSavingManual(true);
    try {
      const res = await userService.saveQualification({
        level: manualForm.level,
        degree: manualForm.degree.trim(),
        branch: manualForm.branch.trim(),
        university: manualForm.university.trim(),
        majorField: manualForm.majorField.trim() || manualForm.branch.trim(),
        tracks: manualForm.branch.trim() ? [manualForm.branch.trim()] : [],
        cert: false,
      });
      if (res?.success) {
        toast.success('เพิ่มวุฒิการศึกษาเรียบร้อยแล้ว');
        setManualForm({ level: 'ป.โท', degree: '', branch: '', university: '', majorField: '' });
        setShowManualForm(false);
        await loadEligibleJobs();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'เพิ่มวุฒิไม่สำเร็จ');
    } finally {
      setSavingManual(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 rounded-3xl bg-white/10" />
        <div className="h-48 rounded-3xl bg-white/10" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl border border-white/15 bg-white/10 backdrop-blur-md p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-[#1a0533] shadow-lg">
              <Briefcase size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                งานที่สมัครได้ (ตามวุฒิ ก.พ. ของคุณ)
              </h1>
              <p className="text-xs sm:text-sm text-white/75 mt-0.5 flex items-center gap-1.5">
                <Bell size={13} className="text-amber-300" />
                <span>ระบบจะส่งแจ้งเตือนอัตโนมัติเมื่อมีประกาศงานราชการใหม่ที่ตรงกับวุฒิของคุณ</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-white/25 bg-white/15 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white hover:bg-white/25 transition-all cursor-pointer"
            >
              <Plus size={15} />
              <span>กรอกวุฒิเอง</span>
            </button>
            <Link
              to="/accreditation"
              className="inline-flex items-center gap-2 rounded-2xl bg-[#ffcc00] px-4 py-2.5 text-xs sm:text-sm font-black text-[#1a0533] shadow hover:brightness-105 transition-all"
            >
              {qualifications.length > 0 ? <Plus size={15} /> : <Search size={15} />}
              <span>{qualifications.length > 0 ? 'เพิ่มวุฒิ ก.พ.' : 'เช็กและบันทึกวุฒิ ก.พ.'}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Professional License Setting (Always visible before searching/saving) */}
      <div className="rounded-3xl border border-white/20 bg-white/10 backdrop-blur-md p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2.5 text-sm sm:text-base font-extrabold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={hasLicense}
              onChange={(e) => handleToggleLicense(e.target.checked)}
              className="h-4 w-4 rounded accent-[#ffcc00]"
            />
            <span>ฉันมีใบอนุญาตประกอบวิชาชีพ</span>
          </label>
          <span className="text-xs text-white/75">
            {hasLicense
              ? 'แสดงและแจ้งเตือนตำแหน่งที่ต้องใช้ใบประกอบวิชาชีพด้วย'
              : 'ซ่อนและไม่แจ้งเตือนตำแหน่งที่บังคับใบประกอบวิชาชีพ'}
          </span>
        </div>

        {hasLicense && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={licenseType}
              onChange={(e) => setLicenseType(e.target.value)}
              onBlur={(e) => handleToggleLicense(true, e.target.value)}
              placeholder="ระบุใบประกอบวิชาชีพ (ถ้ามี) เช่น กว., ครู, พยาบาล, เภสัชกรรม"
              className="flex-1 min-w-[240px] rounded-xl border border-white/20 bg-white/95 px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
            />
            {qualifications.length > 0 && (
              <button
                type="button"
                onClick={() => handleToggleLicense(true, licenseType)}
                className="rounded-xl bg-[#ffcc00] px-4 py-2 text-xs font-black text-[#1a0533] hover:brightness-105 cursor-pointer"
              >
                บันทึกใบประกอบฯ
              </button>
            )}
          </div>
        )}
      </div>

      {/* Manual Qualification Form (for multiple degrees / ป.โท / ป.เอก) */}
      {showManualForm && (
        <form
          onSubmit={handleSaveManualQualification}
          className="rounded-3xl border border-amber-300/35 bg-white/10 backdrop-blur-md p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <GraduationCap size={18} className="text-amber-300" />
                <span>เพิ่มวุฒิการศึกษาเพิ่มเติม (เช่น ป.ตรี ใบที่ 2 / ป.โท / ป.เอก)</span>
              </h2>
              <p className="text-xs text-white/75 mt-0.5">
                หากต้องการข้อมูลสาขา/ทางตามหนังสือรับรอง ก.พ. แนะนำใช้ปุ่ม &quot;เพิ่มวุฒิ ก.พ.&quot; เพื่อค้นหาจากฐานข้อมูล ก.พ.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="rounded-xl p-1.5 text-white/70 hover:bg-white/15 hover:text-white cursor-pointer"
              aria-label="ปิดฟอร์มเพิ่มวุฒิ"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-white/85 mb-1">ระดับวุฒิ *</label>
              <select
                value={manualForm.level}
                onChange={(e) => setManualForm((f) => ({ ...f, level: e.target.value }))}
                className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
              >
                {EDUCATION_LEVEL_OPTIONS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-white/85 mb-1">ชื่อปริญญา *</label>
              <input
                type="text"
                value={manualForm.degree}
                onChange={(e) => setManualForm((f) => ({ ...f, degree: e.target.value }))}
                placeholder="เช่น บริหารธุรกิจมหาบัณฑิต"
                className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-white/85 mb-1">สาขาวิชา / วิชาเอก *</label>
              <input
                type="text"
                value={manualForm.branch}
                onChange={(e) => setManualForm((f) => ({ ...f, branch: e.target.value }))}
                placeholder="เช่น การจัดการ / วิศวกรรมคอมพิวเตอร์"
                className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-white/85 mb-1">ทาง / กลุ่มสาขา ก.พ. (ถ้าทราบ)</label>
              <input
                type="text"
                value={manualForm.majorField}
                onChange={(e) => setManualForm((f) => ({ ...f, majorField: e.target.value }))}
                placeholder="เช่น บริหารธุรกิจ / รัฐประศาสนศาสตร์"
                className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label className="block text-xs font-bold text-white/85 mb-1">มหาวิทยาลัย / สถาบัน (ไม่บังคับ)</label>
              <input
                type="text"
                value={manualForm.university}
                onChange={(e) => setManualForm((f) => ({ ...f, university: e.target.value }))}
                placeholder="เช่น จุฬาลงกรณ์มหาวิทยาลัย"
                className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={savingManual}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffcc00] px-5 py-2 text-xs sm:text-sm font-black text-[#1a0533] shadow hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              <Plus size={15} />
              <span>{savingManual ? 'กำลังบันทึก...' : 'บันทึกวุฒินี้'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Saved Qualifications Cards OR Empty State */}
      {qualifications.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/25 bg-white/5 p-10 text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300 border border-amber-300/30">
            <GraduationCap size={32} />
          </div>
          <div>
            <h2 className="text-lg font-black text-white">คุณยังไม่ได้บันทึกวุฒิการศึกษา</h2>
            <p className="text-sm text-white/75 mt-1 max-w-md mx-auto">
              ไปที่หน้าเช็กวุฒิ ก.พ. ค้นหาหลักสูตรที่จบ แล้วกด &quot;บันทึกเป็นวุฒิของฉัน&quot; เพื่อดูงานที่สมัครได้และรับแจ้งเตือนอัตโนมัติ
            </p>
          </div>
          <Link
            to="/accreditation"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#fde047] to-[#f59e0b] px-6 py-3 text-sm font-black text-[#1a0533] shadow-lg hover:brightness-105"
          >
            <Award size={17} />
            <span>ไปเช็กและบันทึกวุฒิ ก.พ.</span>
          </Link>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-black text-white/95 flex items-center gap-2">
                <GraduationCap size={18} className="text-amber-300" />
                <span>วุฒิการศึกษาที่บันทึกไว้ ({qualifications.length} วุฒิ)</span>
              </h2>
              {qualifications.length > 1 && (
                <button
                  type="button"
                  onClick={handleClearAllQualifications}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-300/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>ลบทั้งหมด</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3">
              {qualifications.map((q, idx) => (
                <div
                  key={q.uid || q.id || idx}
                  className="rounded-3xl border border-white/20 bg-white p-5 sm:p-6 text-slate-900 shadow-xl space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700">
                        <CheckCircle2 size={14} />
                        <span>
                          {qualifications.length > 1 ? `วุฒิที่ ${idx + 1} • ` : 'วุฒิที่บันทึกไว้ '}
                          ({q.level || 'ไม่ระบุระดับ'})
                        </span>
                      </span>
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 mt-2">
                        {q.degree || q.branch} {q.degree && q.branch ? `(${q.branch})` : ''}
                      </h3>
                      {q.university && (
                        <p className="text-xs sm:text-sm font-semibold text-slate-600 mt-0.5">
                          {q.university} {q.faculty ? `• ${q.faculty}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {q.cert && q.id && (
                        <a
                          href={`https://accreditation.ocsc.go.th/accreditation/cert/${q.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                        >
                          <FileCheck2 size={14} />
                          <span>ใบรับรอง ก.พ.</span>
                          <ExternalLink size={12} />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveQualification(q)}
                        title="ลบวุฒินี้"
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 size={14} />
                        <span>ลบวุฒิ</span>
                      </button>
                    </div>
                  </div>

                  {(q.majorField || (q.tracks && q.tracks.length > 0)) && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                      {q.majorField && (
                        <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 border border-amber-300 px-3 py-1 text-xs font-extrabold text-amber-950">
                          <BookOpen size={13} className="text-amber-700" />
                          {q.majorField}
                        </span>
                      )}
                      {(q.tracks || []).map((t, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center rounded-xl bg-sky-100 border border-sky-300 px-3 py-1 text-xs font-extrabold text-sky-950"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Matching Jobs List */}
          {(() => {
            const typeCounts = { all: jobs.length, civil: 0, employee: 0, other: 0 };
            jobs.forEach((j) => {
              const b = getPositionTypeBadge(j);
              typeCounts[b.key] = (typeCounts[b.key] || 0) + 1;
            });
            const filteredJobs =
              jobTypeFilter === 'all'
                ? jobs
                : jobs.filter((j) => getPositionTypeBadge(j).key === jobTypeFilter);

            return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Briefcase size={18} className="text-amber-300" />
                <span>ตำแหน่งงานราชการที่เปิดรับ ({filteredJobs.length} ตำแหน่ง)</span>
              </h3>

              {jobs.length > 0 && (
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
                      className={`px-3 py-1 rounded-full text-xs font-extrabold transition-all cursor-pointer border ${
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
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-4 py-3 text-xs sm:text-sm text-amber-100 leading-relaxed">
              <AlertTriangle size={16} className="text-amber-300 shrink-0 mt-0.5" />
              <span>
                <strong>หมายเหตุ:</strong> การจับคู่ตำแหน่งงานนี้ประมวลผลผ่านระบบอัตโนมัติ อาจไม่ถูกต้องครบถ้วน 100% โปรดทบทวนและตรวจสอบคุณสมบัติตามประกาศรับสมัครฉบับจริงของหน่วยงานด้วยตนเองอีกครั้ง
              </span>
            </div>

            {filteredJobs.length === 0 ? (
              <div className="rounded-2xl border border-white/15 bg-white/10 p-8 text-center text-sm text-white/80">
                {jobs.length > 0
                  ? 'ไม่พบตำแหน่งในประเภทที่เลือก — ลองกดเลือก "ทั้งหมด" ด้านบน'
                  : 'ยังไม่พบตำแหน่งที่เปิดรับตรงวุฒิในขณะนี้ — เมื่อมีประกาศใหม่เข้ามา ระบบจะแจ้งเตือนคุณอัตโนมัติครับ'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredJobs.map((job) => {
                  const posBadge = getPositionTypeBadge(job);
                  const PosIcon = posBadge.Icon;
                  const matchBadge = getMatchTypeBadge(job.match_type);
                  return (
                  <Link
                    key={job.id}
                    to={`/news/${job.id}`}
                    className="block rounded-2xl border border-white/15 bg-white/10 hover:bg-white/15 p-4 transition-all no-underline text-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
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
                    <div className="text-xs text-white/80 mt-1.5 flex items-center gap-1.5">
                      <Building2 size={12} />
                      <span>{job.agency}</span>
                      {job.application_end && <span>• ปิดรับ {job.application_end}</span>}
                    </div>
                    {job.accepted_majors ? (
                      <div className="text-[11px] text-emerald-200 mt-2 line-clamp-1">
                        วุฒิที่ระบุ: {job.accepted_majors}
                      </div>
                    ) : job.education_requirement ? (
                      <div className="text-[11px] text-amber-200/90 mt-2 line-clamp-1">
                        คุณสมบัติวุฒิ: {job.education_requirement}
                      </div>
                    ) : null}
                    {qualifications.length > 1 && Array.isArray(job.matched_qualifications) && job.matched_qualifications.length > 0 && (
                      <div className="text-[11px] text-amber-200 font-semibold mt-1.5 line-clamp-1">
                        ตรงกับวุฒิ: {job.matched_qualifications.join(' / ')}
                      </div>
                    )}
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
  );
}
