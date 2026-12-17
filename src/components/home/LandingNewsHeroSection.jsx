import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Newspaper,
  Pin,
  Sparkles,
} from 'lucide-react';
import TransparentPortraitImg from '../common/TransparentPortraitImg';

const THEME_CONFIG = {
  general: {
    id: 'section-general-news',
    title: 'ข่าวทั่วไป',
    badgeLabel: 'อัปเดตล่าสุด',
    HeaderIcon: Newspaper,
    headerIconBg: 'border-amber-300/40 bg-amber-400/20 text-amber-200',
    viewAllTo: '/news',
    cardBg: 'bg-gradient-to-br from-yellow-100 via-amber-50 to-orange-100 border-amber-300/80',
    stackCard2Bg: 'bg-amber-100/90 border-amber-200/80',
    stackCard3Bg: 'bg-yellow-100/75 border-amber-200/60',
    topBar: 'from-amber-400 via-yellow-400 to-orange-400',
    glowOrb1: 'bg-yellow-300/45',
    glowOrb2: 'bg-orange-200/45',
    pillBg: 'bg-amber-200/80 text-amber-950 border-amber-300',
    pinnedBg: 'bg-orange-500 text-white',
    ctaBg: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-amber-500/30',
    activeTabBg: 'bg-amber-500 text-white shadow-amber-500/30',
    inactiveTabBg: 'bg-white/80 text-slate-700 border-amber-200/80 hover:bg-amber-100/70',
    titleColor: 'text-slate-900',
    subTextColor: 'text-slate-700',
    defaultPortrait: '/images/hero/officer-female-3.png',
  },
  scholarship: {
    id: 'section-scholarship-news',
    title: 'ข่าวทุนการศึกษา',
    badgeLabel: 'โอกาสแห่งความหวัง',
    HeaderIcon: GraduationCap,
    headerIconBg: 'border-sky-300/40 bg-sky-400/20 text-sky-200',
    viewAllTo: '/news',
    cardBg: 'bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100 border-sky-300/80',
    stackCard2Bg: 'bg-sky-100/90 border-sky-200/80',
    stackCard3Bg: 'bg-blue-100/75 border-blue-200/60',
    topBar: 'from-sky-500 via-blue-500 to-indigo-500',
    glowOrb1: 'bg-sky-300/45',
    glowOrb2: 'bg-indigo-300/35',
    pillBg: 'bg-sky-200/80 text-sky-950 border-sky-300',
    pinnedBg: 'bg-blue-600 text-white',
    ctaBg: 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-blue-500/30',
    activeTabBg: 'bg-blue-600 text-white shadow-blue-500/30',
    inactiveTabBg: 'bg-white/80 text-slate-700 border-sky-200/80 hover:bg-sky-100/70',
    titleColor: 'text-slate-900',
    subTextColor: 'text-slate-700',
    defaultPortrait: '/images/hero/officer-specialist.png',
  },
};

export default function LandingNewsHeroSection({
  section = 'general',
  cards = [],
  fallbackNews = [],
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const theme = THEME_CONFIG[section] || THEME_CONFIG.general;
  const HeaderIcon = theme.HeaderIcon;

  const items = useMemo(() => {
    const curated = (cards || []).filter((c) => c?.news);
    if (curated.length > 0) return curated;
    return (fallbackNews || []).slice(0, 5).map((n, idx) => ({
      id: `fallback_${n.id || idx}`,
      section,
      news_id: n.id,
      portrait_url: theme.defaultPortrait,
      is_pinned: false,
      news: n,
    }));
  }, [cards, fallbackNews, section, theme.defaultPortrait]);

  if (items.length === 0) return null;

  const safeIndex = activeIndex % items.length;
  const current = items[safeIndex];
  const next1 = items.length > 1 ? items[(safeIndex + 1) % items.length] : null;
  const next2 = items.length > 2 ? items[(safeIndex + 2) % items.length] : null;

  const handlePrev = () => {
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
  };

  const handleNext = () => {
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % items.length);
  };

  const formatDate = (raw) => {
    if (!raw) return 'อัปเดตล่าสุด';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return 'อัปเดตล่าสุด';
    return d.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const currentNews = current.news || {};
  const portraitSrc = current.portrait_url || theme.defaultPortrait;

  return (
    <section
      id={theme.id}
      aria-labelledby={`${theme.id}-heading`}
      className="relative px-4 pt-12 pb-6 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-6xl">
        {/* Section Header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border ${theme.headerIconBg}`}
            >
              <HeaderIcon size={22} />
            </span>
            <h2
              id={`${theme.id}-heading`}
              className="m-0 font-black text-white tracking-tight"
              style={{
                fontSize: 'clamp(1.6rem, 3vw, 2.25rem)',
                fontFamily: "'Nunito','Sarabun',sans-serif",
              }}
            >
              {theme.title}
            </h2>
          </div>

          <Link
            to={theme.viewAllTo}
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm sm:text-base font-extrabold text-white backdrop-blur-md transition-all hover:bg-white/20 hover:border-white/40"
          >
            <span>ดูทั้งหมด</span>
            <ArrowRight size={17} />
          </Link>
        </div>

        {/* Dynamic Stacked Cards Deck */}
        <div className="relative pb-6 sm:pb-8">
          {/* Back Stacked Layer #3 */}
          {next2 && (
            <div
              onClick={handleNext}
              aria-hidden="true"
              className={`absolute inset-x-6 sm:inset-x-10 top-6 bottom-0 rounded-[28px] border ${theme.stackCard3Bg} shadow-lg transition-transform duration-300 cursor-pointer`}
              style={{ transform: 'scale(0.94)', zIndex: 1 }}
            />
          )}

          {/* Back Stacked Layer #2 */}
          {next1 && (
            <div
              onClick={handleNext}
              aria-hidden="true"
              className={`absolute inset-x-3 sm:inset-x-5 top-3 bottom-3 rounded-[28px] border ${theme.stackCard2Bg} shadow-xl transition-transform duration-300 cursor-pointer`}
              style={{ transform: 'scale(0.97)', zIndex: 2 }}
            />
          )}

          {/* Front Active Card */}
          <div className="relative" style={{ zIndex: 10 }}>
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={current.id}
                custom={direction}
                initial={{ opacity: 0, x: direction > 0 ? 40 : -40, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: direction > 0 ? -40 : 40, scale: 0.98 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={`relative overflow-hidden rounded-[28px] border ${theme.cardBg} shadow-[0_24px_70px_rgba(8,3,28,0.42)] md:min-h-[470px] flex flex-col justify-between`}
              >
                {/* Top Accent Bar */}
                <div aria-hidden="true" className={`relative z-20 h-1.5 w-full bg-gradient-to-r ${theme.topBar}`} />

                {/* Optional AI Generated Background Layer */}
                {current.bg_image_url && (
                  <>
                    <img
                      src={current.bg_image_url}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 ${
                        section === 'scholarship'
                          ? 'bg-gradient-to-r from-sky-50/90 via-blue-50/75 to-sky-100/35'
                          : 'bg-gradient-to-r from-yellow-50/90 via-amber-50/75 to-amber-100/35'
                      }`}
                    />
                  </>
                )}

                {/* Background Layer: Playful Yellow / Hopeful Blue Decorative Glows */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-20 -right-16 h-72 w-72 rounded-full blur-3xl ${theme.glowOrb1}`}
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full blur-3xl ${theme.glowOrb2}`}
                />

                {/* Top Controls Bar */}
                <div className="relative z-20 flex items-center justify-between gap-3 px-6 pt-5 sm:px-10 sm:pt-7">
                  <div className="flex flex-wrap items-center gap-2">
                    {current.is_pinned && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs sm:text-sm font-black shadow-sm ${theme.pinnedBg}`}
                      >
                        <Pin size={13} />
                        <span>ปักหมุด</span>
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs sm:text-sm font-extrabold ${theme.pillBg}`}
                    >
                      <Sparkles size={14} />
                      <span>{currentNews.category || theme.badgeLabel}</span>
                    </span>
                  </div>

                  {items.length > 1 && (
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline-block text-sm font-extrabold text-slate-600 mr-1">
                        {safeIndex + 1} / {items.length}
                      </span>
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label="การ์ดก่อนหน้า"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-white/80 text-slate-800 shadow-sm transition-all hover:bg-white hover:scale-105 cursor-pointer"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        aria-label="การ์ดถัดไป"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-white/80 text-slate-800 shadow-sm transition-all hover:bg-white hover:scale-105 cursor-pointer"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Split Content: Left News Info, Right Hero Portrait Layered on Top */}
                <div className="relative z-10 flex-1 grid grid-cols-1 md:grid-cols-12 items-end gap-6 px-6 pt-5 pb-0 sm:px-10 sm:pt-6">
                  <div className="md:col-span-7 space-y-4 pb-6 sm:pb-8 self-center">
                    {currentNews.agency && (
                      <div className="inline-flex items-center gap-2 rounded-full bg-white/75 border border-white px-3 py-1 text-xs sm:text-sm font-bold text-slate-700 shadow-sm">
                        <span>{currentNews.agency}</span>
                      </div>
                    )}

                    <h3
                      className={`text-xl sm:text-2xl lg:text-3xl font-black leading-snug ${theme.titleColor}`}
                      style={{ fontFamily: "'Nunito','Sarabun',sans-serif" }}
                    >
                      {currentNews.title}
                    </h3>

                    {currentNews.content && (
                      <p className={`text-sm sm:text-base line-clamp-2 leading-relaxed ${theme.subTextColor}`}>
                        {currentNews.content}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Link
                        to={`/news/${currentNews.id}`}
                        className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm sm:text-base font-black shadow-lg transition-all hover:brightness-105 hover:-translate-y-0.5 ${theme.ctaBg}`}
                      >
                        <span>อ่านรายละเอียด</span>
                        <ArrowRight size={17} />
                      </Link>

                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 border border-white px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700">
                        <Calendar size={14} />
                        <span>{formatDate(currentNews.published_date || currentNews.created_at)}</span>
                      </span>
                    </div>
                  </div>

                  {/* Hero Portrait Layered on Top of Background */}
                  <div className="md:col-span-5 flex items-end justify-center relative min-h-[280px] sm:min-h-[350px]">
                    <TransparentPortraitImg
                      src={portraitSrc}
                      alt={currentNews.title || theme.title}
                      className="relative z-10 h-72 sm:h-80 lg:h-[360px] w-auto object-contain object-bottom drop-shadow-[0_14px_24px_rgba(15,23,42,0.22)] select-none pointer-events-none"
                    />
                  </div>
                </div>

                {/* Bottom Stacked Card Selector Pills */}
                {items.length > 1 && (
                  <div className="relative z-20 flex items-center gap-2 overflow-x-auto px-6 pb-5 sm:px-10 sm:pb-6">
                    {items.map((item, idx) => {
                      const isActive = idx === safeIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setDirection(idx > safeIndex ? 1 : -1);
                            setActiveIndex(idx);
                          }}
                          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-all shrink-0 max-w-[210px] cursor-pointer ${
                            isActive ? theme.activeTabBg : theme.inactiveTabBg
                          }`}
                        >
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/15 text-[10px]">
                            {idx + 1}
                          </span>
                          <span className="truncate">{item.news?.title}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
