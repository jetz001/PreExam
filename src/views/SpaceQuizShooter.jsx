'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    Crosshair,
    Volume2,
    VolumeX,
    RotateCcw,
    Play,
    Trophy,
    Sparkles,
    Heart,
    CheckCircle2,
    XCircle,
    Loader2,
    Smartphone,
    Keyboard,
    User,
    Users,
    Crown,
    Bot,
} from 'lucide-react';
import examService from '../services/examService';
import api from '../services/api';
import { createRoomRealtimeClient } from '../services/roomRealtimeClient';
import SpaceQuizLobby, { PLAYER_COLORS } from '../components/arcade/SpaceQuizLobby';

const BOT_NAMES = [
    'บอท น้องดาว',
    'บอท กัปตันเอไอ',
    'บอท จรวดซิ่ง',
    'บอท ออโรร่า',
    'บอท คอสมอส',
    'บอท เนบิวลา',
];

const BOT_PROFILES = {
    easy: { minThink: 3.2, maxThink: 7.0, accuracy: 0.55, speed: 300 },
    normal: { minThink: 1.7, maxThink: 4.4, accuracy: 0.75, speed: 375 },
    hard: { minThink: 0.85, maxThink: 2.5, accuracy: 0.9, speed: 440 },
};

const LOBBY_ROOM_ID = 'space_quiz_lobby';

const ASSET_BASE = '/arcade/space-quiz';

const CHOICE_META = [
    { key: 'A', label: 'ก', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.22)', border: '#38bdf8', badgeClass: 'bg-sky-500 text-white' },
    { key: 'B', label: 'ข', color: '#34d399', bg: 'rgba(52, 211, 153, 0.22)', border: '#34d399', badgeClass: 'bg-emerald-500 text-white' },
    { key: 'C', label: 'ค', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.22)', border: '#fbbf24', badgeClass: 'bg-amber-500 text-slate-950' },
    { key: 'D', label: 'ง', color: '#fb7185', bg: 'rgba(251, 113, 133, 0.22)', border: '#fb7185', badgeClass: 'bg-rose-500 text-white' },
];

const FALLBACK_QUESTIONS = [
    {
        id: 'demo-1',
        subject: 'ภาษาอังกฤษ ก.พ.',
        question_text: 'The meeting was ______ until next Monday because the director was ill.',
        choices: { A: 'postponed', B: 'prevented', C: 'protected', D: 'provided' },
        correct_answer: 'A',
        explanation: 'postponed แปลว่า เลื่อนออกไป (postpone until = เลื่อนไปจนถึง)',
    },
    {
        id: 'demo-2',
        subject: 'กฎหมาย ก.พ.',
        question_text: 'พ.ร.บ. ระเบียบบริหารราชการแผ่นดิน พ.ศ. 2534 จัดระเบียบบริหารราชการแผ่นดินเป็นกี่ส่วน?',
        choices: { A: '2 ส่วน', B: '3 ส่วน (ส่วนกลาง ส่วนภูมิภาค ส่วนท้องถิ่น)', C: '4 ส่วน', D: '5 ส่วน' },
        correct_answer: 'B',
        explanation: 'มาตรา 4 กำหนดให้จัดระเบียบบริหารราชการแผ่นดินเป็น 3 ส่วน คือ ราชการบริหารส่วนกลาง ส่วนภูมิภาค และส่วนท้องถิ่น',
    },
    {
        id: 'demo-3',
        subject: 'ภาษาไทย ก.พ.',
        question_text: 'สำนวน "น้ำลดตอผุด" มีความหมายตรงกับข้อใด?',
        choices: { A: 'ความจริงที่ปิดบังไว้ปรากฏออกมาเมื่อหมดอำนาจ', B: 'ทำงานไม่รอบคอบ', C: 'พูดจาไม่ตรงไปตรงมา', D: 'รีบร้อนจนเกิดความเสียหาย' },
        correct_answer: 'A',
        explanation: 'น้ำลดตอผุด หมายถึง เมื่อหมดอำนาจหรือหมดวาสนา ความชั่วหรือความจริงที่เคยปกปิดไว้ก็ปรากฏออกมา',
    },
    {
        id: 'demo-4',
        subject: 'ภาษาอังกฤษ ก.พ.',
        question_text: 'คำว่า "Mandatory" มีความหมายใกล้เคียงกับข้อใดมากที่สุด?',
        choices: { A: 'Optional', B: 'Required', C: 'Temporary', D: 'Flexible' },
        correct_answer: 'B',
        explanation: 'Mandatory แปลว่า บังคับ / จำเป็นต้องทำ มีความหมายใกล้เคียงกับ Required',
    },
    {
        id: 'demo-5',
        subject: 'กฎหมาย ก.พ.',
        question_text: 'พ.ร.ฎ. ว่าด้วยหลักเกณฑ์และวิธีการบริหารกิจการบ้านเมืองที่ดี พ.ศ. 2546 มีเป้าหมายกี่ประการ?',
        choices: { A: '5 ประการ', B: '6 ประการ', C: '7 ประการ', D: '8 ประการ' },
        correct_answer: 'C',
        explanation: 'มาตรา 6 กำหนดเป้าหมายการบริหารกิจการบ้านเมืองที่ดีไว้ทั้งหมด 7 ประการ',
    },
    {
        id: 'demo-6',
        subject: 'ภาษาไทย ก.พ.',
        question_text: 'คำในข้อใดสะกดถูกต้องตามพจนานุกรมฉบับราชบัณฑิตยสถาน?',
        choices: { A: 'อนุญาติ', B: 'สังเกตุ', C: 'โอกาส', D: 'กฏหมาย' },
        correct_answer: 'C',
        explanation: 'โอกาส สะกดถูกต้อง (ที่ถูกต้องของคำอื่น: อนุญาต, สังเกต, กฎหมาย)',
    },
    {
        id: 'demo-7',
        subject: 'กฎหมาย ก.พ.',
        question_text: 'พ.ร.บ. มาตรฐานทางจริยธรรม พ.ศ. 2562 กำหนดมาตรฐานทางจริยธรรมของเจ้าหน้าที่ของรัฐไว้กี่ประการ?',
        choices: { A: '5 ประการ', B: '6 ประการ', C: '7 ประการ', D: '9 ประการ' },
        correct_answer: 'C',
        explanation: 'มาตรา 5 แห่ง พ.ร.บ. มาตรฐานทางจริยธรรม พ.ศ. 2562 กำหนดมาตรฐานทางจริยธรรมไว้ 7 ประการ',
    },
    {
        id: 'demo-8',
        subject: 'ภาษาอังกฤษ ก.พ.',
        question_text: 'If she ______ harder, she would pass the civil service exam.',
        choices: { A: 'study', B: 'studies', C: 'studied', D: 'has studied' },
        correct_answer: 'C',
        explanation: 'If-Clause Type 2 (เรื่องสมมติปัจจุบัน): If + V.2, S + would + V.1 → studied',
    },
    {
        id: 'demo-9',
        subject: 'กฎหมาย ก.พ.',
        question_text: 'การออกคำสั่งทางปกครองที่เป็นหนังสือ ต้องแจ้งสิทธิในการอุทธรณ์ภายในกี่วัน (กรณีทั่วไป)?',
        choices: { A: '7 วัน', B: '15 วัน', C: '30 วัน', D: '60 วัน' },
        correct_answer: 'B',
        explanation: 'ตาม พ.ร.บ. วิธีปฏิบัติราชการทางปกครอง มาตรา 44 คู่กรณีมีสิทธิอุทธรณ์คำสั่งทางปกครองภายใน 15 วันนับแต่วันที่ได้รับแจ้ง',
    },
    {
        id: 'demo-10',
        subject: 'ภาษาอังกฤษ ก.พ.',
        question_text: 'คำว่า "Punctual" มีความหมายตรงกับข้อใด?',
        choices: { A: 'สุภาพเรียบร้อย', B: 'ตรงต่อเวลา', C: 'รอบคอบระมัดระวัง', D: 'ขยันหมั่นเพียร' },
        correct_answer: 'B',
        explanation: 'Punctual (adj.) แปลว่า ตรงต่อเวลา เช่น He is always punctual for meetings.',
    },
];

function stripHtml(raw) {
    if (!raw) return '';
    return String(raw)
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim();
}

const CALC_SUBJECT_REGEX = /(คณิต|คำนวณ|อนุกรม|ตาราง|สดมภ์|เงื่อนไขสัญลักษณ์|โอเปอเรต|วิเคราะห์ข้อมูล|math|numeric|calc|quant)/i;
const CALC_TEXT_REGEX = /(อนุกรม|ร้อยละ|เปอร์เซ็นต์|สมการ|คำนวณ|ผลบวก|ผลต่าง|อัตราส่วน|เศษส่วน|พื้นที่|ปริมาตร|ความน่าจะเป็น|ค่าเฉลี่ย|×|÷|√|\d+\s*[+\-*/=]\s*\d+|\d+%)/i;

function isNonCalculationQuestion(q) {
    if (!q) return false;
    const metaText = [
        q.subject,
        q.category,
        q.skill,
        ...(Array.isArray(q.catalogs) ? q.catalogs : [q.catalogs]),
    ]
        .filter(Boolean)
        .join(' ');
    if (CALC_SUBJECT_REGEX.test(metaText)) return false;
    if (CALC_TEXT_REGEX.test(q.question_text || '')) return false;
    return true;
}

function isShortChoiceQuestion(q, maxChoiceLen = 28, maxAvgLen = 22) {
    if (!q || !q.choices) return false;
    const vals = ['A', 'B', 'C', 'D'].map((k) => String(q.choices[k] || '').trim());
    if (vals.some((v) => !v || v.length > maxChoiceLen)) return false;
    const avg = vals.reduce((sum, v) => sum + v.length, 0) / 4;
    return avg <= maxAvgLen;
}

function normalizeQuestion(q, idx) {
    const getChoice = (key, i) => {
        const val =
            q[`choice_${key.toLowerCase()}`] ??
            q.choices?.[key] ??
            (Array.isArray(q.choices) ? q.choices[i] : '');
        return stripHtml(val);
    };
    const choices = {
        A: getChoice('A', 0),
        B: getChoice('B', 1),
        C: getChoice('C', 2),
        D: getChoice('D', 3),
    };
    const correct = String(q.correct_answer || '').trim().toUpperCase();
    const text = stripHtml(q.question_text);
    if (!text || !['A', 'B', 'C', 'D'].includes(correct)) return null;
    if (!choices.A || !choices.B || !choices.C || !choices.D) return null;
    return {
        id: q.id || `q-${idx}`,
        subject: q.skill || q.category || q.subject || 'แนวข้อสอบ ก.พ.',
        category: q.category || '',
        skill: q.skill || '',
        catalogs: q.catalogs || [],
        question_text: text,
        choices,
        correct_answer: correct,
        explanation: stripHtml(q.explanation || ''),
    };
}

function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function formatMeteorLines(rawText, maxCharsPerLine = 13, maxLines = 2) {
    const text = String(rawText || '').trim();
    if (!text) return [''];
    if (text.length <= maxCharsPerLine) return [text];

    const lines = [];
    let rest = text;
    for (let lineIdx = 0; lineIdx < maxLines; lineIdx++) {
        if (rest.length <= maxCharsPerLine) {
            lines.push(rest);
            rest = '';
            break;
        }
        const isLast = lineIdx === maxLines - 1;
        if (isLast) {
            lines.push(`${rest.slice(0, Math.max(1, maxCharsPerLine - 1)).trimEnd()}...`);
            rest = '';
        } else {
            // Try breaking nicely on space if present near the limit
            const slice = rest.slice(0, maxCharsPerLine);
            const lastSpace = slice.lastIndexOf(' ');
            if (lastSpace >= Math.floor(maxCharsPerLine * 0.55)) {
                lines.push(slice.slice(0, lastSpace).trimEnd());
                rest = rest.slice(lastSpace + 1).trimStart();
            } else {
                lines.push(slice.trimEnd());
                rest = rest.slice(maxCharsPerLine).trimStart();
            }
        }
    }
    return lines;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

export default function SpaceQuizShooter({ onExit = null, onRaceFinish = null, gameId = 'space-quiz-shooter', initialPlayMode = 'solo', questionLimit = 10 } = {}) {
    const navigate = useNavigate();
    const handleExit = useCallback(() => {
        if (typeof onExit === 'function') {
            onExit();
        } else {
            navigate('/arcade');
        }
    }, [navigate, onExit]);

    // UI State
    const playMode = initialPlayMode === 'multi' ? 'multi' : 'solo';
    const [phase, setPhase] = useState(playMode === 'multi' ? 'lobby' : 'menu'); // 'lobby' | 'room' | 'menu' | 'playing' | 'gameover'
    const [loadingQuestions, setLoadingQuestions] = useState(true);
    const [questionSource, setQuestionSource] = useState('demo'); // 'api' | 'demo'
    const [questionPool, setQuestionPool] = useState(FALLBACK_QUESTIONS);
    const [muted, setMuted] = useState(false);

    // Multiplayer Lobby & Room State
    const myIdRef = useRef(null);
    if (!myIdRef.current) {
        let uid = 'guest';
        if (typeof window !== 'undefined') {
            try {
                const u = JSON.parse(localStorage.getItem('user') || 'null');
                if (u?.id) uid = String(u.id);
            } catch {
                // ignore
            }
        }
        myIdRef.current = `sq_${uid}_${Math.random().toString(36).slice(2, 6)}`;
    }
    const [nickname, setNickname] = useState(() => {
        if (typeof window === 'undefined') return 'นักบินอวกาศ';
        try {
            const u = JSON.parse(localStorage.getItem('user') || 'null');
            const name = u?.display_name || u?.username;
            if (name) return String(name).slice(0, 20);
        } catch {
            // ignore
        }
        return `นักบิน #${Math.floor(100 + Math.random() * 900)}`;
    });
    const [wsConnected, setWsConnected] = useState(false);
    const [openRooms, setOpenRooms] = useState([]);
    const [currentRoom, setCurrentRoom] = useState(null);
    const [botDifficulty, setBotDifficulty] = useState('normal');
    const [roomQuestionCount, setRoomQuestionCount] = useState(10);
    const [joinError, setJoinError] = useState('');
    const [multiScores, setMultiScores] = useState([]); // [{ id, name, isBot, colorIndex, score, combo }]

    const wsClientRef = useRef(null);
    const currentRoomRef = useRef(null);
    const phaseRef = useRef(phase);
    const nicknameRef = useRef(nickname);
    const pendingJoinTimeoutRef = useRef(null);
    const lastStateSyncRef = useRef(0);
    const lastBotSyncRef = useRef(0);

    useEffect(() => {
        currentRoomRef.current = currentRoom;
    }, [currentRoom]);

    useEffect(() => {
        phaseRef.current = phase;
    }, [phase]);

    useEffect(() => {
        nicknameRef.current = nickname;
    }, [nickname]);

    const isHost = Boolean(currentRoom && currentRoom.hostId === myIdRef.current);

    // Live HUD State
    const [currentQuestion, setCurrentQuestion] = useState(null);
    const [questionIndex, setQuestionIndex] = useState(0);
    const [totalQuestions, setTotalQuestions] = useState(10);
    const [score, setScore] = useState(0);
    const [p2Score, setP2Score] = useState(0);
    const [bestScore, setBestScore] = useState(() => {
        if (typeof window === 'undefined') return 0;
        return Number(localStorage.getItem('preexam_space_quiz_best') || 0);
    });
    const [lives, setLives] = useState(3);
    const [combo, setCombo] = useState(0);
    const [maxCombo, setMaxCombo] = useState(0);
    const [correctCount, setCorrectCount] = useState(0);
    const [answeredCount, setAnsweredCount] = useState(0);
    const [mistakes, setMistakes] = useState([]);
    const [feedback, setFeedback] = useState(null); // { type: 'correct'|'wrong'|'timeout', text: string }
    const [timeLeft, setTimeLeft] = useState(15);
    const [scoreSaveStatus, setScoreSaveStatus] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'guest' | 'error'
    const [leaderboard, setLeaderboard] = useState([]);

    // Refs for canvas & game loop
    const canvasRef = useRef(null);
    const containerRef = useRef(null);
    const imagesRef = useRef({});
    const audioRef = useRef({});
    const mutedRef = useRef(false);
    const keysRef = useRef({});
    const pointerDragRef = useRef({
        p1: { pointerId: null, targetX: null, targetY: null },
        p2: { pointerId: null, targetX: null, targetY: null },
    });

    const gameRef = useRef({
        running: false,
        mode: 'solo',
        myId: null,
        isHost: false,
        roundResolvedIdx: -1,
        ships: [],
        width: 800,
        height: 460,
        bgScroll: 0,
        time: 0,
        playerX: 400,
        playerY: 390,
        playerTilt: 0,
        p2X: 560,
        p2Y: 390,
        p2Tilt: 0,
        invulnTimer: 0,
        p2InvulnTimer: 0,
        shootCooldown: 0,
        p2ShootCooldown: 0,
        score: 0,
        p2Score: 0,
        lives: 3,
        combo: 0,
        p2Combo: 0,
        maxCombo: 0,
        correctCount: 0,
        answeredCount: 0,
        mistakes: [],
        deck: [],
        qIdx: 0,
        roundCooldown: 0,
        meteorSpawnTimer: 0,
        questionTimer: 15,
        lasers: [],
        meteors: [],
        particles: [],
        bgStars: [],
    });

    useEffect(() => {
        mutedRef.current = muted;
    }, [muted]);

    // Preload Kenney CC0 sprites & audio
    useEffect(() => {
        const spriteFiles = {
            bg: `${ASSET_BASE}/darkPurple.png`,
            ship: `${ASSET_BASE}/playerShip1_blue.png`,
            ship2: `${ASSET_BASE}/playerShip1_red.png`,
            life: `${ASSET_BASE}/playerLife1_blue.png`,
            fire1: `${ASSET_BASE}/fire01.png`,
            fire2: `${ASSET_BASE}/fire02.png`,
            shield: `${ASSET_BASE}/shield1.png`,
            laser: `${ASSET_BASE}/laserBlue01.png`,
            laser2: `${ASSET_BASE}/laserRed01.png`,
            star: `${ASSET_BASE}/star1.png`,
            meteor1: `${ASSET_BASE}/meteor1.png`,
            meteor2: `${ASSET_BASE}/meteor2.png`,
            meteor3: `${ASSET_BASE}/meteor3.png`,
            meteor4: `${ASSET_BASE}/meteor4.png`,
        };
        Object.entries(spriteFiles).forEach(([k, src]) => {
            const img = new Image();
            img.src = src;
            imagesRef.current[k] = img;
        });

        const audioFiles = {
            laser: `${ASSET_BASE}/sfx_laser1.ogg`,
            correct: `${ASSET_BASE}/sfx_twoTone.ogg`,
            wrong: `${ASSET_BASE}/sfx_shieldDown.ogg`,
            lose: `${ASSET_BASE}/sfx_lose.ogg`,
        };
        Object.entries(audioFiles).forEach(([k, src]) => {
            const a = new Audio(src);
            a.preload = 'auto';
            a.volume = k === 'laser' ? 0.35 : 0.55;
            audioRef.current[k] = a;
        });
    }, []);

    const seenQuestionIdsRef = useRef(new Set());

    // Load random non-calculation, short-choice questions from PreExam D1 API
    const loadRandomQuestions = useCallback(async () => {
        setLoadingQuestions(true);
        try {
            const res = await examService.getQuestions({ limit: 260, orderBy: 'random', _t: Date.now() });
            const rawList = Array.isArray(res?.data?.rows)
                ? res.data.rows
                : Array.isArray(res?.rows)
                    ? res.rows
                    : Array.isArray(res?.data)
                        ? res.data
                        : Array.isArray(res)
                            ? res
                            : Array.isArray(res?.questions)
                                ? res.questions
                                : [];
            const nonCalc = rawList
                .map(normalizeQuestion)
                .filter((q) => q && q.question_text.length <= 180 && isNonCalculationQuestion(q));

            // Tier 1: very short choices (<= 28 chars each, avg <= 22)
            let valid = nonCalc.filter((q) => isShortChoiceQuestion(q, 28, 22));
            // Tier 2 fallback if batch had fewer than 10: slightly wider (<= 40 chars each, avg <= 30)
            if (valid.length < 10) {
                valid = nonCalc.filter((q) => isShortChoiceQuestion(q, 40, 30));
            }

            if (valid.length >= 4) {
                setQuestionPool(valid);
                setQuestionSource('api');
                return valid;
            }
            const shortFallback = FALLBACK_QUESTIONS.filter((q) => isShortChoiceQuestion(q, 40, 30));
            const fallbackDeck = shortFallback.length >= 4 ? shortFallback : FALLBACK_QUESTIONS;
            setQuestionPool(fallbackDeck);
            setQuestionSource('demo');
            return fallbackDeck;
        } catch {
            const shortFallback = FALLBACK_QUESTIONS.filter((q) => isShortChoiceQuestion(q, 40, 30));
            const fallbackDeck = shortFallback.length >= 4 ? shortFallback : FALLBACK_QUESTIONS;
            setQuestionPool(fallbackDeck);
            setQuestionSource('demo');
            return fallbackDeck;
        } finally {
            setLoadingQuestions(false);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        loadRandomQuestions();
        // Load live scoreboard on mount
        api.get(`/arcade/${gameId}/leaderboard`)
            .then((res) => {
                if (!cancelled && res?.data?.success && Array.isArray(res.data.data)) {
                    setLeaderboard(res.data.data.slice(0, 5));
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [gameId, loadRandomQuestions]);

    const playSfx = useCallback((key) => {
        if (mutedRef.current) return;
        const base = audioRef.current[key];
        if (!base) return;
        try {
            const clone = base.cloneNode();
            clone.volume = base.volume;
            clone.play().catch(() => {});
        } catch {
            // ignore autoplay errors
        }
    }, []);

    const spawnBurst = useCallback((x, y, color, count = 18) => {
        const g = gameRef.current;
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 70 + Math.random() * 220;
            g.particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0.3 + Math.random() * 0.35,
                maxLife: 0.65,
                color,
                size: 3 + Math.random() * 4.5,
            });
        }
    }, []);

    const makeMeteor = useCallback((meta, choiceText, width, yOffset, qIdx, laneIdx = null) => {
        const speedBoost = 1 + Math.min(0.45, qIdx * 0.04);
        const isNarrow = width < 520;
        const radius = isNarrow ? 38 + Math.random() * 6 : 46 + Math.random() * 8;
        const lines = formatMeteorLines(choiceText, isNarrow ? 11 : 14, 2);
        const lanes = isNarrow ? 3 : 4;
        const lane = laneIdx !== null ? laneIdx % lanes : Math.floor(Math.random() * lanes);
        const laneW = width / lanes;
        const pad = radius + 16;
        const rawX = laneW * (lane + 0.5) + (Math.random() - 0.5) * Math.min(24, laneW * 0.22);
        const x = Math.max(pad, Math.min(width - pad, rawX));
        return {
            choiceKey: meta.key,
            label: meta.label,
            choiceText,
            lines,
            color: meta.color,
            x,
            y: yOffset,
            speed: (44 + Math.random() * 28) * speedBoost,
            rot: Math.random() * Math.PI * 2,
            rotSpd: (Math.random() - 0.5) * 1.1,
            radius,
            spriteKey: `meteor${Math.floor(Math.random() * 4) + 1}`,
        };
    }, []);

    const syncMultiScoresUI = useCallback(() => {
        const g = gameRef.current;
        if (g.mode !== 'multi') return;
        const snapshot = g.ships
            .map((s) => ({
                id: s.id,
                name: s.name,
                isBot: s.isBot,
                difficulty: s.difficulty,
                colorIndex: s.colorIndex,
                score: s.score,
                combo: s.combo,
                correctCount: s.correctCount || 0,
            }))
            .sort((a, b) => b.score - a.score);
        setMultiScores(snapshot);
    }, []);

    const resetBotsForQuestion = useCallback((width) => {
        const g = gameRef.current;
        if (g.mode !== 'multi') return;
        for (const s of g.ships) {
            if (!s.isBot) continue;
            const prof = BOT_PROFILES[s.difficulty] || BOT_PROFILES.normal;
            s.botThinkTimer = prof.minThink + Math.random() * (prof.maxThink - prof.minThink);
            s.botWillBeCorrect = Math.random() < prof.accuracy;
            s.botPatrolX = Math.max(48, Math.min(width - 48, width * (0.12 + Math.random() * 0.76)));
        }
    }, []);

    const spawnChoiceMeteors = useCallback((qIdx, width) => {
        const g = gameRef.current;
        const q = g.deck[qIdx];
        const correctMeta = CHOICE_META.find((c) => c.key === q?.correct_answer) || CHOICE_META[0];
        // Initial wave: 6 big readable meteors (all 4 choices + 2 repeats, spaced vertically so text never overlaps)
        const initialMetas = shuffleArray([
            ...CHOICE_META,
            correctMeta,
            CHOICE_META[Math.floor(Math.random() * 4)],
        ]);
        const lanes = width < 520 ? 3 : 4;
        g.meteors = initialMetas.map((meta, i) => {
            const row = Math.floor(i / lanes);
            const col = i % lanes;
            const choiceText = q?.choices?.[meta.key] || meta.label;
            return makeMeteor(meta, choiceText, width, -55 - row * 140 - col * 36, qIdx, col);
        });
        g.meteorSpawnTimer = 0.85;
        g.questionTimer = 18;
        setTimeLeft(18);
        resetBotsForQuestion(width);
    }, [makeMeteor, resetBotsForQuestion]);

    const emitRoomMessage = useCallback((payload) => {
        const client = wsClientRef.current;
        const room = currentRoomRef.current;
        if (!client || !room?.code) return;
        client.emit('send_message', {
            roomId: `space_quiz_room_${room.code}`,
            from: myIdRef.current,
            ...payload,
        });
    }, []);

    const emitLobbyMessage = useCallback((payload) => {
        const client = wsClientRef.current;
        if (!client) return;
        client.emit('send_message', {
            roomId: LOBBY_ROOM_ID,
            from: myIdRef.current,
            ...payload,
        });
    }, []);

    const finishGame = useCallback((broadcastToRoom = true) => {
        const g = gameRef.current;
        g.running = false;
        let submitScore = g.score;
        if (g.mode === 'multi') {
            const myShip = g.ships.find((s) => s.id === g.myId);
            submitScore = myShip ? myShip.score : g.score;
            syncMultiScoresUI();
            if (broadcastToRoom && g.isHost && currentRoomRef.current) {
                const updatedRoom = { ...currentRoomRef.current, status: 'waiting' };
                setCurrentRoom(updatedRoom);
                emitRoomMessage({
                    sqType: 'game_over',
                    standings: g.ships.map((s) => ({
                        id: s.id,
                        name: s.name,
                        isBot: s.isBot,
                        difficulty: s.difficulty,
                        colorIndex: s.colorIndex,
                        score: s.score,
                        combo: s.combo,
                        correctCount: s.correctCount || 0,
                    })),
                });
                emitLobbyMessage({ sqType: 'room_announce', room: updatedRoom });
            }
        }
        setScore(submitScore);
        setP2Score(g.p2Score);
        setMaxCombo(g.maxCombo);
        setCorrectCount(g.correctCount);
        setAnsweredCount(g.answeredCount);
        setMistakes([...g.mistakes]);
        setBestScore((prev) => {
            const next = Math.max(prev, submitScore);
            try {
                localStorage.setItem('preexam_space_quiz_best', String(next));
            } catch {
                // ignore storage errors
            }
            return next;
        });
        setPhase('gameover');
        try {
            if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
                window.parent.postMessage({ type: 'GAME_OVER', score: submitScore }, '*');
            }
        } catch {
            // ignore cross-origin postMessage errors
        }

        if (typeof onRaceFinish === 'function') {
            try { onRaceFinish(submitScore); } catch { /* ignore */ }
        }

        // Save score directly to Arcade D1 backend & load top leaderboard
        (async () => {
            setScoreSaveStatus('saving');
            try {
                await api.post('/arcade/score', { game_id: gameId, score: submitScore });
                setScoreSaveStatus('saved');
            } catch (err) {
                const st = err?.response?.status;
                setScoreSaveStatus(st === 401 || st === 403 ? 'guest' : 'error');
            }
            try {
                const res = await api.get(`/arcade/${gameId}/leaderboard`);
                if (res?.data?.success && Array.isArray(res.data.data)) {
                    setLeaderboard(res.data.data.slice(0, 5));
                }
            } catch {
                // ignore leaderboard fetch errors
            }
        })();
    }, [emitLobbyMessage, emitRoomMessage, gameId, onRaceFinish, syncMultiScoresUI]);

    const advanceQuestion = useCallback(() => {
        const g = gameRef.current;
        if (g.mode === 'solo' && g.lives <= 0) {
            playSfx('lose');
            finishGame();
            return;
        }
        const nextIdx = g.qIdx + 1;
        if (nextIdx >= g.deck.length) {
            finishGame(true);
            return;
        }
        g.qIdx = nextIdx;
        g.lasers = [];
        setQuestionIndex(nextIdx);
        setCurrentQuestion(g.deck[nextIdx]);
        spawnChoiceMeteors(nextIdx, g.width);
    }, [finishGame, playSfx, spawnChoiceMeteors]);

    const fireLaser = useCallback((owner = 1) => {
        const g = gameRef.current;
        if (!g.running || g.roundCooldown > 0) return;
        if (g.mode === 'multi') {
            const myShip = g.ships.find((s) => s.id === g.myId);
            if (!myShip || myShip.shootCooldown > 0) return;
            myShip.shootCooldown = 0.24;
            g.lasers.push({
                x: myShip.x,
                y: myShip.y - 34,
                speed: 740,
                ownerId: myShip.id,
                colorIndex: myShip.colorIndex,
                localAuthoritative: true,
            });
            emitRoomMessage({
                sqType: 'player_fire',
                playerId: myShip.id,
                xNorm: myShip.x / Math.max(1, g.width),
                yNorm: (myShip.y - 34) / Math.max(1, g.height),
                colorIndex: myShip.colorIndex,
            });
            playSfx('laser');
            return;
        }
        if (g.shootCooldown > 0) return;
        g.shootCooldown = 0.24;
        g.lasers.push({ x: g.playerX, y: g.playerY - 34, speed: 740, owner: 1 });
        playSfx('laser');
    }, [emitRoomMessage, playSfx]);

    const launchMultiplayerMatch = useCallback((deck, playersList, hostFlag) => {
        const g = gameRef.current;
        const w = g.width || 800;
        const h = g.height || 460;
        g.running = true;
        g.mode = 'multi';
        g.myId = myIdRef.current;
        g.isHost = hostFlag;
        g.roundResolvedIdx = -1;
        g.score = 0;
        g.p2Score = 0;
        g.lives = 3;
        g.combo = 0;
        g.p2Combo = 0;
        g.maxCombo = 0;
        g.correctCount = 0;
        g.answeredCount = 0;
        g.mistakes = [];
        g.deck = deck;
        g.qIdx = 0;
        g.lasers = [];
        g.particles = [];
        g.roundCooldown = 0;

        const count = Math.max(1, playersList.length);
        g.ships = playersList.map((p, idx) => {
            const startX = (w / (count + 1)) * (idx + 1);
            const startY = h - 62;
            return {
                id: p.id,
                name: p.name,
                isBot: Boolean(p.isBot),
                difficulty: p.difficulty || 'normal',
                colorIndex: p.colorIndex ?? idx % PLAYER_COLORS.length,
                x: startX,
                y: startY,
                tilt: 0,
                score: 0,
                combo: 0,
                correctCount: 0,
                invulnTimer: 0.8,
                shootCooldown: 0,
                botThinkTimer: 2.0,
                botWillBeCorrect: true,
                botPatrolX: startX,
                remoteTargetX: null,
                remoteTargetY: null,
                remoteTargetTilt: 0,
            };
        });

        if (g.bgStars.length === 0) {
            for (let i = 0; i < 32; i++) {
                g.bgStars.push({
                    x: Math.random() * w,
                    y: Math.random() * h,
                    speed: 22 + Math.random() * 55,
                    scale: 0.25 + Math.random() * 0.55,
                    phase: Math.random() * Math.PI * 2,
                });
            }
        }

        setScore(0);
        setCombo(0);
        setMaxCombo(0);
        setCorrectCount(0);
        setAnsweredCount(0);
        setMistakes([]);
        setFeedback(null);
        setScoreSaveStatus('idle');
        setTotalQuestions(deck.length);
        setQuestionIndex(0);
        setCurrentQuestion(deck[0]);
        syncMultiScoresUI();
        spawnChoiceMeteors(0, w);
        setPhase('playing');
    }, [spawnChoiceMeteors, syncMultiScoresUI]);

    const startGame = useCallback(() => {
        const limit = Math.max(5, Math.min(30, Number(questionLimit) || 10));
        // Prefer unseen questions first so rounds don't repeat!
        const unseen = questionPool.filter((q) => !seenQuestionIdsRef.current.has(q.id));
        let sourcePool = unseen.length >= limit ? unseen : questionPool;
        if (unseen.length < limit) {
            seenQuestionIdsRef.current.clear();
            // Refresh a new random batch from D1 in the background for next round
            loadRandomQuestions();
        }
        const deck = shuffleArray(sourcePool).slice(0, Math.min(limit, sourcePool.length));
        deck.forEach((q) => seenQuestionIdsRef.current.add(q.id));
        const g = gameRef.current;
        g.running = true;
        g.mode = 'solo';
        g.ships = [];
        g.score = 0;
        g.p2Score = 0;
        g.lives = 3;
        g.combo = 0;
        g.p2Combo = 0;
        g.maxCombo = 0;
        g.correctCount = 0;
        g.answeredCount = 0;
        g.mistakes = [];
        g.deck = deck;
        g.qIdx = 0;
        g.lasers = [];
        g.particles = [];
        g.invulnTimer = 0.8;
        g.p2InvulnTimer = 0.8;
        g.shootCooldown = 0;
        g.p2ShootCooldown = 0;
        g.roundCooldown = 0;
        g.playerX = g.width * 0.5;
        g.playerY = g.height - 62;
        g.playerTilt = 0;

        if (g.bgStars.length === 0) {
            for (let i = 0; i < 32; i++) {
                g.bgStars.push({
                    x: Math.random() * g.width,
                    y: Math.random() * g.height,
                    speed: 22 + Math.random() * 55,
                    scale: 0.25 + Math.random() * 0.55,
                    phase: Math.random() * Math.PI * 2,
                });
            }
        }

        setScore(0);
        setP2Score(0);
        setLives(3);
        setCombo(0);
        setMaxCombo(0);
        setCorrectCount(0);
        setAnsweredCount(0);
        setMistakes([]);
        setFeedback(null);
        setScoreSaveStatus('idle');
        setTotalQuestions(deck.length);
        setQuestionIndex(0);
        setCurrentQuestion(deck[0]);
        spawnChoiceMeteors(0, g.width);
        setPhase('playing');
    }, [loadRandomQuestions, questionPool, spawnChoiceMeteors]);

    // ── MULTIPLAYER REALTIME WEBSOCKET CONNECTION (Lobby + Room + Live Match Sync) ──
    useEffect(() => {
        if (playMode !== 'multi') return;
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        let baseUrl = api.defaults.baseURL || (typeof window !== 'undefined' ? window.location.origin : '');
        if (baseUrl.startsWith('/') && typeof window !== 'undefined') {
            baseUrl = window.location.origin + baseUrl;
        }
        if (!baseUrl) return;

        let client;
        try {
            client = createRoomRealtimeClient({
                baseUrl,
                path: '/ws',
                token,
                userId: myIdRef.current,
            });
        } catch {
            return;
        }
        wsClientRef.current = client;

        const showBanner = (type, text) => {
            setFeedback({ type, text });
            setTimeout(() => {
                setFeedback((curr) => (curr && curr.text === text ? null : curr));
            }, 1350);
        };

        client.on('connect', () => {
            setWsConnected(true);
            client.emit('join_room', { roomId: LOBBY_ROOM_ID, userId: myIdRef.current });
            client.emit('send_message', {
                roomId: LOBBY_ROOM_ID,
                sqType: 'lobby_query',
                from: myIdRef.current,
            });
            if (currentRoomRef.current?.code) {
                client.emit('join_room', {
                    roomId: `space_quiz_room_${currentRoomRef.current.code}`,
                    userId: myIdRef.current,
                });
            }
        });

        client.on('disconnect', () => {
            setWsConnected(false);
        });

        client.on('receive_message', (msg) => {
            if (!msg || !msg.sqType) return;
            const myId = myIdRef.current;

            // 1. Lobby discovery messages
            if (msg.roomId === LOBBY_ROOM_ID) {
                if (msg.sqType === 'lobby_query') {
                    const room = currentRoomRef.current;
                    if (room && room.hostId === myId) {
                        client.emit('send_message', {
                            roomId: LOBBY_ROOM_ID,
                            sqType: 'room_announce',
                            from: myId,
                            room,
                        });
                    }
                    return;
                }
                if (msg.sqType === 'room_announce' && msg.room?.code) {
                    if (msg.room.hostId === myId) return;
                    setOpenRooms((prev) => {
                        const now = Date.now();
                        const filtered = prev.filter((r) => r.code !== msg.room.code && now - r.lastSeen < 14000);
                        return [{ ...msg.room, lastSeen: now }, ...filtered];
                    });
                    return;
                }
                if (msg.sqType === 'room_remove' && msg.code) {
                    setOpenRooms((prev) => prev.filter((r) => r.code !== msg.code));
                    return;
                }
                return;
            }

            // 2. Room-specific messages
            if (msg.from === myId) return;
            const room = currentRoomRef.current;

            if (msg.sqType === 'join_request' && room && room.hostId === myId) {
                if (room.status !== 'waiting') {
                    client.emit('send_message', {
                        roomId: msg.roomId,
                        sqType: 'join_rejected',
                        targetId: msg.player?.id,
                        reason: 'ห้องนี้เริ่มเกมไปแล้ว',
                    });
                    return;
                }
                const exists = room.players.some((p) => p.id === msg.player?.id);
                if (!exists && room.players.length >= (room.maxPlayers || 4)) {
                    client.emit('send_message', {
                        roomId: msg.roomId,
                        sqType: 'join_rejected',
                        targetId: msg.player?.id,
                        reason: 'ห้องเต็มแล้ว (4/4)',
                    });
                    return;
                }
                let nextPlayers = room.players;
                if (!exists && msg.player?.id) {
                    const usedColors = new Set(room.players.map((p) => p.colorIndex));
                    const freeColor = [0, 1, 2, 3].find((c) => !usedColors.has(c)) ?? (room.players.length % 4);
                    nextPlayers = [
                        ...room.players,
                        {
                            id: msg.player.id,
                            name: msg.player.name || 'นักบิน',
                            isHost: false,
                            isBot: false,
                            colorIndex: freeColor,
                        },
                    ];
                }
                const updatedRoom = { ...room, players: nextPlayers };
                setCurrentRoom(updatedRoom);
                client.emit('send_message', {
                    roomId: msg.roomId,
                    sqType: 'room_state',
                    from: myId,
                    room: updatedRoom,
                });
                client.emit('send_message', {
                    roomId: LOBBY_ROOM_ID,
                    sqType: 'room_announce',
                    from: myId,
                    room: updatedRoom,
                });
                return;
            }

            if (msg.sqType === 'join_rejected' && msg.targetId === myId) {
                if (pendingJoinTimeoutRef.current) {
                    clearTimeout(pendingJoinTimeoutRef.current);
                    pendingJoinTimeoutRef.current = null;
                }
                setJoinError(msg.reason || 'ไม่สามารถเข้าห้องได้');
                return;
            }

            if (msg.sqType === 'room_state' && msg.room) {
                if (pendingJoinTimeoutRef.current) {
                    clearTimeout(pendingJoinTimeoutRef.current);
                    pendingJoinTimeoutRef.current = null;
                }
                setJoinError('');
                setCurrentRoom(msg.room);
                if (phaseRef.current === 'lobby') {
                    setPhase('room');
                }
                return;
            }

            if (msg.sqType === 'player_leave' && room && room.hostId === myId) {
                const updatedRoom = {
                    ...room,
                    players: room.players.filter((p) => p.id !== msg.playerId),
                };
                setCurrentRoom(updatedRoom);
                client.emit('send_message', {
                    roomId: msg.roomId,
                    sqType: 'room_state',
                    from: myId,
                    room: updatedRoom,
                });
                client.emit('send_message', {
                    roomId: LOBBY_ROOM_ID,
                    sqType: 'room_announce',
                    from: myId,
                    room: updatedRoom,
                });
                return;
            }

            if (msg.sqType === 'room_closed') {
                gameRef.current.running = false;
                setCurrentRoom(null);
                setPhase('lobby');
                setJoinError('หัวหน้าห้องปิดห้องแล้ว');
                return;
            }

            if (msg.sqType === 'return_to_room' && msg.room) {
                gameRef.current.running = false;
                setCurrentRoom(msg.room);
                setPhase('room');
                return;
            }

            if (msg.sqType === 'game_start' && Array.isArray(msg.deck) && Array.isArray(msg.players)) {
                setCurrentRoom((prev) => (prev ? { ...prev, status: 'playing', players: msg.players } : prev));
                launchMultiplayerMatch(msg.deck, msg.players, false);
                return;
            }

            // Live Gameplay Sync
            const g = gameRef.current;
            if (!g.running || g.mode !== 'multi') return;

            if (msg.sqType === 'player_state' && msg.playerId) {
                const ship = g.ships.find((s) => s.id === msg.playerId);
                if (ship && ship.id !== myId) {
                    ship.remoteTargetX = Math.max(36, Math.min(g.width - 36, (msg.xNorm ?? 0.5) * g.width));
                    ship.remoteTargetY = Math.max(g.height * 0.52, Math.min(g.height - 46, (msg.yNorm ?? 0.85) * g.height));
                    ship.remoteTargetTilt = msg.tilt || 0;
                }
                return;
            }

            if (msg.sqType === 'bots_state' && Array.isArray(msg.bots)) {
                for (const b of msg.bots) {
                    const ship = g.ships.find((s) => s.id === b.id && s.isBot);
                    if (ship) {
                        ship.remoteTargetX = Math.max(36, Math.min(g.width - 36, (b.xNorm ?? 0.5) * g.width));
                        ship.remoteTargetY = Math.max(g.height * 0.52, Math.min(g.height - 46, (b.yNorm ?? 0.85) * g.height));
                        ship.remoteTargetTilt = b.tilt || 0;
                    }
                }
                return;
            }

            if (msg.sqType === 'player_fire' && msg.playerId) {
                g.lasers.push({
                    x: (msg.xNorm ?? 0.5) * g.width,
                    y: (msg.yNorm ?? 0.8) * g.height,
                    speed: 740,
                    ownerId: msg.playerId,
                    colorIndex: msg.colorIndex ?? 1,
                    localAuthoritative: false,
                });
                playSfx('laser');
                return;
            }

            if (msg.sqType === 'wrong_hit' && msg.playerId) {
                const ship = g.ships.find((s) => s.id === msg.playerId);
                if (ship) {
                    ship.score = msg.score ?? Math.max(0, ship.score - 50);
                    ship.combo = 0;
                    ship.invulnTimer = 1.2;
                    syncMultiScoresUI();
                    showBanner('wrong', `${ship.name} ยิงผิด (-50)`);
                    playSfx('wrong');
                }
                return;
            }

            if (msg.sqType === 'round_result' && msg.qIdx === g.qIdx && g.roundResolvedIdx !== g.qIdx) {
                g.roundResolvedIdx = g.qIdx;
                if (Array.isArray(msg.scores)) {
                    for (const sc of msg.scores) {
                        const ship = g.ships.find((s) => s.id === sc.id);
                        if (ship) {
                            ship.score = sc.score;
                            ship.combo = sc.combo;
                            ship.correctCount = sc.correctCount ?? ship.correctCount;
                        }
                    }
                }
                syncMultiScoresUI();
                playSfx('correct');
                spawnBurst(g.width * 0.5, g.height * 0.4, '#34d399', 26);
                showBanner('correct', `${msg.winnerName} ยิงถูก! +${msg.points}${msg.combo > 1 ? ` (x${msg.combo})` : ''}`);
                g.meteors = [];
                g.roundCooldown = 0.85;
                return;
            }

            if (msg.sqType === 'game_over' && Array.isArray(msg.standings)) {
                for (const sc of msg.standings) {
                    const ship = g.ships.find((s) => s.id === sc.id);
                    if (ship) {
                        ship.score = sc.score;
                        ship.combo = sc.combo;
                        ship.correctCount = sc.correctCount ?? ship.correctCount;
                    }
                }
                finishGame(false);
            }
        });

        // Periodic heartbeat for host room announcement & pruning stale rooms in lobby
        const heartbeat = setInterval(() => {
            const room = currentRoomRef.current;
            if (room && room.hostId === myIdRef.current && client.connected) {
                client.emit('send_message', {
                    roomId: LOBBY_ROOM_ID,
                    sqType: 'room_announce',
                    from: myIdRef.current,
                    room,
                });
            }
            const now = Date.now();
            setOpenRooms((prev) => prev.filter((r) => now - r.lastSeen < 14000));
        }, 3500);

        return () => {
            clearInterval(heartbeat);
            if (pendingJoinTimeoutRef.current) clearTimeout(pendingJoinTimeoutRef.current);
            const room = currentRoomRef.current;
            if (room && room.hostId === myIdRef.current && client.connected) {
                client.emit('send_message', {
                    roomId: LOBBY_ROOM_ID,
                    sqType: 'room_remove',
                    from: myIdRef.current,
                    code: room.code,
                });
                client.emit('send_message', {
                    roomId: `space_quiz_room_${room.code}`,
                    sqType: 'room_closed',
                    from: myIdRef.current,
                });
            }
            client.disconnect();
            wsClientRef.current = null;
        };
    }, [finishGame, launchMultiplayerMatch, playMode, playSfx, spawnBurst, syncMultiScoresUI]);

    // Lobby & Room Action Handlers
    const handleRefreshRooms = useCallback(() => {
        emitLobbyMessage({ sqType: 'lobby_query' });
    }, [emitLobbyMessage]);

    const handleCreateRoom = useCallback(() => {
        const code = String(Math.floor(1000 + Math.random() * 9000));
        const hostName = nicknameRef.current.trim() || 'หัวหน้าห้อง';
        const newRoom = {
            code,
            hostId: myIdRef.current,
            hostName,
            maxPlayers: 4,
            questionCount: roomQuestionCount,
            status: 'waiting',
            players: [
                {
                    id: myIdRef.current,
                    name: hostName,
                    isHost: true,
                    isBot: false,
                    colorIndex: 0,
                },
            ],
        };
        setJoinError('');
        setCurrentRoom(newRoom);
        setPhase('room');
        if (wsClientRef.current) {
            wsClientRef.current.emit('join_room', {
                roomId: `space_quiz_room_${code}`,
                userId: myIdRef.current,
            });
            wsClientRef.current.emit('send_message', {
                roomId: LOBBY_ROOM_ID,
                sqType: 'room_announce',
                from: myIdRef.current,
                room: newRoom,
            });
        }
    }, [roomQuestionCount]);

    const handleJoinRoom = useCallback((codeRaw) => {
        const code = String(codeRaw || '').trim().toUpperCase();
        if (!code) return;
        setJoinError('');
        const client = wsClientRef.current;
        if (!client || !client.connected) {
            setJoinError('ยังเชื่อมต่อเซิร์ฟเวอร์ห้องไม่ได้ กรุณาลองใหม่หรือสร้างห้องเล่นกับบอท');
            return;
        }
        const playerName = nicknameRef.current.trim() || 'นักบิน';
        const roomChannel = `space_quiz_room_${code}`;
        client.emit('join_room', { roomId: roomChannel, userId: myIdRef.current });
        client.emit('send_message', {
            roomId: roomChannel,
            sqType: 'join_request',
            from: myIdRef.current,
            player: { id: myIdRef.current, name: playerName },
        });
        if (pendingJoinTimeoutRef.current) clearTimeout(pendingJoinTimeoutRef.current);
        pendingJoinTimeoutRef.current = setTimeout(() => {
            if (phaseRef.current === 'lobby') {
                setJoinError(`ไม่พบห้องรหัส ${code} หรือหัวหน้าห้องปิดห้องไปแล้ว`);
            }
        }, 3000);
    }, []);

    const handleAddBot = useCallback(() => {
        const room = currentRoomRef.current;
        if (!room || room.hostId !== myIdRef.current) return;
        if (room.players.length >= (room.maxPlayers || 4)) return;
        const usedNames = new Set(room.players.map((p) => p.name));
        const usedColors = new Set(room.players.map((p) => p.colorIndex));
        const botName = BOT_NAMES.find((n) => !usedNames.has(n)) || `บอท #${room.players.length + 1}`;
        const freeColor = [0, 1, 2, 3].find((c) => !usedColors.has(c)) ?? (room.players.length % 4);
        const newBot = {
            id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            name: botName,
            isHost: false,
            isBot: true,
            difficulty: botDifficulty,
            colorIndex: freeColor,
        };
        const updatedRoom = { ...room, players: [...room.players, newBot] };
        setCurrentRoom(updatedRoom);
        emitRoomMessage({ sqType: 'room_state', room: updatedRoom });
        emitLobbyMessage({ sqType: 'room_announce', room: updatedRoom });
    }, [botDifficulty, emitLobbyMessage, emitRoomMessage]);

    const handleRemoveBot = useCallback((botId) => {
        const room = currentRoomRef.current;
        if (!room || room.hostId !== myIdRef.current) return;
        const updatedRoom = {
            ...room,
            players: room.players.filter((p) => p.id !== botId),
        };
        setCurrentRoom(updatedRoom);
        emitRoomMessage({ sqType: 'room_state', room: updatedRoom });
        emitLobbyMessage({ sqType: 'room_announce', room: updatedRoom });
    }, [emitLobbyMessage, emitRoomMessage]);

    const handleQuestionCountChange = useCallback((cnt) => {
        setRoomQuestionCount(cnt);
        const room = currentRoomRef.current;
        if (room && room.hostId === myIdRef.current) {
            const updatedRoom = { ...room, questionCount: cnt };
            setCurrentRoom(updatedRoom);
            emitRoomMessage({ sqType: 'room_state', room: updatedRoom });
            emitLobbyMessage({ sqType: 'room_announce', room: updatedRoom });
        }
    }, [emitLobbyMessage, emitRoomMessage]);

    const handleStartRoomGame = useCallback(() => {
        const room = currentRoomRef.current;
        if (!room || room.hostId !== myIdRef.current || room.players.length < 2) return;
        const qCount = Math.min(room.questionCount || roomQuestionCount, questionPool.length);
        const unseen = questionPool.filter((q) => !seenQuestionIdsRef.current.has(q.id));
        const sourcePool = unseen.length >= qCount ? unseen : questionPool;
        if (unseen.length < qCount) {
            seenQuestionIdsRef.current.clear();
            loadRandomQuestions();
        }
        const deck = shuffleArray(sourcePool).slice(0, qCount);
        deck.forEach((q) => seenQuestionIdsRef.current.add(q.id));

        const playingRoom = { ...room, status: 'playing' };
        setCurrentRoom(playingRoom);
        emitRoomMessage({
            sqType: 'game_start',
            deck,
            players: playingRoom.players,
        });
        emitLobbyMessage({ sqType: 'room_announce', room: playingRoom });
        launchMultiplayerMatch(deck, playingRoom.players, true);
    }, [emitLobbyMessage, emitRoomMessage, launchMultiplayerMatch, loadRandomQuestions, questionPool, roomQuestionCount]);

    const handleLeaveRoom = useCallback(() => {
        const room = currentRoomRef.current;
        if (room) {
            if (room.hostId === myIdRef.current) {
                emitRoomMessage({ sqType: 'room_closed' });
                emitLobbyMessage({ sqType: 'room_remove', code: room.code });
            } else {
                emitRoomMessage({ sqType: 'player_leave', playerId: myIdRef.current });
            }
            wsClientRef.current?.emit('leave_room', {
                roomId: `space_quiz_room_${room.code}`,
                userId: myIdRef.current,
            });
        }
        gameRef.current.running = false;
        setCurrentRoom(null);
        setPhase('lobby');
    }, [emitLobbyMessage, emitRoomMessage]);

    const handleReturnToRoom = useCallback(() => {
        const room = currentRoomRef.current;
        if (!room) {
            setPhase('lobby');
            return;
        }
        const waitingRoom = { ...room, status: 'waiting' };
        setCurrentRoom(waitingRoom);
        if (room.hostId === myIdRef.current) {
            emitRoomMessage({ sqType: 'return_to_room', room: waitingRoom });
            emitLobbyMessage({ sqType: 'room_announce', room: waitingRoom });
        }
        setPhase('room');
    }, [emitLobbyMessage, emitRoomMessage]);

    // Keyboard controls
    useEffect(() => {
        const onKeyDown = (e) => {
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(e.key) || e.code === 'Space') {
                if (gameRef.current.running) e.preventDefault();
            }
            keysRef.current[e.code] = true;
            if (!gameRef.current.running) return;
            if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'Enter' || e.code === 'KeyF') {
                fireLaser(1);
            }
        };
        const onKeyUp = (e) => {
            keysRef.current[e.code] = false;
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };
    }, [fireLaser]);

    // Responsive canvas sizing + Main 60 FPS loop
    useEffect(() => {
        if (phase !== 'playing') return;
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        const resize = () => {
            const rect = container.getBoundingClientRect();
            const w = Math.max(320, Math.floor(rect.width));
            const h = Math.max(280, Math.floor(rect.height));
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(w * dpr);
            canvas.height = Math.floor(h * dpr);
            const ctx = canvas.getContext('2d');
            if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const g = gameRef.current;
            const prevW = g.width || w;
            g.width = w;
            g.height = h;
            g.playerX = Math.max(36, Math.min(w - 36, (g.playerX / prevW) * w));
            g.playerY = Math.max(h * 0.62, Math.min(h - 52, g.playerY || h - 62));
            if (Array.isArray(g.ships)) {
                for (const s of g.ships) {
                    s.x = Math.max(36, Math.min(w - 36, (s.x / prevW) * w));
                    s.y = Math.max(h * 0.56, Math.min(h - 50, s.y || h - 62));
                }
            }
        };

        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(container);

        let rafId = 0;
        let lastTs = performance.now();

        const triggerFeedback = (type, text) => {
            setFeedback({ type, text });
            setTimeout(() => {
                setFeedback((curr) => (curr && curr.text === text ? null : curr));
            }, 1350);
        };

        const tick = (ts) => {
            const dt = Math.min(0.05, (ts - lastTs) / 1000);
            lastTs = ts;
            const g = gameRef.current;
            const ctx = canvas.getContext('2d');
            if (!ctx || !g.running) return;

            g.time += dt;
            g.bgScroll = (g.bgScroll + 48 * dt) % 256;
            if (g.invulnTimer > 0) g.invulnTimer = Math.max(0, g.invulnTimer - dt);
            if (g.p2InvulnTimer > 0) g.p2InvulnTimer = Math.max(0, g.p2InvulnTimer - dt);
            if (g.shootCooldown > 0) g.shootCooldown = Math.max(0, g.shootCooldown - dt);
            if (g.p2ShootCooldown > 0) g.p2ShootCooldown = Math.max(0, g.p2ShootCooldown - dt);

            // Background stars
            for (const bs of g.bgStars) {
                bs.y += bs.speed * dt;
                if (bs.y > g.height + 16) {
                    bs.y = -16;
                    bs.x = Math.random() * g.width;
                }
            }

            const k = keysRef.current;
            const speed = 460;

            if (g.mode === 'solo') {
                // Solo Player movement (WASD + Arrows + Touch Drag)
                let dx = 0;
                let dy = 0;
                if (k.KeyA || k.ArrowLeft) dx -= 1;
                if (k.KeyD || k.ArrowRight) dx += 1;
                if (k.KeyW || k.ArrowUp) dy -= 1;
                if (k.KeyS || k.ArrowDown) dy += 1;

                if (dx !== 0 || dy !== 0) {
                    const len = Math.hypot(dx, dy);
                    g.playerX += (dx / len) * speed * dt;
                    g.playerY += (dy / len) * speed * dt;
                    g.playerTilt += ((dx / len) * 0.24 - g.playerTilt) * Math.min(1, dt * 14);
                } else if (pointerDragRef.current.p1.pointerId !== null && pointerDragRef.current.p1.targetX !== null) {
                    const diffX = pointerDragRef.current.p1.targetX - g.playerX;
                    const diffY = pointerDragRef.current.p1.targetY - g.playerY;
                    g.playerX += diffX * Math.min(1, dt * 16);
                    g.playerY += diffY * Math.min(1, dt * 14);
                    const tiltTarget = Math.max(-0.26, Math.min(0.26, diffX * 0.008));
                    g.playerTilt += (tiltTarget - g.playerTilt) * Math.min(1, dt * 14);
                } else {
                    g.playerTilt += (0 - g.playerTilt) * Math.min(1, dt * 12);
                }

                g.playerX = Math.max(36, Math.min(g.width - 36, g.playerX));
                g.playerY = Math.max(g.height * 0.52, Math.min(g.height - 46, g.playerY));
            } else {
                // Multiplayer: Update all ships (My Ship, AI Bots on Host, Remote Ships)
                const qNow = g.deck[g.qIdx];
                for (const s of g.ships) {
                    if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
                    if (s.shootCooldown > 0) s.shootCooldown = Math.max(0, s.shootCooldown - dt);

                    if (s.id === g.myId) {
                        // Local human player controls (WASD + Arrows + Pointer Drag)
                        let dx = 0;
                        let dy = 0;
                        if (k.KeyA || k.ArrowLeft) dx -= 1;
                        if (k.KeyD || k.ArrowRight) dx += 1;
                        if (k.KeyW || k.ArrowUp) dy -= 1;
                        if (k.KeyS || k.ArrowDown) dy += 1;

                        if (dx !== 0 || dy !== 0) {
                            const len = Math.hypot(dx, dy);
                            s.x += (dx / len) * speed * dt;
                            s.y += (dy / len) * speed * dt;
                            s.tilt += ((dx / len) * 0.24 - s.tilt) * Math.min(1, dt * 14);
                        } else if (pointerDragRef.current.p1.pointerId !== null && pointerDragRef.current.p1.targetX !== null) {
                            const diffX = pointerDragRef.current.p1.targetX - s.x;
                            const diffY = pointerDragRef.current.p1.targetY - s.y;
                            s.x += diffX * Math.min(1, dt * 16);
                            s.y += diffY * Math.min(1, dt * 14);
                            const tiltTarget = Math.max(-0.26, Math.min(0.26, diffX * 0.008));
                            s.tilt += (tiltTarget - s.tilt) * Math.min(1, dt * 14);
                        } else {
                            s.tilt += (0 - s.tilt) * Math.min(1, dt * 12);
                        }
                        s.x = Math.max(36, Math.min(g.width - 36, s.x));
                        s.y = Math.max(g.height * 0.56, Math.min(g.height - 46, s.y));

                        if (ts - lastStateSyncRef.current > 85) {
                            lastStateSyncRef.current = ts;
                            emitRoomMessage({
                                sqType: 'player_state',
                                playerId: s.id,
                                xNorm: s.x / Math.max(1, g.width),
                                yNorm: s.y / Math.max(1, g.height),
                                tilt: s.tilt,
                            });
                        }
                    } else if (s.isBot && g.isHost) {
                        // AI Bot Controller (authoritative on Host)
                        const prof = BOT_PROFILES[s.difficulty] || BOT_PROFILES.normal;
                        const targetY = g.height - 62;
                        s.y += (targetY - s.y) * Math.min(1, dt * 6);

                        if (g.roundCooldown > 0 || s.botThinkTimer > 0) {
                            if (g.roundCooldown <= 0) {
                                s.botThinkTimer = Math.max(0, s.botThinkTimer - dt);
                            }
                            const diff = s.botPatrolX - s.x;
                            if (Math.abs(diff) < 24) {
                                s.botPatrolX = Math.max(52, Math.min(g.width - 52, g.width * (0.12 + Math.random() * 0.76)));
                            } else {
                                const dir = Math.sign(diff);
                                s.x += dir * (prof.speed * 0.5) * dt;
                                s.tilt += (dir * 0.16 - s.tilt) * Math.min(1, dt * 10);
                            }
                        } else if (qNow) {
                            // Seek matching meteor (correct or decoy depending on botWillBeCorrect)
                            const visibleMeteors = g.meteors.filter((m) => m.y > 12 && m.y < g.height - 95);
                            const candidates = visibleMeteors.filter((m) =>
                                s.botWillBeCorrect
                                    ? m.choiceKey === qNow.correct_answer
                                    : m.choiceKey !== qNow.correct_answer
                            );
                            const target = candidates.sort((a, b) => Math.abs(a.x - s.x) - Math.abs(b.x - s.x))[0];
                            if (target) {
                                const diff = target.x - s.x;
                                if (Math.abs(diff) > 16) {
                                    const dir = Math.sign(diff);
                                    const step = Math.min(Math.abs(diff), prof.speed * dt);
                                    s.x += dir * step;
                                    s.tilt += (dir * 0.22 - s.tilt) * Math.min(1, dt * 12);
                                } else {
                                    s.tilt += (0 - s.tilt) * Math.min(1, dt * 12);
                                    if (s.shootCooldown <= 0) {
                                        s.shootCooldown = 0.55;
                                        g.lasers.push({
                                            x: s.x,
                                            y: s.y - 34,
                                            speed: 740,
                                            ownerId: s.id,
                                            colorIndex: s.colorIndex,
                                            localAuthoritative: true,
                                        });
                                        emitRoomMessage({
                                            sqType: 'player_fire',
                                            playerId: s.id,
                                            xNorm: s.x / Math.max(1, g.width),
                                            yNorm: (s.y - 34) / Math.max(1, g.height),
                                            colorIndex: s.colorIndex,
                                        });
                                        playSfx('laser');
                                        // Brief re-think delay in case meteor moved or was wrong
                                        s.botThinkTimer = 1.1 + Math.random() * 1.4;
                                        s.botWillBeCorrect = Math.random() < prof.accuracy;
                                    }
                                }
                            } else {
                                s.tilt += (0 - s.tilt) * Math.min(1, dt * 10);
                            }
                        }
                        s.x = Math.max(36, Math.min(g.width - 36, s.x));
                    } else {
                        // Remote human player or bot on guest client -> smooth interpolation
                        if (s.remoteTargetX !== null) {
                            s.x += (s.remoteTargetX - s.x) * Math.min(1, dt * 14);
                        }
                        if (s.remoteTargetY !== null) {
                            s.y += (s.remoteTargetY - s.y) * Math.min(1, dt * 14);
                        }
                        s.tilt += ((s.remoteTargetTilt || 0) - s.tilt) * Math.min(1, dt * 12);
                    }
                }

                // Host broadcasts bot positions compactly at ~10Hz
                if (g.isHost && ts - lastBotSyncRef.current > 100) {
                    const bots = g.ships.filter((s) => s.isBot);
                    if (bots.length > 0) {
                        lastBotSyncRef.current = ts;
                        emitRoomMessage({
                            sqType: 'bots_state',
                            bots: bots.map((b) => ({
                                id: b.id,
                                xNorm: b.x / Math.max(1, g.width),
                                yNorm: b.y / Math.max(1, g.height),
                                tilt: b.tilt,
                            })),
                        });
                    }
                }
            }

            // Round transition pause
            if (g.roundCooldown > 0) {
                g.roundCooldown -= dt;
                if (g.roundCooldown <= 0) {
                    advanceQuestion();
                }
            } else {
                // Continuous meteor shower (up to 10 big readable meteors on screen, repeated choices OK!)
                const q = g.deck[g.qIdx];
                g.meteorSpawnTimer -= dt;
                if (g.meteorSpawnTimer <= 0 && g.meteors.length < 10) {
                    g.meteorSpawnTimer = 0.72 + Math.random() * 0.35;
                    const pickCorrect = Math.random() < 0.35 && q;
                    const meta = pickCorrect
                        ? (CHOICE_META.find((c) => c.key === q.correct_answer) || CHOICE_META[0])
                        : CHOICE_META[Math.floor(Math.random() * CHOICE_META.length)];
                    const choiceText = q?.choices?.[meta.key] || meta.label;
                    g.meteors.push(makeMeteor(meta, choiceText, g.width, -60 - Math.random() * 25, g.qIdx));
                }

                // Question countdown timer
                g.questionTimer = Math.max(0, g.questionTimer - dt);
                const secLeft = Math.ceil(g.questionTimer);
                setTimeLeft((prev) => (prev !== secLeft ? secLeft : prev));

                // Move lasers
                for (let i = g.lasers.length - 1; i >= 0; i--) {
                    g.lasers[i].y -= g.lasers[i].speed * dt;
                    if (g.lasers[i].y < -30) g.lasers.splice(i, 1);
                }

                // Move meteors & check collisions
                let roundResolved = false;

                for (let i = g.meteors.length - 1; i >= 0; i--) {
                    const m = g.meteors[i];
                    m.y += m.speed * dt;
                    m.rot += m.rotSpd * dt;

                    if (m.y > g.height + 50) {
                        g.meteors.splice(i, 1);
                        continue;
                    }

                    // Laser hit
                    for (let j = g.lasers.length - 1; j >= 0; j--) {
                        const l = g.lasers[j];
                        if (Math.hypot(l.x - m.x, l.y - m.y) < m.radius + 14) {
                            g.lasers.splice(j, 1);
                            const isCorrect = q && m.choiceKey === q.correct_answer;

                            if (g.mode === 'multi') {
                                // Non-authoritative remote laser: visual spark only (owner broadcasts official result)
                                if (!l.localAuthoritative) {
                                    spawnBurst(m.x, m.y, isCorrect ? '#34d399' : '#fb7185', 10);
                                    break;
                                }
                                const shooter = g.ships.find((s) => s.id === l.ownerId);
                                if (!shooter) break;

                                if (isCorrect) {
                                    if (g.roundResolvedIdx === g.qIdx) break;
                                    g.roundResolvedIdx = g.qIdx;
                                    g.answeredCount += 1;
                                    if (shooter.id === g.myId) g.correctCount += 1;
                                    shooter.combo += 1;
                                    shooter.correctCount = (shooter.correctCount || 0) + 1;
                                    g.maxCombo = Math.max(g.maxCombo, shooter.combo);
                                    const pts = 100 + (shooter.combo - 1) * 25;
                                    shooter.score += pts;
                                    syncMultiScoresUI();
                                    emitRoomMessage({
                                        sqType: 'round_result',
                                        qIdx: g.qIdx,
                                        winnerId: shooter.id,
                                        winnerName: shooter.name,
                                        points: pts,
                                        combo: shooter.combo,
                                        scores: g.ships.map((s) => ({
                                            id: s.id,
                                            score: s.score,
                                            combo: s.combo,
                                            correctCount: s.correctCount || 0,
                                        })),
                                    });
                                    triggerFeedback(
                                        'correct',
                                        `${shooter.name} ยิงถูก! +${pts}${shooter.combo > 1 ? ` (x${shooter.combo})` : ''}`
                                    );
                                    playSfx('correct');
                                    spawnBurst(m.x, m.y, '#34d399', 26);
                                    g.meteors = [];
                                    g.roundCooldown = 0.85;
                                    roundResolved = true;
                                } else {
                                    // Wrong hit in multiplayer: penalize shooter & destroy that wrong meteor only
                                    shooter.combo = 0;
                                    shooter.score = Math.max(0, shooter.score - 50);
                                    shooter.invulnTimer = 1.2;
                                    syncMultiScoresUI();
                                    emitRoomMessage({
                                        sqType: 'wrong_hit',
                                        playerId: shooter.id,
                                        score: shooter.score,
                                    });
                                    if (shooter.id === g.myId && q) {
                                        g.answeredCount += 1;
                                        g.mistakes.push({ ...q, picked: m.choiceKey, reason: 'wrong' });
                                    }
                                    triggerFeedback('wrong', `${shooter.name} ยิงผิด (-50)`);
                                    playSfx('wrong');
                                    spawnBurst(m.x, m.y, '#fb7185', 18);
                                    g.meteors.splice(i, 1);
                                }
                                break;
                            }

                            // Solo Mode collision
                            g.answeredCount += 1;
                            if (isCorrect) {
                                g.correctCount += 1;
                                g.combo += 1;
                                g.maxCombo = Math.max(g.maxCombo, g.combo);
                                const pts = 100 + (g.combo - 1) * 25;
                                g.score += pts;
                                setScore(g.score);
                                setCombo(g.combo);
                                triggerFeedback(
                                    'correct',
                                    `ถูกต้อง! +${pts}${g.combo > 1 ? ` (คอมโบ x${g.combo})` : ''}`
                                );
                                playSfx('correct');
                                spawnBurst(m.x, m.y, '#34d399', 26);
                                g.meteors = [];
                                g.roundCooldown = 0.65;
                                roundResolved = true;
                            } else {
                                const correctMeta = CHOICE_META.find((c) => c.key === q?.correct_answer);
                                const correctText = q?.choices?.[q?.correct_answer] || correctMeta?.label || '';
                                const shortCorrect = correctText.length > 26 ? `${correctText.slice(0, 25)}...` : correctText;
                                g.combo = 0;
                                g.lives -= 1;
                                g.invulnTimer = 1.4;
                                setCombo(0);
                                setLives(g.lives);
                                triggerFeedback('wrong', `ผิด! เฉลย: ${shortCorrect}`);
                                playSfx('wrong');
                                spawnBurst(m.x, m.y, '#fb7185', 22);
                                if (q) {
                                    g.mistakes.push({
                                        ...q,
                                        picked: m.choiceKey,
                                        reason: 'wrong',
                                    });
                                }
                                g.meteors = [];
                                g.roundCooldown = 1.05;
                                roundResolved = true;
                            }
                            break;
                        }
                    }
                    if (roundResolved) break;
                }

                // Check question timeout
                if (!roundResolved && g.questionTimer <= 0) {
                    g.answeredCount += 1;
                    if (g.mode === 'solo') {
                        g.combo = 0;
                        g.lives -= 1;
                        g.invulnTimer = 1.2;
                        setCombo(0);
                        setLives(g.lives);
                    } else {
                        for (const s of g.ships) s.combo = 0;
                        syncMultiScoresUI();
                    }
                    playSfx('wrong');
                    const correctMeta = CHOICE_META.find((c) => c.key === q?.correct_answer);
                    if (q) {
                        g.mistakes.push({ ...q, picked: null, reason: 'timeout' });
                    }
                    triggerFeedback('timeout', `หมดเวลา! เฉลยคือข้อ ${correctMeta?.label || q?.correct_answer}`);
                    g.meteors = [];
                    g.roundCooldown = 1.05;
                }
            }

            // Update particles
            for (let i = g.particles.length - 1; i >= 0; i--) {
                const p = g.particles[i];
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.life -= dt;
                if (p.life <= 0) g.particles.splice(i, 1);
            }

            // ── RENDER ──
            const imgs = imagesRef.current;

            // 1. Tiled scrolling nebula background
            if (imgs.bg?.complete && imgs.bg.naturalWidth > 0) {
                const tw = imgs.bg.naturalWidth;
                const th = imgs.bg.naturalHeight;
                for (let x = 0; x < g.width + tw; x += tw) {
                    for (let y = g.bgScroll - th; y < g.height + th; y += th) {
                        ctx.drawImage(imgs.bg, x, y);
                    }
                }
            } else {
                ctx.fillStyle = '#130b24';
                ctx.fillRect(0, 0, g.width, g.height);
            }

            // Subtle lane guide lines
            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,0.05)';
            ctx.lineWidth = 1;
            for (let lane = 1; lane < 4; lane++) {
                const lx = (g.width / 4) * lane;
                ctx.beginPath();
                ctx.moveTo(lx, 0);
                ctx.lineTo(lx, g.height);
                ctx.stroke();
            }
            ctx.restore();

            // 2. Twinkling stars
            for (const bs of g.bgStars) {
                const alpha = 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(g.time * 3 + bs.phase));
                ctx.save();
                ctx.globalAlpha = alpha;
                if (imgs.star?.complete && imgs.star.naturalWidth > 0) {
                    const sw = imgs.star.naturalWidth * bs.scale;
                    const sh = imgs.star.naturalHeight * bs.scale;
                    ctx.drawImage(imgs.star, bs.x - sw / 2, bs.y - sh / 2, sw, sh);
                } else {
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(bs.x, bs.y, 2, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            // 3. Lasers
            for (const l of g.lasers) {
                if (g.mode === 'multi' && typeof l.colorIndex === 'number') {
                    const c = PLAYER_COLORS[l.colorIndex % PLAYER_COLORS.length] || PLAYER_COLORS[0];
                    ctx.save();
                    ctx.shadowColor = c.hex;
                    ctx.shadowBlur = 10;
                    ctx.fillStyle = c.hex;
                    drawRoundedRect(ctx, l.x - 3.5, l.y - 16, 7, 30, 3.5);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    drawRoundedRect(ctx, l.x - 1.5, l.y - 12, 3, 22, 1.5);
                    ctx.fill();
                    ctx.restore();
                } else {
                    const lImg = l.owner === 2 ? imgs.laser2 : imgs.laser;
                    if (lImg?.complete && lImg.naturalWidth > 0) {
                        const lw = lImg.naturalWidth * 0.85;
                        const lh = lImg.naturalHeight * 0.85;
                        ctx.drawImage(lImg, l.x - lw / 2, l.y - lh / 2, lw, lh);
                    } else {
                        ctx.fillStyle = l.owner === 2 ? '#fb7185' : '#38bdf8';
                        ctx.fillRect(l.x - 3, l.y - 14, 6, 28);
                    }
                }
            }

            // 4. Big Choice Meteors with Choice Text directly on them
            for (const m of g.meteors) {
                // Soft colored aura
                ctx.save();
                ctx.beginPath();
                ctx.arc(m.x, m.y, m.radius + 6, 0, Math.PI * 2);
                ctx.fillStyle = `${m.color}24`;
                ctx.fill();
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = m.color;
                ctx.stroke();
                ctx.restore();

                // Rotating meteor sprite (big!)
                const mImg = imgs[m.spriteKey];
                ctx.save();
                ctx.translate(m.x, m.y);
                ctx.rotate(m.rot);
                if (mImg?.complete && mImg.naturalWidth > 0) {
                    const sz = m.radius * 2.05;
                    ctx.drawImage(mImg, -sz / 2, -sz / 2, sz, sz);
                } else {
                    ctx.fillStyle = '#78350f';
                    ctx.beginPath();
                    ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();

                // High-contrast readable choice text pill right over the meteor
                const lines = m.lines && m.lines.length > 0 ? m.lines : [m.label];
                ctx.save();
                const fontSize = g.width < 520 ? 12 : 14;
                ctx.font = `700 ${fontSize}px "Noto Sans Thai", "Sarabun", sans-serif`;
                const lineH = fontSize + 5;
                let maxW = 0;
                for (const ln of lines) {
                    maxW = Math.max(maxW, ctx.measureText(ln).width);
                }
                const boxW = Math.min(Math.max(maxW + 18, 66), m.radius * 2.65);
                const boxH = lines.length * lineH + 10;
                const bx = m.x - boxW / 2;
                const by = m.y - boxH / 2;

                drawRoundedRect(ctx, bx, by, boxW, boxH, 10);
                ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
                ctx.fill();
                ctx.lineWidth = 2;
                ctx.strokeStyle = m.color;
                ctx.stroke();

                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                lines.forEach((ln, idx) => {
                    const ly = by + 5 + lineH * (idx + 0.5);
                    ctx.fillText(ln, m.x, ly, boxW - 10);
                });
                ctx.restore();
            }

            // 5. Particles
            for (const p of g.particles) {
                const a = Math.max(0, Math.min(1, p.life / p.maxLife));
                ctx.save();
                ctx.globalAlpha = a;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 6. Player Ship(s) + Engine Thruster + Shield
            const fireImg = Math.floor(g.time * 16) % 2 === 0 ? imgs.fire1 : imgs.fire2;

            if (g.mode === 'solo') {
                ctx.save();
                ctx.translate(g.playerX, g.playerY);
                ctx.rotate(g.playerTilt);

                if (fireImg?.complete && fireImg.naturalWidth > 0) {
                    ctx.drawImage(fireImg, -9, 22, 18, 28);
                }

                if (g.invulnTimer > 0 && Math.floor(g.time * 14) % 2 === 0) {
                    ctx.globalAlpha = 0.55;
                }
                if (imgs.ship?.complete && imgs.ship.naturalWidth > 0) {
                    ctx.drawImage(imgs.ship, -32, -26, 64, 50);
                } else {
                    ctx.fillStyle = '#38bdf8';
                    ctx.beginPath();
                    ctx.moveTo(0, -24);
                    ctx.lineTo(24, 20);
                    ctx.lineTo(-24, 20);
                    ctx.closePath();
                    ctx.fill();
                }

                if (g.invulnTimer > 0 && imgs.shield?.complete && imgs.shield.naturalWidth > 0) {
                    ctx.globalAlpha = 0.55;
                    ctx.drawImage(imgs.shield, -44, -40, 88, 80);
                }
                ctx.restore();
            } else {
                // Draw all multiplayer ships (Humans + Bots)
                for (const s of g.ships) {
                    const c = PLAYER_COLORS[s.colorIndex % PLAYER_COLORS.length] || PLAYER_COLORS[0];
                    const isMe = s.id === g.myId;
                    const shipImg = c.ship === 'ship2' ? imgs.ship2 : imgs.ship;

                    // Subtle colored halo under each ship (brighter for your own ship)
                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(s.x, s.y, isMe ? 36 : 30, 0, Math.PI * 2);
                    ctx.fillStyle = `${c.hex}${isMe ? '2b' : '18'}`;
                    ctx.fill();
                    ctx.lineWidth = isMe ? 2.5 : 1.5;
                    ctx.strokeStyle = c.hex;
                    ctx.stroke();
                    ctx.restore();

                    ctx.save();
                    ctx.translate(s.x, s.y);
                    ctx.rotate(s.tilt);

                    if (fireImg?.complete && fireImg.naturalWidth > 0) {
                        ctx.drawImage(fireImg, -8, 20, 16, 25);
                    }
                    if (s.invulnTimer > 0 && Math.floor(g.time * 14) % 2 === 0) {
                        ctx.globalAlpha = 0.5;
                    }
                    if (shipImg?.complete && shipImg.naturalWidth > 0) {
                        ctx.drawImage(shipImg, -29, -24, 58, 46);
                    } else {
                        ctx.fillStyle = c.hex;
                        ctx.beginPath();
                        ctx.moveTo(0, -22);
                        ctx.lineTo(22, 18);
                        ctx.lineTo(-22, 18);
                        ctx.closePath();
                        ctx.fill();
                    }
                    ctx.restore();

                    // Name & Score pill tag beneath ship
                    const tagText = `${s.isBot ? '🤖 ' : ''}${s.name.length > 10 ? `${s.name.slice(0, 9)}…` : s.name}${isMe ? ' (คุณ)' : ''}`;
                    ctx.save();
                    ctx.font = '800 11px "Noto Sans Thai", sans-serif';
                    const tw = ctx.measureText(tagText).width + 14;
                    drawRoundedRect(ctx, s.x - tw / 2, s.y + 30, tw, 18, 9);
                    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                    ctx.fill();
                    ctx.lineWidth = 1.5;
                    ctx.strokeStyle = c.hex;
                    ctx.stroke();
                    ctx.fillStyle = isMe ? '#ffffff' : c.hex;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(tagText, s.x, s.y + 39);
                    ctx.restore();
                }
            }

            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => {
            cancelAnimationFrame(rafId);
            ro.disconnect();
        };
    }, [phase, advanceQuestion, emitRoomMessage, makeMeteor, playSfx, spawnBurst, syncMultiScoresUI]);

    // Touch / Pointer Drag Handlers on Canvas
    const handlePointerDown = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const targetY = e.pointerType === 'touch' ? y - 48 : y;
        pointerDragRef.current.p1 = { pointerId: e.pointerId, targetX: x, targetY };
        if (e.pointerType === 'mouse') {
            fireLaser(1);
        }
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const handlePointerMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const targetY = e.pointerType === 'touch' ? y - 48 : y;
        if (pointerDragRef.current.p1.pointerId === e.pointerId) {
            pointerDragRef.current.p1.targetX = x;
            pointerDragRef.current.p1.targetY = targetY;
        }
    };

    const handlePointerUp = (e) => {
        if (pointerDragRef.current.p1.pointerId === e.pointerId) {
            pointerDragRef.current.p1.pointerId = null;
        }
    };

    const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

    return (
        <div className="min-h-screen bg-[#0d081d] text-white flex flex-col select-none">
            {/* Top Navigation Bar */}
            <header className="bg-slate-950/90 backdrop-blur-md border-b border-white/10 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 z-20">
                <div className="flex items-center gap-2.5 min-w-0">
                    <button
                        type="button"
                        onClick={handleExit}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                        aria-label="กลับหน้าอาเขต"
                    >
                        <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                    <div className="min-w-0">
                        <h1 className="font-black text-sm sm:text-lg leading-tight truncate flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                            <span>ยิงช้อยอวกาศ</span>
                        </h1>
                        <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                            {questionSource === 'api' ? 'คลังข้อสอบ PreExam จริง' : 'ชุดข้อสอบตัวอย่าง ก.พ.'}
                        </p>
                    </div>
                </div>

                {/* Live Score & Lives */}
                <div className="flex items-center gap-2 sm:gap-4">
                    {phase === 'playing' && playMode === 'solo' && (
                        <>
                            <div className="bg-white/10 border border-white/15 rounded-xl px-2.5 py-1 text-xs sm:text-sm font-black text-amber-300">
                                {score} <span className="text-white/60 font-semibold hidden sm:inline">pts</span>
                            </div>
                            {combo > 1 && (
                                <div className="bg-emerald-500/20 border border-emerald-400/50 rounded-xl px-2 py-1 text-xs font-black text-emerald-300">
                                    x{combo}
                                </div>
                            )}
                            <div className="flex items-center gap-1" aria-label={`พลังชีวิต ${lives}`}>
                                {[0, 1, 2].map((i) => (
                                    <Heart
                                        key={i}
                                        className={`w-4 h-4 sm:w-5 sm:h-5 transition-all ${
                                            i < lives ? 'text-rose-500 fill-rose-500' : 'text-slate-600'
                                        }`}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                    {phase === 'playing' && playMode === 'multi' && (
                        <div className="flex items-center gap-1.5 overflow-x-auto max-w-[60vw] sm:max-w-none">
                            {multiScores.map((p, idx) => {
                                const c = PLAYER_COLORS[p.colorIndex % PLAYER_COLORS.length] || PLAYER_COLORS[0];
                                return (
                                    <div
                                        key={p.id}
                                        className={`flex items-center gap-1.5 rounded-xl px-2 py-1 text-[11px] sm:text-xs font-black border shrink-0 ${c.bg} ${c.border} ${c.text}`}
                                    >
                                        {idx === 0 && p.score > 0 && <Crown className="w-3 h-3 text-amber-300 shrink-0" />}
                                        <span className="max-w-[70px] truncate">
                                            {p.isBot ? '🤖 ' : ''}{p.name}
                                        </span>
                                        <span className="text-white">{p.score}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                        aria-label={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
                    >
                        {muted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
                    </button>
                </div>
            </header>

            {/* ── MULTIPLAYER LOBBY & WAITING ROOM ── */}
            {(phase === 'lobby' || phase === 'room') && (
                <SpaceQuizLobby
                    phase={phase}
                    wsConnected={wsConnected}
                    myId={myIdRef.current}
                    nickname={nickname}
                    onNicknameChange={setNickname}
                    openRooms={openRooms}
                    onRefreshRooms={handleRefreshRooms}
                    onCreateRoom={handleCreateRoom}
                    onJoinRoom={handleJoinRoom}
                    currentRoom={currentRoom}
                    isHost={isHost}
                    botDifficulty={botDifficulty}
                    onBotDifficultyChange={setBotDifficulty}
                    questionCount={roomQuestionCount}
                    onQuestionCountChange={handleQuestionCountChange}
                    onAddBot={handleAddBot}
                    onRemoveBot={handleRemoveBot}
                    onStartRoomGame={handleStartRoomGame}
                    onLeaveRoom={handleLeaveRoom}
                    loadingQuestions={loadingQuestions}
                    joinError={joinError}
                />
            )}

            {/* ── MENU SCREEN (SOLO) ── */}
            {phase === 'menu' && (
                <main className="flex-1 flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.28),_transparent_65%)]">
                    <div className="w-full max-w-lg bg-slate-900/90 backdrop-blur-xl border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl text-center">
                        <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shadow-inner">
                            <img
                                src={`${ASSET_BASE}/playerShip1_blue.png`}
                                alt="ยานอวกาศ"
                                className="w-14 h-14 object-contain drop-shadow-[0_0_12px_rgba(56,189,248,0.65)]"
                            />
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black text-white mb-2">
                            ยิงช้อยอวกาศ (Space Quiz)
                        </h2>
                        <p className="text-slate-300 text-sm sm:text-base mb-5 leading-relaxed">
                            อ่านโจทย์ด้านบน แล้วบังคับยานยิงอุกกาบาตที่มี<strong className="text-amber-300">คำตอบที่ถูกต้อง</strong>ให้ทันก่อนหมดเวลา!
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 text-left">
                            {playMode === 'solo' ? (
                                <>
                                    <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                                        <div className="flex items-center gap-2 font-bold text-sky-300 text-sm mb-1">
                                            <Keyboard className="w-4 h-4" /> คอมพิวเตอร์
                                        </div>
                                        <p className="text-xs text-slate-300 leading-relaxed">
                                            เลื่อนยาน: ปุ่มลูกศร / WASD<br />
                                            ยิงเลเซอร์: Spacebar หรือคลิกซ้าย
                                        </p>
                                    </div>
                                    <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                                        <div className="flex items-center gap-2 font-bold text-emerald-300 text-sm mb-1">
                                            <Smartphone className="w-4 h-4" /> มือถือ / ทัชสกรีน
                                        </div>
                                        <p className="text-xs text-slate-300 leading-relaxed">
                                            ลากนิ้วบนฉากเพื่อเลื่อนยาน<br />
                                            กดปุ่ม <strong>ยิง (FIRE)</strong> มุมขวาล่าง
                                        </p>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="bg-sky-500/10 border border-sky-400/30 rounded-2xl p-3.5">
                                        <div className="font-bold text-sky-300 text-sm mb-1">ผู้เล่น 1 (ยานสีฟ้า)</div>
                                        <p className="text-xs text-slate-300 leading-relaxed">
                                            คอม: <strong>WASD</strong> + ยิง <strong>Space</strong><br />
                                            ทัช: ลากฝั่งซ้าย + กด <strong>ยิง P1</strong>
                                        </p>
                                    </div>
                                    <div className="bg-rose-500/10 border border-rose-400/30 rounded-2xl p-3.5">
                                        <div className="font-bold text-rose-300 text-sm mb-1">ผู้เล่น 2 (ยานสีแดง)</div>
                                        <p className="text-xs text-slate-300 leading-relaxed">
                                            คอม: <strong>ลูกศร</strong> + ยิง <strong>Enter</strong><br />
                                            ทัช: ลากฝั่งขวา + กด <strong>ยิง P2</strong>
                                        </p>
                                    </div>
                                </>
                            )}
                        </div>

                        {leaderboard.length > 0 && (
                            <div className="mb-5 text-left bg-white/5 border border-white/10 rounded-2xl p-3.5">
                                <div className="text-xs font-black text-amber-300 mb-2 flex items-center gap-1.5">
                                    <Trophy className="w-3.5 h-3.5" /> Scoreboard อันดับสูงสุด
                                </div>
                                <div className="space-y-1">
                                    {leaderboard.slice(0, 3).map((row, idx) => (
                                        <div key={`${row.display_name || 'u'}-${idx}`} className="flex items-center justify-between text-xs">
                                            <span className="text-slate-200 truncate">
                                                #{idx + 1} {row.display_name || 'ผู้เล่นนิรนาม'}
                                            </span>
                                            <span className="font-black text-amber-300 shrink-0">{row.score} pts</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {bestScore > 0 && (
                            <div className="inline-flex items-center gap-1.5 bg-amber-400/15 border border-amber-400/35 text-amber-300 px-3.5 py-1.5 rounded-full text-xs font-bold mb-5">
                                <Trophy className="w-3.5 h-3.5" /> สถิติสูงสุดของคุณ: {bestScore} คะแนน
                            </div>
                        )}

                        <button
                            type="button"
                            disabled={loadingQuestions}
                            onClick={startGame}
                            className="w-full py-3.5 px-6 rounded-2xl font-black text-base sm:text-lg text-white bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-600 hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_8px_24px_rgba(99,102,241,0.45)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                            {loadingQuestions ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    <span>กำลังเตรียมคลังข้อสอบ...</span>
                                </>
                            ) : (
                                <>
                                    <Play className="w-5 h-5 fill-current" />
                                    <span>เริ่มภารกิจ ({Math.min(10, questionPool.length)} ข้อ)</span>
                                </>
                            )}
                        </button>
                    </div>
                </main>
            )}

            {/* ── PLAYING SCREEN ── */}
            {phase === 'playing' && (
                <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    {/* Compact Question HUD (Choices are right on the meteors!) */}
                    {currentQuestion && (
                        <section className="bg-slate-900/95 border-b border-white/15 px-3 sm:px-5 py-2.5 sm:py-3 z-10 shadow-lg">
                            <div className="max-w-5xl mx-auto">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-indigo-200 bg-indigo-500/25 border border-indigo-400/35 px-2.5 py-0.5 rounded-full">
                                        ข้อ {questionIndex + 1}/{totalQuestions} • {currentQuestion.subject}
                                    </span>
                                    <span
                                        className={`text-xs font-black px-2.5 py-0.5 rounded-full border ${
                                            timeLeft <= 5
                                                ? 'bg-rose-500/25 border-rose-400/60 text-rose-200 animate-pulse'
                                                : 'bg-white/10 border-white/20 text-amber-200'
                                        }`}
                                    >
                                        ⏱ {timeLeft} วิ
                                    </span>
                                </div>
                                <p className="text-sm sm:text-base font-bold text-white leading-snug">
                                    {currentQuestion.question_text}
                                </p>
                            </div>
                        </section>
                    )}

                    {/* Space Canvas Arena */}
                    <div ref={containerRef} className="relative flex-1 min-h-[290px] w-full overflow-hidden">
                        <canvas
                            ref={canvasRef}
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            className="block w-full h-full touch-none cursor-crosshair"
                        />

                        {/* Floating Correct / Wrong Feedback Banner */}
                        {feedback && (
                            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-20">
                                <div
                                    className={`px-4 py-2 rounded-2xl font-black text-sm sm:text-base shadow-2xl border backdrop-blur-md flex items-center gap-2 whitespace-nowrap ${
                                        feedback.type === 'correct'
                                            ? 'bg-emerald-500/90 border-emerald-300 text-white'
                                            : 'bg-rose-600/90 border-rose-300 text-white'
                                    }`}
                                >
                                    {feedback.type === 'correct' ? (
                                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                                    ) : (
                                        <XCircle className="w-5 h-5 shrink-0" />
                                    )}
                                    <span>{feedback.text}</span>
                                </div>
                            </div>
                        )}

                        {/* Touch-friendly FIRE Button */}
                        <button
                            type="button"
                            onPointerDown={(e) => {
                                e.stopPropagation();
                                fireLaser(1);
                            }}
                            className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 z-20 w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-rose-500 to-orange-500 active:scale-90 border-4 border-white/40 shadow-[0_0_28px_rgba(244,63,94,0.65)] flex flex-col items-center justify-center text-white font-black transition-transform cursor-pointer touch-manipulation"
                            aria-label="ยิงเลเซอร์"
                        >
                            <Crosshair className="w-7 h-7" />
                            <span className="text-[11px] leading-none mt-0.5">ยิง!</span>
                        </button>

                        {/* Subtle touch hint */}
                        <div className="pointer-events-none absolute bottom-3 left-3 text-[11px] text-white/55 bg-black/35 backdrop-blur-sm px-2.5 py-1 rounded-lg">
                            ลากนิ้ว / WASD / ลูกศร เพื่อเลื่อน • กดยิง หรือ Space
                        </div>
                    </div>
                </main>
            )}

            {/* ── GAME OVER / SUMMARY SCREEN ── */}
            {phase === 'gameover' && (
                <main className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.22),_transparent_65%)]">
                    <div className="max-w-2xl mx-auto bg-slate-900/95 border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl">
                        <div className="text-center mb-6">
                            <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center">
                                <Trophy className="w-9 h-9 text-amber-300" />
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-black text-white">
                                {playMode === 'multi'
                                    ? multiScores.length > 0
                                        ? `${multiScores[0].name} ชนะเลิศ!`
                                        : 'จบการแข่งขัน!'
                                    : lives > 0
                                        ? 'จบภารกิจสำเร็จ!'
                                        : 'จบเกม!'}
                            </h2>
                            <p className="text-slate-400 text-sm mt-1">
                                สถิติสูงสุด: <strong className="text-amber-300">{bestScore}</strong> คะแนน
                            </p>
                            {scoreSaveStatus === 'saved' && (
                                <p className="text-emerald-300 text-xs font-bold mt-1.5">
                                    ✓ บันทึกคะแนนขึ้นตารางอันดับอาเขตแล้ว
                                </p>
                            )}
                            {scoreSaveStatus === 'guest' && (
                                <p className="text-slate-400 text-xs mt-1.5">
                                    เข้าสู่ระบบเพื่อบันทึกคะแนนขึ้นตารางอันดับรวม
                                </p>
                            )}
                        </div>

                        {playMode === 'multi' ? (
                            <div className="space-y-2.5 mb-6">
                                {multiScores.map((p, idx) => {
                                    const c = PLAYER_COLORS[p.colorIndex % PLAYER_COLORS.length] || PLAYER_COLORS[0];
                                    const isMe = p.id === myIdRef.current;
                                    return (
                                        <div
                                            key={p.id}
                                            className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 border ${
                                                idx === 0
                                                    ? 'bg-amber-400/15 border-amber-300/50'
                                                    : `${c.bg} ${c.border}`
                                            }`}
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div
                                                    className={`w-8 h-8 rounded-xl font-black text-sm flex items-center justify-center shrink-0 ${
                                                        idx === 0
                                                            ? 'bg-amber-400 text-slate-950'
                                                            : 'bg-white/15 text-white'
                                                    }`}
                                                >
                                                    {idx === 0 ? <Crown className="w-4 h-4" /> : idx + 1}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 font-black text-sm sm:text-base text-white truncate">
                                                        {p.isBot && <Bot className="w-4 h-4 text-fuchsia-300 shrink-0" />}
                                                        <span className="truncate">{p.name}</span>
                                                        {isMe && (
                                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/20 text-white shrink-0">
                                                                คุณ
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-xs text-slate-300">
                                                        ตอบถูก {p.correctCount || 0} ข้อ
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-xl sm:text-2xl font-black text-amber-300 shrink-0">
                                                {p.score} <span className="text-xs text-white/60">pts</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="grid grid-cols-3 gap-3 mb-6">
                                <div className="bg-white/5 border border-white/10 rounded-2xl p-3 text-center">
                                    <div className="text-xs text-slate-400">คะแนน</div>
                                    <div className="text-xl sm:text-2xl font-black text-amber-300">{score}</div>
                                </div>
                                <div className="bg-white/5 border border-white/10 rounded-2xl p-3 text-center">
                                    <div className="text-xs text-slate-400">ความแม่นยำ</div>
                                    <div className="text-xl sm:text-2xl font-black text-emerald-300">{accuracy}%</div>
                                </div>
                                <div className="bg-white/5 border border-white/10 rounded-2xl p-3 text-center">
                                    <div className="text-xs text-slate-400">คอมโบสูงสุด</div>
                                    <div className="text-xl sm:text-2xl font-black text-sky-300">x{maxCombo}</div>
                                </div>
                            </div>
                        )}

                        {leaderboard.length > 0 && (
                            <div className="mb-6">
                                <h3 className="font-black text-sm sm:text-base text-amber-300 mb-2.5 flex items-center gap-1.5">
                                    <Trophy className="w-4 h-4" /> อันดับคะแนนสูงสุด (Top 5)
                                </h3>
                                <div className="space-y-1.5">
                                    {leaderboard.map((row, idx) => (
                                        <div
                                            key={`${row.display_name || 'user'}-${idx}`}
                                            className="flex items-center justify-between bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-xs sm:text-sm"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span className="w-6 h-6 rounded-lg bg-amber-400/20 text-amber-300 font-black flex items-center justify-center shrink-0">
                                                    {idx + 1}
                                                </span>
                                                <span className="font-bold text-white truncate">
                                                    {row.display_name || 'ผู้เล่นนิรนาม'}
                                                </span>
                                            </div>
                                            <span className="font-black text-amber-300 shrink-0">{row.score} pts</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {mistakes.length > 0 && (
                            <div className="mb-6">
                                <h3 className="font-black text-sm sm:text-base text-rose-300 mb-2.5 flex items-center gap-1.5">
                                    <XCircle className="w-4 h-4" /> ทบทวนข้อที่พลาด ({mistakes.length} ข้อ)
                                </h3>
                                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                                    {mistakes.map((m, idx) => {
                                        const correctMeta = CHOICE_META.find((c) => c.key === m.correct_answer);
                                        return (
                                            <div key={`${m.id}-${idx}`} className="bg-white/5 border border-white/10 rounded-2xl p-3.5 text-sm">
                                                <p className="font-bold text-white mb-1">{m.question_text}</p>
                                                <p className="text-emerald-300 text-xs sm:text-sm font-bold">
                                                    เฉลย: ข้อ {correctMeta?.label} — {m.choices[m.correct_answer]}
                                                </p>
                                                {m.explanation && (
                                                    <p className="text-slate-300 text-xs mt-1 leading-relaxed">{m.explanation}</p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {playMode === 'multi' ? (
                                <button
                                    type="button"
                                    onClick={handleReturnToRoom}
                                    className="py-3 px-5 rounded-2xl font-black text-white bg-gradient-to-r from-sky-500 to-indigo-600 hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <RotateCcw className="w-4 h-4" />
                                    <span>กลับห้องรอ (เล่นรอบใหม่)</span>
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={startGame}
                                    className="py-3 px-5 rounded-2xl font-black text-white bg-gradient-to-r from-sky-500 to-indigo-600 hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <RotateCcw className="w-4 h-4" />
                                    <span>เล่นอีกครั้ง</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleExit}
                                className="py-3 px-5 rounded-2xl font-bold text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-all flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                <span>กลับหน้าอาเขต</span>
                            </button>
                        </div>
                    </div>
                </main>
            )}
        </div>
    );
}
