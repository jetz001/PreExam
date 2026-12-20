import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Flame,
  Newspaper,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import newsService from '../../services/newsService';
import publicService from '../../services/publicService';
import TransparentPortraitImg from '../common/TransparentPortraitImg';

const MAX_AGENCIES = 5;
const AUTO_SLIDE_MS = 6000;

const OFFICER_PORTRAITS = [
  '/images/hero/officer-female-3.png',
  '/images/hero/officer-uniform.png',
  '/images/hero/officer-specialist.png',
  '/images/hero/officer-female-4.png',
  '/images/hero/officer-female-5.png',
];

function getOfficerPortrait(_agency, index) {
  return OFFICER_PORTRAITS[index % OFFICER_PORTRAITS.length];
}

const FALLBACK_AGENCIES = [
  {
    department: 'กรมสรรพสามิต',
    ministry: 'กระทรวงการคลัง',
    count: 105,
    lastUpdated: new Date().toISOString(),
    positionType: 'ข้าราชการ',
    applicationEnd: 'เปิดรับสมัครล่าสุด',
  },
  {
    department: 'สำนักงานบริหารหนี้สาธารณะ',
    ministry: 'กระทรวงการคลัง',
    count: 21,
    lastUpdated: new Date().toISOString(),
    positionType: 'ข้าราชการ',
    applicationEnd: 'เปิดรับสมัครล่าสุด',
  },
  {
    department: 'มหาวิทยาลัยราชภัฏอุตรดิตถ์',
    ministry: 'กระทรวง อว.',
    count: 17,
    lastUpdated: new Date().toISOString(),
    positionType: 'พนักงานราชการ',
    applicationEnd: 'เปิดรับสมัครล่าสุด',
  },
  {
    department: 'กรมบัญชีกลาง',
    ministry: 'กระทรวงการคลัง',
    count: 15,
    lastUpdated: new Date().toISOString(),
    positionType: 'ข้าราชการ',
    applicationEnd: 'เปิดรับสมัครล่าสุด',
  },
  {
    department: 'สำนักงานปลัดกระทรวง',
    ministry: 'ส่วนราชการ',
    count: 13,
    lastUpdated: new Date().toISOString(),
    positionType: 'ข้าราชการ',
    applicationEnd: 'เปิดรับสมัครล่าสุด',
  },
];

function formatShortDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  });
}

export default function AgencyNewsHeroCarousel() {
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const cardScale = useTransform(scrollYProgress, [0, 0.35, 0.85, 1], [0.93, 1, 1, 0.96]);
  const cardY = useTransform(scrollYProgress, [0, 0.35, 1], [48, 0, -24]);
  const portraitParallaxY = useTransform(scrollYProgress, [0, 0.5, 1], [42, 0, -34]);

  const [agencies, setAgencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function loadTopAgencies() {
      setLoading(true);
      try {
        // 1. Prefer automated non-expired Top 5 + hero_portraits pool endpoint
        try {
          const heroRes = await fetch('/api/news/hero-top5').then((r) =>
            r.ok ? r.json() : null
          );
          if (heroRes?.success && Array.isArray(heroRes.data) && heroRes.data.length > 0) {
            if (mounted) {
              setAgencies(heroRes.data.slice(0, MAX_AGENCIES));
              setActiveIndex(0);
            }
            return;
          }
        } catch {
          // fallback below
        }

        let [statsRes, newsRes] = await Promise.allSettled([
          newsService.getAgencyStats(),
          newsService.getNews('งานราชการ'),
        ]);

        let statsData =
          statsRes.status === 'fulfilled' && statsRes.value?.success
            ? statsRes.value.data || []
            : [];

        let newsList =
          newsRes.status === 'fulfilled' && newsRes.value?.success
            ? newsRes.value.data || []
            : [];

        if (statsData.length === 0) {
          try {
            const [prodStats, prodNews] = await Promise.allSettled([
              fetch('https://preexam.online/api/news/agency-stats').then((r) =>
                r.ok ? r.json() : null
              ),
              fetch('https://preexam.online/api/news?category=%E0%B8%87%E0%B8%B2%E0%B8%99%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%81%E0%B8%B2%E0%B8%A3').then((r) =>
                r.ok ? r.json() : null
              ),
            ]);
            if (prodStats.status === 'fulfilled' && prodStats.value?.success) {
              statsData = prodStats.value.data || [];
            }
            if (prodNews.status === 'fulfilled' && prodNews.value?.success) {
              newsList = prodNews.value.data || [];
            }
          } catch {
            // fallback below
          }
        }

        const latestByDept = new Map();
        for (const item of newsList) {
          if (item.status === 'expired') continue;
          const dept =
            item?.metadata?.department || item?.agency || 'ไม่ระบุกรม';
          const itemDate = new Date(
            item?.metadata?.published_date || item?.created_at || 0
          ).getTime();
          const prev = latestByDept.get(dept);
          if (!prev || itemDate > prev._ts) {
            latestByDept.set(dept, {
              _ts: itemDate,
              positionType:
                item?.metadata?.position_type || item?.recruitment_type || '',
              applicationEnd: item?.application_end || null,
              logo: item?.metadata?.agency_logo || null,
            });
          }
        }

        const flattened = [];
        for (const ministryGroup of statsData) {
          const ministryName = ministryGroup.ministry || 'ส่วนราชการ';
          for (const dept of ministryGroup.departments || []) {
            const deptName = dept.department || 'ไม่ระบุกรม';
            const extra = latestByDept.get(deptName);
            flattened.push({
              department: deptName,
              ministry: ministryName,
              count: Number(dept.count) || 1,
              lastUpdated: dept.lastUpdated || ministryGroup.lastUpdated || null,
              logo: dept.logo || extra?.logo || ministryGroup.logo || null,
              positionType: extra?.positionType || '',
              applicationEnd: extra?.applicationEnd || null,
            });
          }
        }

        flattened.sort((a, b) => {
          if (b.count !== a.count) return b.count - a.count;
          return (
            new Date(b.lastUpdated || 0).getTime() -
            new Date(a.lastUpdated || 0).getTime()
          );
        });

        const top = flattened.slice(0, MAX_AGENCIES);
        if (mounted) {
          setAgencies(top.length > 0 ? top : FALLBACK_AGENCIES);
          setActiveIndex(0);
        }
      } catch (err) {
        console.error('Failed to load agency hero carousel:', err);
        if (mounted) {
          setAgencies(FALLBACK_AGENCIES);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadTopAgencies();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (paused || agencies.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % agencies.length);
    }, AUTO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [paused, agencies.length]);

  const current = useMemo(
    () => agencies[activeIndex] || FALLBACK_AGENCIES[0],
    [agencies, activeIndex]
  );

  const portraitSrc = useMemo(
    () => current?.portrait_url || getOfficerPortrait(current, activeIndex),
    [current, activeIndex]
  );

  const handlePrev = () => {
    if (agencies.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + agencies.length) % agencies.length);
  };

  const handleNext = () => {
    if (agencies.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % agencies.length);
  };

  return (
    <section
      ref={sectionRef}
      id="section-agency-news"
      aria-label="ข่าวเปิดรับสมัครรายหน่วยงาน"
      className="relative z-10 w-full px-4 sm:px-6 lg:px-8 py-10 sm:py-14"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <style>{`
        @keyframes heroSlideIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes heroProgress {
          from { transform: scaleX(0); }
          to   { transform: scaleX(1); }
        }
        .hero-slide-anim {
          animation: heroSlideIn 0.35s cubic-bezier(.22,1,.36,1) both;
        }
        .hero-progress-bar {
          transform-origin: left center;
          animation: heroProgress ${AUTO_SLIDE_MS}ms linear forwards;
        }
      `}</style>

      <div className="mx-auto max-w-6xl">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mb-5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-400/15 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.25)]">
              <Newspaper size={22} />
            </span>
            <h2
              className="m-0 font-black text-white tracking-tight"
              style={{
                fontSize: 'clamp(1.65rem, 3.2vw, 2.35rem)',
                fontFamily: "'Nunito','Sarabun',sans-serif",
              }}
            >
              ข่าวเปิดรับสมัครราชการ
            </h2>
          </div>

          <Link
            to="/news"
            onClick={() =>
              publicService.logActivity?.('BTN_HOME_NEWS_ALL', {
                section: 'agency_hero',
              })
            }
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm sm:text-base font-extrabold text-white backdrop-blur-md transition-all hover:bg-white/20 hover:border-white/40"
          >
            <span>ดูทั้งหมด</span>
            <ArrowRight size={17} />
          </Link>
        </motion.div>

        {/* White Split Hero Carousel Card (Scroll-Driven Scale & Y) */}
        <motion.div
          style={{ scale: cardScale, y: cardY }}
          className="relative overflow-hidden rounded-[28px] border border-slate-200/90 bg-white text-slate-900 shadow-[0_28px_80px_rgba(8,3,28,0.48)] will-change-transform md:min-h-[470px] flex flex-col justify-between"
        >
          {/* Optional Custom Background Layer from Admin Hero Card Generator */}
          {current.bg_image_url && (
            <>
              <img
                src={current.bg_image_url}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover z-0"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-r from-white/95 via-white/80 to-white/35"
              />
            </>
          )}

          {/* Subtle Top Accent Bar */}
          <div
            aria-hidden="true"
            className="relative z-10 h-1.5 w-full bg-gradient-to-r from-[#46178f] via-indigo-500 to-amber-400"
          />

          {/* Top Controls Bar */}
          <div className="relative z-10 flex items-center justify-between gap-3 px-6 pt-5 sm:px-10 sm:pt-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>กำลังเปิดรับสมัคร</span>
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-1.5 text-xs sm:text-sm font-black text-white shadow-sm">
                <Flame size={15} />
                <span>รับเยอะ #{activeIndex + 1}</span>
              </span>

              {current.positionType && (
                <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-indigo-700">
                  {current.positionType}
                </span>
              )}
            </div>

            {agencies.length > 1 && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-block text-sm font-extrabold text-slate-500 mr-1">
                  {activeIndex + 1} / {agencies.length}
                </span>
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="หน่วยงานก่อนหน้า"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition-all hover:bg-slate-100 hover:scale-105 cursor-pointer"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="หน่วยงานถัดไป"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition-all hover:bg-slate-100 hover:scale-105 cursor-pointer"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            )}
          </div>

          {/* Split Hero Body */}
          {loading ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 px-6 py-10 sm:px-10">
              <div className="lg:col-span-7 space-y-4">
                <div className="h-6 w-48 rounded-full bg-slate-200 animate-pulse" />
                <div className="h-14 w-5/6 rounded-2xl bg-slate-200 animate-pulse" />
                <div className="h-12 w-60 rounded-2xl bg-amber-100 animate-pulse" />
                <div className="h-14 w-56 rounded-2xl bg-indigo-100 animate-pulse mt-4" />
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`${current.department}-${activeIndex}`}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-6 px-6 py-6 sm:px-10 sm:py-8"
              >
                {/* Left: Bold Typography + KPI + CTA */}
                <div className="lg:col-span-7">
                  <div className="mb-2 inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-indigo-700">
                    <Building2 size={17} className="text-indigo-600 shrink-0" />
                    <span>{current.ministry}</span>
                  </div>

                  <h3
                    className="m-0 font-black text-slate-900 leading-[1.12] tracking-tight"
                    style={{
                      fontSize: 'clamp(2.15rem, 4.4vw, 3.35rem)',
                      fontFamily: "'Nunito','Sarabun',sans-serif",
                    }}
                  >
                    {current.department}
                  </h3>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <div
                      className="inline-flex items-center gap-2.5 rounded-2xl border-2 border-amber-300 bg-amber-50 px-5 py-2.5 font-black text-amber-700"
                      style={{ fontSize: 'clamp(1.6rem, 3.1vw, 2.25rem)' }}
                    >
                      <Users size={28} className="text-amber-600 shrink-0" />
                      <span>รับ {current.count.toLocaleString()} อัตรา</span>
                    </div>

                    {current.applicationEnd && (
                      <span className="inline-flex items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm sm:text-base font-extrabold text-rose-700">
                        <CalendarClock size={17} />
                        <span>{current.applicationEnd}</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-7 flex flex-wrap items-center gap-4">
                    <Link
                      to={`/news/agency/${encodeURIComponent(current.department)}?ministry=${encodeURIComponent(current.ministry)}`}
                      onClick={() =>
                        publicService.logActivity?.('BTN_HOME_AGENCY_SPOTLIGHT', {
                          agency: current.department,
                          count: current.count,
                        })
                      }
                      className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#46178f] via-[#5b21b6] to-[#6d28d9] px-7 py-4 text-base sm:text-lg font-black text-white shadow-[0_12px_32px_rgba(70,23,143,0.32)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                    >
                      <span>ดูประกาศหน่วยงานนี้</span>
                      <ArrowRight size={20} />
                    </Link>

                    {current.lastUpdated && (
                      <span className="text-sm font-bold text-slate-500">
                        อัปเดต {formatShortDate(current.lastUpdated)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right: Large Full-Height Female Officer Portrait (Scroll Parallax + Auto BG Removal) */}
                <motion.div
                  style={{ y: portraitParallaxY }}
                  className="lg:col-span-5 relative flex items-end justify-center self-stretch overflow-hidden -mb-6 sm:-mb-8 -mt-4 will-change-transform"
                >
                  <motion.div
                    initial={{ opacity: 0, y: 16, scale: 1.18 }}
                    animate={{ opacity: 1, y: 0, scale: 1.22 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-end justify-center origin-center"
                  >
                    <TransparentPortraitImg
                      src={portraitSrc}
                      alt={`เจ้าหน้าที่ ${current.department}`}
                      className="h-[380px] sm:h-[460px] lg:h-[500px] w-auto object-contain object-bottom"
                    />
                  </motion.div>
                </motion.div>
              </motion.div>
            </AnimatePresence>
          )}

          {/* Bottom 4–5 Agency Selector Strip */}
          {agencies.length > 1 && (
            <div className="relative z-10 border-t border-slate-200 bg-slate-50/90 px-4 py-3.5 sm:px-8">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-5 lg:overflow-visible lg:pb-0">
                {agencies.map((ag, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={`${ag.ministry}-${ag.department}-${idx}`}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`relative overflow-hidden flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left transition-all cursor-pointer lg:shrink ${
                        isActive
                          ? 'bg-[#46178f] text-white shadow-md'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-indigo-50 hover:border-indigo-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                            isActive
                              ? 'bg-amber-400 text-[#1a0533]'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="whitespace-nowrap lg:truncate text-xs sm:text-sm font-extrabold">
                          {ag.department}
                        </span>
                      </div>

                      <span
                        className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-black ${
                          isActive
                            ? 'bg-white/20 text-amber-300'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ag.count}
                      </span>

                      {isActive && !paused && (
                        <span
                          key={`prog-${activeIndex}`}
                          aria-hidden="true"
                          className="hero-progress-bar absolute bottom-0 left-0 right-0 h-0.5 bg-amber-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </section>
  );
}
