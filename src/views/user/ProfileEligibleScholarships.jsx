import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  GraduationCap,
  Save,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import userService from '../../services/userService';
import publicService from '../../services/publicService';

const PROGRAM_TABS = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'scholar_general', label: 'ทุนรัฐบาลทั่วไป' },
  { key: 'scholar_regional', label: 'ทุนส่วนภูมิภาค' },
  { key: 'scholar_scitech', label: 'ทุนวิทย์-เทคโนฯ อว.' },
  { key: 'uis', label: 'ทุน UIS' },
];

const COMMON_OCSC_MAJORS = [
  'วิศวกรรมศาสตร์',
  'เทคโนโลยีการจัดการทางวิศวกรรม',
  'การจัดการทางวิศวกรรม',
  'เทคโนโลยีอุตสาหกรรม',
  'การจัดการเทคโนโลยี',
  'วิศวกรรมวัสดุ',
  'วิศวกรรมโยธา',
  'วิศวกรรมไฟฟ้า',
  'วิศวกรรมเครื่องกล',
  'วิศวกรรมเคมี',
  'วิศวกรรมสิ่งแวดล้อม',
  'วิศวกรรมอุตสาหการ',
  'วิศวกรรมคอมพิวเตอร์',
  'วิศวกรรมเกษตร',
  'วิทยาการคอมพิวเตอร์',
  'เทคโนโลยีสารสนเทศ',
  'วิทยาศาสตร์กายภาพ',
  'วิทยาศาสตร์ชีวภาพ',
  'เคมี',
  'ฟิสิกส์',
  'ชีววิทยา',
  'คณิตศาสตร์',
  'สถิติ',
  'นิติศาสตร์',
  'รัฐศาสตร์',
  'รัฐประศาสนศาสตร์',
  'เศรษฐศาสตร์',
  'การบัญชี',
  'การเงิน',
  'บริหารธุรกิจ',
  'การจัดการ',
  'เกษตรศาสตร์',
  'วิทยาศาสตร์และเทคโนโลยีการอาหาร',
  'เทคโนโลยีชีวภาพ',
  'วิทยาการสิ่งแวดล้อมและทรัพยากรธรรมชาติ',
  'สาธารณสุขศาสตร์',
  'พยาบาลศาสตร์',
  'เภสัชศาสตร์',
  'สัตวแพทยศาสตร์',
  'สถาปัตยกรรมศาสตร์',
  'นิเทศศาสตร์',
  'อักษรศาสตร์ / ศิลปศาสตร์ / มนุษยศาสตร์',
  'ครุศาสตร์ / ศึกษาศาสตร์',
  'จิตวิทยา',
];

function MajorCombobox({ value, onChange, placeholder, inputClassName }) {
  const [open, setOpen] = useState(false);
  const q = String(value || '').trim().toLowerCase();
  const filtered = q
    ? COMMON_OCSC_MAJORS.filter((m) => m.toLowerCase().includes(q))
    : COMMON_OCSC_MAJORS;

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className={`${inputClassName} pr-10`}
        />
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault();
            setOpen((prev) => !prev);
          }}
          title="เลือกจากรายการสาขาวิชา ก.พ."
          className="absolute right-2.5 text-slate-500 hover:text-slate-800 cursor-pointer p-1"
        >
          <ChevronDown size={17} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && filtered.length > 0 && (
        <div className="absolute z-30 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl py-1 text-slate-900">
          {filtered.map((item) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(item);
                setOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm hover:bg-amber-50 transition-colors cursor-pointer flex items-center justify-between ${
                value === item ? 'bg-amber-100/70 font-extrabold text-amber-950' : 'font-medium'
              }`}
            >
              <span>{item}</span>
              {value === item && <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const getProgramBadge = (programType) => {
  switch (programType) {
    case 'scholar_general':
      return { label: 'ทุนรัฐบาลทั่วไป', className: 'bg-[#ffcc00] text-[#1a0533]' };
    case 'scholar_regional':
      return { label: 'ทุนส่วนภูมิภาค', className: 'bg-teal-400 text-slate-950' };
    case 'scholar_scitech':
      return { label: 'ทุนวิทย์-เทคโนฯ อว.', className: 'bg-sky-500 text-white' };
    case 'uis':
      return { label: 'ทุน UIS', className: 'bg-fuchsia-500 text-white' };
    default:
      return { label: 'ทุนรัฐบาล', className: 'bg-white/20 text-white' };
  }
};

const getMatchBadge = (matchType) => {
  if (matchType === 'exact') {
    return { label: 'ตรงสาขาวิชา', className: 'bg-emerald-500 text-white' };
  }
  if (matchType === 'all_majors') {
    return { label: 'รับทุกสาขา', className: 'bg-teal-400 text-slate-950' };
  }
  return { label: 'เช็กประกาศแนบ', className: 'bg-amber-400 text-slate-900' };
};

export default function ProfileEligibleScholarships() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [totalInDb, setTotalInDb] = useState(0);
  const [scholarships, setScholarships] = useState([]);
  const [programFilter, setProgramFilter] = useState('all');

  const [bachelorMajor, setBachelorMajor] = useState('');
  const [bachelorDegree, setBachelorDegree] = useState('');
  const [hasMaster, setHasMaster] = useState(false);
  const [masterMajor, setMasterMajor] = useState('');
  const [masterGpax, setMasterGpax] = useState('');
  const [isStudying, setIsStudying] = useState(false);
  const [studyingLevel, setStudyingLevel] = useState('ป.ตรี ปีสุดท้าย');
  const [age, setAge] = useState('');
  const [gpax, setGpax] = useState('');
  const [hasSavedProfile, setHasSavedProfile] = useState(false);

  // OCSC e-Accreditation Lookup Modal
  const [ocscTarget, setOcscTarget] = useState(null); // 'bachelor' | 'master' | null
  const [ocscBranch, setOcscBranch] = useState('');
  const [ocscUni, setOcscUni] = useState('');
  const [ocscLoading, setOcscLoading] = useState(false);
  const [ocscResults, setOcscResults] = useState([]);

  const openOcscLookup = (target) => {
    setOcscTarget(target);
    setOcscBranch(target === 'master' ? masterMajor : bachelorMajor);
    setOcscUni('');
    setOcscResults([]);
  };

  const handleOcscSearch = async (e) => {
    e.preventDefault();
    if (!ocscBranch.trim() && !ocscUni.trim()) {
      toast.error('กรุณากรอกชื่อสาขาวิชา หรือชื่อมหาวิทยาลัยอย่างน้อย 1 ช่อง');
      return;
    }
    setOcscLoading(true);
    try {
      const res = await publicService.searchAccreditation({
        isGov: true,
        isPrivate: true,
        level: ocscTarget === 'master' ? 9 : 8,
        university: ocscUni.trim(),
        faculty: '',
        degree: '',
        branch: ocscBranch.trim(),
        isLetter: false,
      });
      if (res?.success) {
        const list = Array.isArray(res.data) ? res.data : [];
        setOcscResults(list);
        if (list.length === 0) toast('ไม่พบหลักสูตรในฐาน ก.พ. ลองใช้คำค้นที่สั้นลงหรือเลือกจาก Dropdown ได้เลยครับ');
      }
    } catch {
      toast.error('เชื่อมต่อระบบ ก.พ. ไม่สำเร็จ');
    } finally {
      setOcscLoading(false);
    }
  };

  const selectOcscItem = (item) => {
    const chosenBranch = item.branch || item.degree || '';
    if (ocscTarget === 'master') {
      setHasMaster(true);
      setMasterMajor(chosenBranch);
    } else {
      setBachelorMajor(chosenBranch);
      if (item.degree) setBachelorDegree(item.degree);
    }
    setOcscTarget(null);
    toast.success(`เลือกสาขา "${chosenBranch}" แล้ว`);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [profRes, eligRes] = await Promise.all([
        userService.getScholarshipProfile(),
        userService.getEligibleScholarships(),
      ]);

      const prof = profRes?.data || eligRes?.profile || null;
      const prefill = profRes?.qualification_prefill || eligRes?.qualification_prefill || null;

      if (prof) {
        setHasSavedProfile(true);
        setBachelorMajor(prof.bachelor_major || '');
        setBachelorDegree(prof.bachelor_degree || '');
        setHasMaster(Boolean(prof.has_master));
        setMasterMajor(prof.master_major || '');
        setMasterGpax(prof.master_gpax ? String(prof.master_gpax) : '');
        setIsStudying(Boolean(prof.is_studying));
        setStudyingLevel(prof.studying_level || 'ป.ตรี ปีสุดท้าย');
        setAge(prof.age ? String(prof.age) : '');
        setGpax(prof.gpax ? String(prof.gpax) : '');
      } else if (prefill) {
        setHasSavedProfile(false);
        setBachelorMajor(prefill.branch || prefill.majorField || '');
        setBachelorDegree(prefill.degree || '');
      }

      if (eligRes?.success) {
        setTotalInDb(Number(eligRes.total_in_db) || 0);
        setScholarships(Array.isArray(eligRes.data) ? eligRes.data : []);
      }
    } catch (err) {
      console.error('Failed to load eligible scholarships:', err);
      toast.error('ไม่สามารถโหลดข้อมูลทุนที่สมัครได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!bachelorMajor.trim() && !(hasMaster && masterMajor.trim())) {
      toast.error('กรุณาระบุสาขาวิชา ป.ตรี หรือ ป.โท อย่างน้อย 1 ช่อง');
      return;
    }
    setSaving(true);
    try {
      const res = await userService.saveScholarshipProfile({
        bachelor_major: bachelorMajor.trim(),
        bachelor_degree: bachelorDegree.trim(),
        has_master: hasMaster,
        master_major: hasMaster ? masterMajor.trim() : '',
        master_gpax: hasMaster && masterGpax ? Number(masterGpax) : null,
        is_studying: isStudying,
        studying_level: isStudying ? studyingLevel : '',
        age: age ? Number(age) : null,
        gpax: gpax ? Number(gpax) : null,
      });
      if (res?.success) {
        toast.success('บันทึกข้อมูลทุนลงโปรไฟล์ของคุณเรียบร้อยแล้ว');
        await loadData();
      }
    } catch {
      toast.error('บันทึกข้อมูลไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 rounded-3xl bg-white/10" />
        <div className="h-64 rounded-3xl bg-white/10" />
      </div>
    );
  }

  const programCounts = { all: scholarships.length };
  scholarships.forEach((s) => {
    programCounts[s.program_type] = (programCounts[s.program_type] || 0) + 1;
  });
  const filteredScholarships =
    programFilter === 'all'
      ? scholarships
      : scholarships.filter((s) => s.program_type === programFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl border border-white/15 bg-white/10 backdrop-blur-md p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-400 to-indigo-500 text-white shadow-lg">
              <GraduationCap size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                ทุนที่สมัครได้ (ข้อมูลประกาศทุน ก.พ. ปี 2570)
              </h1>
              <p className="text-xs sm:text-sm text-white/75 mt-0.5 flex items-center gap-1.5">
                <Sparkles size={13} className="text-amber-300" />
                <span>เทียบจากฐานข้อมูลประกาศทุน ก.พ. ที่แกะจาก PDF จริงแล้ว {totalInDb} หน่วยทุน (ข้อมูลโปรไฟล์แยกตามบัญชีของคุณ)</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* User Scholarship Profile Form */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl border border-white/20 bg-white/10 backdrop-blur-md p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
            <Award size={18} className="text-[#ffcc00]" />
            <span>ข้อมูลคุณสมบัติส่วนตัวของคุณ (สำหรับเทียบเกณฑ์ทุน)</span>
          </h2>
          {hasSavedProfile && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-200">
              <CheckCircle2 size={13} />
              <span>บันทึกในโปรไฟล์แล้ว</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Bachelor */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-white/85">
                วุฒิ ป.ตรี (พิมพ์หรือเลือกจากรายการสาขาวิชา)
              </label>
              <button
                type="button"
                onClick={() => openOcscLookup('bachelor')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
              >
                <Search size={11} />
                <span>ค้นหาจากฐาน ก.พ.</span>
              </button>
            </div>
            <MajorCombobox
              value={bachelorMajor}
              onChange={setBachelorMajor}
              placeholder="พิมพ์หรือกดเลือก เช่น วิศวกรรมวัสดุ, นิติศาสตร์"
              inputClassName="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-white/85 mb-1.5">
              ชื่อปริญญา ป.ตรี (ไม่บังคับ)
            </label>
            <input
              type="text"
              value={bachelorDegree}
              onChange={(e) => setBachelorDegree(e.target.value)}
              placeholder="เช่น วิศวกรรมศาสตรบัณฑิต"
              className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
            />
          </div>

          {/* Age & GPAX */}
          <div>
            <label className="block text-xs font-bold text-white/85 mb-1.5">
              อายุปัจจุบัน (ปีบริบูรณ์)
            </label>
            <input
              type="number"
              min="15"
              max="65"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="เช่น 24"
              className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-white/85 mb-1.5">
              เกรดเฉลี่ยสะสม ป.ตรี (GPAX)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="4"
              value={gpax}
              onChange={(e) => setGpax(e.target.value)}
              placeholder="เช่น 3.25"
              className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
            />
          </div>
        </div>

        {/* Studying Status & Master Degree */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="rounded-2xl border border-white/15 bg-white/5 p-4 space-y-3">
            <div className="text-xs font-extrabold text-white/90">สถานะการศึกษาปัจจุบัน</div>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white cursor-pointer">
                <input
                  type="radio"
                  name="studyingStatus"
                  checked={!isStudying}
                  onChange={() => setIsStudying(false)}
                  className="accent-[#ffcc00]"
                />
                <span>จบการศึกษาแล้ว</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white cursor-pointer">
                <input
                  type="radio"
                  name="studyingStatus"
                  checked={isStudying}
                  onChange={() => setIsStudying(true)}
                  className="accent-[#ffcc00]"
                />
                <span>กำลังศึกษาอยู่</span>
              </label>
            </div>
            {isStudying && (
              <select
                value={studyingLevel}
                onChange={(e) => setStudyingLevel(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
              >
                <option value="ป.ตรี ปีสุดท้าย">กำลังศึกษา ป.ตรี ชั้นปีสุดท้าย</option>
                <option value="ป.ตรี ชั้นปีอื่น">กำลังศึกษา ป.ตรี ชั้นปีอื่น</option>
                <option value="ป.โท">กำลังศึกษา ป.โท (จบ ป.ตรี แล้ว)</option>
              </select>
            )}
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/5 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasMaster}
                  onChange={(e) => setHasMaster(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#ffcc00]"
                />
                <span>ฉันมีวุฒิปริญญาโท (ป.โท) แล้ว</span>
              </label>
              <button
                type="button"
                onClick={() => openOcscLookup('master')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
              >
                <Search size={11} />
                <span>ค้นหา ป.โท จากฐาน ก.พ.</span>
              </button>
            </div>
            {hasMaster && (
              <div className="space-y-2.5">
                <MajorCombobox
                  value={masterMajor}
                  onChange={setMasterMajor}
                  placeholder="พิมพ์หรือกดเลือกสาขา ป.โท เช่น เทคโนโลยีการจัดการทางวิศวกรรม"
                  inputClassName="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
                />
                <div>
                  <label className="block text-[11px] font-bold text-white/80 mb-1">
                    เกรดเฉลี่ยสะสม ป.โท (GPAX ป.โท — ใช้เทียบทุน ป.เอก)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="4"
                    value={masterGpax}
                    onChange={(e) => setMasterGpax(e.target.value)}
                    placeholder="เช่น 3.50"
                    className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ffcc00]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#fde047] to-[#f59e0b] px-6 py-2.5 text-sm font-black text-[#1a0533] shadow-lg hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            <Save size={16} />
            <span>{saving ? 'กำลังบันทึกและเทียบทุน...' : 'บันทึกและเช็กทุนที่สมัครได้'}</span>
          </button>
        </div>
      </form>

      {/* Matched Scholarships */}
      {!hasSavedProfile ? (
        <div className="rounded-3xl border border-dashed border-white/25 bg-white/5 p-8 text-center text-sm text-white/80">
          กรอกข้อมูลวุฒิการศึกษา สถานะการเรียน อายุ และเกรดเฉลี่ยด้านบน แล้วกดปุ่ม{' '}
          <strong className="text-amber-300">&quot;บันทึกและเช็กทุนที่สมัครได้&quot;</strong> เพื่อจับคู่ทุนจากฐานข้อมูล D1
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <GraduationCap size={20} className="text-amber-300" />
              <span>ทุนรัฐบาลที่เข้าเกณฑ์ ({filteredScholarships.length} หน่วยทุน)</span>
            </h3>

            {scholarships.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {PROGRAM_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setProgramFilter(tab.key)}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold transition-all cursor-pointer border ${
                      programFilter === tab.key
                        ? 'bg-white text-slate-900 border-white shadow'
                        : 'bg-white/10 text-white/85 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    {tab.label} ({programCounts[tab.key] || 0})
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-4 py-3 text-xs sm:text-sm text-amber-100 leading-relaxed">
            <AlertTriangle size={16} className="text-amber-300 shrink-0 mt-0.5" />
            <span>
              <strong>หมายเหตุ:</strong> ระบบคัดกรองเบื้องต้นจากประกาศ PDF ของสำนักงาน ก.พ. (อายุ, GPAX, สถานะการศึกษา และสาขาวิชา) โปรดเปิดอ่านไฟล์ประกาศ PDF ฉบับเต็มของหน่วยทุนนั้นก่อนยื่นสมัครจริงทุกครั้ง
            </span>
          </div>

          {filteredScholarships.length === 0 ? (
            <div className="rounded-2xl border border-white/15 bg-white/10 p-8 text-center text-sm text-white/80">
              ยังไม่พบหน่วยทุนที่ตรงกับเงื่อนไขทั้งหมดในหมวดนี้ — ลองปรับตัวกรองหรือเช็กเงื่อนไขเกรด/อายุ/สถานะการศึกษาด้านบน
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredScholarships.map((item) => {
                const progBadge = getProgramBadge(item.program_type);
                const matchBadge = getMatchBadge(item.match_type);
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/15 bg-white/10 hover:bg-white/15 p-4 transition-all text-white flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${progBadge.className}`}>
                            {progBadge.label}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${matchBadge.className}`}>
                            {matchBadge.label}
                          </span>
                          {item.study_level && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-indigo-500/80 text-white">
                              ศึกษาต่อ {item.study_level}
                            </span>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                          <Users size={13} />
                          {item.quota_count || 1} ทุน
                        </span>
                      </div>

                      <div className="text-[11px] font-bold text-white/60 mb-0.5">
                        รหัสหน่วยทุน: {item.unit_code}
                      </div>
                      <div className="font-extrabold text-sm sm:text-base leading-snug">
                        {item.title}
                      </div>
                      <div className="text-xs text-white/80 mt-1 flex items-center gap-1.5">
                        <Building2 size={12} className="shrink-0" />
                        <span className="line-clamp-1">{item.agency}</span>
                      </div>

                      <div className="flex flex-wrap gap-2 mt-2.5 text-[11px]">
                        {Number(item.min_gpax) > 0 && (
                          <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 font-bold text-emerald-200">
                            GPAX ≥ {Number(item.min_gpax).toFixed(2)}
                          </span>
                        )}
                        {Number(item.max_age) > 0 && (
                          <span className="rounded-lg bg-sky-500/20 border border-sky-400/30 px-2 py-0.5 font-bold text-sky-200">
                            อายุ ≤ {item.max_age} ปี
                          </span>
                        )}
                        {item.application_end && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-0.5 font-semibold text-white/85">
                            <Calendar size={11} />
                            ปิดรับ {item.application_end}
                          </span>
                        )}
                      </div>

                      {item.accepted_majors && (
                        <div className="text-[11px] text-emerald-200 mt-2 line-clamp-2">
                          <BookOpen size={11} className="inline mr-1" />
                          สาขาที่ระบุ: {item.accepted_majors}
                        </div>
                      )}
                      {item.license_missing && (
                        <div className="text-[11px] text-rose-200 mt-1">
                          * หน่วยทุนนี้มีเงื่อนไขใบอนุญาตประกอบวิชาชีพก่อนบรรจุ
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                      {item.pdf_url && (
                        <a
                          href={item.pdf_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white transition-colors"
                        >
                          <FileText size={13} />
                          <span>อ่านประกาศ PDF</span>
                          <ExternalLink size={11} />
                        </a>
                      )}
                      {item.source_url && (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:underline"
                        >
                          <span>ระบบรับสมัคร ก.พ.</span>
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* OCSC e-Accreditation Lookup Modal */}
      {ocscTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-white/20 bg-[#1e0b36] p-6 text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                <Search size={18} className="text-amber-300" />
                <span>ค้นหาวุฒิ {ocscTarget === 'master' ? 'ป.โท' : 'ป.ตรี'} จากฐานข้อมูล ก.พ.</span>
              </h3>
              <button
                type="button"
                onClick={() => setOcscTarget(null)}
                className="rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleOcscSearch} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={ocscBranch}
                onChange={(e) => setOcscBranch(e.target.value)}
                placeholder="ชื่อสาขาวิชา เช่น วิศวกรรม, การจัดการ"
                className="rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <input
                type="text"
                value={ocscUni}
                onChange={(e) => setOcscUni(e.target.value)}
                placeholder="มหาวิทยาลัย (ไม่บังคับ) เช่น สุโขทัย"
                className="rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={ocscLoading}
                className="sm:col-span-2 rounded-xl bg-[#ffcc00] py-2 text-xs sm:text-sm font-black text-[#1a0533] hover:brightness-105 disabled:opacity-60 cursor-pointer"
              >
                {ocscLoading ? 'กำลังค้นหาจาก ก.พ....' : 'ค้นหาหลักสูตรจาก ก.พ.'}
              </button>
            </form>

            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {ocscResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectOcscItem(item)}
                  className="w-full text-left rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 p-3 transition-colors cursor-pointer"
                >
                  <div className="text-xs sm:text-sm font-extrabold text-amber-200">
                    {item.degree} {item.branch ? `(${item.branch})` : ''}
                  </div>
                  <div className="text-[11px] text-white/75 mt-0.5">
                    {item.university} {item.faculty ? `• ${item.faculty}` : ''}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
