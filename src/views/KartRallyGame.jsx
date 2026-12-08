'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowLeft, Trophy, RotateCcw, Zap, Flame, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import examService from '../services/examService';
import api from '../services/api';

export const KART_MAPS = [
    {
        id: 'alpine-30',
        name: 'Alpine Forest Sprint',
        tag: '30s SPRINT',
        targetSec: 30,
        length: 1950,
        skyTop: '#1664d6',
        skyBot: '#9fd8ff',
        mtnCol: '#4b6584',
        snowCol: '#f1f5f9',
        grassA: '#2d8a34',
        grassB: '#25752b',
        roadA: '#333842',
        roadB: '#2d323b',
        sub: 'ป่าสน → สะพานแม่น้ำ → ยอดเขาหิมะ',
    },
    {
        id: 'canyon-60',
        name: 'Red Canyon Switchback',
        tag: '60s RALLY',
        targetSec: 60,
        length: 3900,
        skyTop: '#2b5ea8',
        skyBot: '#f5b984',
        mtnCol: '#9c4327',
        snowCol: '#e09c6d',
        grassA: '#b86232',
        grassB: '#9e5127',
        roadA: '#3b3432',
        roadB: '#332c2a',
        sub: 'หน้าผาแดง → โค้งหุบเขา → แม่น้ำแคนยอน',
    },
    {
        id: 'sunset-90',
        name: 'Golden Sunset Grand Tour',
        tag: '90s GRAND TOUR',
        targetSec: 90,
        length: 5850,
        skyTop: '#2a1f6b',
        skyBot: '#ff7e47',
        mtnCol: '#4c386e',
        snowCol: '#ffd0ba',
        grassA: '#25693c',
        grassB: '#1d5430',
        roadA: '#292c38',
        roadB: '#232630',
        sub: 'อาทิตย์ตก → หุบเขาแม่น้ำ → ยอดเขาสูง',
    },
];

const FALLBACK_QUIZ = [
    { q: "คำว่า 'Mandatory' แปลว่าข้อใด?", correct: 'จำเป็น / บังคับ', wrong: 'ไม่บังคับ / ตัวเลือก' },
    { q: 'พ.ร.บ. บริหารราชการแผ่นดิน แบ่งเป็นกี่ส่วน?', correct: '3 ส่วน', wrong: '4 ส่วน' },
    { q: 'คำใดสะกดถูกต้องตามพจนานุกรม?', correct: 'โอกาส', wrong: 'อนุญาติ' },
    { q: "คำว่า 'Punctual' หมายถึงข้อใด?", correct: 'ตรงต่อเวลา', wrong: 'สุภาพเรียบร้อย' },
    { q: 'พ.ร.ฎ. บ้านเมืองที่ดี พ.ศ. 2546 มีเป้าหมายกี่ข้อ?', correct: '7 ประการ', wrong: '5 ประการ' },
    { q: 'อุทธรณ์คำสั่งทางปกครอง ต้องยื่นภายในกี่วัน?', correct: '15 วัน', wrong: '60 วัน' },
    { q: "คำว่า 'Postpone' แปลว่าอะไร?", correct: 'เลื่อนออกไป', wrong: 'ยกเลิกทันที' },
    { q: 'มาตรฐานทางจริยธรรม พ.ศ. 2562 มีกี่ประการ?', correct: '7 ประการ', wrong: '9 ประการ' },
];

const CALC_SUBJ_RE = /(คณิต|คำนวณ|อนุกรม|ตาราง|สดมภ์|เงื่อนไขสัญลักษณ์|โอเปอเรต|วิเคราะห์ข้อมูล|math|calc|numeric)/i;
const CALC_TXT_RE = /(อนุกรม|ร้อยละ|เปอร์เซ็นต์|สมการ|คำนวณ|ผลบวก|ผลต่าง|อัตราส่วน|เศษส่วน|พื้นที่|ปริมาตร|ค่าเฉลี่ย|กำไร|ขาดทุน|ดอกเบี้ย|กี่บาท|×|÷|%|=|√|\+)/i;

function stripHtml(raw) {
    return String(raw || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

function parseD1Quiz(rows) {
    const out = [];
    for (const qd of rows) {
        const qTxt = stripHtml(qd.question_text);
        const corrKey = String(qd.correct_answer || '').trim().toUpperCase();
        if (!['A', 'B', 'C', 'D'].includes(corrKey)) continue;
        const meta = [qd.skill, qd.category, qd.subject, ...(Array.isArray(qd.catalogs) ? qd.catalogs : [])].filter(Boolean).join(' ');
        if (CALC_SUBJ_RE.test(meta) || CALC_TXT_RE.test(qTxt)) continue;
        if (qTxt.length < 8 || qTxt.length > 95) continue;
        if ((qTxt.match(/\d+/g) || []).length >= 3) continue;

        const ch = {};
        for (const k of ['A', 'B', 'C', 'D']) {
            ch[k] = stripHtml(qd[`choice_${k.toLowerCase()}`] ?? qd.choices?.[k] ?? '');
        }
        const corr = ch[corrKey];
        if (!corr || corr.length > 28) continue;
        const wrongs = ['A', 'B', 'C', 'D'].filter((k) => k !== corrKey && ch[k] && ch[k].length <= 28).map((k) => ch[k]);
        if (wrongs.length === 0) continue;
        out.push({ q: qTxt, correct: corr, wrong: wrongs[Math.floor(Math.random() * wrongs.length)] });
    }
    return out;
}

const RACER_COLORS = ['#ef4444', '#22c55e', '#3b82f6', '#eab308'];

export default function KartRallyGame({
    mapId = 'alpine-30',
    roster = null,
    playerName = 'YOU',
    gameId = 'kart-rally-gp',
    onExit = null,
    onRaceFinish = null,
}) {
    const mapDef = KART_MAPS.find((m) => m.id === mapId) || KART_MAPS[0];

    const [phase, setPhase] = useState('racing'); // 'racing' | 'finished'
    const [countdown, setCountdown] = useState(3);
    const [hud, setHud] = useState({
        place: 1,
        pct: 0,
        time: 0,
        kmh: 0,
        item: 'LIGHTNING',
        driftRatio: 0,
        standings: [],
        activeQuiz: null,
        banner: '',
    });
    const [finalStats, setFinalStats] = useState({ place: 1, time: 0, score: 0, correct: 0, totalQ: 0 });
    const [leaderboard, setLeaderboard] = useState([]);
    const [muted, setMuted] = useState(false);

    const canvasRef = useRef(null);
    const containerRef = useRef(null);
    const keysRef = useRef({});
    const touchRef = useRef({ left: false, right: false, gas: false, drift: false });
    const quizPoolRef = useRef(FALLBACK_QUIZ);
    const stateRef = useRef(null);

    // Fetch live D1 short non-calc questions
    useEffect(() => {
        let cancelled = false;
        examService
            .getQuestions({ limit: 200, orderBy: 'random', _t: Date.now() })
            .then((res) => {
                const rows = res?.data?.rows || res?.rows || [];
                const parsed = parseD1Quiz(rows);
                if (!cancelled && parsed.length >= 3) {
                    quizPoolRef.current = parsed;
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    const initRaceState = useCallback(() => {
        const players = Array.isArray(roster) && roster.length > 0
            ? roster
            : [
                { id: 'me', name: playerName || 'YOU', is_bot: false, is_me: true },
                { id: 'b1', name: 'MILO', is_bot: true },
                { id: 'b2', name: 'LUNA', is_bot: true },
                { id: 'b3', name: 'BRUNO', is_bot: true },
            ];

        const karts = players.slice(0, 4).map((p, idx) => ({
            name: p.name || `P${idx + 1}`,
            isPlayer: idx === 0 || Boolean(p.is_me),
            color: RACER_COLORS[idx % RACER_COLORS.length],
            z: idx === 0 ? 0 : 12 + idx * 8,
            x: idx % 2 === 0 ? -0.35 : 0.35, // [-1..1] across road
            speed: 0,
            steerVis: 0,
            boostTimer: 0,
            slowTimer: 0,
            spinTimer: 0,
            driftCharge: 0,
            item: idx === 0 ? 'LIGHTNING' : '',
            aiSpd: 0.90 + (idx % 3) * 0.035,
            aiTargetX: idx % 2 === 0 ? -0.4 : 0.4,
        }));

        // Build Quiz Gates every ~620m (~10s of driving!)
        const pool = [...quizPoolRef.current].sort(() => Math.random() - 0.5);
        const quizGates = [];
        let qIdx = 0;
        for (let gz = 540; gz < mapDef.length - 220; gz += 620) {
            const entry = pool[qIdx % pool.length];
            const correctLeft = Math.random() < 0.5;
            quizGates.push({
                z: gz,
                q: entry.q,
                leftTxt: correctLeft ? entry.correct : entry.wrong,
                rightTxt: correctLeft ? entry.wrong : entry.correct,
                correctLeft,
                triggered: false,
            });
            qIdx++;
        }

        // Build 3-Plate Boost Strips & Item Boxes along track
        const boostZones = [];
        for (let bz = 260; bz < mapDef.length - 160; bz += 720) {
            const lane = Math.random() < 0.5 ? -0.45 : 0.45;
            boostZones.push({ z: bz, x: lane }, { z: bz + 26, x: lane }, { z: bz + 52, x: lane });
        }
        const itemBoxes = [];
        for (let iz = 380; iz < mapDef.length - 180; iz += 540) {
            itemBoxes.push({ z: iz, x: -0.5, cd: 0 }, { z: iz, x: 0, cd: 0 }, { z: iz, x: 0.5, cd: 0 });
        }

        stateRef.current = {
            running: true,
            countdown: 3.0,
            raceTime: 0,
            time: 0,
            karts,
            quizGates,
            boostZones,
            itemBoxes,
            shells: [],
            particles: [],
            lightningFlash: 0,
            shake: 0,
            banner: '',
            bannerTimer: 0,
            correctCount: 0,
            totalQ: 0,
        };
        setCountdown(3);
        setPhase('racing');
    }, [mapDef.length, playerName, roster]);

    const usePlayerItem = useCallback(() => {
        const st = stateRef.current;
        if (!st || !st.running || st.countdown > 0) return;
        const pk = st.karts[0];
        if (!pk || !pk.item) return;
        const it = pk.item;
        pk.item = '';
        if (it === 'TURBO') {
            pk.boostTimer = Math.max(pk.boostTimer, 2.4);
            st.shake = 0.4;
            st.banner = '🔥 NITRO TURBO!';
            st.bannerTimer = 1.4;
        } else if (it === 'LIGHTNING') {
            st.lightningFlash = 0.85;
            st.shake = 0.6;
            st.banner = '⚡ ฟ้าผ่าคู่แข่งทุกคัน!';
            st.bannerTimer = 1.8;
            for (let i = 1; i < st.karts.length; i++) {
                st.karts[i].spinTimer = 1.4;
                st.karts[i].slowTimer = 3.5;
                st.karts[i].speed *= 0.3;
            }
        } else if (it === 'SHELL') {
            st.shells.push({ z: pk.z + 14, x: pk.x, vx: (Math.random() - 0.5) * 0.9, speed: 130, life: 4.5 });
            st.banner = '🟢 ยิงกระดองเขียว!';
            st.bannerTimer = 1.1;
        }
    }, []);

    useEffect(() => {
        initRaceState();
    }, [initRaceState]);

    useEffect(() => {
        const onDown = (e) => {
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
            keysRef.current[e.code] = true;
            if (e.code === 'Space') usePlayerItem();
        };
        const onUp = (e) => {
            keysRef.current[e.code] = false;
        };
        window.addEventListener('keydown', onDown);
        window.addEventListener('keyup', onUp);
        return () => {
            window.removeEventListener('keydown', onDown);
            window.removeEventListener('keyup', onUp);
        };
    }, [usePlayerItem]);

    // Main 60 FPS Pseudo-3D Loop
    useEffect(() => {
        if (phase !== 'racing') return;
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        const resize = () => {
            const rect = container.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.max(320, Math.floor(rect.width * dpr));
            canvas.height = Math.max(260, Math.floor(rect.height * dpr));
            const ctx = canvas.getContext('2d');
            if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(container);

        let rafId = 0;
        let lastTs = performance.now();
        let hudSyncAcc = 0;

        const roadCurveAt = (z) => Math.sin(z * 0.0042) * 1.45 + Math.cos(z * 0.0019) * 0.85;

        const spawnBurst = (sx, sy, col, count = 24) => {
            const st = stateRef.current;
            for (let i = 0; i < count; i++) {
                const ang = Math.random() * Math.PI * 2;
                const spd = 80 + Math.random() * 240;
                st.particles.push({ x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, col, life: 0.65, maxLife: 0.65, r: 4 + Math.random() * 5 });
            }
        };

        const tick = (ts) => {
            const dt = Math.min(0.05, (ts - lastTs) / 1000);
            lastTs = ts;
            const st = stateRef.current;
            const ctx = canvas.getContext('2d');
            if (!ctx || !st || !st.running) return;

            const W = container.clientWidth || 800;
            const H = container.clientHeight || 480;
            st.time += dt;
            if (st.shake > 0) st.shake = Math.max(0, st.shake - dt * 2.0);
            if (st.lightningFlash > 0) st.lightningFlash = Math.max(0, st.lightningFlash - dt * 2.2);
            if (st.bannerTimer > 0) st.bannerTimer = Math.max(0, st.bannerTimer - dt);

            if (st.countdown > 0) {
                st.countdown = Math.max(0, st.countdown - dt);
                setCountdown(Math.ceil(st.countdown));
            } else {
                st.raceTime += dt;
                const k = keysRef.current;
                const tc = touchRef.current;

                // Update Karts
                for (let i = 0; i < st.karts.length; i++) {
                    const kt = st.karts[i];
                    if (kt.boostTimer > 0) kt.boostTimer = Math.max(0, kt.boostTimer - dt);
                    if (kt.slowTimer > 0) kt.slowTimer = Math.max(0, kt.slowTimer - dt);
                    if (kt.spinTimer > 0) kt.spinTimer = Math.max(0, kt.spinTimer - dt);

                    let throttle = 0;
                    let steer = 0;
                    let drifting = false;

                    if (kt.spinTimer > 0) {
                        kt.speed *= Math.max(0, 1 - dt * 3.5);
                    } else if (kt.isPlayer) {
                        if (k.ArrowUp || k.KeyW || tc.gas) throttle = 1;
                        else if (k.ArrowDown || k.KeyS) throttle = -0.5;
                        if (k.ArrowLeft || k.KeyA || tc.left) steer -= 1;
                        if (k.ArrowRight || k.KeyD || tc.right) steer += 1;
                        drifting = (k.ShiftLeft || k.ShiftRight || tc.drift) && kt.speed > 32 && Math.abs(steer) > 0.1;
                    } else {
                        throttle = 0.96;
                        if (Math.random() < dt * 0.4) kt.aiTargetX = (Math.random() - 0.5) * 1.2;
                        steer = Math.max(-1, Math.min(1, (kt.aiTargetX - kt.x) * 2.4));
                    }

                    if (drifting) {
                        kt.driftCharge = Math.min(1.5, kt.driftCharge + dt);
                    } else {
                        if (kt.driftCharge > 0.7) {
                            kt.boostTimer = Math.max(kt.boostTimer, 1.1);
                            if (kt.isPlayer) {
                                st.shake = 0.25;
                                st.banner = 'MINI-TURBO!';
                                st.bannerTimer = 0.8;
                            }
                        }
                        kt.driftCharge = 0;
                    }

                    let maxSpd = 68 * kt.aiSpd;
                    if (kt.boostTimer > 0) maxSpd *= 1.42;
                    else if (kt.slowTimer > 0) maxSpd *= 0.55;

                    const accel = kt.boostTimer > 0 ? 115 : 58;
                    if (throttle !== 0) kt.speed += throttle * accel * dt;
                    else kt.speed *= Math.max(0, 1 - dt * 1.8);
                    kt.speed = Math.max(-10, Math.min(maxSpd, kt.speed));

                    const curvePull = roadCurveAt(kt.z) * (kt.speed / 68) * 0.28;
                    kt.x += (steer * (drifting ? 1.95 : 1.55) - curvePull) * dt;
                    kt.steerVis += (steer - kt.steerVis) * Math.min(1, dt * 10);

                    // Guardrail clamp
                    if (Math.abs(kt.x) > 0.92) {
                        kt.x = Math.sign(kt.x) * 0.92;
                        kt.speed *= 0.92;
                        if (kt.isPlayer && kt.speed > 20) st.shake = Math.max(st.shake, 0.15);
                    }
                    kt.z += kt.speed * dt;

                    // Boost Pads
                    for (const bz of st.boostZones) {
                        if (Math.abs(kt.z - bz.z) < 12 && Math.abs(kt.x - bz.x) < 0.36) {
                            kt.boostTimer = Math.max(kt.boostTimer, 1.35);
                            if (kt.isPlayer) st.shake = Math.max(st.shake, 0.2);
                        }
                    }

                    // Item Boxes
                    for (const ib of st.itemBoxes) {
                        if (ib.cd > 0) ib.cd = Math.max(0, ib.cd - dt);
                        else if (Math.abs(kt.z - ib.z) < 10 && Math.abs(kt.x - ib.x) < 0.32) {
                            ib.cd = 5.0;
                            if (!kt.item) {
                                const items = ['SHELL', 'LIGHTNING', 'TURBO'];
                                kt.item = items[Math.floor(Math.random() * items.length)];
                                if (kt.isPlayer) {
                                    st.banner = `ได้ไอเทม: ${kt.item}!`;
                                    st.bannerTimer = 1.4;
                                }
                            }
                        }
                    }

                    // Player Quiz Gates!
                    if (kt.isPlayer) {
                        for (const qg of st.quizGates) {
                            if (qg.triggered) continue;
                            if (kt.z >= qg.z - 4) {
                                qg.triggered = true;
                                st.totalQ += 1;
                                const choseLeft = kt.x < 0;
                                const isCorrect = choseLeft === qg.correctLeft;
                                if (isCorrect) {
                                    st.correctCount += 1;
                                    kt.boostTimer = Math.max(kt.boostTimer, 2.5);
                                    st.shake = 0.35;
                                    st.banner = '✓ ถูกต้อง! TURBO BOOST!';
                                    st.bannerTimer = 2.0;
                                    spawnBurst(W * 0.5, H * 0.72, '#34d399', 30);
                                } else {
                                    kt.spinTimer = 1.35;
                                    kt.slowTimer = 2.6;
                                    kt.speed *= 0.3;
                                    st.lightningFlash = 0.85;
                                    st.shake = 0.6;
                                    const ans = qg.correctLeft ? qg.leftTxt : qg.rightTxt;
                                    st.banner = `⚡ ผิด! โดนฟ้าผ่า! (เฉลย: ${ans})`;
                                    st.bannerTimer = 2.6;
                                    spawnBurst(W * 0.5, H * 0.72, '#fde047', 30);
                                }
                            }
                        }

                        // Check Finish
                        if (kt.z >= mapDef.length) {
                            st.running = false;
                            const sorted = [...st.karts].sort((a, b) => b.z - a.z);
                            const place = sorted.findIndex((x) => x.isPlayer) + 1;
                            const score = Math.max(100, (5 - place) * 300 + st.correctCount * 150 - Math.floor(st.raceTime * 3));
                            setFinalStats({ place, time: st.raceTime, score, correct: st.correctCount, totalQ: st.totalQ });
                            setPhase('finished');
                            api.post('/arcade/score', { game_id: gameId, score }).catch(() => {});
                            api.get(`/arcade/${gameId}/leaderboard`).then((r) => {
                                if (r?.data?.success) setLeaderboard((r.data.data || []).slice(0, 5));
                            }).catch(() => {});
                            if (typeof onRaceFinish === 'function') onRaceFinish(score);
                            return;
                        }
                    }
                }

                // Update Shells (ricochet off left/right guardrails!)
                for (let i = st.shells.length - 1; i >= 0; i--) {
                    const sh = st.shells[i];
                    sh.life -= dt;
                    sh.z += sh.speed * dt;
                    sh.x += sh.vx * dt;
                    if (Math.abs(sh.x) > 0.92) {
                        sh.x = Math.sign(sh.x) * 0.92;
                        sh.vx = -sh.vx;
                    }
                    let hit = false;
                    for (let j = 1; j < st.karts.length; j++) {
                        const rk = st.karts[j];
                        if (Math.abs(rk.z - sh.z) < 14 && Math.abs(rk.x - sh.x) < 0.32) {
                            rk.spinTimer = 1.4;
                            rk.speed *= 0.25;
                            hit = true;
                            break;
                        }
                    }
                    if (hit || sh.life <= 0) st.shells.splice(i, 1);
                }
            }

            // Update Particles
            for (let i = st.particles.length - 1; i >= 0; i--) {
                const p = st.particles[i];
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vy += 280 * dt;
                p.life -= dt;
                if (p.life <= 0) st.particles.splice(i, 1);
            }

            // ── RENDER PSEUDO-3D HORIZON & ROAD ──
            const pk = st.karts[0];
            const horizonY = H * 0.44 + (st.shake > 0 ? (Math.random() - 0.5) * st.shake * 16 : 0);
            const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
            skyGrad.addColorStop(0, mapDef.skyTop);
            skyGrad.addColorStop(1, mapDef.skyBot);
            ctx.fillStyle = skyGrad;
            ctx.fillRect(0, 0, W, horizonY + 4);

            // Distant Snow Mountains Parallax
            const mtnShift = -roadCurveAt(pk.z) * 45;
            ctx.fillStyle = mapDef.mtnCol;
            ctx.beginPath();
            ctx.moveTo(0, horizonY + 4);
            for (let mx = -120; mx <= W + 160; mx += 110) {
                const peakH = 42 + Math.abs(Math.sin((mx + 200) * 0.012)) * 68;
                ctx.lineTo(mx + mtnShift, horizonY - peakH);
                ctx.lineTo(mx + 55 + mtnShift, horizonY + 4);
            }
            ctx.closePath();
            ctx.fill();

            // Project 3D Road Slices from Horizon down to Bottom
            const drawDist = 300;
            const segCount = 64;
            const segLen = drawDist / segCount;
            const project = (worldZ, worldX) => {
                const dz = Math.max(2, worldZ - pk.z);
                const scale = 140 / dz;
                const curveOffset = roadCurveAt(pk.z + dz * 0.5) * (dz * dz) * 0.0018;
                const sy = horizonY + scale * 135;
                const roadW = scale * W * 0.44;
                const cx = W * 0.5 + curveOffset - pk.x * roadW * 0.85;
                return { sx: cx + worldX * roadW, sy, roadW, scale, dz };
            };

            for (let s = segCount - 1; s >= 0; s--) {
                const z1 = pk.z + s * segLen;
                const z2 = z1 + segLen;
                const p1 = project(z1, 0);
                const p2 = project(z2, 0);
                if (p1.sy <= horizonY || p2.sy >= H + 40) continue;

                const stripe = Math.floor(z1 / 18) % 2 === 0;
                const inRiver = Math.abs(z1 - mapDef.length * 0.48) < 110;

                // Ground / River strip
                ctx.fillStyle = inRiver ? (stripe ? '#0ea5e9' : '#0284c7') : (stripe ? mapDef.grassA : mapDef.grassB);
                ctx.fillRect(0, p2.sy, W, Math.max(1.5, p1.sy - p2.sy + 1));

                // Red/White Guardrail Strip
                const drawTrap = (x1, w1, x2, w2, col) => {
                    ctx.fillStyle = col;
                    ctx.beginPath();
                    ctx.moveTo(x1 - w1, p1.sy);
                    ctx.lineTo(x1 + w1, p1.sy);
                    ctx.lineTo(x2 + w2, p2.sy);
                    ctx.lineTo(x2 - w2, p2.sy);
                    ctx.closePath();
                    ctx.fill();
                };
                drawTrap(p1.sx, p1.roadW * 1.12, p2.sx, p2.roadW * 1.12, stripe ? '#ef4444' : '#f8fafc');
                drawTrap(p1.sx, p1.roadW, p2.sx, p2.roadW, stripe ? mapDef.roadA : mapDef.roadB);
                if (stripe) {
                    drawTrap(p1.sx, p1.roadW * 0.03, p2.sx, p2.roadW * 0.03, '#fde047');
                }
            }

            // Draw 3-Plate Glowing Boost Pads
            for (const bz of st.boostZones) {
                if (bz.z > pk.z + 4 && bz.z < pk.z + drawDist) {
                    const pr = project(bz.z, bz.x);
                    const pw = pr.roadW * 0.34;
                    const ph = Math.max(4, pr.scale * 22);
                    ctx.save();
                    ctx.fillStyle = '#06b6d4';
                    ctx.strokeStyle = '#fde047';
                    ctx.lineWidth = Math.max(1, pr.scale * 3);
                    ctx.fillRect(pr.sx - pw * 0.5, pr.sy - ph * 0.5, pw, ph);
                    ctx.strokeRect(pr.sx - pw * 0.5, pr.sy - ph * 0.5, pw, ph);
                    ctx.restore();
                }
            }

            // Draw Item Boxes (?)
            for (const ib of st.itemBoxes) {
                if (ib.cd <= 0 && ib.z > pk.z + 6 && ib.z < pk.z + drawDist) {
                    const pr = project(ib.z, ib.x);
                    const sz = Math.max(8, pr.scale * 32);
                    ctx.save();
                    ctx.fillStyle = '#facc15';
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2;
                    ctx.fillRect(pr.sx - sz * 0.5, pr.sy - sz, sz, sz);
                    ctx.strokeRect(pr.sx - sz * 0.5, pr.sy - sz, sz, sz);
                    ctx.fillStyle = '#0f172a';
                    ctx.font = `900 ${Math.max(9, Math.floor(sz * 0.65))}px sans-serif`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('?', pr.sx, pr.sy - sz * 0.48);
                    ctx.restore();
                }
            }

            // Draw 3D Vertical Glowing Quiz Gates (2 Rectangular Plates: Left Cyan, Right Orange!)
            for (const qg of st.quizGates) {
                if (!qg.triggered && qg.z > pk.z + 4 && qg.z < pk.z + drawDist) {
                    const pL = project(qg.z, -0.5);
                    const pR = project(qg.z, 0.5);
                    const gw = pL.roadW * 0.92;
                    const gh = Math.max(22, pL.scale * 115);
                    const drawGate = (pr, bg, bdr, txt) => {
                        ctx.save();
                        ctx.fillStyle = bg;
                        ctx.strokeStyle = bdr;
                        ctx.lineWidth = Math.max(2, pr.scale * 4);
                        ctx.fillRect(pr.sx - gw * 0.5, pr.sy - gh, gw, gh);
                        ctx.strokeRect(pr.sx - gw * 0.5, pr.sy - gh, gw, gh);
                        if (gh > 28) {
                            ctx.fillStyle = '#ffffff';
                            ctx.font = `800 ${Math.max(10, Math.min(20, Math.floor(gh * 0.22)))}px "Noto Sans Thai", sans-serif`;
                            ctx.textAlign = 'center';
                            ctx.textBaseline = 'middle';
                            const shortT = txt.length > 16 ? `${txt.slice(0, 15)}...` : txt;
                            ctx.fillText(shortT, pr.sx, pr.sy - gh * 0.5, gw - 8);
                        }
                        ctx.restore();
                    };
                    drawGate(pL, 'rgba(14, 165, 233, 0.42)', '#38bdf8', qg.leftTxt);
                    drawGate(pR, 'rgba(249, 115, 22, 0.42)', '#fb923c', qg.rightTxt);
                }
            }

            // Draw Rival Karts + Green Shells
            const drawKartSprite = (sx, sy, sc, col, spin) => {
                ctx.save();
                ctx.translate(sx, sy);
                if (spin > 0) ctx.rotate(st.time * 16);
                const w = sc * 72;
                const h = sc * 42;
                // Shadow
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.beginPath();
                ctx.ellipse(0, 4, w * 0.55, h * 0.25, 0, 0, Math.PI * 2);
                ctx.fill();
                // Wheels
                ctx.fillStyle = '#111827';
                ctx.fillRect(-w * 0.56, -h * 0.45, w * 0.18, h * 0.45);
                ctx.fillRect(w * 0.38, -h * 0.45, w * 0.18, h * 0.45);
                // Body
                ctx.fillStyle = col;
                ctx.fillRect(-w * 0.42, -h * 0.65, w * 0.84, h * 0.55);
                // Disney-style Driver Head + Iconic Round Ears!
                ctx.fillStyle = '#18181b';
                ctx.beginPath();
                ctx.arc(-w * 0.22, -h * 1.18, w * 0.14, 0, Math.PI * 2);
                ctx.arc(w * 0.22, -h * 1.18, w * 0.14, 0, Math.PI * 2);
                ctx.arc(0, -h * 0.92, w * 0.24, 0, Math.PI * 2);
                ctx.fill();
                // Exhausts
                ctx.fillStyle = '#cbd5e1';
                ctx.fillRect(-w * 0.22, -h * 0.62, w * 0.12, h * 0.22);
                ctx.fillRect(w * 0.10, -h * 0.62, w * 0.12, h * 0.22);
                ctx.restore();
            };

            const rivals = st.karts.slice(1).sort((a, b) => b.z - a.z);
            for (const rk of rivals) {
                if (rk.z > pk.z + 2 && rk.z < pk.z + drawDist) {
                    const pr = project(rk.z, rk.x);
                    drawKartSprite(pr.sx, pr.sy, Math.max(0.25, pr.scale * 1.1), rk.color, rk.spinTimer);
                }
            }
            for (const sh of st.shells) {
                if (sh.z > pk.z + 2 && sh.z < pk.z + drawDist) {
                    const pr = project(sh.z, sh.x);
                    ctx.fillStyle = '#22c55e';
                    ctx.beginPath();
                    ctx.arc(pr.sx, pr.sy - 8, Math.max(5, pr.scale * 16), 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // Draw Player Kart (Foreground Center-Bottom)
            const playerScale = W < 540 ? 1.05 : 1.35;
            const playerY = H * 0.84 + Math.sin(st.time * 24) * (pk.speed > 20 ? 1.5 : 0);
            if (pk.boostTimer > 0) {
                ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
                ctx.beginPath();
                ctx.ellipse(W * 0.5, playerY + 6, 22, 10, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            drawKartSprite(W * 0.5 + pk.steerVis * 18, playerY, playerScale, pk.color, pk.spinTimer);

            // Particles & Lightning Flash
            for (const p of st.particles) {
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
                ctx.fillStyle = p.col;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
            if (st.lightningFlash > 0.01) {
                ctx.fillStyle = `rgba(254, 249, 195, ${st.lightningFlash * 0.65})`;
                ctx.fillRect(0, 0, W, H);
            }

            // Sync React HUD ~10x/sec
            hudSyncAcc += dt;
            if (hudSyncAcc >= 0.1) {
                hudSyncAcc = 0;
                const sorted = [...st.karts].sort((a, b) => b.z - a.z);
                const place = sorted.findIndex((x) => x.isPlayer) + 1;
                const nextQ = st.quizGates.find((q) => !q.triggered && q.z - pk.z > -5 && q.z - pk.z < 360) || null;
                setHud({
                    place,
                    pct: Math.min(100, Math.max(0, Math.round((pk.z / mapDef.length) * 100))),
                    time: st.raceTime,
                    kmh: Math.round(Math.abs(pk.speed) * 3.1),
                    item: pk.item,
                    driftRatio: Math.min(1, pk.driftCharge / 1.0),
                    standings: sorted.map((x, idx) => ({
                        rank: idx + 1,
                        name: x.name,
                        color: x.color,
                        isPlayer: x.isPlayer,
                        pct: Math.min(100, Math.max(0, Math.round((x.z / mapDef.length) * 100))),
                    })),
                    activeQuiz: nextQ,
                    banner: st.bannerTimer > 0 ? st.banner : '',
                });
            }

            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => {
            cancelAnimationFrame(rafId);
            ro.disconnect();
        };
    }, [phase, mapDef, gameId, onRaceFinish]);

    const placeSuffix = ['st', 'nd', 'rd', 'th'][Math.min(hud.place - 1, 3)] || 'th';

    return (
        <div className="fixed inset-0 z-[130] bg-slate-950 text-white flex flex-col select-none overflow-hidden">
            {/* Top Bar */}
            <div className="bg-slate-950/90 border-b border-white/15 px-3 py-2 flex items-center justify-between gap-2 z-20">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onExit?.()}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                        <ArrowLeft className="w-4 h-4" /> ออกจากห้อง
                    </button>
                    <span className="font-black text-amber-300 text-sm sm:text-base hidden sm:inline">
                        🏎️ {mapDef.name} ({mapDef.tag})
                    </span>
                </div>
                <div className="flex items-center gap-3">
                    <span className="font-black text-amber-300 text-sm sm:text-base">
                        {hud.place}{placeSuffix} • {hud.pct}%
                    </span>
                    <span className="text-xs sm:text-sm text-sky-300 font-bold">
                        {hud.time.toFixed(1)}s / {mapDef.targetSec}s
                    </span>
                    <span className="text-xs sm:text-sm text-emerald-300 font-black">{hud.kmh} km/h</span>
                    <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                    >
                        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                </div>
            </div>

            {phase === 'racing' ? (
                <div ref={containerRef} className="relative flex-1 w-full overflow-hidden">
                    <canvas ref={canvasRef} className="block w-full h-full touch-none" />

                    {/* Live Standings Mini Dashboard (Top-Left) */}
                    <div className="pointer-events-none absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md border border-white/20 rounded-2xl p-2.5 w-44 z-10">
                        {hud.standings.map((row) => (
                            <div
                                key={row.name}
                                className={`flex items-center justify-between text-xs px-1.5 py-0.5 rounded-lg ${row.isPlayer ? 'bg-amber-400/25 text-amber-200 font-black' : 'text-white/90 font-semibold'}`}
                            >
                                <span className="flex items-center gap-1.5 truncate">
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: row.color }} />
                                    {row.rank}. {row.name}
                                </span>
                                <span className="text-sky-300">{row.pct}%</span>
                            </div>
                        ))}
                    </div>

                    {/* Top-Center Item Slot */}
                    <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 bg-slate-950/85 border-2 border-amber-400 rounded-2xl px-4 py-1.5 text-center z-10">
                        <div className="text-xs sm:text-sm font-black text-amber-300 flex items-center justify-center gap-1.5">
                            {hud.item === 'LIGHTNING' && <Zap className="w-4 h-4" />}
                            {hud.item === 'TURBO' && <Flame className="w-4 h-4 text-sky-300" />}
                            {hud.item === 'SHELL' && <ShieldAlert className="w-4 h-4 text-emerald-400" />}
                            <span>{hud.item || 'NO ITEM'}</span>
                        </div>
                        <div className="text-[10px] text-slate-300">
                            {hud.item === 'LIGHTNING' ? 'SPACE: ฟ้าผ่าคู่แข่ง!' : hud.item === 'TURBO' ? 'SPACE: บูสต์เทอร์โบ!' : hud.item === 'SHELL' ? 'SPACE: ยิงกระดองชิ่ง!' : 'ชนกล่อง ? บนถนน'}
                        </div>
                    </div>

                    {/* Active D1 Quiz Banner */}
                    {hud.activeQuiz && (
                        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 w-[92%] max-w-2xl bg-slate-950/92 border-2 border-amber-400 rounded-2xl p-2.5 sm:p-3 shadow-2xl z-20">
                            <p className="text-center text-xs sm:text-sm font-black text-amber-200 mb-2">
                                ❓ {hud.activeQuiz.q}
                            </p>
                            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                                <div className="bg-sky-600/80 rounded-xl px-2.5 py-1.5 text-center truncate">
                                    ◀ ซ้าย: {hud.activeQuiz.leftTxt}
                                </div>
                                <div className="bg-orange-600/80 rounded-xl px-2.5 py-1.5 text-center truncate">
                                    ขวา: {hud.activeQuiz.rightTxt} ▶
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Countdown or Event Banner */}
                    {countdown > 0 && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
                            <span className="text-7xl sm:text-8xl font-black text-amber-300 drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]">
                                {countdown}
                            </span>
                        </div>
                    )}
                    {hud.banner && (
                        <div className="pointer-events-none absolute top-44 left-1/2 -translate-x-1/2 bg-slate-950/90 border border-amber-300 px-4 py-1.5 rounded-full font-black text-sm sm:text-base text-amber-300 z-20 whitespace-nowrap">
                            {hud.banner}
                        </div>
                    )}

                    {/* Touchscreen Controls (Bottom Left & Right) */}
                    <div className="absolute bottom-4 left-4 flex gap-2.5 z-20">
                        <button
                            type="button"
                            onPointerDown={() => { touchRef.current.left = true; }}
                            onPointerUp={() => { touchRef.current.left = false; }}
                            onPointerLeave={() => { touchRef.current.left = false; }}
                            className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-slate-900/80 border-2 border-sky-400/70 active:scale-90 text-2xl font-black cursor-pointer touch-manipulation"
                        >
                            ◀
                        </button>
                        <button
                            type="button"
                            onPointerDown={() => { touchRef.current.right = true; }}
                            onPointerUp={() => { touchRef.current.right = false; }}
                            onPointerLeave={() => { touchRef.current.right = false; }}
                            className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-slate-900/80 border-2 border-sky-400/70 active:scale-90 text-2xl font-black cursor-pointer touch-manipulation"
                        >
                            ▶
                        </button>
                    </div>

                    <div className="absolute bottom-4 right-4 flex gap-2 z-20">
                        <button
                            type="button"
                            onPointerDown={usePlayerItem}
                            className="px-4 h-16 sm:h-18 rounded-2xl bg-amber-500/90 border-2 border-amber-200 active:scale-90 font-black text-sm text-slate-950 cursor-pointer touch-manipulation"
                        >
                            ITEM
                        </button>
                        <button
                            type="button"
                            onPointerDown={() => { touchRef.current.drift = true; }}
                            onPointerUp={() => { touchRef.current.drift = false; }}
                            onPointerLeave={() => { touchRef.current.drift = false; }}
                            className="px-4 h-16 sm:h-18 rounded-2xl bg-blue-600/90 border-2 border-sky-300 active:scale-90 font-black text-sm cursor-pointer touch-manipulation"
                        >
                            DRIFT
                        </button>
                        <button
                            type="button"
                            onPointerDown={() => { touchRef.current.gas = true; }}
                            onPointerUp={() => { touchRef.current.gas = false; }}
                            onPointerLeave={() => { touchRef.current.gas = false; }}
                            className="px-5 h-16 sm:h-18 rounded-2xl bg-emerald-500/90 border-2 border-emerald-200 active:scale-90 font-black text-sm text-slate-950 cursor-pointer touch-manipulation"
                        >
                            GAS
                        </button>
                    </div>
                </div>
            ) : (
                /* Finish Screen */
                <div className="flex-1 flex items-center justify-center p-4 bg-gradient-to-b from-indigo-950 to-slate-950 overflow-y-auto">
                    <div className="w-full max-w-lg bg-slate-900/95 border-2 border-amber-400/50 rounded-3xl p-6 text-center shadow-2xl">
                        <Trophy className="w-14 h-14 text-amber-300 mx-auto mb-2" />
                        <h2 className="text-3xl font-black text-amber-300">
                            เข้าเส้นชัยอันดับ {finalStats.place}!
                        </h2>
                        <p className="text-slate-300 text-sm mt-1">
                            เวลา {finalStats.time.toFixed(2)} วิ • ตอบถูก {finalStats.correct}/{finalStats.totalQ} ข้อ • คะแนน {finalStats.score}
                        </p>

                        {leaderboard.length > 0 && (
                            <div className="mt-5 text-left bg-white/5 border border-white/10 rounded-2xl p-3.5">
                                <div className="text-xs font-black text-amber-300 mb-2">🏆 Scoreboard (Top 5)</div>
                                {leaderboard.map((r, i) => (
                                    <div key={i} className="flex justify-between text-xs py-1 border-b border-white/5 last:border-none">
                                        <span>#{i + 1} {r.display_name || 'ผู้เล่น'}</span>
                                        <span className="font-black text-amber-300">{r.score} pts</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3 mt-6">
                            <button
                                type="button"
                                onClick={initRaceState}
                                className="py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 font-black flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <RotateCcw className="w-4 h-4" /> แข่งอีกครั้ง
                            </button>
                            <button
                                type="button"
                                onClick={() => onExit?.()}
                                className="py-3 rounded-2xl bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                            >
                                กลับหน้าล็อบบี้
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
