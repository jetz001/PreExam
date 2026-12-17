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
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import userService from '../../services/userService';

export default function ProfileEligibleJobs() {
  const [loading, setLoading] = useState(true);
  const [qualification, setQualification] = useState(null);
  const [jobs, setJobs] = useState([]);

  const loadEligibleJobs = async () => {
    setLoading(true);
    try {
      const res = await userService.getEligibleJobs();
      if (res?.success) {
        setQualification(res.qualification || null);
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

  const handleToggleLicense = async (nextHasLicense, nextType = qualification?.license_type || '') => {
    if (!qualification) return;
    try {
      const res = await userService.saveQualification({
        ...qualification,
        has_license: nextHasLicense,
        license_type: nextHasLicense ? nextType : '',
      });
      if (res?.success) {
        toast.success(nextHasLicense ? 'บันทึกสถานะ: มีใบประกอบวิชาชีพแล้ว' : 'บันทึกสถานะ: ไม่มีใบประกอบวิชาชีพ');
        await loadEligibleJobs();
      }
    } catch {
      toast.error('อัปเดตสถานะใบประกอบวิชาชีพไม่สำเร็จ');
    }
  };

  const handleClearQualification = async () => {
    if (!window.confirm('ต้องการลบข้อมูลวุฒิที่บันทึกไว้ใช่ไหม?')) return;
    try {
      await userService.clearQualification();
      setQualification(null);
      setJobs([]);
      toast.success('ลบข้อมูลวุฒิเรียบร้อยแล้ว');
    } catch {
      toast.error('ลบข้อมูลไม่สำเร็จ');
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

          <Link
            to="/accreditation"
            className="inline-flex items-center gap-2 rounded-2xl bg-[#ffcc00] px-4 py-2.5 text-xs sm:text-sm font-black text-[#1a0533] shadow hover:brightness-105 transition-all"
          >
            <Search size={15} />
            <span>{qualification ? 'เปลี่ยนวุฒิ ก.พ.' : 'เช็กและบันทึกวุฒิ ก.พ.'}</span>
          </Link>
        </div>
      </div>

      {/* Saved Qualification Card OR Empty State */}
      {!qualification ? (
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
          <div className="rounded-3xl border border-white/20 bg-white p-5 sm:p-6 text-slate-900 shadow-xl space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700">
                  <CheckCircle2 size={14} />
                  <span>วุฒิที่บันทึกไว้ ({qualification.level || 'ไม่ระบุระดับ'})</span>
                </span>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 mt-2">
                  {qualification.degree} {qualification.branch ? `(${qualification.branch})` : ''}
                </h2>
                {qualification.university && (
                  <p className="text-xs sm:text-sm font-semibold text-slate-600 mt-0.5">
                    {qualification.university} {qualification.faculty ? `• ${qualification.faculty}` : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {qualification.cert && qualification.id && (
                  <a
                    href={`https://accreditation.ocsc.go.th/accreditation/cert/${qualification.id}`}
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
                  onClick={handleClearQualification}
                  title="ลบวุฒิที่บันทึก"
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>ลบวุฒิ</span>
                </button>
              </div>
            </div>

            {(qualification.majorField || (qualification.tracks && qualification.tracks.length > 0)) && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                {qualification.majorField && (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 border border-amber-300 px-3 py-1 text-xs font-extrabold text-amber-950">
                    <BookOpen size={13} className="text-amber-700" />
                    {qualification.majorField}
                  </span>
                )}
                {(qualification.tracks || []).map((t, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center rounded-xl bg-sky-100 border border-sky-300 px-3 py-1 text-xs font-extrabold text-sky-950"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(qualification.has_license)}
                  onChange={(e) => handleToggleLicense(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                <span>มีใบอนุญาตประกอบวิชาชีพ</span>
              </label>

              {qualification.has_license ? (
                <div className="flex items-center gap-2 flex-1 max-w-sm">
                  <input
                    type="text"
                    defaultValue={qualification.license_type || ''}
                    onBlur={(e) => {
                      if (e.target.value.trim() !== (qualification.license_type || '')) {
                        handleToggleLicense(true, e.target.value.trim());
                      }
                    }}
                    placeholder="ระบุใบประกอบ เช่น กว., ครู, พยาบาล"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              ) : (
                <span className="text-[11px] font-semibold text-slate-500">
                  (ระบบจะซ่อนและไม่แจ้งเตือนตำแหน่งที่บังคับใบประกอบวิชาชีพ)
                </span>
              )}
            </div>
          </div>

          {/* Matching Jobs List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Briefcase size={18} className="text-amber-300" />
                <span>ตำแหน่งงานราชการที่เปิดรับ ({jobs.length} ตำแหน่ง)</span>
              </h3>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-4 py-3 text-xs sm:text-sm text-amber-100 leading-relaxed">
              <AlertTriangle size={16} className="text-amber-300 shrink-0 mt-0.5" />
              <span>
                <strong>หมายเหตุ:</strong> การจับคู่ตำแหน่งงานนี้ประมวลผลผ่านระบบอัตโนมัติ อาจไม่ถูกต้องครบถ้วน 100% โปรดทบทวนและตรวจสอบคุณสมบัติตามประกาศรับสมัครฉบับจริงของหน่วยงานด้วยตนเองอีกครั้ง
              </span>
            </div>

            {jobs.length === 0 ? (
              <div className="rounded-2xl border border-white/15 bg-white/10 p-8 text-center text-sm text-white/80">
                ยังไม่พบตำแหน่งที่เปิดรับตรงวุฒิในขณะนี้ — เมื่อมีประกาศใหม่เข้ามา ระบบจะแจ้งเตือนคุณอัตโนมัติครับ
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {jobs.map((job) => (
                  <Link
                    key={job.id}
                    to={`/news/${job.id}`}
                    className="block rounded-2xl border border-white/15 bg-white/10 hover:bg-white/15 p-4 transition-all no-underline text-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                            job.match_type === 'exact'
                              ? 'bg-emerald-500 text-white'
                              : 'bg-amber-400 text-slate-900'
                          }`}
                        >
                          {job.match_type === 'exact' ? 'ตรงสาขา/ทาง' : 'ตรงระดับวุฒิ (เช็กประกาศ)'}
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
                    {job.accepted_majors && (
                      <div className="text-[11px] text-emerald-200 mt-2 line-clamp-1">
                        วุฒิที่ระบุ: {job.accepted_majors}
                      </div>
                    )}
                    {job.requires_license && job.license_name && (
                      <div className="text-[11px] text-rose-200 mt-1 line-clamp-1">
                        ต้องมีใบประกอบวิชาชีพ: {job.license_name}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
