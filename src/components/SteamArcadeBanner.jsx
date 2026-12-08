'use client';
import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, TrendingUp, Flag, Rocket, Sparkles } from 'lucide-react';

/* ─────────────────────────────────────────────
   Clean Modern Animated Banner Visual (Pure CSS/SVG, Lightweight 60fps)
───────────────────────────────────────────── */
function AnimatedHeroGraphic({ gameId, variant = 0 }) {
    const isKart = gameId === 'kart-rally';

    const kartThemes = [
        { bg: 'from-[#0f172a] via-[#1d4ed8] to-[#0ea5e9]', accent: '#38bdf8', glow: 'bg-amber-400/30', sub: 'ALPINE EMERALD SPRINT • 30s' },
        { bg: 'from-[#1c1917] via-[#c2410c] to-[#f59e0b]', accent: '#fbbf24', glow: 'bg-rose-500/30', sub: 'GOLDEN CANYON RALLY • 60s' },
        { bg: 'from-[#1e1b4b] via-[#9333ea] to-[#fb923c]', accent: '#f472b6', glow: 'bg-orange-400/35', sub: 'GOLDEN SUNSET GRAND TOUR • 90s' },
        { bg: 'from-[#082f49] via-[#0284c7] to-[#14b8a6]', accent: '#22d3ee', glow: 'bg-emerald-400/30', sub: 'QUIZ GATES • TURBO & LIGHTNING' },
    ];

    const spaceThemes = [
        { bg: 'from-[#090d1f] via-[#312e81] to-[#0284c7]', accent: '#38bdf8', glow: 'bg-cyan-400/30', sub: 'STANDARD MISSION • 10 ข้อ' },
        { bg: 'from-[#140a29] via-[#6d28d9] to-[#db2777]', accent: '#e879f9', glow: 'bg-fuchsia-400/30', sub: 'MARATHON MODE • 20 ข้อ' },
        { bg: 'from-[#020617] via-[#1e3a8a] to-[#e11d48]', accent: '#fb7185', glow: 'bg-indigo-400/30', sub: '2P SPLIT BATTLE • ดวลจอเดียว' },
        { bg: 'from-[#042f2e] via-[#0e7490] to-[#1e1b4b]', accent: '#34d399', glow: 'bg-teal-400/30', sub: 'LIVE D1 QUESTION BANK' },
    ];

    const theme = (isKart ? kartThemes : spaceThemes)[variant % 4];

    return (
        <div className={`relative w-full h-full bg-gradient-to-br ${theme.bg} overflow-hidden transition-all duration-700`}>
            <style>{`
                @keyframes sbFloatSlow {
                    0%, 100% { transform: translate(0px, 0px) scale(1); }
                    50% { transform: translate(24px, -16px) scale(1.08); }
                }
                @keyframes sbFloatRev {
                    0%, 100% { transform: translate(0px, 0px) scale(1.04); }
                    50% { transform: translate(-22px, 14px) scale(0.96); }
                }
                @keyframes sbStreak {
                    0% { transform: translateX(-120%) skewX(-24deg); opacity: 0; }
                    20% { opacity: 0.55; }
                    80% { opacity: 0.55; }
                    100% { transform: translateX(260%) skewX(-24deg); opacity: 0; }
                }
                @keyframes sbPulseRing {
                    0%, 100% { transform: scale(1); opacity: 0.35; }
                    50% { transform: scale(1.12); opacity: 0.7; }
                }
                @keyframes sbGridSlide {
                    0% { background-position: 0 0; }
                    100% { background-position: 56px 56px; }
                }
            `}</style>

            {/* Subtle Animated Diagonal Grid */}
            <div
                className="absolute inset-0 opacity-20"
                style={{
                    backgroundImage:
                        'linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)',
                    backgroundSize: '56px 56px',
                    animation: 'sbGridSlide 6s linear infinite',
                }}
            />

            {/* Soft Drifting Ambient Orbs */}
            <div
                className={`absolute -top-16 -right-12 w-80 h-80 rounded-full blur-3xl ${theme.glow}`}
                style={{ animation: 'sbFloatSlow 9s ease-in-out infinite' }}
            />
            <div
                className="absolute -bottom-20 left-1/4 w-72 h-72 rounded-full blur-3xl bg-white/15"
                style={{ animation: 'sbFloatRev 11s ease-in-out infinite' }}
            />

            {/* Animated Speed Light Streaks */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                {[
                    { top: '20%', h: 2, w: '36%', delay: '0s', dur: '3.2s' },
                    { top: '42%', h: 3, w: '48%', delay: '1.1s', dur: '2.8s' },
                    { top: '66%', h: 2, w: '40%', delay: '2.0s', dur: '3.6s' },
                    { top: '80%', h: 1.5, w: '30%', delay: '0.6s', dur: '4.1s' },
                ].map((s, idx) => (
                    <div
                        key={idx}
                        className="absolute left-0 rounded-full"
                        style={{
                            top: s.top,
                            height: s.h,
                            width: s.w,
                            background: `linear-gradient(90deg, transparent, ${theme.accent}, #ffffff, transparent)`,
                            animation: `sbStreak ${s.dur} ${s.delay} linear infinite`,
                        }}
                    />
                ))}
            </div>

            {/* Center-Right Clean Emblem Visual */}
            <div className="absolute right-8 sm:right-14 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                <div
                    className="w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-white/25 flex items-center justify-center bg-white/5 backdrop-blur-sm shadow-[0_0_60px_rgba(255,255,255,0.18)]"
                    style={{ animation: 'sbPulseRing 4.5s ease-in-out infinite' }}
                >
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-black/30 border border-white/30 flex items-center justify-center shadow-2xl rotate-6">
                        {isKart ? (
                            <Flag className="w-12 h-12 sm:w-14 sm:h-14 text-amber-300 drop-shadow-[0_0_18px_rgba(251,191,36,0.75)]" />
                        ) : (
                            <Rocket className="w-12 h-12 sm:w-14 sm:h-14 text-cyan-300 drop-shadow-[0_0_18px_rgba(56,189,248,0.75)]" />
                        )}
                    </div>
                </div>
            </div>

            {/* Top-Left Subtle Scene Tag */}
            <div className="absolute top-4 left-5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/35 border border-white/20 text-white/90 text-[11px] font-black tracking-wider uppercase backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>{theme.sub}</span>
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────
   Steam Store Featured Banner (Clean Animated Promo)
───────────────────────────────────────────── */
const FEATURED_GAMES = [
    {
        id: 'kart-rally',
        title: 'PreExam Kart GP',
        logoTop: 'PREEXAM',
        logoMain: 'KART GP',
        ribbonText: 'NEW 3D EDITION',
        ribbonColor: 'bg-rose-600',
        ratingLine: 'เกมแข่งรถ 3D ตอบคำถาม ก.พ. (3 สนามแข่ง)',
        trendTitle: 'ยอดนิยมในอาเขต',
        trendSub: 'ซิ่ง 3D • ป้ายคำถาม ก.พ. • บอท & เพื่อน',
        priceBadge: 'เล่นฟรี',
        thumbs: [
            { label: 'Alpine 30s', grad: 'from-sky-500 via-blue-600 to-emerald-500' },
            { label: 'Canyon 60s', grad: 'from-amber-500 via-orange-600 to-rose-600' },
            { label: 'Sunset 90s', grad: 'from-indigo-700 via-purple-600 to-orange-400' },
            { label: 'Quiz Gates', grad: 'from-cyan-500 via-sky-600 to-amber-500' },
        ],
    },
    {
        id: 'space-quiz',
        title: 'Space Quiz Shooter',
        logoTop: 'SPACE QUIZ',
        logoMain: 'SHOOTER',
        ribbonText: '2P BATTLE READY',
        ribbonColor: 'bg-cyan-600',
        ratingLine: 'เกมยิงอุกกาบาตคำตอบ ก.พ. (10–20 ข้อ)',
        trendTitle: 'โหมดฝึกสกิลยอดฮิต',
        trendSub: 'ยิงเลเซอร์ตอบไว • เก็บคอมโบ • ดวล 2P',
        priceBadge: 'เล่นฟรี',
        thumbs: [
            { label: '10 ข้อมาตรฐาน', grad: 'from-indigo-700 via-blue-700 to-cyan-500' },
            { label: 'มาราธอน 20 ข้อ', grad: 'from-purple-700 via-fuchsia-600 to-indigo-800' },
            { label: 'ดวล 2P จอเดียว', grad: 'from-sky-700 via-indigo-700 to-rose-600' },
            { label: 'คลังข้อสอบ D1', grad: 'from-slate-800 via-cyan-700 to-emerald-600' },
        ],
    },
];

export default function SteamArcadeBanner() {
    const [activeIdx, setActiveIdx] = useState(0);
    const [thumbHover, setThumbHover] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => {
            setActiveIdx((prev) => (prev + 1) % FEATURED_GAMES.length);
            setThumbHover(0);
        }, 7000);
        return () => clearInterval(timer);
    }, []);

    const game = FEATURED_GAMES[activeIdx];

    const goPrev = () => {
        setActiveIdx((prev) => (prev - 1 + FEATURED_GAMES.length) % FEATURED_GAMES.length);
        setThumbHover(0);
    };
    const goNext = () => {
        setActiveIdx((prev) => (prev + 1) % FEATURED_GAMES.length);
        setThumbHover(0);
    };

    return (
        <div className="relative select-none">
            <div className="relative flex flex-col lg:flex-row rounded-2xl overflow-hidden bg-[#121a24] border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
                {/* Left 65%: Clean Animated Promo Banner + Steam Bottom Title Strip */}
                <div className="relative w-full lg:w-[65%] h-52 sm:h-64 lg:h-[290px] bg-slate-950 overflow-hidden shrink-0">
                    <AnimatedHeroGraphic gameId={game.id} variant={thumbHover} />

                    {/* Classic Steam Bottom Dark Title Bar */}
                    <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent pt-10 pb-3.5 px-5 flex flex-wrap items-end justify-between gap-3 pointer-events-none">
                        <div className="flex items-center gap-3">
                            <div className="leading-none">
                                <div className="text-[11px] sm:text-xs font-black tracking-[0.22em] text-amber-300 uppercase">
                                    {game.logoTop}
                                </div>
                                <div className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow">
                                    {game.logoMain}
                                </div>
                            </div>
                            <span className="h-8 w-[2px] bg-white/30 hidden sm:inline-block" />
                            <span className={`px-3 py-1 rounded ${game.ribbonColor} text-white font-black text-xs sm:text-sm tracking-wide shadow-lg`}>
                                {game.ribbonText}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Right 35%: Steam Dark Info & 2x2 Thumbnail Panel */}
                <div className="w-full lg:w-[35%] bg-gradient-to-b from-[#172230] to-[#0f1722] p-4 sm:p-5 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-white/10">
                    <div>
                        <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                            {game.title}
                        </h2>
                        <p className="text-[#66c0f4] text-xs sm:text-sm font-bold mt-1">
                            {game.ratingLine}
                        </p>

                        <div className="grid grid-cols-2 gap-2 mt-3.5">
                            {game.thumbs.map((th, idx) => (
                                <div
                                    key={th.label}
                                    onMouseEnter={() => setThumbHover(idx)}
                                    onClick={() => setThumbHover(idx)}
                                    className={`relative h-14 sm:h-16 rounded-md overflow-hidden bg-gradient-to-br ${th.grad} cursor-pointer transition-all ${
                                        thumbHover === idx
                                            ? 'ring-2 ring-white brightness-110'
                                            : 'opacity-80 hover:opacity-100'
                                    }`}
                                >
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                                    <span className="absolute bottom-1.5 left-2 right-1 text-[11px] font-black text-white truncate drop-shadow">
                                        {th.label}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-2 border-t border-white/10">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <TrendingUp className="w-6 h-6 text-[#a4d007] shrink-0" />
                            <div className="min-w-0">
                                <div className="text-[#a4d007] font-black text-xs sm:text-sm leading-tight">
                                    {game.trendTitle}
                                </div>
                                <div className="text-slate-300 text-[11px] font-semibold truncate mt-0.5">
                                    {game.trendSub}
                                </div>
                            </div>
                        </div>
                        <span className="px-2.5 py-1 rounded bg-[#4c6b22] text-[#beee11] font-black text-xs shrink-0">
                            {game.priceBadge}
                        </span>
                    </div>
                </div>

                {/* Steam Left/Right Carousel Arrows */}
                <button
                    type="button"
                    onClick={goPrev}
                    aria-label="เกมก่อนหน้า"
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-14 rounded-lg bg-black/45 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer z-10"
                >
                    <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                    type="button"
                    onClick={goNext}
                    aria-label="เกมถัดไป"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-14 rounded-lg bg-black/45 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer z-10"
                >
                    <ChevronRight className="w-6 h-6" />
                </button>
            </div>

            {/* Steam Bottom Indicator Dots */}
            <div className="flex items-center justify-center gap-2 mt-2.5">
                {FEATURED_GAMES.map((g, idx) => (
                    <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                            setActiveIdx(idx);
                            setThumbHover(0);
                        }}
                        aria-label={g.title}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === activeIdx ? 'w-7 bg-white' : 'w-2.5 bg-white/30 hover:bg-white/60'
                        }`}
                    />
                ))}
            </div>
        </div>
    );
}
