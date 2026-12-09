'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import {
    ArrowLeft,
    Volume2,
    VolumeX,
    Flashlight,
    FileText,
    DoorOpen,
    Eye,
    Shuffle,
    ChevronLeft,
    ChevronRight,
    Skull,
    Trophy,
    RotateCcw,
    Loader2,
    AlertTriangle,
    Radio,
    Users,
    X,
} from 'lucide-react';
import examService from '../services/examService';
import api from '../services/api';
import { createRoomRealtimeClient } from '../services/roomRealtimeClient';
import { Scp087Audio } from '../utils/scp087Audio';
import {
    FLOOR_LAYOUT,
    GHOST_GLB_URLS,
    getFloorElevationAt,
    getTunnelIndexAt,
    clampPlayerPosition,
    buildStairwellChamber,
    createQuestionPaperTexture,
    createDoorPlaqueTexture,
    createFloorStencilTexture,
    createSurvivorAvatar,
    createHorrorGhostController,
} from '../utils/scp087Scene';

export const SCP_MAPS = [
    {
        id: 'scp-10',
        label: 'บันไดมรณะ 10 ทางแยก',
        floors: 10,
        desc: '10 ชั้น • เหมาะสำหรับเริ่มหนีตาย ลุ้นระทึกทุกประตู',
    },
    {
        id: 'scp-20',
        label: 'บันไดมรณะ 20 ทางแยก',
        floors: 20,
        desc: '20 ชั้น • ความมืดลึกขึ้น หัวใจเต้นแรงขึ้นทุกชั้น',
    },
    {
        id: 'scp-30',
        label: 'บันไดมรณะ 30 ทางแยก',
        floors: 30,
        desc: '30 ชั้น • โหมดนรกแตก ทดสอบสมาธิและความรู้ ก.พ. ขั้นสุด',
    },
];

const PLAYER_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#fb7185'];

const EMERGENCY_FALLBACK_QUESTIONS = [
    {
        id: 'fb-1',
        subject: 'กฎหมาย ก.พ.',
        question_text: 'พ.ร.บ. ระเบียบบริหารราชการแผ่นดิน พ.ศ. 2534 จัดระเบียบบริหารราชการแผ่นดินเป็นกี่ส่วน?',
        choices: { A: '2 ส่วน', B: '3 ส่วน (ส่วนกลาง ส่วนภูมิภาค ส่วนท้องถิ่น)', C: '4 ส่วน', D: '5 ส่วน' },
        correct_answer: 'B',
        explanation: 'มาตรา 4 กำหนดให้จัดระเบียบบริหารราชการแผ่นดินเป็น 3 ส่วน',
    },
    {
        id: 'fb-2',
        subject: 'ภาษาอังกฤษ ก.พ.',
        question_text: 'The meeting was ______ until next Monday because the director was ill.',
        choices: { A: 'postponed', B: 'prevented', C: 'protected', D: 'provided' },
        correct_answer: 'A',
        explanation: 'postponed แปลว่า เลื่อนออกไป',
    },
    {
        id: 'fb-3',
        subject: 'ภาษาไทย ก.พ.',
        question_text: 'คำในข้อใดสะกดถูกต้องตามพจนานุกรมฉบับราชบัณฑิตยสถาน?',
        choices: { A: 'อนุญาติ', B: 'สังเกตุ', C: 'โอกาส', D: 'กฏหมาย' },
        correct_answer: 'C',
        explanation: 'โอกาส สะกดถูกต้อง',
    },
    {
        id: 'fb-4',
        subject: 'กฎหมาย ก.พ.',
        question_text: 'พ.ร.ฎ. ว่าด้วยหลักเกณฑ์และวิธีการบริหารกิจการบ้านเมืองที่ดี พ.ศ. 2546 มีเป้าหมายกี่ประการ?',
        choices: { A: '5 ประการ', B: '6 ประการ', C: '7 ประการ', D: '8 ประการ' },
        correct_answer: 'C',
        explanation: 'มาตรา 6 กำหนดเป้าหมายไว้ 7 ประการ',
    },
];

/* ─── Seeded PRNG (Mulberry32) so multiplayer rooms share identical randomized floors ─── */
function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || 'scp087');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function createRng(seedValue) {
    let a = seedValue >>> 0;
    return function next() {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffleWithRng(arr, rng) {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function normalizeQuestion(raw, index) {
    let parsedChoices = raw?.choices;
    if (typeof parsedChoices === 'string') {
        try {
            parsedChoices = JSON.parse(parsedChoices);
        } catch {
            parsedChoices = null;
        }
    }

    let choiceMap = {};
    if (Array.isArray(parsedChoices)) {
        const keys = ['A', 'B', 'C', 'D'];
        parsedChoices.slice(0, 4).forEach((val, i) => {
            choiceMap[keys[i]] = typeof val === 'string' ? val : (val?.text || val?.label || String(val ?? ''));
        });
    } else if (parsedChoices && typeof parsedChoices === 'object') {
        choiceMap = {
            A: parsedChoices.A || parsedChoices.a || parsedChoices['1'] || parsedChoices['ก'] || '',
            B: parsedChoices.B || parsedChoices.b || parsedChoices['2'] || parsedChoices['ข'] || '',
            C: parsedChoices.C || parsedChoices.c || parsedChoices['3'] || parsedChoices['ค'] || '',
            D: parsedChoices.D || parsedChoices.d || parsedChoices['4'] || parsedChoices['ง'] || '',
        };
    } else {
        choiceMap = {
            A: raw?.choice_a || raw?.option_a || '',
            B: raw?.choice_b || raw?.option_b || '',
            C: raw?.choice_c || raw?.option_c || '',
            D: raw?.choice_d || raw?.option_d || '',
        };
    }

    const keys = ['A', 'B', 'C', 'D'];
    const validCount = keys.filter((k) => String(choiceMap[k] || '').trim().length > 0).length;
    if (validCount < 4) return null;

    let ans = String(raw?.correct_answer || raw?.answer || 'A').trim().toUpperCase();
    const thaiMap = { 'ก': 'A', 'ข': 'B', 'ค': 'C', 'ง': 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    if (thaiMap[ans]) ans = thaiMap[ans];
    if (!keys.includes(ans)) ans = 'A';

    const qText = String(raw?.question_text || raw?.question || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!qText) return null;

    return {
        id: raw?.id || `q-${index}`,
        subject: raw?.subject || raw?.category || 'คลังข้อสอบ D1',
        question_text: qText,
        choices: {
            A: String(choiceMap.A).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            B: String(choiceMap.B).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            C: String(choiceMap.C).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            D: String(choiceMap.D).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        },
        correct_answer: ans,
        explanation: String(raw?.explanation || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    };
}

function buildFloorPlan(questions, totalFloors, rng) {
    const shuffledQuestions = shuffleWithRng(questions, rng);
    const floors = [];
    for (let i = 0; i < totalFloors; i++) {
        const q = shuffledQuestions[i % shuffledQuestions.length];
        const rawDoors = ['A', 'B', 'C', 'D'].map((key) => ({
            key,
            text: q.choices[key],
            isCorrect: key === q.correct_answer,
        }));
        // Randomize which physical door (1..4) holds the correct path!
        const shuffledDoors = shuffleWithRng(rawDoors, rng);
        const correctDoorIndex = shuffledDoors.findIndex((d) => d.isCorrect);
        floors.push({
            floorNumber: i + 1,
            question: q,
            doors: shuffledDoors,
            correctDoorIndex,
        });
    }
    return floors;
}

function getLocalPlayerId(playerName) {
    if (typeof window === 'undefined') return 'local_player';
    try {
        const u = JSON.parse(localStorage.getItem('user') || 'null');
        if (u && (u.id || u.user_id)) return String(u.id || u.user_id);
    } catch { /* ignore */ }
    let gid = localStorage.getItem('preexam_arcade_guest_id');
    if (!gid) {
        gid = 'guest_' + Math.random().toString(36).slice(2, 8);
        localStorage.setItem('preexam_arcade_guest_id', gid);
    }
    return gid || `p_${playerName || 'anon'}`;
}

export default function Scp087Game({
    mapId = 'scp-10',
    roomId = null,
    roster = null,
    playerName = 'ผู้รอดชีวิต',
    gameId = 'scp-087-ascent',
    onRaceFinish = null,
    onExit = null,
}) {
    const selectedMap = SCP_MAPS.find((m) => m.id === mapId) || SCP_MAPS[0];
    const [activeMapId, setActiveMapId] = useState(selectedMap.id);
    const totalFloors = (SCP_MAPS.find((m) => m.id === activeMapId) || selectedMap).floors;

    // Game phase: 'mode_select' (standalone only) | 'loading' | 'playing' | 'jumpscare' | 'spectating' | 'escaped' | 'summary'
    const [phase, setPhase] = useState(roomId || roster ? 'loading' : 'mode_select');
    const [loadingMsg, setLoadingMsg] = useState('กำลังสุ่มคำถามจากคลังข้อสอบ D1...');
    const [muted, setMuted] = useState(false);
    const [flashlightOn, setFlashlightOn] = useState(true);
    const [paperZoomOpen, setPaperZoomOpen] = useState(false);
    const [pointerLocked, setPointerLocked] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [touchControlsEnabled, setTouchControlsEnabled] = useState(false);
    const [mobileSprint, setMobileSprint] = useState(false);
    const joyKnobRef = useRef(null);

    // Current player state mirrored for HUD
    const [currentFloor, setCurrentFloor] = useState(1);
    const [elapsedSec, setElapsedSec] = useState(0);
    const [hoveredDoor, setHoveredDoor] = useState(null); // 0..3 or null
    const [nearPaper, setNearPaper] = useState(false);
    const [floorBanner, setFloorBanner] = useState(null);
    const [wrongQuestionRecord, setWrongQuestionRecord] = useState(null);
    const [jumpscareFlash, setJumpscareFlash] = useState(false);
    const [stamina, setStamina] = useState(100);
    const [floorFade, setFloorFade] = useState(false);
    const [killFeed, setKillFeed] = useState([]);

    // Roster & Spectator state (1-4 players)
    const [survivors, setSurvivors] = useState([]);
    const [spectateTargetId, setSpectateTargetId] = useState(null);
    const [spectateBanner, setSpectateBanner] = useState(null);
    const [standaloneBotCount, setStandaloneBotCount] = useState(3);

    // Refs for 3D loop & networking
    const mountRef = useRef(null);
    const audioRef = useRef(null);
    const floorPlanRef = useRef([]);
    const phaseRef = useRef(phase);
    phaseRef.current = phase;

    const myIdRef = useRef(getLocalPlayerId(playerName));
    const myNameRef = useRef(playerName || 'ผู้รอดชีวิต');
    const flashlightRef = useRef(true);
    const paperZoomRef = useRef(false);
    paperZoomRef.current = paperZoomOpen;

    // Local physics / camera state
    const playerRef = useRef({
        floor: 1,
        x: 0,
        y: FLOOR_LAYOUT.PLAYER_EYE_HEIGHT,
        z: FLOOR_LAYOUT.STAIR_START_Z - 0.5,
        yaw: 0, // 0 looks toward -Z (up the stairs)
        pitch: 0.08,
        status: 'alive', // 'alive' | 'dead' | 'escaped'
        doorLocked: false,
        escapedTime: null,
        diedOnFloor: null,
    });

    // All participants state map (id -> { id, name, isBot, color, floor, x, y, z, yaw, pitch, status, flashlightOn, escapedTime, diedOnFloor, botState })
    const participantsRef = useRef(new Map());
    const spectateTargetRef = useRef(null);
    spectateTargetRef.current = spectateTargetId;

    // Controls refs
    const keysRef = useRef({ w: false, a: false, s: false, d: false, shift: false });
    const staminaRef = useRef(100);
    const cameraRollRef = useRef(0);
    const joyRef = useRef({ active: false, dx: 0, dy: 0, startX: 0, startY: 0, touchId: null });
    const lookTouchRef = useRef({ active: false, lastX: 0, lastY: 0, touchId: null });

    // Three.js scene refs
    const sceneCtxRef = useRef(null);
    const renderedFloorRef = useRef(-1);
    const rtClientRef = useRef(null);
    const startTimeRef = useRef(0);
    const scoreSubmittedRef = useRef(false);
    const jumpscareStartRef = useRef(0);
    const jumpscareTunnelXRef = useRef(0);
    const jumpscareAudioPlayedRef = useRef(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const touchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 900;
            setIsMobile(touchCapable);
            setTouchControlsEnabled(touchCapable);
        }
    }, []);

    // Sync HUD survivors list from participantsRef
    const pushFeedEvent = useCallback((text, tone = 'info') => {
        const id = `${Date.now()}_${Math.random()}`;
        setKillFeed((prev) => [{ id, text, tone }, ...prev].slice(0, 4));
        setTimeout(() => {
            setKillFeed((prev) => prev.filter((item) => item.id !== id));
        }, 5000);
    }, []);

    const syncSurvivorsHud = useCallback(() => {
        const list = Array.from(participantsRef.current.values()).map((p) => ({
            id: p.id,
            name: p.name,
            isBot: p.isBot,
            color: p.color,
            floor: p.floor,
            status: p.status,
            escapedTime: p.escapedTime,
            diedOnFloor: p.diedOnFloor,
        }));
        setSurvivors(list);
    }, []);

    // Pick a random living survivor (different from current if possible)
    const pickRandomSurvivor = useCallback((excludeId = null) => {
        const alive = Array.from(participantsRef.current.values()).filter(
            (p) => p.id !== myIdRef.current && p.status === 'alive'
        );
        if (alive.length === 0) return null;
        const pool = alive.length > 1 && excludeId ? alive.filter((p) => p.id !== excludeId) : alive;
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        return chosen ? chosen.id : null;
    }, []);

    const cycleSpectateTarget = useCallback((dir) => {
        const alive = Array.from(participantsRef.current.values()).filter(
            (p) => p.id !== myIdRef.current && p.status === 'alive'
        );
        if (alive.length === 0) {
            setSpectateTargetId(null);
            setPhase('summary');
            return;
        }
        const curIdx = alive.findIndex((p) => p.id === spectateTargetRef.current);
        let nextIdx;
        if (dir === 'random') {
            const chosenId = pickRandomSurvivor(spectateTargetRef.current);
            setSpectateTargetId(chosenId);
            return;
        } else if (dir === 'next') {
            nextIdx = curIdx < 0 ? 0 : (curIdx + 1) % alive.length;
        } else {
            nextIdx = curIdx <= 0 ? alive.length - 1 : curIdx - 1;
        }
        setSpectateTargetId(alive[nextIdx].id);
    }, [pickRandomSurvivor]);

    // Update 3D chamber textures for a given floor number (1-indexed)
    const applyFloorVisuals = useCallback((floorNumber) => {
        const ctx = sceneCtxRef.current;
        const plan = floorPlanRef.current;
        if (!ctx || !plan || plan.length === 0) return;

        const clampedFloor = Math.max(1, Math.min(plan.length, floorNumber));
        if (renderedFloorRef.current === clampedFloor) return;
        renderedFloorRef.current = clampedFloor;

        const floorData = plan[clampedFloor - 1];
        if (!floorData) return;

        // Swap question paper texture
        if (ctx.chamber.paperMat.map) ctx.chamber.paperMat.map.dispose();
        ctx.chamber.paperMat.map = createQuestionPaperTexture(
            floorData.floorNumber,
            plan.length,
            floorData.question,
            floorData.doors
        );
        ctx.chamber.paperMat.needsUpdate = true;

        // Swap floor stencil texture
        if (ctx.chamber.stencilMat.map) ctx.chamber.stencilMat.map.dispose();
        ctx.chamber.stencilMat.map = createFloorStencilTexture(floorData.floorNumber, plan.length);
        ctx.chamber.stencilMat.needsUpdate = true;

        // Swap 4 corridor signs and reset tunnel lights
        ctx.chamber.doors.forEach((doorObj, idx) => {
            if (doorObj.plaqueMat.map) doorObj.plaqueMat.map.dispose();
            const choice = floorData.doors[idx];
            doorObj.plaqueMat.map = createDoorPlaqueTexture(idx + 1, choice?.text || '');
            doorObj.plaqueMat.needsUpdate = true;
            doorObj.doorLight.color.setHex(0xdc2626);
            doorObj.doorLight.intensity = 2.0;
            doorObj.voidPlane.material.color.setHex(0x000000);
        });
    }, []);

    // Submit final arcade score once
    const submitScoreOnce = useCallback(async (escaped, floorsCleared, timeSec) => {
        if (scoreSubmittedRef.current) return;
        scoreSubmittedRef.current = true;
        const score = escaped
            ? floorsCleared * 150 + Math.max(50, Math.round(600 - timeSec * 2))
            : floorsCleared * 80;
        try {
            if (typeof onRaceFinish === 'function') {
                await onRaceFinish({
                    score,
                    rank: escaped ? 1 : 2,
                    floorsCleared,
                    escaped,
                    timeSec: Math.round(timeSec),
                });
            } else {
                await api.post('/arcade/scores', {
                    game_id: gameId,
                    score,
                    player_name: myNameRef.current,
                    metadata: { mapId: activeMapId, floorsCleared, escaped, timeSec: Math.round(timeSec) },
                }).catch(() => {});
            }
        } catch {
            // ignore score post errors
        }
    }, [onRaceFinish, gameId, activeMapId]);

    // Broadcast player state over WebSocket RealtimeDO
    const broadcastRealtime = useCallback((payload) => {
        if (!rtClientRef.current || !roomId) return;
        try {
            rtClientRef.current.emit('send_message', {
                roomId: `scp087_${roomId}`,
                ...payload,
            });
        } catch {
            // ignore
        }
    }, [roomId]);

    // Handle local player opening one of the 4 doors
    const openDoor = useCallback((doorIndex) => {
        if (phaseRef.current !== 'playing') return;
        const p = playerRef.current;
        if (p.status !== 'alive' || p.doorLocked) return;

        const floorData = floorPlanRef.current[p.floor - 1];
        if (!floorData) return;

        p.doorLocked = true;
        setPaperZoomOpen(false);
        setHoveredDoor(null);

        const ctx = sceneCtxRef.current;
        const doorObj = ctx?.chamber?.doors?.[doorIndex];
        const isCorrect = doorIndex === floorData.correctDoorIndex;

        if (isCorrect) {
            audioRef.current?.playDoorOpen();
            if (doorObj) {
                const isFinal = p.floor >= floorPlanRef.current.length;
                doorObj.doorLight.color.setHex(isFinal ? 0xffffff : 0x22c55e);
                doorObj.doorLight.intensity = isFinal ? 6.0 : 3.2;
                doorObj.voidPlane.material.color.setHex(isFinal ? 0xffffff : 0x0a1c12);
            }

            if (p.floor >= floorPlanRef.current.length) {
                // ESCAPED FINAL FLOOR!
                const finalTime = (performance.now() - startTimeRef.current) / 1000;
                p.status = 'escaped';
                p.escapedTime = finalTime;
                audioRef.current?.playEscape();

                const me = participantsRef.current.get(myIdRef.current);
                if (me) {
                    me.status = 'escaped';
                    me.escapedTime = finalTime;
                    me.floor = floorPlanRef.current.length;
                }
                syncSurvivorsHud();
                broadcastRealtime({
                    type: 'scp_state',
                    playerId: myIdRef.current,
                    name: myNameRef.current,
                    floor: p.floor,
                    x: p.x,
                    y: p.y,
                    z: p.z,
                    yaw: p.yaw,
                    pitch: p.pitch,
                    status: 'escaped',
                    escapedTime: finalTime,
                    flashlightOn: flashlightRef.current,
                });

                setTimeout(() => {
                    if (document.pointerLockElement) document.exitPointerLock?.();
                    setPhase('escaped');
                    submitScoreOnce(true, floorPlanRef.current.length, finalTime);
                }, 900);
            } else {
                // Ascend to next floor with smooth dark transition!
                const nextFloor = p.floor + 1;
                setFloorBanner(`ประตูถูกต้อง! กำลังขึ้นสู่ชั้นที่ ${nextFloor} / ${floorPlanRef.current.length}`);
                setTimeout(() => setFloorFade(true), 450);
                setTimeout(() => {
                    p.floor = nextFloor;
                    p.x = 0;
                    p.z = FLOOR_LAYOUT.STAIR_START_Z - 0.5;
                    p.y = getFloorElevationAt(p.x, p.z) + FLOOR_LAYOUT.PLAYER_EYE_HEIGHT;
                    p.yaw = 0;
                    p.pitch = 0.08;
                    p.doorLocked = false;
                    setCurrentFloor(nextFloor);
                    applyFloorVisuals(nextFloor);
                    audioRef.current?.setTension(nextFloor / floorPlanRef.current.length);

                    const me = participantsRef.current.get(myIdRef.current);
                    if (me) me.floor = nextFloor;
                    syncSurvivorsHud();
                    setTimeout(() => setFloorFade(false), 180);
                    setTimeout(() => setFloorBanner(null), 1700);
                }, 850);
            }
        } else {
            // WRONG DOOR -> SCP-087-1 JUMPSCARE + INSTANT PERMADEATH!
            const chosenDoor = floorData.doors[doorIndex];
            const rightDoor = floorData.doors[floorData.correctDoorIndex];
            setWrongQuestionRecord({
                floor: p.floor,
                question: floorData.question.question_text,
                chosenText: chosenDoor?.text || '',
                correctDoorNum: floorData.correctDoorIndex + 1,
                correctText: rightDoor?.text || '',
                explanation: floorData.question.explanation || '',
            });

            if (doorObj) {
                doorObj.doorLight.color.setHex(0xef4444);
                doorObj.doorLight.intensity = 5.5;
            }

            p.status = 'dead';
            p.diedOnFloor = p.floor;
            jumpscareStartRef.current = performance.now();
            const chosenTunnelX = FLOOR_LAYOUT.DOOR_XS[doorIndex] ?? p.x;
            jumpscareTunnelXRef.current = chosenTunnelX;
            // Position player cleanly inside the chosen dark corridor facing straight down it (-Z)
            p.x = chosenTunnelX;
            p.z = Math.min(p.z, FLOOR_LAYOUT.DOOR_Z - 1.4);
            p.y = FLOOR_LAYOUT.LANDING_Y + FLOOR_LAYOUT.PLAYER_EYE_HEIGHT;
            p.yaw = 0;
            p.pitch = 0;
            jumpscareAudioPlayedRef.current = false;
            setPhase('jumpscare');
            // Synchronously activate a preloaded 3D ghost on Frame 1 (ZERO network delay!)
            sceneCtxRef.current?.ghostCtrl?.activateRandomGhost();
            audioRef.current?.playWhisper();

            const me = participantsRef.current.get(myIdRef.current);
            if (me) {
                me.status = 'dead';
                me.diedOnFloor = p.floor;
            }
            syncSurvivorsHud();

            broadcastRealtime({
                type: 'scp_state',
                playerId: myIdRef.current,
                name: myNameRef.current,
                floor: p.floor,
                x: p.x,
                y: p.y,
                z: p.z,
                yaw: p.yaw,
                pitch: p.pitch,
                status: 'dead',
                diedOnFloor: p.floor,
                flashlightOn: false,
            });

            const timeNow = (performance.now() - startTimeRef.current) / 1000;
            submitScoreOnce(false, Math.max(0, p.floor - 1), timeNow);

            // 2.65s cinematic strobe-light ghost rush -> impact death -> Spectator Mode!
            setTimeout(() => {
                setJumpscareFlash(false);
                sceneCtxRef.current?.ghostCtrl?.hide();
                if (document.pointerLockElement) document.exitPointerLock?.();
                const targetId = pickRandomSurvivor();
                if (targetId) {
                    setSpectateTargetId(targetId);
                    setPhase('spectating');
                    const target = participantsRef.current.get(targetId);
                    setSpectateBanner(`คุณเสียชีวิตที่ชั้น ${p.floor} — กำลังสุ่มจับกล้องมุมมองบุคคลที่ 1 ของ ${target?.name || 'ผู้รอดชีวิต'}`);
                    setTimeout(() => setSpectateBanner(null), 4000);
                } else {
                    setPhase('summary');
                }
            }, 2650);
        }
    }, [applyFloorVisuals, broadcastRealtime, pickRandomSurvivor, submitScoreOnce, syncSurvivorsHud]);

    // ─── INITIALIZE GAME DATA (D1 QUESTIONS + ROSTER + WEBSOCKET) ───
    const startGameSession = useCallback(async (chosenMapId) => {
        const mapObj = SCP_MAPS.find((m) => m.id === chosenMapId) || SCP_MAPS[0];
        setActiveMapId(mapObj.id);
        setPhase('loading');
        setLoadingMsg(`กำลังสุ่มข้อสอบ ${mapObj.floors} ทางแยกจากฐานข้อมูล D1...`);
        scoreSubmittedRef.current = false;
        setWrongQuestionRecord(null);
        setFloorBanner(null);
        setSpectateTargetId(null);
        renderedFloorRef.current = -1;

        // 1. Fetch real randomized questions from Cloudflare D1 (res.data.rows + orderBy: 'random')
        let normalized = [];
        try {
            const res = await examService.getQuestions({
                limit: Math.max(mapObj.floors * 5, 160),
                orderBy: 'random',
                _t: Date.now(),
            });
            const rawList = Array.isArray(res?.data?.rows)
                ? res.data.rows
                : Array.isArray(res?.rows)
                    ? res.rows
                    : Array.isArray(res?.data)
                        ? res.data
                        : Array.isArray(res?.questions)
                            ? res.questions
                            : Array.isArray(res)
                                ? res
                                : [];

            const seen = new Set();
            normalized = rawList
                .map((q, idx) => normalizeQuestion(q, idx))
                .filter((q) => {
                    if (!q) return false;
                    const key = q.question_text.slice(0, 80);
                    if (seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
        } catch (err) {
            console.warn('Stairwell 404 D1 fetch fallback:', err);
        }

        if (normalized.length < 4) {
            normalized = [...EMERGENCY_FALLBACK_QUESTIONS];
        }

        // Seeded RNG: shared roomId for multiplayer rooms, fresh random seed for solo
        const seedStr = roomId ? `${roomId}_${mapObj.id}` : `${Date.now()}_${Math.random()}`;
        const rng = createRng(hashSeed(seedStr));
        floorPlanRef.current = buildFloorPlan(normalized, mapObj.floors, rng);

        // 2. Build participants roster (1-4 players)
        const map = new Map();
        const myId = myIdRef.current;
        const myName = myNameRef.current;

        if (Array.isArray(roster) && roster.length > 0) {
            roster.slice(0, 4).forEach((entry, idx) => {
                const pid = String(entry.id || (entry.isLocal ? myId : `p-${idx}`));
                const isMe = entry.isLocal || pid === myId || entry.name === myName;
                const finalId = isMe ? myId : pid;
                map.set(finalId, {
                    id: finalId,
                    name: entry.name || `ผู้รอดชีวิต ${idx + 1}`,
                    isBot: !isMe && !!entry.is_bot,
                    color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
                    floor: 1,
                    x: (idx - 1.5) * 0.55,
                    y: FLOOR_LAYOUT.PLAYER_EYE_HEIGHT,
                    z: FLOOR_LAYOUT.STAIR_START_Z - 0.5,
                    yaw: 0,
                    pitch: 0.08,
                    status: 'alive',
                    flashlightOn: true,
                    escapedTime: null,
                    diedOnFloor: null,
                    botState: {
                        stage: 'climb', // 'climb' | 'read' | 'move_door' | 'wait'
                        timer: 1.2 + Math.random() * 2.0,
                        targetDoor: 0,
                        speed: 2.3 + Math.random() * 0.9,
                        accuracy: 0.74 + Math.random() * 0.14,
                    },
                });
            });
        }

        if (!map.has(myId)) {
            map.set(myId, {
                id: myId,
                name: myName,
                isBot: false,
                color: PLAYER_COLORS[0],
                floor: 1,
                x: 0,
                y: FLOOR_LAYOUT.PLAYER_EYE_HEIGHT,
                z: FLOOR_LAYOUT.STAIR_START_Z - 0.5,
                yaw: 0,
                pitch: 0.08,
                status: 'alive',
                flashlightOn: true,
                escapedTime: null,
                diedOnFloor: null,
            });
        }

        // Add AI survivor bots in standalone mode if chosen (so 1-4 players always have spectator targets!)
        if (!roster && standaloneBotCount > 0) {
            const botNames = ['หน่วยสำรวจ-02', 'หน่วยสำรวจ-03', 'หน่วยสำรวจ-04'];
            for (let b = 0; b < Math.min(3, standaloneBotCount); b++) {
                const bid = `bot_${b + 1}`;
                map.set(bid, {
                    id: bid,
                    name: botNames[b],
                    isBot: true,
                    color: PLAYER_COLORS[(b + 1) % PLAYER_COLORS.length],
                    floor: 1,
                    x: (b - 1) * 0.65,
                    y: FLOOR_LAYOUT.PLAYER_EYE_HEIGHT,
                    z: FLOOR_LAYOUT.STAIR_START_Z - 0.6,
                    yaw: 0,
                    pitch: 0.08,
                    status: 'alive',
                    flashlightOn: true,
                    escapedTime: null,
                    diedOnFloor: null,
                    botState: {
                        stage: 'climb',
                        timer: 1.5 + Math.random() * 2.5,
                        targetDoor: 0,
                        speed: 2.2 + Math.random() * 0.85,
                        accuracy: 0.72 + Math.random() * 0.16,
                    },
                });
            }
        }

        participantsRef.current = map;
        syncSurvivorsHud();

        // Reset local player transform
        playerRef.current = {
            floor: 1,
            x: 0,
            y: FLOOR_LAYOUT.PLAYER_EYE_HEIGHT,
            z: FLOOR_LAYOUT.STAIR_START_Z - 0.5,
            yaw: 0,
            pitch: 0.08,
            status: 'alive',
            doorLocked: false,
            escapedTime: null,
            diedOnFloor: null,
        };
        setCurrentFloor(1);
        setElapsedSec(0);
        startTimeRef.current = performance.now();

        // Start audio
        if (!audioRef.current) {
            audioRef.current = new Scp087Audio();
        }
        audioRef.current.startAmbience();
        audioRef.current.setTension(1 / mapObj.floors);

        setPhase('playing');
        setFloorBanner(`ชั้นที่ 1 / ${mapObj.floors} — เดินขึ้นบันได อ่านกระดาษบนผนัง แล้วเลือกประตูที่ถูก`);
        setTimeout(() => setFloorBanner(null), 3500);
    }, [roomId, roster, standaloneBotCount, syncSurvivorsHud]);

    // Auto-start when launched from Arcade Lobby
    useEffect(() => {
        if (roomId || roster) {
            startGameSession(mapId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ─── REALTIME WEBSOCKET SYNC (Cloudflare RealtimeDO) ───
    useEffect(() => {
        if (!roomId || phase === 'mode_select' || phase === 'loading') return;

        const baseUrl = api.defaults.baseURL
            ? api.defaults.baseURL.replace(/\/api\/?$/, '')
            : (typeof window !== 'undefined' ? window.location.origin : '');
        if (!baseUrl) return;

        let client;
        try {
            client = createRoomRealtimeClient({
                baseUrl,
                path: '/api/ws',
                userId: myIdRef.current,
            });
            rtClientRef.current = client;

            client.on('connect', () => {
                client.emit('join_room', { roomId: `scp087_${roomId}`, userId: myIdRef.current });
            });

            client.on('receive_message', (msg) => {
                if (!msg || msg.type !== 'scp_state') return;
                const pid = String(msg.playerId || '');
                if (!pid || pid === myIdRef.current) return;

                const existing = participantsRef.current.get(pid);
                if (existing) {
                    existing.floor = Number(msg.floor || existing.floor);
                    existing.x = Number(msg.x ?? existing.x);
                    existing.y = Number(msg.y ?? existing.y);
                    existing.z = Number(msg.z ?? existing.z);
                    existing.yaw = Number(msg.yaw ?? existing.yaw);
                    existing.pitch = Number(msg.pitch ?? existing.pitch);
                    existing.status = msg.status || existing.status;
                    existing.flashlightOn = msg.flashlightOn !== false;
                    if (msg.escapedTime) existing.escapedTime = msg.escapedTime;
                    if (msg.diedOnFloor) existing.diedOnFloor = msg.diedOnFloor;
                } else {
                    participantsRef.current.set(pid, {
                        id: pid,
                        name: msg.name || 'ผู้รอดชีวิต',
                        isBot: false,
                        color: PLAYER_COLORS[participantsRef.current.size % PLAYER_COLORS.length],
                        floor: Number(msg.floor || 1),
                        x: Number(msg.x || 0),
                        y: Number(msg.y || FLOOR_LAYOUT.PLAYER_EYE_HEIGHT),
                        z: Number(msg.z || FLOOR_LAYOUT.STAIR_START_Z - 0.5),
                        yaw: Number(msg.yaw || 0),
                        pitch: Number(msg.pitch || 0),
                        status: msg.status || 'alive',
                        flashlightOn: msg.flashlightOn !== false,
                        escapedTime: msg.escapedTime || null,
                        diedOnFloor: msg.diedOnFloor || null,
                    });
                }
                syncSurvivorsHud();
            });
        } catch (err) {
            console.warn('RealtimeDO connect failed:', err);
        }

        // Broadcast local state at ~10Hz
        const txInterval = setInterval(() => {
            const p = playerRef.current;
            broadcastRealtime({
                type: 'scp_state',
                playerId: myIdRef.current,
                name: myNameRef.current,
                floor: p.floor,
                x: Number(p.x.toFixed(2)),
                y: Number(p.y.toFixed(2)),
                z: Number(p.z.toFixed(2)),
                yaw: Number(p.yaw.toFixed(3)),
                pitch: Number(p.pitch.toFixed(3)),
                status: p.status,
                flashlightOn: flashlightRef.current,
            });
        }, 100);

        return () => {
            clearInterval(txInterval);
            if (client) {
                try { client.close?.(); } catch { /* ignore */ }
            }
            rtClientRef.current = null;
        };
    }, [roomId, phase, broadcastRealtime, syncSurvivorsHud]);

    // ─── KEYBOARD & POINTER LOCK CONTROLS ───
    useEffect(() => {
        const onKeyDown = (e) => {
            const k = e.key.toLowerCase();
            if (k === 'w' || e.key === 'ArrowUp') keysRef.current.w = true;
            if (k === 's' || e.key === 'ArrowDown') keysRef.current.s = true;
            if (e.key === 'Shift') keysRef.current.shift = true;
            if (k === 'a' || e.key === 'ArrowLeft') {
                keysRef.current.a = true;
                if (phaseRef.current === 'spectating') cycleSpectateTarget('prev');
            }
            if (k === 'd' || e.key === 'ArrowRight') {
                keysRef.current.d = true;
                if (phaseRef.current === 'spectating') cycleSpectateTarget('next');
            }
            if (k === ' ' && phaseRef.current === 'spectating') {
                e.preventDefault();
                cycleSpectateTarget('random');
            }
            if (k === 'f' && phaseRef.current === 'playing') {
                flashlightRef.current = !flashlightRef.current;
                setFlashlightOn(flashlightRef.current);
            }
            if ((k === 'e' || k === 'q') && phaseRef.current === 'playing') {
                if (paperZoomRef.current) {
                    setPaperZoomOpen(false);
                    return;
                }
                const p = playerRef.current;
                // Check if close to a door first
                if (p.z < -2.6) {
                    let bestIdx = -1;
                    let bestDist = 2.15;
                    FLOOR_LAYOUT.DOOR_XS.forEach((dx, idx) => {
                        const dist = Math.hypot(p.x - dx, p.z - FLOOR_LAYOUT.DOOR_Z);
                        if (dist < bestDist) {
                            bestDist = dist;
                            bestIdx = idx;
                        }
                    });
                    if (bestIdx >= 0) {
                        openDoor(bestIdx);
                        return;
                    }
                }
                // Otherwise toggle paper zoom when on landing or near stairs top
                if (p.z < 4.5) {
                    audioRef.current?.playPaperRustle();
                    setPaperZoomOpen(true);
                    if (document.pointerLockElement) document.exitPointerLock?.();
                }
            }
            if (k === 'escape' && paperZoomRef.current) {
                setPaperZoomOpen(false);
            }
            // Quick door keys 1-4 when on landing
            if (['1', '2', '3', '4'].includes(k) && phaseRef.current === 'playing') {
                const p = playerRef.current;
                if (p.z <= FLOOR_LAYOUT.STAIR_END_Z + 0.5) {
                    openDoor(Number(k) - 1);
                }
            }
        };

        const onKeyUp = (e) => {
            const k = e.key.toLowerCase();
            if (k === 'w' || e.key === 'ArrowUp') keysRef.current.w = false;
            if (k === 's' || e.key === 'ArrowDown') keysRef.current.s = false;
            if (e.key === 'Shift') keysRef.current.shift = false;
            if (k === 'a' || e.key === 'ArrowLeft') keysRef.current.a = false;
            if (k === 'd' || e.key === 'ArrowRight') keysRef.current.d = false;
        };

        const onMouseMove = (e) => {
            if (phaseRef.current !== 'playing' || paperZoomRef.current) return;
            if (document.pointerLockElement !== mountRef.current?.querySelector('canvas')) return;
            const p = playerRef.current;
            p.yaw -= e.movementX * 0.0022;
            p.pitch = Math.max(-0.85, Math.min(0.85, p.pitch - e.movementY * 0.0022));
        };

        const onPointerLockChange = () => {
            const locked = document.pointerLockElement === mountRef.current?.querySelector('canvas');
            setPointerLocked(locked);
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('mousemove', onMouseMove);
        document.addEventListener('pointerlockchange', onPointerLockChange);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('pointerlockchange', onPointerLockChange);
        };
    }, [cycleSpectateTarget, openDoor]);

    // ─── MAIN THREE.JS RENDER & GAME LOOP ───
    useEffect(() => {
        if (phase === 'mode_select' || phase === 'loading') return;
        const container = mountRef.current;
        if (!container) return;

        const width = container.clientWidth || window.innerWidth;
        const height = container.clientHeight || window.innerHeight;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x040507);
        scene.fog = new THREE.FogExp2(0x040507, 0.062);

        const camera = new THREE.PerspectiveCamera(72, width / height, 0.08, 48);
        camera.rotation.order = 'YXZ';

        const isTouchDevice = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 900);
        const renderer = new THREE.WebGLRenderer({
            antialias: !isTouchDevice,
            powerPreference: isTouchDevice ? 'low-power' : 'high-performance',
        });
        renderer.setSize(width, height);
        renderer.setPixelRatio(isTouchDevice ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.98;
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        // Half-brightness spooky horror lighting: moody dark room, pitch-black inside walk-in tunnels
        const hemi = new THREE.HemisphereLight(0x708098, 0x12141a, 0.38);
        scene.add(hemi);
        const ambient = new THREE.AmbientLight(0x222630, 0.30);
        scene.add(ambient);

        // Dimmer camera visibility cone (dims to 0 deep inside tunnels)
        const flashlight = new THREE.SpotLight(0xffe9c7, 7.5, 20.0, Math.PI / 3.8, 0.68, 1.0);
        const flashTarget = new THREE.Object3D();
        scene.add(flashlight);
        scene.add(flashTarget);
        flashlight.target = flashTarget;
        scene.add(camera);

        // Build stairwell chamber (mobile-optimized lighting & materials when on touch device)
        const chamber = buildStairwellChamber({ isMobile: isTouchDevice });
        scene.add(chamber.group);

        // 5-model 3D Horror Ghost Rush controller with strobing corridor light
        const ghostCtrl = createHorrorGhostController(scene);

        // Remote/bot survivor 3D avatar pool
        const avatarMap = new Map();

        sceneCtxRef.current = { scene, camera, renderer, flashlight, flashTarget, chamber, avatarMap, ghostCtrl };
        applyFloorVisuals(playerRef.current.floor);

        // Click on canvas to lock pointer or open hovered door
        const onCanvasClick = () => {
            if (phaseRef.current !== 'playing' || paperZoomRef.current) return;
            audioRef.current?.init();
            if (!isMobile && document.pointerLockElement !== renderer.domElement) {
                renderer.domElement.requestPointerLock?.();
                return;
            }
            // If pointer is already locked and hovering a door, open it!
            const p = playerRef.current;
            if (p.z < -2.6) {
                let bestIdx = -1;
                let bestDist = 2.25;
                FLOOR_LAYOUT.DOOR_XS.forEach((dx, idx) => {
                    const dist = Math.hypot(p.x - dx, p.z - FLOOR_LAYOUT.DOOR_Z);
                    if (dist < bestDist) {
                        bestDist = dist;
                        bestIdx = idx;
                    }
                });
                if (bestIdx >= 0) openDoor(bestIdx);
            }
        };
        renderer.domElement.addEventListener('click', onCanvasClick);

        const onResize = () => {
            if (!container) return;
            const w = container.clientWidth || window.innerWidth;
            const h = container.clientHeight || window.innerHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        };
        window.addEventListener('resize', onResize);

        let rafId = 0;
        let lastTime = performance.now();
        let bobPhase = 0;
        let hudTimer = 0;

        // Helper: simulate AI survivor bots smoothly in 3D so spectator POV looks real
        const updateBots = (dt) => {
            let changed = false;
            const plan = floorPlanRef.current;
            if (!plan.length) return;

            participantsRef.current.forEach((bot) => {
                if (!bot.isBot || bot.status !== 'alive' || !bot.botState) return;
                const bs = bot.botState;
                const floorData = plan[bot.floor - 1];
                if (!floorData) return;

                if (bs.stage === 'climb') {
                    // Walk up the stairs toward the left-side question board
                    const targetX = -1.6;
                    const targetZ = 1.35;
                    const dx = targetX - bot.x;
                    const dz = targetZ - bot.z;
                    const dist = Math.hypot(dx, dz);
                    if (dist < 0.35) {
                        bs.stage = 'read';
                        bs.timer = 2.2 + Math.random() * 2.8;
                    } else {
                        bot.x += (dx / dist) * bs.speed * dt;
                        bot.z += (dz / dist) * bs.speed * dt;
                        bot.yaw = Math.atan2(-dx, -dz);
                        bot.pitch = 0.1;
                    }
                } else if (bs.stage === 'read') {
                    // Stand idle and read the paper taped on left wall
                    bot.yaw = THREE.MathUtils.lerp(bot.yaw, 0.65 + Math.sin(performance.now() * 0.0012) * 0.12, dt * 3);
                    bot.pitch = THREE.MathUtils.lerp(bot.pitch, 0.05, dt * 3);
                    bs.timer -= dt;
                    if (bs.timer <= 0) {
                        const willPickCorrect = Math.random() < bs.accuracy;
                        if (willPickCorrect) {
                            bs.targetDoor = floorData.correctDoorIndex;
                        } else {
                            const wrongChoices = [0, 1, 2, 3].filter((d) => d !== floorData.correctDoorIndex);
                            bs.targetDoor = wrongChoices[Math.floor(Math.random() * wrongChoices.length)];
                        }
                        bs.stage = 'move_door';
                    }
                } else if (bs.stage === 'move_door') {
                    const doorX = FLOOR_LAYOUT.DOOR_XS[bs.targetDoor];
                    const doorZ = FLOOR_LAYOUT.DOOR_Z + 1.05;
                    const dx = doorX - bot.x;
                    const dz = doorZ - bot.z;
                    const dist = Math.hypot(dx, dz);
                    if (dist < 0.45) {
                        // Bot opens door!
                        const isCorrect = bs.targetDoor === floorData.correctDoorIndex;
                        if (isCorrect) {
                            if (bot.floor >= plan.length) {
                                bot.status = 'escaped';
                                bot.escapedTime = (performance.now() - startTimeRef.current) / 1000;
                                pushFeedEvent(`🏆 ${bot.name} หนีออกจากบันไดมรณะสำเร็จ!`, 'escaped');
                                changed = true;
                            } else {
                                bot.floor += 1;
                                bot.x = (Math.random() - 0.5) * 1.1;
                                bot.z = FLOOR_LAYOUT.STAIR_START_Z - 0.5;
                                bs.stage = 'climb';
                                pushFeedEvent(`▲ ${bot.name} ขึ้นสู่ชั้นที่ ${bot.floor} แล้ว`, 'info');
                                changed = true;
                            }
                        } else {
                            bot.status = 'dead';
                            bot.diedOnFloor = bot.floor;
                            pushFeedEvent(`💀 ${bot.name} เปิดประตูผิดที่ชั้น ${bot.floor} และเสียชีวิต!`, 'dead');
                            changed = true;
                            // If we are currently spectating this bot, show shock & auto-switch!
                            if (phaseRef.current === 'spectating' && spectateTargetRef.current === bot.id) {
                                audioRef.current?.playJumpscare();
                                setJumpscareFlash(true);
                                setSpectateBanner(`${bot.name} เปิดประตูผิดที่ชั้น ${bot.floor} และเสียชีวิต! กำลังสลับกล้อง...`);
                                setTimeout(() => {
                                    setJumpscareFlash(false);
                                    const nextId = pickRandomSurvivor(bot.id);
                                    if (nextId) {
                                        setSpectateTargetId(nextId);
                                    } else {
                                        setPhase('summary');
                                    }
                                }, 1600);
                            }
                        }
                    } else {
                        bot.x += (dx / dist) * bs.speed * dt;
                        bot.z += (dz / dist) * bs.speed * dt;
                        bot.yaw = Math.atan2(-dx, -dz);
                        bot.pitch = 0.0;
                    }
                }
                bot.y = getFloorElevationAt(bot.x, bot.z) + FLOOR_LAYOUT.PLAYER_EYE_HEIGHT;
            });

            if (changed) {
                syncSurvivorsHud();
                // If spectating and everyone is done, show summary
                if (phaseRef.current === 'spectating') {
                    const anyAlive = Array.from(participantsRef.current.values()).some((p) => p.status === 'alive');
                    if (!anyAlive) {
                        setTimeout(() => setPhase('summary'), 1800);
                    }
                }
            }
        };

        const animate = (now) => {
            rafId = requestAnimationFrame(animate);
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            // Update bots
            updateBots(dt);

            // Flicker hanging stairwell bulb & sway center horror lamp
            const flicker = Math.sin(now * 0.017) * Math.sin(now * 0.053);
            const isDim = flicker > 0.9;
            chamber.stairBulb.intensity = isDim ? 1.0 : 3.2 + Math.sin(now * 0.004) * 0.5;
            if (chamber.stairBulbMat) {
                chamber.stairBulbMat.color.setHex(isDim ? 0x334155 : 0x94a3b8);
            }
            if (chamber.landingBulbFixture) {
                chamber.landingBulbFixture.rotation.z = Math.sin(now * 0.0014) * 0.055;
                chamber.landingBulbFixture.rotation.x = Math.cos(now * 0.0011) * 0.03;
            }

            // Drift horror dust motes slowly
            if (chamber.dustParticles) {
                chamber.dustParticles.rotation.y += dt * 0.018;
                chamber.dustParticles.position.y = Math.sin(now * 0.0006) * 0.18;
            }

            let activeViewFloor = playerRef.current.floor;

            if (phaseRef.current === 'playing') {
                const p = playerRef.current;
                applyFloorVisuals(p.floor);
                activeViewFloor = p.floor;

                // Movement vector from WASD + mobile joystick
                let forward = 0;
                let strafe = 0;
                if (!paperZoomRef.current && !p.doorLocked) {
                    if (keysRef.current.w) forward += 1;
                    if (keysRef.current.s) forward -= 1;
                    if (keysRef.current.a) strafe -= 1;
                    if (keysRef.current.d) strafe += 1;
                    if (joyRef.current.active) {
                        forward -= joyRef.current.dy;
                        strafe += joyRef.current.dx;
                    }
                }

                const mag = Math.hypot(forward, strafe);
                const isSprinting = keysRef.current.shift && mag > 0.05 && staminaRef.current > 4;
                if (isSprinting) {
                    staminaRef.current = Math.max(0, staminaRef.current - dt * 28);
                } else {
                    staminaRef.current = Math.min(100, staminaRef.current + dt * 16);
                }

                // Dynamic FOV (widens slightly when sprinting) & smooth strafe camera roll
                const targetFov = isSprinting ? 78 : 72;
                if (Math.abs(camera.fov - targetFov) > 0.05) {
                    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 8);
                    camera.updateProjectionMatrix();
                }
                const targetRoll = -strafe * 0.028;
                cameraRollRef.current = THREE.MathUtils.lerp(cameraRollRef.current, targetRoll, dt * 10);

                if (mag > 0.05) {
                    const nf = forward / Math.max(1, mag);
                    const ns = strafe / Math.max(1, mag);
                    const speed = isSprinting ? 5.6 : 3.7;
                    const sinY = Math.sin(p.yaw);
                    const cosY = Math.cos(p.yaw);
                    const nextX = p.x + (-sinY * nf + cosY * ns) * speed * dt;
                    const nextZ = p.z + (-cosY * nf - sinY * ns) * speed * dt;
                    const clamped = clampPlayerPosition(nextX, nextZ);
                    p.x = clamped.x;
                    p.z = clamped.z;
                    bobPhase += dt * (isSprinting ? 14.0 : 9.5);
                    audioRef.current?.playFootstep();
                }

                const groundY = getFloorElevationAt(p.x, p.z);
                const bobOffset = mag > 0.05 ? Math.sin(bobPhase) * (isSprinting ? 0.08 : 0.055) : Math.sin(now * 0.0018) * 0.012;
                p.y = groundY + FLOOR_LAYOUT.PLAYER_EYE_HEIGHT + bobOffset;

                camera.position.set(p.x, p.y, p.z);
                camera.rotation.y = p.yaw;
                camera.rotation.x = p.pitch;
                camera.rotation.z = cameraRollRef.current;

                // Update own participant record
                const me = participantsRef.current.get(myIdRef.current);
                if (me) {
                    me.x = p.x;
                    me.y = p.y;
                    me.z = p.z;
                    me.yaw = p.yaw;
                    me.pitch = p.pitch;
                    me.floor = p.floor;
                }

                // DYNAMIC DARKNESS: The deeper you walk into a corridor (z < DOOR_Z), the darker & scarier it gets!
                const tunnelIdx = getTunnelIndexAt(p.x, p.z);
                let tunnelDepthRatio = 0;
                if (tunnelIdx >= 0 && p.z < FLOOR_LAYOUT.DOOR_Z) {
                    tunnelDepthRatio = Math.max(
                        0,
                        Math.min(1, (FLOOR_LAYOUT.DOOR_Z - p.z) / (FLOOR_LAYOUT.DOOR_Z - FLOOR_LAYOUT.TUNNEL_TRIGGER_Z))
                    );
                    // Trigger outcome when walking deep into the dark corridor!
                    if (p.z <= FLOOR_LAYOUT.TUNNEL_TRIGGER_Z && !p.doorLocked) {
                        openDoor(tunnelIdx);
                    }
                }
                scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, 0.062 + tunnelDepthRatio * 0.34, dt * 6);
                const baseBeam = flashlightRef.current ? 7.5 : 0;
                flashlight.intensity = baseBeam * (1 - tunnelDepthRatio * 0.96);
                chamber.entityMesh.visible = false;
                ghostCtrl.hide();

                // Proximity checks for HUD prompts (door & wall paper)
                hudTimer += dt;
                if (hudTimer > 0.12) {
                    hudTimer = 0;
                    setElapsedSec(Math.floor((now - startTimeRef.current) / 1000));
                    setStamina(Math.round(staminaRef.current));

                    const paperDist = Math.hypot(p.x - (-4.15), p.z - 1.6);
                    setNearPaper(paperDist < 3.6);

                    let nearDoorIdx = null;
                    if (p.z < -2.4) {
                        let bestDist = 2.25;
                        FLOOR_LAYOUT.DOOR_XS.forEach((dx, idx) => {
                            const dist = Math.hypot(p.x - dx, p.z - FLOOR_LAYOUT.DOOR_Z);
                            if (dist < bestDist) {
                                bestDist = dist;
                                nearDoorIdx = idx;
                            }
                        });
                    }
                    setHoveredDoor(nearDoorIdx);
                }
            } else if (phaseRef.current === 'jumpscare') {
                // CINEMATIC STROBE-LIGHT CORRIDOR CHASE:
                // 0.0s–0.3s: Pitch black dread
                // 0.3s–1.95s: Violent strobe light flashing ON/OFF revealing 1 of 5 3D ghosts SPRINTING right at you!
                // 1.95s–2.65s: Ghost slams into your face -> YOU DIED!
                const elapsed = (now - jumpscareStartRef.current) / 1000;
                const p = playerRef.current;
                const tunnelX = jumpscareTunnelXRef.current;

                // Force camera to stare straight down the dark corridor toward the oncoming ghost
                p.yaw = 0;
                p.pitch = 0.02;
                scene.fog.density = 0.018; // Clear fog during strobe flashes so the sprinting 3D ghost is 100% visible!

                const rushProgress = Math.max(0, Math.min(1, (elapsed - 0.2) / 1.65));
                const startZ = p.z - 4.4;
                const endZ = p.z - 0.85;
                const ghostZ = THREE.MathUtils.lerp(startZ, endZ, rushProgress * rushProgress);

                // Trigger loud jumpscare scream right as the first strobe reveals the sprinting ghost
                if (elapsed >= 0.3 && !jumpscareAudioPlayedRef.current) {
                    jumpscareAudioPlayedRef.current = true;
                    audioRef.current?.playJumpscare();
                }

                // Trigger red YOU DIED flash right when the ghost reaches the player
                if (elapsed >= 1.85) {
                    setJumpscareFlash(true);
                }

                // Violent horror strobe pattern (flashes ON/OFF rapidly as ghost charges!)
                const strobePulse = elapsed < 0.28
                    ? false
                    : (Math.sin(elapsed * 34) > -0.15 || elapsed > 1.85);

                const shake = elapsed < 0.28 ? 0.01 : (0.04 + rushProgress * 0.2);
                camera.position.set(
                    THREE.MathUtils.lerp(p.x, tunnelX, 0.5) + (Math.random() - 0.5) * shake,
                    p.y + (Math.random() - 0.5) * shake,
                    p.z + (Math.random() - 0.5) * shake * 0.4
                );
                camera.rotation.y = p.yaw + (Math.random() - 0.5) * (0.03 + rushProgress * 0.14);
                camera.rotation.x = p.pitch + (Math.random() - 0.5) * (0.03 + rushProgress * 0.12);
                camera.rotation.z = (Math.random() - 0.5) * rushProgress * 0.16;

                flashlight.intensity = strobePulse ? 6.0 : 0.0;

                if (ghostCtrl.has3DModel()) {
                    chamber.entityMesh.visible = false;
                    ghostCtrl.root.visible = elapsed >= 0.28;
                    // Silent Hill / Jacob's Ladder distorted twitching & unnatural lurching sprint!
                    const twitch = Math.sin(elapsed * 55) * 0.14;
                    ghostCtrl.root.position.set(
                        tunnelX + Math.sin(elapsed * 26) * 0.12,
                        FLOOR_LAYOUT.LANDING_Y + Math.abs(Math.sin(elapsed * 20)) * 0.1,
                        ghostZ
                    );
                    ghostCtrl.root.rotation.set(
                        0.12 + Math.sin(elapsed * 42) * 0.1,
                        Math.sin(elapsed * 37) * 0.18,
                        twitch
                    );
                    ghostCtrl.updateMixer(dt);

                    ghostCtrl.strobeLight.position.set(tunnelX, FLOOR_LAYOUT.LANDING_Y + 2.2, Math.min(p.z - 0.3, ghostZ + 1.5));
                    ghostCtrl.strobeLight.intensity = strobePulse ? 11.0 : 0.0;
                    ghostCtrl.strobeLight.color.setHex(elapsed > 1.65 ? 0x991b1b : 0xb8c4d4);

                    ghostCtrl.ghostFaceLight.position.set(tunnelX, FLOOR_LAYOUT.LANDING_Y + 1.55, ghostZ + 1.2);
                    ghostCtrl.ghostFaceLight.intensity = strobePulse ? 6.5 : 0.0;
                } else {
                    // Fallback 2D horror face if GLB still loading on slow mobile connection
                    ghostCtrl.hide();
                    chamber.entityMesh.visible = strobePulse;
                    chamber.entityMesh.position.set(tunnelX, FLOOR_LAYOUT.LANDING_Y + 1.65, ghostZ);
                    chamber.entityMesh.lookAt(camera.position);
                }
            } else if (phaseRef.current === 'spectating') {
                ghostCtrl.hide();
                // LIVE FIRST-PERSON SPECTATOR CAMERA!
                const target = participantsRef.current.get(spectateTargetRef.current);
                if (target && target.status === 'alive') {
                    applyFloorVisuals(target.floor);
                    activeViewFloor = target.floor;

                    camera.position.x = THREE.MathUtils.lerp(camera.position.x, target.x, dt * 10);
                    camera.position.y = THREE.MathUtils.lerp(camera.position.y, target.y, dt * 10);
                    camera.position.z = THREE.MathUtils.lerp(camera.position.z, target.z, dt * 10);
                    camera.rotation.y = THREE.MathUtils.lerp(camera.rotation.y, target.yaw, dt * 10);
                    camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, target.pitch, dt * 10);
                    flashlight.intensity = target.flashlightOn !== false ? 18.0 : 0;
                    chamber.entityMesh.visible = false;
                } else {
                    const nextId = pickRandomSurvivor();
                    if (nextId) setSpectateTargetId(nextId);
                    else setPhase('summary');
                }
            }

            // Update flashlight position & look target
            flashlight.position.copy(camera.position);
            const lookVec = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
            flashTarget.position.copy(camera.position).addScaledVector(lookVec, 8);
            flashTarget.updateMatrixWorld();

            // Render other alive survivors who are on the SAME floor (with GLB idle/walk animations!)
            const hiddenPovId = phaseRef.current === 'spectating' ? spectateTargetRef.current : myIdRef.current;
            let avIdx = 0;
            participantsRef.current.forEach((other) => {
                const thisAvatarIndex = avIdx++;
                if (other.id === hiddenPovId) {
                    const existingAv = avatarMap.get(other.id);
                    if (existingAv) existingAv.group.visible = false;
                    return;
                }
                let av = avatarMap.get(other.id);
                if (!av) {
                    av = createSurvivorAvatar(other.name, other.color, thisAvatarIndex, isTouchDevice);
                    scene.add(av.group);
                    avatarMap.set(other.id, av);
                }
                const visible = other.status === 'alive' && other.floor === activeViewFloor;
                av.group.visible = visible;
                if (visible) {
                    const baseY = getFloorElevationAt(other.x, other.z);
                    av.group.position.set(other.x, baseY, other.z);
                    av.group.rotation.y = other.yaw;
                    av.beam.visible = other.flashlightOn !== false;
                    av.update(dt, other.x, other.z);
                }
            });

            renderer.render(scene, camera);
        };

        rafId = requestAnimationFrame(animate);

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('resize', onResize);
            renderer.domElement.removeEventListener('click', onCanvasClick);
            renderer.dispose();
            sceneCtxRef.current = null;
        };
    }, [phase === 'mode_select' || phase === 'loading', applyFloorVisuals, isMobile, openDoor, pickRandomSurvivor, syncSurvivorsHud]);

    // Cleanup audio on unmount
    useEffect(() => {
        return () => {
            audioRef.current?.dispose();
            if (document.pointerLockElement) document.exitPointerLock?.();
        };
    }, []);

    // Touch controls for mobile (direct DOM transform — ZERO React re-renders while dragging!)
    const handleJoyStart = (e) => {
        const t = e.changedTouches[0];
        if (!t) return;
        audioRef.current?.init();
        joyRef.current = { active: true, dx: 0, dy: 0, startX: t.clientX, startY: t.clientY, touchId: t.identifier };
        if (joyKnobRef.current) joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    };
    const handleJoyMove = (e) => {
        if (!joyRef.current.active) return;
        for (const t of e.changedTouches) {
            if (t.identifier === joyRef.current.touchId) {
                const maxR = 44;
                const rawDx = t.clientX - joyRef.current.startX;
                const rawDy = t.clientY - joyRef.current.startY;
                const dist = Math.hypot(rawDx, rawDy);
                const scale = dist > maxR ? maxR / dist : 1;
                const clampedX = rawDx * scale;
                const clampedY = rawDy * scale;
                joyRef.current.dx = clampedX / maxR;
                joyRef.current.dy = clampedY / maxR;
                if (joyKnobRef.current) {
                    joyKnobRef.current.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`;
                }
            }
        }
    };
    const handleJoyEnd = () => {
        joyRef.current = { active: false, dx: 0, dy: 0, startX: 0, startY: 0, touchId: null };
        if (joyKnobRef.current) joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    };

    const handleLookStart = (e) => {
        const t = e.changedTouches[0];
        if (!t) return;
        lookTouchRef.current = { active: true, lastX: t.clientX, lastY: t.clientY, touchId: t.identifier };
    };
    const handleLookMove = (e) => {
        if (!lookTouchRef.current.active || phaseRef.current !== 'playing') return;
        for (const t of e.changedTouches) {
            if (t.identifier === lookTouchRef.current.touchId) {
                const dx = t.clientX - lookTouchRef.current.lastX;
                const dy = t.clientY - lookTouchRef.current.lastY;
                lookTouchRef.current.lastX = t.clientX;
                lookTouchRef.current.lastY = t.clientY;
                playerRef.current.yaw -= dx * 0.0055;
                playerRef.current.pitch = Math.max(-0.85, Math.min(0.85, playerRef.current.pitch - dy * 0.0045));
            }
        }
    };
    const handleLookEnd = () => {
        lookTouchRef.current.active = false;
    };

    const toggleMute = () => {
        const next = !muted;
        setMuted(next);
        audioRef.current?.setMuted(next);
    };

    const activeFloorData = floorPlanRef.current[
        (phase === 'spectating'
            ? (participantsRef.current.get(spectateTargetId)?.floor || 1)
            : currentFloor) - 1
    ];

    const spectatedPlayer = survivors.find((s) => s.id === spectateTargetId);
    const aliveCount = survivors.filter((s) => s.status === 'alive').length;

    // ─── RENDER: STANDALONE MODE SELECTOR ───
    if (phase === 'mode_select') {
        return (
            <div className="min-h-screen bg-[#050507] text-zinc-100 flex flex-col items-center justify-center p-4 relative overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(127,29,29,0.22),transparent_65%)] pointer-events-none" />
                <div className="max-w-2xl w-full bg-zinc-950/90 border border-red-900/40 rounded-3xl p-6 sm:p-8 shadow-2xl relative z-10">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-2xl bg-red-950/80 border border-red-700/50 flex items-center justify-center">
                                <Skull className="w-6 h-6 text-red-500" />
                            </div>
                            <div>
                                <div className="text-xs font-mono tracking-widest text-red-400 uppercase">STAIRWELL 404 // FIRST-PERSON HORROR</div>
                                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">STAIRWELL 404: บันไดมรณะขึ้นชั้น</h1>
                            </div>
                        </div>
                        {onExit && (
                            <button
                                onClick={onExit}
                                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold flex items-center gap-1.5"
                            >
                                <ArrowLeft className="w-4 h-4" /> ออก
                            </button>
                        )}
                    </div>

                    <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
                        เดินขึ้นบันไดในความมืดมุมมองบุคคลที่ 1 ทุกชั้นมี <strong className="text-zinc-200">กระดาษคำถามสุ่มจาก D1</strong> แปะที่ผนัง
                        และ <strong className="text-zinc-200">4 ประตูที่สุ่มสลับตำแหน่งคำตอบ</strong> เลือกถูกได้ขึ้นชั้นต่อไป
                        <span className="text-red-400 font-bold"> เลือกผิด = โดนหลอกตายทันที</span> แล้วสลับกล้องสุ่มดูหน้าจอผู้เล่นคนอื่นได้!
                    </p>

                    <div className="space-y-3 mb-6">
                        <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">เลือกจำนวนทางแยก (ชั้น)</div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {SCP_MAPS.map((m) => (
                                <button
                                    key={m.id}
                                    onClick={() => setActiveMapId(m.id)}
                                    className={`text-left p-4 rounded-2xl border transition-all ${
                                        activeMapId === m.id
                                            ? 'bg-red-950/50 border-red-500 shadow-[0_0_25px_rgba(239,68,68,0.22)]'
                                            : 'bg-zinc-900/70 border-zinc-800 hover:border-zinc-600'
                                    }`}
                                >
                                    <div className="text-lg font-black text-white">{m.floors} ทางแยก</div>
                                    <div className="text-xs text-zinc-400 mt-1">{m.desc}</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="mb-6 bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                        <div>
                            <div className="text-sm font-bold text-white flex items-center gap-2">
                                <Users className="w-4 h-4 text-red-400" /> ผู้ร่วมชะตากรรม (รวมตัวคุณ 1–4 คน)
                            </div>
                            <div className="text-xs text-zinc-400 mt-0.5">
                                เพิ่มบอทร่วมหนีตาย เพื่อให้ตอนตายสลับกล้องดูมุมมองบุคคลที่ 1 ของคนอื่นได้
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                            {[0, 1, 2, 3].map((cnt) => (
                                <button
                                    key={cnt}
                                    onClick={() => setStandaloneBotCount(cnt)}
                                    className={`w-9 h-9 rounded-xl font-bold text-sm border transition ${
                                        standaloneBotCount === cnt
                                            ? 'bg-red-600 border-red-400 text-white'
                                            : 'bg-zinc-950 border-zinc-700 text-zinc-400 hover:text-white'
                                    }`}
                                >
                                    {cnt + 1}P
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        onClick={() => startGameSession(activeMapId)}
                        className="w-full py-4 rounded-2xl bg-gradient-to-r from-red-700 via-red-600 to-rose-700 hover:from-red-600 hover:to-rose-600 text-white font-black text-lg tracking-wide shadow-[0_0_30px_rgba(220,38,38,0.4)] transition flex items-center justify-center gap-2"
                    >
                        <DoorOpen className="w-5 h-5" /> เข้าสู่บันไดมรณะ ({totalFloors} ทางแยก)
                    </button>
                </div>
            </div>
        );
    }

    // ─── RENDER: LOADING ───
    if (phase === 'loading') {
        return (
            <div className="fixed inset-0 bg-[#040406] text-zinc-100 flex flex-col items-center justify-center gap-4 z-50">
                <Loader2 className="w-10 h-10 text-red-500 animate-spin" />
                <div className="font-mono text-sm tracking-wider text-zinc-300">{loadingMsg}</div>
            </div>
        );
    }

    return (
        <div className="relative w-full h-[100dvh] bg-black overflow-hidden select-none touch-none font-sans">
            {/* 3D WebGL Viewport */}
            <div ref={mountRef} className="w-full h-full" />

            {/* Subtle horror vignette (keeps center & walls clearly visible) */}
            <div
                className="pointer-events-none fixed inset-0 transition-opacity duration-500"
                style={{
                    background: `radial-gradient(circle at center, transparent 62%, rgba(${Math.round(30 + (currentFloor / totalFloors) * 70)},0,0,${0.26 + (currentFloor / totalFloors) * 0.16}) 100%)`,
                }}
            />

            {/* Smooth Floor Transition Fade */}
            <div
                className={`pointer-events-none fixed inset-0 z-40 bg-black transition-opacity duration-300 ${
                    floorFade ? 'opacity-100' : 'opacity-0'
                }`}
            />

            {/* Live Kill / Progress Feed (Left Side) */}
            {killFeed.length > 0 && (
                <div className="pointer-events-none fixed top-20 left-3 z-30 flex flex-col gap-1.5 max-w-xs">
                    {killFeed.map((ev) => (
                        <div
                            key={ev.id}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold backdrop-blur-md border shadow-lg ${
                                ev.tone === 'dead'
                                    ? 'bg-red-950/85 border-red-600/60 text-red-100'
                                    : ev.tone === 'escaped'
                                        ? 'bg-emerald-950/85 border-emerald-500/60 text-emerald-100'
                                        : 'bg-zinc-950/80 border-zinc-700/70 text-zinc-200'
                            }`}
                        >
                            {ev.text}
                        </div>
                    ))}
                </div>
            )}

            {/* Sprint Stamina Bar (Bottom Right) */}
            {phase === 'playing' && !isMobile && (
                <div className="pointer-events-none fixed bottom-5 right-5 z-30 flex flex-col items-end gap-1">
                    <div className="text-[10px] font-mono tracking-wider text-zinc-400">
                        STAMINA [SHIFT วิ่ง]
                    </div>
                    <div className="w-32 h-2 rounded-full bg-zinc-900/90 border border-zinc-700 overflow-hidden">
                        <div
                            className={`h-full transition-all duration-100 ${
                                stamina < 25 ? 'bg-red-500' : 'bg-amber-400'
                            }`}
                            style={{ width: `${stamina}%` }}
                        />
                    </div>
                </div>
            )}

            {/* Jumpscare Red Strobe Overlay */}
            {jumpscareFlash && (
                <div className="pointer-events-none fixed inset-0 z-40 bg-red-700/35 animate-pulse flex items-end justify-center pb-14">
                    <div className="text-4xl sm:text-6xl font-black tracking-widest text-red-100 drop-shadow-[0_0_25px_rgba(239,68,68,0.95)] uppercase">
                        YOU DIED
                    </div>
                </div>
            )}

            {/* VHS / Bodycam Scanlines when Spectating */}
            {phase === 'spectating' && (
                <div
                    className="pointer-events-none fixed inset-0 z-20 opacity-30"
                    style={{
                        backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.55) 0px, rgba(0,0,0,0.55) 1px, transparent 2px, transparent 4px)',
                    }}
                />
            )}

            {/* ─── TOP HUD BAR ─── */}
            <div className="fixed top-3 left-3 right-3 z-30 flex items-start justify-between gap-2 pointer-events-none">
                {/* Left: Exit + Floor Progress */}
                <div className="flex items-center gap-2 pointer-events-auto">
                    <button
                        onClick={() => {
                            if (document.pointerLockElement) document.exitPointerLock?.();
                            if (onExit) onExit();
                            else setPhase('mode_select');
                        }}
                        className="px-3 py-2 rounded-xl bg-black/75 hover:bg-zinc-900 border border-zinc-700/70 text-zinc-200 text-xs font-bold flex items-center gap-1.5 backdrop-blur-md"
                    >
                        <ArrowLeft className="w-4 h-4" /> ออก
                    </button>

                    <div className="px-3.5 py-2 rounded-xl bg-black/75 border border-red-900/60 backdrop-blur-md">
                        <div className="text-[10px] font-mono tracking-widest text-red-400 uppercase">
                            {phase === 'spectating' ? 'SPECTATOR CAM' : 'STAIRWELL 404'}
                        </div>
                        <div className="text-sm font-black text-white flex items-center gap-2">
                            <span>
                                ชั้น {phase === 'spectating' ? (spectatedPlayer?.floor || 1) : currentFloor} / {totalFloors}
                            </span>
                            <span className="text-zinc-500">•</span>
                            <span className="font-mono text-zinc-300">
                                {String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:{String(elapsedSec % 60).padStart(2, '0')}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Right: Survivors Roster + Audio + Flashlight */}
                <div className="flex items-start gap-2 pointer-events-auto">
                    {/* Compact 1-4P Survivors Status */}
                    <div className="hidden sm:flex flex-col gap-1 bg-black/75 border border-zinc-800 rounded-xl px-3 py-2 backdrop-blur-md min-w-[170px]">
                        <div className="text-[10px] font-mono text-zinc-400 flex items-center justify-between">
                            <span>ผู้รอดชีวิต ({aliveCount}/{survivors.length})</span>
                            {roomId && <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />}
                        </div>
                        {survivors.map((s) => (
                            <div key={s.id} className="flex items-center justify-between text-xs gap-2">
                                <span className="flex items-center gap-1.5 truncate">
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.status === 'dead' ? '#ef4444' : s.status === 'escaped' ? '#22c55e' : s.color }} />
                                    <span className={`truncate max-w-[95px] ${s.status === 'dead' ? 'line-through text-zinc-500' : 'text-zinc-200 font-semibold'}`}>
                                        {s.name}
                                    </span>
                                </span>
                                <span className={`font-mono text-[11px] font-bold ${
                                    s.status === 'dead' ? 'text-red-400' : s.status === 'escaped' ? 'text-emerald-400' : 'text-amber-300'
                                }`}>
                                    {s.status === 'dead' ? `ตาย F${s.diedOnFloor || s.floor}` : s.status === 'escaped' ? 'รอด!' : `F${s.floor}`}
                                </span>
                            </div>
                        ))}
                    </div>

                    {phase === 'playing' && (
                        <>
                            <button
                                onClick={() => setTouchControlsEnabled((v) => !v)}
                                className={`px-2.5 py-2 rounded-xl border text-xs font-bold backdrop-blur-md transition ${
                                    touchControlsEnabled
                                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                                        : 'bg-black/75 border-zinc-700 text-zinc-400'
                                }`}
                                title="เปิด/ปิดปุ่มทัชสกรีนมือถือ"
                            >
                                {touchControlsEnabled ? '📱 ทัช' : '🖥️ PC'}
                            </button>
                            <button
                                onClick={() => {
                                    flashlightRef.current = !flashlightRef.current;
                                    setFlashlightOn(flashlightRef.current);
                                }}
                                className={`p-2.5 rounded-xl border backdrop-blur-md transition ${
                                    flashlightOn
                                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                                        : 'bg-black/75 border-zinc-700 text-zinc-500'
                                }`}
                                title="เปิด/ปิดไฟฉาย [F]"
                            >
                                <Flashlight className="w-4 h-4" />
                            </button>
                        </>
                    )}

                    <button
                        onClick={toggleMute}
                        className="p-2.5 rounded-xl bg-black/75 hover:bg-zinc-900 border border-zinc-700/70 text-zinc-200 backdrop-blur-md"
                        title="เปิด/ปิดเสียง"
                    >
                        {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                </div>
            </div>

            {/* ─── CENTER CROSSHAIR & INTERACT PROMPTS (PLAYING) ─── */}
            {phase === 'playing' && !paperZoomOpen && (
                <>
                    <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-20">
                        <div className={`w-2 h-2 rounded-full border transition-transform ${
                            hoveredDoor !== null ? 'scale-150 bg-red-500 border-white' : 'bg-white/60 border-black/80'
                        }`} />
                    </div>

                    {/* Pointer lock / Control hint */}
                    {!isMobile && !pointerLocked && (
                        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-black/80 border border-zinc-700 text-xs text-zinc-200 backdrop-blur-md">
                            คลิกที่หน้าจอเพื่อหันมุมกล้อง • <span className="text-amber-300 font-bold">WASD</span> เดิน • <span className="text-amber-300 font-bold">E</span> อ่านกระดาษ / เปิดประตู • <span className="text-amber-300 font-bold">1-4</span> เลือกประตู
                        </div>
                    )}

                    {/* Floor banner */}
                    {floorBanner && (
                        <div className="pointer-events-none fixed top-32 left-1/2 -translate-x-1/2 z-30 px-5 py-2.5 rounded-2xl bg-red-950/85 border border-red-600/60 text-white text-sm font-bold shadow-2xl backdrop-blur-md text-center max-w-md">
                            {floorBanner}
                        </div>
                    )}

                    {/* Context action prompts */}
                    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2">
                        {hoveredDoor !== null && activeFloorData && (
                            <button
                                onClick={() => openDoor(hoveredDoor)}
                                className="px-5 py-3 rounded-2xl bg-red-700/90 hover:bg-red-600 border border-red-400 text-white font-black text-sm shadow-[0_0_25px_rgba(239,68,68,0.5)] flex items-center gap-2 animate-bounce"
                            >
                                <DoorOpen className="w-5 h-5" />
                                <span>[E / คลิก] เปิดประตู {hoveredDoor + 1}: {activeFloorData.doors[hoveredDoor]?.text?.slice(0, 38)}</span>
                            </button>
                        )}

                        {nearPaper && hoveredDoor === null && (
                            <button
                                onClick={() => {
                                    audioRef.current?.playPaperRustle();
                                    setPaperZoomOpen(true);
                                    if (document.pointerLockElement) document.exitPointerLock?.();
                                }}
                                className="px-4 py-2.5 rounded-2xl bg-amber-950/90 hover:bg-amber-900 border border-amber-500/70 text-amber-100 font-bold text-sm shadow-xl flex items-center gap-2"
                            >
                                <FileText className="w-4 h-4 text-amber-300" />
                                <span>[E] อ่านกระดาษคำถามบนผนังให้ชัดขึ้น</span>
                            </button>
                        )}
                    </div>

                    {/* Mobile / Touchscreen Controls */}
                    {touchControlsEnabled && (
                        <>
                            {/* Right half touch look area */}
                            <div
                                className="fixed top-16 right-0 bottom-36 w-[55%] z-20 touch-none"
                                onTouchStart={handleLookStart}
                                onTouchMove={handleLookMove}
                                onTouchEnd={handleLookEnd}
                                onTouchCancel={handleLookEnd}
                            />
                            {/* Left Virtual Thumbstick with moving knob */}
                            <div
                                className="fixed bottom-6 left-5 z-30 w-28 h-28 rounded-full bg-white/10 border-2 border-white/25 backdrop-blur-sm flex items-center justify-center touch-none shadow-2xl"
                                onTouchStart={handleJoyStart}
                                onTouchMove={handleJoyMove}
                                onTouchEnd={handleJoyEnd}
                                onTouchCancel={handleJoyEnd}
                            >
                                <div
                                    ref={joyKnobRef}
                                    className="w-12 h-12 rounded-full bg-white/45 border-2 border-white/80 shadow-lg pointer-events-none will-change-transform"
                                />
                            </div>
                            {/* Right Mobile Action Cluster */}
                            <div className="fixed bottom-6 right-5 z-30 flex flex-col items-end gap-2.5 touch-none">
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onTouchStart={() => {
                                            keysRef.current.shift = true;
                                            setMobileSprint(true);
                                        }}
                                        onTouchEnd={() => {
                                            keysRef.current.shift = false;
                                            setMobileSprint(false);
                                        }}
                                        onTouchCancel={() => {
                                            keysRef.current.shift = false;
                                            setMobileSprint(false);
                                        }}
                                        className={`px-3.5 py-2.5 rounded-2xl border font-black text-xs shadow-lg active:scale-95 ${
                                            mobileSprint
                                                ? 'bg-amber-500 border-amber-200 text-slate-950'
                                                : 'bg-zinc-900/85 border-zinc-600 text-zinc-100'
                                        }`}
                                    >
                                        🏃 วิ่ง
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            audioRef.current?.playPaperRustle();
                                            setPaperZoomOpen(true);
                                        }}
                                        className="px-3.5 py-2.5 rounded-2xl bg-amber-600/95 border border-amber-300/60 text-white font-black text-xs flex items-center gap-1.5 shadow-lg active:scale-95"
                                    >
                                        <FileText className="w-4 h-4" /> อ่านคำถาม
                                    </button>
                                </div>
                                {hoveredDoor !== null && (
                                    <button
                                        type="button"
                                        onClick={() => openDoor(hoveredDoor)}
                                        className="px-4 py-3 rounded-2xl bg-red-600 border-2 border-red-300 text-white font-black text-sm flex items-center gap-1.5 shadow-[0_0_20px_rgba(239,68,68,0.65)] active:scale-95"
                                    >
                                        <DoorOpen className="w-4 h-4" /> เปิดประตู {hoveredDoor + 1}
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                </>
            )}

            {/* ─── QUESTION PAPER ZOOM MODAL ─── */}
            {phase === 'playing' && paperZoomOpen && activeFloorData && (
                <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="max-w-xl w-full bg-[#e6dec8] text-stone-900 rounded-2xl p-6 sm:p-7 shadow-[0_0_50px_rgba(0,0,0,0.9)] border-4 border-stone-700 relative">
                        <button
                            onClick={() => setPaperZoomOpen(false)}
                            className="absolute top-4 right-4 p-2 rounded-xl bg-stone-900/15 hover:bg-stone-900/25 text-stone-800"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        <div className="text-xs font-mono font-bold text-red-900 tracking-widest uppercase">
                            STAIRWELL 404 // กระดาษคำถามชั้นที่ {activeFloorData.floorNumber} จาก {totalFloors}
                        </div>
                        <div className="text-xs font-bold text-stone-600 mt-0.5 mb-3">
                            หมวด: {activeFloorData.question.subject}
                        </div>

                        <div className="text-base sm:text-lg font-extrabold leading-relaxed text-stone-950 border-y border-stone-400/70 py-4 mb-4">
                            {activeFloorData.question.question_text}
                        </div>

                        <div className="space-y-2 mb-5">
                            {activeFloorData.doors.map((d, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => openDoor(idx)}
                                    className="w-full text-left px-4 py-3 rounded-xl bg-stone-900/10 hover:bg-red-900/20 border border-stone-500/50 hover:border-red-800 transition flex items-start gap-3"
                                >
                                    <span className="px-2 py-0.5 rounded-lg bg-red-900 text-amber-50 font-black text-xs shrink-0 mt-0.5">
                                        ประตู {idx + 1}
                                    </span>
                                    <span className="text-sm font-bold text-stone-900 leading-snug">{d.text}</span>
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center justify-between text-xs text-stone-600">
                            <span className="font-bold text-red-800 flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5" /> เลือกประตูผิด = ตายทันที
                            </span>
                            <button
                                onClick={() => setPaperZoomOpen(false)}
                                className="px-4 py-2 rounded-xl bg-stone-900 text-white font-bold hover:bg-stone-800"
                            >
                                ปิดกระดาษเพื่อเดินเลือกเอง [E / ESC]
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── LIVE FIRST-PERSON SPECTATOR HUD (AFTER DEATH) ─── */}
            {phase === 'spectating' && (
                <>
                    {spectateBanner && (
                        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 px-5 py-2.5 rounded-2xl bg-red-950/90 border border-red-500 text-red-100 text-xs sm:text-sm font-bold shadow-2xl text-center max-w-lg">
                            {spectateBanner}
                        </div>
                    )}

                    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 w-[94%] max-w-xl bg-black/85 border border-red-800/70 rounded-2xl p-4 backdrop-blur-md shadow-2xl">
                        <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                                <span className="font-mono text-xs font-bold text-red-400 tracking-wider">REC ● FIRST-PERSON SPECTATOR</span>
                            </div>
                            <span className="text-xs font-bold text-zinc-400">
                                เหลือผู้รอดชีวิต {aliveCount} คน
                            </span>
                        </div>

                        <div className="flex items-center justify-between gap-3 mb-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <Eye className="w-5 h-5 text-amber-400 shrink-0" />
                                <div className="truncate">
                                    <div className="text-base font-black text-white truncate">
                                        {spectatedPlayer?.name || 'กำลังเชื่อมต่อกล้อง...'}
                                    </div>
                                    <div className="text-xs text-zinc-400">
                                        กำลังอยู่ที่ชั้น {spectatedPlayer?.floor || 1} / {totalFloors}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                    onClick={() => cycleSpectateTarget('prev')}
                                    className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white"
                                    title="คนก่อนหน้า [A]"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                    onClick={() => cycleSpectateTarget('random')}
                                    className="px-3 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white text-xs font-bold flex items-center gap-1.5"
                                    title="สุ่มดูคนอื่น [Space]"
                                >
                                    <Shuffle className="w-3.5 h-3.5" /> สุ่มกล้อง
                                </button>
                                <button
                                    onClick={() => cycleSpectateTarget('next')}
                                    className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white"
                                    title="คนถัดไป [D]"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                            <span className="text-[11px] text-zinc-400">
                                คุณเสียชีวิตที่ชั้น {wrongQuestionRecord?.floor || currentFloor}
                            </span>
                            <button
                                onClick={() => setPhase('summary')}
                                className="text-xs font-bold text-amber-400 hover:text-amber-300 underline"
                            >
                                ดูสรุปผลและเฉลยข้อที่พลาด
                            </button>
                        </div>
                    </div>
                </>
            )}

            {/* ─── ESCAPED / SUMMARY SCREEN ─── */}
            {(phase === 'escaped' || phase === 'summary') && (
                <div className="fixed inset-0 z-50 bg-black/88 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
                    <div className="max-w-xl w-full bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl my-auto">
                        <div className="text-center mb-6">
                            {phase === 'escaped' ? (
                                <>
                                    <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center mx-auto mb-3">
                                        <Trophy className="w-8 h-8 text-emerald-400" />
                                    </div>
                                    <div className="text-xs font-mono tracking-widest text-emerald-400 uppercase">ESCAPED STAIRWELL 404</div>
                                    <h2 className="text-3xl font-black text-white mt-1">หนีรอดสำเร็จ!</h2>
                                    <p className="text-sm text-zinc-400 mt-1">
                                        คุณฝ่าครบทั้ง {totalFloors} ทางแยก ใช้เวลา {Math.round(playerRef.current.escapedTime || elapsedSec)} วินาที
                                    </p>
                                </>
                            ) : (
                                <>
                                    <div className="w-16 h-16 rounded-2xl bg-red-500/20 border border-red-500/50 flex items-center justify-center mx-auto mb-3">
                                        <Skull className="w-8 h-8 text-red-500" />
                                    </div>
                                    <div className="text-xs font-mono tracking-widest text-red-400 uppercase">MATCH REPORT</div>
                                    <h2 className="text-3xl font-black text-white mt-1">จบภารกิจหนีตาย</h2>
                                    <p className="text-sm text-zinc-400 mt-1">
                                        คุณไปถึงชั้นที่ {currentFloor} จาก {totalFloors} ทางแยก
                                    </p>
                                </>
                            )}
                        </div>

                        {/* Survivor Leaderboard */}
                        <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 mb-5">
                            <div className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-3">
                                ผลการเอาชีวิตรอด ({survivors.length} คน)
                            </div>
                            <div className="space-y-2">
                                {[...survivors]
                                    .sort((a, b) => {
                                        if (a.status === 'escaped' && b.status !== 'escaped') return -1;
                                        if (b.status === 'escaped' && a.status !== 'escaped') return 1;
                                        if (a.status === 'escaped' && b.status === 'escaped') {
                                            return (a.escapedTime || 9999) - (b.escapedTime || 9999);
                                        }
                                        return (b.floor || 0) - (a.floor || 0);
                                    })
                                    .map((s, idx) => (
                                        <div key={s.id} className="flex items-center justify-between text-sm px-3 py-2 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
                                            <div className="flex items-center gap-2.5">
                                                <span className="font-mono text-xs text-zinc-500">#{idx + 1}</span>
                                                <span className="font-bold text-white">{s.name}</span>
                                                {s.id === myIdRef.current && (
                                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">คุณ</span>
                                                )}
                                            </div>
                                            <span className={`text-xs font-bold ${
                                                s.status === 'escaped'
                                                    ? 'text-emerald-400'
                                                    : s.status === 'alive'
                                                        ? 'text-amber-300'
                                                        : 'text-red-400'
                                            }`}>
                                                {s.status === 'escaped'
                                                    ? `หนีรอด (${Math.round(s.escapedTime || 0)} วิ)`
                                                    : s.status === 'alive'
                                                        ? `กำลังหนี (ชั้น ${s.floor})`
                                                        : `เสียชีวิตชั้น ${s.diedOnFloor || s.floor}`}
                                            </span>
                                        </div>
                                    ))}
                            </div>
                        </div>

                        {/* Missed question review */}
                        {wrongQuestionRecord && (
                            <div className="bg-red-950/30 border border-red-900/50 rounded-2xl p-4 mb-6 text-left">
                                <div className="text-xs font-bold text-red-400 mb-1">
                                    เฉลยข้อที่พลาด (ชั้นที่ {wrongQuestionRecord.floor})
                                </div>
                                <div className="text-sm font-bold text-zinc-100 mb-2">{wrongQuestionRecord.question}</div>
                                <div className="text-xs text-red-300">
                                    คุณเลือก: {wrongQuestionRecord.chosenText}
                                </div>
                                <div className="text-xs text-emerald-400 font-bold mt-1">
                                    คำตอบที่ถูก (ประตู {wrongQuestionRecord.correctDoorNum}): {wrongQuestionRecord.correctText}
                                </div>
                                {wrongQuestionRecord.explanation && (
                                    <div className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                                        คำอธิบาย: {wrongQuestionRecord.explanation}
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-3">
                            <button
                                onClick={() => startGameSession(activeMapId)}
                                className="flex-1 py-3.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-black text-sm flex items-center justify-center gap-2 transition"
                            >
                                <RotateCcw className="w-4 h-4" /> เล่นใหม่อีกครั้ง
                            </button>
                            <button
                                onClick={() => {
                                    if (onExit) onExit();
                                    else setPhase('mode_select');
                                }}
                                className="flex-1 py-3.5 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold text-sm flex items-center justify-center gap-2 transition"
                            >
                                <ArrowLeft className="w-4 h-4" /> กลับหน้า Arcade
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
