'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    ArrowLeft,
    Trophy,
    RotateCcw,
    Zap,
    Volume2,
    VolumeX,
    Loader2,
    CheckCircle2,
    AlertTriangle,
    Flag,
} from 'lucide-react';
import examService from '../services/examService';
import api from '../services/api';
import { KART_COLOR_THEMES, styleKartGlbModel, mountDriverGlb } from '../utils/kartBuilder3D';

/* ─────────────────────────────────────────────
   Exported Course / Map Definitions
───────────────────────────────────────────── */
export const KART_MAPS = [
    {
        id: 'alpine-30',
        label: 'Alpine Emerald Sprint',
        duration: 30,
        desc: 'สนามภูเขาหิมะและทุ่งหญ้าเขียวมรกต • เร็วสะใจ 30 วินาที',
        skyTop: 0x1d4ed8,
        skyMid: 0x60a5fa,
        skyHorizon: 0xdbeafe,
        fogColor: 0xc7e2ff,
        fogDensity: 0.0022,
        groundA: '#22c55e',
        groundB: '#16a34a',
        sunColor: 0xfff7ed,
        ambientColor: 0xbfdbfe,
        mountainColor: 0x475569,
        snowCap: true,
        trackLength: 1950,
    },
    {
        id: 'canyon-60',
        label: 'Golden Canyon Rally',
        duration: 60,
        desc: 'สนามแคนยอนและหมู่บ้านแฟนตาซี • ทางโค้งสุดมันส์ 60 วินาที',
        skyTop: 0x0284c7,
        skyMid: 0x38bdf8,
        skyHorizon: 0xfef3c7,
        fogColor: 0xfde68a,
        fogDensity: 0.002,
        groundA: '#d97706',
        groundB: '#b45309',
        sunColor: 0xffedd5,
        ambientColor: 0xfef08a,
        mountainColor: 0x92400e,
        snowCap: false,
        trackLength: 3800,
    },
    {
        id: 'sunset-90',
        label: 'Golden Sunset Grand Tour',
        duration: 90,
        desc: 'สนามแกรนด์ทัวร์ยามเย็นแสงอาทิตย์ตก • ระยะยาว 90 วินาที',
        skyTop: 0x312e81,
        skyMid: 0x9333ea,
        skyHorizon: 0xfb923c,
        fogColor: 0xfdba74,
        fogDensity: 0.0021,
        groundA: '#15803d',
        groundB: '#166534',
        sunColor: 0xfdba74,
        ambientColor: 0xe9d5ff,
        mountainColor: 0x4c1d95,
        snowCap: false,
        trackLength: 5600,
    },
];

const ASSET_ROOT = '/arcade/kart-gp';

const KART_THEMES = KART_COLOR_THEMES;

/* ─────────────────────────────────────────────
   Kart GP Audio (SFX + looping engine / crowd / BGM)
   Files live in /public/arcade/kart-gp/audio/ (falls back to WebAudio beeps if a file is missing)
───────────────────────────────────────────── */
const KART_AUDIO_BASE = '/arcade/kart-gp/audio/';
const KART_SFX_FILES = {
    tick: 'kart_countdown_tick.mp3',
    go: 'kart_go.mp3',
    boost: 'kart_boost.mp3',
    pickup: 'kart_item_pickup.mp3',
    shell: 'kart_shell_launch.mp3',
    hit: 'kart_hit.mp3',
    lightning: 'kart_lightning.mp3',
    correct: 'kart_correct.mp3',
    wrong: 'kart_wrong.mp3',
    finish: 'kart_finish.mp3',
};

const ITEMS_META = {
    SHELL: { icon: '🐢', label: 'SHELL', color: 'from-emerald-400 to-green-600', desc: 'ยิงกระดองใส่คู่แข่งข้างหน้า' },
    LIGHTNING: { icon: '⚡', label: 'LIGHTNING', color: 'from-amber-400 to-yellow-500', desc: 'ฟ้าผ่าคู่แข่งทุกคันให้ช้าลง' },
    TURBO: { icon: '🚀', label: 'TURBO', color: 'from-rose-500 to-orange-500', desc: 'บูสท์ความเร็วสูงสุดทันที' },
};

/* ─────────────────────────────────────────────
   D1 Non-Calculation Question Filter + Fallback
───────────────────────────────────────────── */
const FALLBACK_QUIZ = [
    { q: 'คำว่า "Mandatory" มีความหมายตรงกับข้อใด?', correct: 'บังคับ / จำเป็น', wrong: 'ไม่บังคับ / ตัวเลือก' },
    { q: 'พ.ร.บ. ระเบียบบริหารราชการแผ่นดิน แบ่งเป็นกี่ส่วน?', correct: '3 ส่วน', wrong: '5 ส่วน' },
    { q: 'สำนวน "น้ำลดตอผุด" หมายถึงข้อใด?', correct: 'ความจริงปรากฏเมื่อหมดอำนาจ', wrong: 'ทำงานรีบร้อนไม่รอบคอบ' },
    { q: 'คำในข้อใดสะกดถูกต้องตามพจนานุกรม?', correct: 'อนุญาต', wrong: 'อนุญาติ' },
    { q: 'พ.ร.บ. มาตรฐานทางจริยธรรม พ.ศ. 2562 มีกี่ประการ?', correct: '7 ประการ', wrong: '5 ประการ' },
    { q: 'คำว่า "Postpone" แปลว่าอะไร?', correct: 'เลื่อนออกไป', wrong: 'ยกเลิกทันที' },
    { q: 'คำในข้อใดสะกดถูกต้อง?', correct: 'สังเกต', wrong: 'สังเกตุ' },
    { q: 'พ.ร.ฎ. บ้านเมืองที่ดี พ.ศ. 2546 มีเป้าหมายกี่ประการ?', correct: '7 ประการ', wrong: '4 ประการ' },
];

const CALC_SUBJECT_REGEX = /คณิต|คำนวณ|วิเคราะห์|อนุกรม|ตาราง|เงื่อนไข|สดมภ์|อุปมา|เหตุผล|math|numeric|logic|quant/i;
const CALC_REGEX = /คำนวณ|อนุกรม|ร้อยละ|เปอร์เซ็นต์|สมการ|คณิต|ตาราง|เงื่อนไขสัญลักษณ์|สดมภ์|พื้นที่|ปริมาตร|อัตราส่วน|สัดส่วน|ค่าเฉลี่ย|มัธยฐาน|ฐานนิยม|ความน่าจะเป็น|ดอกเบี้ย|กำไร|ขาดทุน|ต้นทุน|ส่วนลด|ราคาขาย|อัตราเร็ว|ความเร็ว|ระยะทาง|เส้นรอบ|สามเหลี่ยม|สี่เหลี่ยม|วงกลม|ผลบวก|ผลต่าง|ผลคูณ|ผลหาร|จำนวนเต็ม|เศษส่วน|ทศนิยม|ตัวเลข|เลขโดด|ห\.ร\.ม\.|ค\.ร\.น\.|ยกกำลัง|รากที่|กี่บาท|กี่กิโล|กี่เมตร|กี่ซม|กี่ชั่วโมง|กี่นาที|กี่เท่า|กี่เปอร์เซ็นต์|มากกว่าอยู่|น้อยกว่าอยู่|รวมกันได้|เหลือเงิน|แบ่งเงิน|[+\-×÷=^√%<>≤≥/*]|\b[xyz]\b/i;
const NUMERIC_CHOICE_REGEX = /^[\s฿$€+-]*\d[\d,.\s/]*(\s*(บาท|คน|ตัว|ชิ้น|อัน|ลูก|ใบ|เล่ม|กม\.?|เมตร|ม\.|ซม\.|ชม\.|นาที|วินาที|วัน|เดือน|ปี|%|เท่า|ตาราง|ลบ\.|ตร\.|กก\.|กรัม|ลิตร|องศา|คะแนน|ข้อ))?$/i;

function hasMathNumbers(text) {
    // Allow a single Thai year (พ.ศ. 25xx) or single section/article number, reject any question with 2+ numbers
    const stripped = text.replace(/พ\.ศ\.\s*25\d{2}/g, '').replace(/มาตรา\s*\d+/g, '');
    const nums = stripped.match(/\d+(\.\d+)?/g);
    return Array.isArray(nums) && nums.length >= 2;
}

function filterNonCalcQuestions(rows) {
    if (!Array.isArray(rows)) return [];
    const out = [];
    for (const r of rows) {
        const qText = String(r.question_text || r.question || '').replace(/\s+/g, ' ').trim();
        const metaStr = `${r.subject || ''} ${r.category || ''} ${r.topic || ''} ${r.sub_topic || ''}`;
        if (!qText || qText.length < 10 || qText.length > 95) continue;
        if (CALC_SUBJECT_REGEX.test(metaStr)) continue;
        if (CALC_REGEX.test(qText) || hasMathNumbers(qText)) continue;

        let choicesObj = r.choices;
        if (typeof choicesObj === 'string') {
            try { choicesObj = JSON.parse(choicesObj); } catch { choicesObj = null; }
        }
        if (!choicesObj || typeof choicesObj !== 'object') continue;

        const allChoices = Object.values(choicesObj).map((v) => String(v || '').replace(/\s+/g, ' ').trim());
        // If most choices are pure numbers / money / units, it's a calculation question — skip!
        if (allChoices.some((c) => NUMERIC_CHOICE_REGEX.test(c))) continue;

        const ansKey = String(r.correct_answer || r.answer || '').trim().toUpperCase();
        const correctText = String(choicesObj[ansKey] || '').replace(/\s+/g, ' ').trim();
        if (!correctText || correctText.length > 28 || CALC_REGEX.test(correctText) || NUMERIC_CHOICE_REGEX.test(correctText)) continue;

        const wrongCandidates = Object.entries(choicesObj)
            .filter(([k, v]) => k.toUpperCase() !== ansKey && v)
            .map(([, v]) => String(v).replace(/\s+/g, ' ').trim())
            .filter((t) => t.length > 0 && t.length <= 28 && !CALC_REGEX.test(t) && !NUMERIC_CHOICE_REGEX.test(t));

        if (wrongCandidates.length === 0) continue;
        const wrongText = wrongCandidates[Math.floor(Math.random() * wrongCandidates.length)];
        out.push({ q: qText, correct: correctText, wrong: wrongText });
    }
    return out;
}

/* ─────────────────────────────────────────────
   3D Parametric Track Math (Smooth Curves & Hills)
───────────────────────────────────────────── */
function getTrackPoint(s) {
    const x =
        Math.sin(s * 0.0085) * 42 +
        Math.sin(s * 0.019 + 1.1) * 18 +
        Math.cos(s * 0.0042) * 26;
    const y =
        Math.sin(s * 0.011) * 4.2 +
        Math.cos(s * 0.023) * 1.8;
    const z = -s;
    return new THREE.Vector3(x, y, z);
}

function getTrackFrame(s) {
    const p0 = getTrackPoint(s);
    const p1 = getTrackPoint(s + 1.0);
    const tangent = new THREE.Vector3().subVectors(p1, p0).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();
    return { pos: p0, tangent, right, normal };
}

/* ─────────────────────────────────────────────
   Procedural Crisp Textures (Road, Ground, Boost, Quiz Gates)
───────────────────────────────────────────── */
function createRoadTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');

    // Asphalt base
    ctx.fillStyle = '#2b303b';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle grain
    for (let i = 0; i < 3000; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }

    // Racing red/white curbs on left & right edges
    const curbW = 36;
    const segH = 64;
    for (let y = 0; y < 512; y += segH) {
        const isRed = (y / segH) % 2 === 0;
        ctx.fillStyle = isRed ? '#ef4444' : '#f8fafc';
        ctx.fillRect(0, y, curbW, segH);
        ctx.fillRect(512 - curbW, y, curbW, segH);
    }

    // Crisp white inner shoulder lines
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(curbW + 6, 0, 8, 512);
    ctx.fillRect(512 - curbW - 14, 0, 8, 512);

    // Yellow dashed center divider
    ctx.fillStyle = '#facc15';
    for (let y = 24; y < 512; y += 128) {
        ctx.fillRect(250, y, 12, 72);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
}

function createGroundTexture(colorA, colorB) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = colorB;
    for (let y = 0; y < 256; y += 64) {
        for (let x = 0; x < 256; x += 64) {
            if (((x + y) / 64) % 2 === 0) ctx.fillRect(x, y, 64, 64);
        }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 240);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createBoostTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#0ea5e9');
    grad.addColorStop(0.5, '#06b6d4');
    grad.addColorStop(1, '#2563eb');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Glowing chevrons pointing forward (-Z => up on texture)
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let y = 70; y <= 230; y += 80) {
        ctx.beginPath();
        ctx.moveTo(42, y + 36);
        ctx.lineTo(128, y - 24);
        ctx.lineTo(214, y + 36);
        ctx.stroke();
    }
    // Neon border
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createItemBoxTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#f59e0b');
    g.addColorStop(0.5, '#fbbf24');
    g.addColorStop(1, '#f97316');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 18;
    ctx.strokeRect(12, 12, 232, 232);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 155px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 128, 138);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createGateLabelTexture(text, side) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    const isLeft = side === 'left';

    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    if (isLeft) {
        grad.addColorStop(0, '#0284c7');
        grad.addColorStop(1, '#06b6d4');
    } else {
        grad.addColorStop(0, '#ea580c');
        grad.addColorStop(1, '#f59e0b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 492, 236);

    // Side badge
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(28, 24, 150, 42);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 24px Sarabun, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(isLeft ? '◀ ซ้าย (A)' : 'ขวา (B) ▶', 40, 46);

    // Wrapped Thai choice text
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px Sarabun, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxLen = 16;
    if (text.length <= maxLen) {
        ctx.fillText(text, 256, 154, 460);
    } else {
        const mid = Math.ceil(text.length / 2);
        ctx.fillText(text.slice(0, mid), 256, 128, 460);
        ctx.fillText(text.slice(mid), 256, 182, 460);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/* ─────────────────────────────────────────────
   Disney-style Cute 3D Driver Mesh (sits in Kart)
───────────────────────────────────────────── */
function buildDisneyDriver(theme) {
    const group = new THREE.Group();

    // Torso / racing suit
    const torso = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.34, 8, 12),
        new THREE.MeshStandardMaterial({ color: theme.color, roughness: 0.4 })
    );
    torso.position.y = 0.78;
    torso.castShadow = true;
    group.add(torso);

    // Cute rounded head
    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.45 })
    );
    head.position.y = 1.32;
    head.castShadow = true;
    group.add(head);

    // Big cute Disney round ears
    const earMat = new THREE.MeshStandardMaterial({ color: theme.earColor, roughness: 0.5 });
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), earMat);
    earL.position.set(-0.3, 1.62, 0.02);
    earL.scale.set(1, 1, 0.45);
    const earR = earL.clone();
    earR.position.x = 0.3;
    group.add(earL, earR);

    // Racing cap dome
    const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        new THREE.MeshStandardMaterial({ color: theme.capColor, roughness: 0.35 })
    );
    cap.position.y = 1.35;
    group.add(cap);

    // White racing scarf / collar
    const scarf = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.07, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.02;
    group.add(scarf);

    return group;
}

/* ─────────────────────────────────────────────
   Build 3D Track Ribbon + Flanking Terrain
───────────────────────────────────────────── */
function buildTrackMeshes(trackLength, mapCfg) {
    const roadWidth = 16;
    const step = 4;
    const totalLen = trackLength + 240;
    const segs = Math.floor(totalLen / step);

    // Road Ribbon Geometry
    const roadPositions = [];
    const roadNormals = [];
    const roadUvs = [];
    const roadIndices = [];

    // Terrain Flanking Geometry (Left + Right strips)
    const terrPositions = [];
    const terrNormals = [];
    const terrUvs = [];
    const terrIndices = [];

    for (let i = 0; i <= segs; i++) {
        const s = i * step - 40;
        const { pos, right, normal } = getTrackFrame(s);
        const vCoord = s / 16;

        // Road left & right vertices
        const pL = pos.clone().addScaledVector(right, -roadWidth / 2);
        const pR = pos.clone().addScaledVector(right, roadWidth / 2);
        roadPositions.push(pL.x, pL.y + 0.05, pL.z, pR.x, pR.y + 0.05, pR.z);
        roadNormals.push(normal.x, normal.y, normal.z, normal.x, normal.y, normal.z);
        roadUvs.push(0, vCoord, 1, vCoord);

        // Terrain 4 vertices across (-160, -8, +8, +160)
        const hillL = Math.sin(s * 0.025) * 9 + 12;
        const hillR = Math.cos(s * 0.021) * 9 + 12;
        const t0 = pos.clone().addScaledVector(right, -160);
        t0.y += hillL;
        const t1 = pos.clone().addScaledVector(right, -roadWidth / 2 + 0.4);
        t1.y -= 0.15;
        const t2 = pos.clone().addScaledVector(right, roadWidth / 2 - 0.4);
        t2.y -= 0.15;
        const t3 = pos.clone().addScaledVector(right, 160);
        t3.y += hillR;

        terrPositions.push(
            t0.x, t0.y, t0.z,
            t1.x, t1.y, t1.z,
            t2.x, t2.y, t2.z,
            t3.x, t3.y, t3.z
        );
        for (let k = 0; k < 4; k++) terrNormals.push(0, 1, 0);
        terrUvs.push(0, vCoord * 0.25, 0.45, vCoord * 0.25, 0.55, vCoord * 0.25, 1, vCoord * 0.25);

        if (i < segs) {
            const rBase = i * 2;
            roadIndices.push(rBase, rBase + 1, rBase + 2, rBase + 1, rBase + 3, rBase + 2);

            const tBase = i * 4;
            // Left terrain strip (0-1)
            terrIndices.push(tBase, tBase + 1, tBase + 4, tBase + 1, tBase + 5, tBase + 4);
            // Under road bridge (1-2)
            terrIndices.push(tBase + 1, tBase + 2, tBase + 5, tBase + 2, tBase + 6, tBase + 5);
            // Right terrain strip (2-3)
            terrIndices.push(tBase + 2, tBase + 3, tBase + 6, tBase + 3, tBase + 7, tBase + 6);
        }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);

    const roadMat = new THREE.MeshStandardMaterial({
        map: createRoadTexture(),
        roughness: 0.72,
        metalness: 0.08,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;

    const terrGeo = new THREE.BufferGeometry();
    terrGeo.setAttribute('position', new THREE.Float32BufferAttribute(terrPositions, 3));
    terrGeo.setAttribute('normal', new THREE.Float32BufferAttribute(terrNormals, 3));
    terrGeo.setAttribute('uv', new THREE.Float32BufferAttribute(terrUvs, 2));
    terrGeo.setIndex(terrIndices);
    terrGeo.computeVertexNormals();

    const terrMat = new THREE.MeshStandardMaterial({
        map: createGroundTexture(mapCfg.groundA, mapCfg.groundB),
        roughness: 0.92,
    });
    const terrMesh = new THREE.Mesh(terrGeo, terrMat);
    terrMesh.receiveShadow = true;

    return { roadMesh, terrMesh };
}

/* ─────────────────────────────────────────────
   Main Component: Real 3D WebGL Kart Rally GP
───────────────────────────────────────────── */
export default function KartRallyGame({
    mapId = 'alpine-30',
    roster = [],
    playerName = 'คุณ',
    gameId = 'kart-rally-gp',
    onExit = null,
    onRaceFinish = null,
}) {
    const mapCfg = KART_MAPS.find((m) => m.id === mapId) || KART_MAPS[0];

    const mountRef = useRef(null);
    const keysRef = useRef({ left: false, right: false, gas: false, drift: false });
    const touchRef = useRef({ left: false, right: false, gas: false, drift: false });
    const dragSteerRef = useRef({ active: false, pointerId: null, lastX: 0, deltaLane: 0 });
    const actionQueueRef = useRef({ useItem: false });
    const audioRef = useRef({ ctx: null, muted: false });

    const [loading3D, setLoading3D] = useState(true);
    const [muted, setMuted] = useState(false);
    const [hud, setHud] = useState({
        countdown: 3,
        timeLeft: mapCfg.duration,
        speedKmh: 0,
        rank: 1,
        progressPct: 0,
        score: 0,
        heldItem: null,
        standings: [],
        activeQuiz: null, // { q, leftText, rightText }
        banner: null, // { text, type: 'good'|'bad'|'info' }
        finished: false,
    });
    const [leaderboard, setLeaderboard] = useState([]);
    const [saveStatus, setSaveStatus] = useState('idle');
    const [restartNonce, setRestartNonce] = useState(0);

    const quizPoolRef = useRef(FALLBACK_QUIZ);
    const finishCalledRef = useRef(false);

    // Lightweight WebAudio SFX (never blocks render)
    const playBeep = useCallback((freq = 520, dur = 0.12, type = 'triangle', gainVal = 0.12) => {
        if (audioRef.current.muted || typeof window === 'undefined') return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!audioRef.current.ctx) audioRef.current.ctx = new Ctx();
            const ctx = audioRef.current.ctx;
            if (ctx.state === 'suspended') ctx.resume();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, ctx.currentTime);
            gain.gain.setValueAtTime(gainVal, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
            osc.connect(gain).connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + dur);
        } catch {
            // ignore audio errors
        }
    }, []);

    // One-shot SFX from /public/arcade/kart-gp/audio (falls back to a synthetic beep if the file is unavailable)
    const playSfx = useCallback((name, fallback = null, vol = 0.85) => {
        if (audioRef.current.muted || typeof window === 'undefined') return;
        const file = KART_SFX_FILES[name];
        if (!file) { if (fallback) fallback(); return; }
        try {
            const a = new Audio(`${KART_AUDIO_BASE}${file}`);
            a.volume = vol;
            a.onerror = () => { if (fallback) fallback(); };
            const p = a.play();
            if (p && p.catch) p.catch(() => { if (fallback) fallback(); });
        } catch {
            if (fallback) fallback();
        }
    }, []);

    const loopsRef = useRef({ bgm: null, engine: null, crowd: null });

    const stopRaceAudio = useCallback(() => {
        const l = loopsRef.current;
        ['bgm', 'engine', 'crowd'].forEach((k) => {
            if (l[k]) {
                try { l[k].pause(); } catch { /* ignore */ }
                l[k] = null;
            }
        });
    }, []);

    const startRaceAudio = useCallback(() => {
        if (typeof window === 'undefined') return;
        stopRaceAudio();
        const mk = (file, vol) => {
            try {
                const a = new Audio(`${KART_AUDIO_BASE}${file}`);
                a.loop = true;
                a.volume = vol;
                a.muted = audioRef.current.muted;
                const p = a.play();
                if (p && p.catch) p.catch(() => {});
                return a;
            } catch {
                return null;
            }
        };
        loopsRef.current.bgm = mk('kart_race_bgm.mp3', 0.32);
        loopsRef.current.crowd = mk('kart_crowd_ambience.mp3', 0.16);
        loopsRef.current.engine = mk('kart_engine_loop.mp3', 0.2);
    }, [stopRaceAudio]);

    const updateEngineAudio = useCallback((speed) => {
        const e = loopsRef.current.engine;
        if (!e) return;
        const t = Math.max(0, Math.min(1.3, speed / 80));
        try {
            e.playbackRate = 0.75 + t * 0.85;
            e.volume = Math.min(1, 0.16 + t * 0.2);
        } catch { /* ignore */ }
    }, []);

    // Fetch live D1 non-calculation questions
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const res = await examService.getQuestions({ limit: 200, orderBy: 'random' });
                const rows = res?.data?.rows || res?.rows || [];
                const filtered = filterNonCalcQuestions(rows);
                if (alive && filtered.length >= 4) {
                    quizPoolRef.current = filtered;
                }
            } catch {
                // fallback already set
            }
        })();
        return () => { alive = false; };
    }, []);

    // Keyboard listeners
    useEffect(() => {
        const onDown = (e) => {
            const k = e.key.toLowerCase();
            if (k === 'arrowleft' || k === 'a') keysRef.current.left = true;
            if (k === 'arrowright' || k === 'd') keysRef.current.right = true;
            if (k === 'arrowup' || k === 'w') keysRef.current.gas = true;
            if (k === 'shift') keysRef.current.drift = true;
            if (k === ' ' || k === 'e') {
                e.preventDefault();
                actionQueueRef.current.useItem = true;
            }
        };
        const onUp = (e) => {
            const k = e.key.toLowerCase();
            if (k === 'arrowleft' || k === 'a') keysRef.current.left = false;
            if (k === 'arrowright' || k === 'd') keysRef.current.right = false;
            if (k === 'arrowup' || k === 'w') keysRef.current.gas = false;
            if (k === 'shift') keysRef.current.drift = false;
        };
        window.addEventListener('keydown', onDown);
        window.addEventListener('keyup', onUp);
        return () => {
            window.removeEventListener('keydown', onDown);
            window.removeEventListener('keyup', onUp);
        };
    }, []);

    // Save score & notify Arcade Lobby to auto-close room on finish
    const submitRaceScore = useCallback(async (finalScore) => {
        if (finishCalledRef.current) return;
        finishCalledRef.current = true;
        if (typeof onRaceFinish === 'function') {
            try { onRaceFinish(finalScore); } catch { /* ignore */ }
        }
        setSaveStatus('saving');
        try {
            await api.post('/arcade/score', { game_id: gameId, score: finalScore });
            setSaveStatus('saved');
        } catch (err) {
            const st = err?.response?.status;
            setSaveStatus(st === 401 || st === 403 ? 'guest' : 'error');
        }
        try {
            const res = await api.get(`/arcade/${gameId}/leaderboard`);
            if (res?.data?.success && Array.isArray(res.data.data)) {
                setLeaderboard(res.data.data.slice(0, 5));
            }
        } catch {
            // ignore
        }
    }, [gameId, onRaceFinish]);

    // ─── MAIN THREE.JS 3D ENGINE ───
    useEffect(() => {
        const container = mountRef.current;
        if (!container) return;

        finishCalledRef.current = false;
        setLoading3D(true);
        setSaveStatus('idle');

        // Renderer
        const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        // Scene & Sky
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(mapCfg.skyMid);
        scene.fog = new THREE.FogExp2(mapCfg.fogColor, mapCfg.fogDensity);

        // Gradient Sky Dome
        const skyCanvas = document.createElement('canvas');
        skyCanvas.width = 16;
        skyCanvas.height = 256;
        const sctx = skyCanvas.getContext('2d');
        const sg = sctx.createLinearGradient(0, 0, 0, 256);
        sg.addColorStop(0, '#' + mapCfg.skyTop.toString(16).padStart(6, '0'));
        sg.addColorStop(0.5, '#' + mapCfg.skyMid.toString(16).padStart(6, '0'));
        sg.addColorStop(0.75, '#' + mapCfg.skyHorizon.toString(16).padStart(6, '0'));
        sg.addColorStop(1, '#' + mapCfg.fogColor.toString(16).padStart(6, '0'));
        sctx.fillStyle = sg;
        sctx.fillRect(0, 0, 16, 256);
        const skyTex = new THREE.CanvasTexture(skyCanvas);
        skyTex.colorSpace = THREE.SRGBColorSpace;
        const skyDome = new THREE.Mesh(
            new THREE.SphereGeometry(650, 24, 16),
            new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
        );
        scene.add(skyDome);

        // Glowing Sun
        const sunMesh = new THREE.Mesh(
            new THREE.SphereGeometry(28, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false })
        );
        scene.add(sunMesh);

        // Camera
        const camera = new THREE.PerspectiveCamera(65, container.clientWidth / container.clientHeight, 0.5, 950);

        // Lighting
        const hemiLight = new THREE.HemisphereLight(mapCfg.ambientColor, 0x334155, 1.1);
        scene.add(hemiLight);

        const dirLight = new THREE.DirectionalLight(mapCfg.sunColor, 1.8);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.set(1024, 1024);
        dirLight.shadow.camera.near = 10;
        dirLight.shadow.camera.far = 220;
        const dCam = 65;
        dirLight.shadow.camera.left = -dCam;
        dirLight.shadow.camera.right = dCam;
        dirLight.shadow.camera.top = dCam;
        dirLight.shadow.camera.bottom = -dCam;
        scene.add(dirLight);
        scene.add(dirLight.target);

        // Track & Terrain
        const { roadMesh, terrMesh } = buildTrackMeshes(mapCfg.trackLength, mapCfg);
        scene.add(roadMesh);
        scene.add(terrMesh);

        // Distant Scenic 3D Mountains along the route
        const mountainMat = new THREE.MeshStandardMaterial({ color: mapCfg.mountainColor, roughness: 0.9, flatShading: true });
        const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7, flatShading: true });
        for (let s = 40; s < mapCfg.trackLength + 180; s += 130) {
            const { pos, right } = getTrackFrame(s);
            for (const side of [-1, 1]) {
                const h = 45 + ((s * 17 + (side > 0 ? 11 : 3)) % 45);
                const r = 32 + ((s * 7) % 24);
                const mGroup = new THREE.Group();
                const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mountainMat);
                cone.position.y = h / 2 - 4;
                mGroup.add(cone);
                if (mapCfg.snowCap) {
                    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.36, h * 0.35, 7), snowMat);
                    cap.position.y = h * 0.82 - 4;
                    mGroup.add(cap);
                }
                const dist = 110 + ((s * 13) % 55);
                mGroup.position.copy(pos).addScaledVector(right, side * dist);
                scene.add(mGroup);
            }
        }

        // Start & Finish Checkered Arches
        const buildArch = (sPos, labelText) => {
            const { pos, right, tangent } = getTrackFrame(sPos);
            const g = new THREE.Group();
            const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
            const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 9, 10), pillarMat);
            pL.position.set(-8.6, 4.5, 0);
            const pR = pL.clone();
            pR.position.x = 8.6;
            const bc = document.createElement('canvas');
            bc.width = 512;
            bc.height = 128;
            const bctx = bc.getContext('2d');
            for (let y = 0; y < 128; y += 32) {
                for (let x = 0; x < 512; x += 32) {
                    bctx.fillStyle = ((x + y) / 32) % 2 === 0 ? '#0f172a' : '#f8fafc';
                    bctx.fillRect(x, y, 32, 32);
                }
            }
            bctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
            bctx.fillRect(106, 26, 300, 76);
            bctx.fillStyle = '#fef08a';
            bctx.font = '900 44px sans-serif';
            bctx.textAlign = 'center';
            bctx.textBaseline = 'middle';
            bctx.fillText(labelText, 256, 66);
            const bTex = new THREE.CanvasTexture(bc);
            bTex.colorSpace = THREE.SRGBColorSpace;
            const banner = new THREE.Mesh(
                new THREE.BoxGeometry(18.5, 2.4, 0.7),
                new THREE.MeshBasicMaterial({ map: bTex })
            );
            banner.position.y = 8.2;
            g.add(pL, pR, banner);
            g.position.copy(pos);
            const m = new THREE.Matrix4().makeBasis(right, new THREE.Vector3(0, 1, 0), tangent.clone().negate());
            g.quaternion.setFromRotationMatrix(m);
            scene.add(g);
        };
        buildArch(16, 'START GP');
        buildArch(mapCfg.trackLength, 'FINISH!');

        // Glowing Boost Pads (spaced out, single pad per spot, alternating lanes)
        const boostTex = createBoostTexture();
        const boostPads = [];
        const boostMat = new THREE.MeshBasicMaterial({ map: boostTex, transparent: true, opacity: 0.95 });
        let boostIdx = 0;
        for (let s = 280; s < mapCfg.trackLength - 240; s += 580) {
            const lane = boostIdx % 2 === 0 ? -3.4 : 3.4;
            boostIdx += 1;
            const { pos, right, tangent } = getTrackFrame(s);
            const pad = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 6.4), boostMat);
            pad.rotation.x = -Math.PI / 2;
            const holder = new THREE.Group();
            holder.add(pad);
            holder.position.copy(pos).addScaledVector(right, lane);
            holder.position.y += 0.14;
            const m = new THREE.Matrix4().makeBasis(right, new THREE.Vector3(0, 1, 0), tangent.clone().negate());
            holder.quaternion.setFromRotationMatrix(m);
            scene.add(holder);
            boostPads.push({ s, lane, cooldown: 0 });
        }

        // Rotating 3D ? Item Boxes
        const itemBoxTex = createItemBoxTexture();
        const itemBoxMat = new THREE.MeshStandardMaterial({
            map: itemBoxTex,
            emissive: 0xd97706,
            emissiveIntensity: 0.45,
            roughness: 0.25,
        });
        const itemBoxes = [];
        for (let s = 210; s < mapCfg.trackLength - 120; s += 240) {
            for (const lane of [-4.2, 0, 4.2]) {
                const { pos, right } = getTrackFrame(s);
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.75, 1.75), itemBoxMat);
                mesh.position.copy(pos).addScaledVector(right, lane);
                mesh.position.y += 1.65;
                mesh.castShadow = true;
                scene.add(mesh);
                itemBoxes.push({ s, lane, mesh, active: true, respawn: 0 });
            }
        }

        // Build Roster (Player + up to 3 Bots)
        const activeNames = [playerName || 'คุณ'];
        const botList = (roster || []).filter((r) => r.is_bot);
        const fallbackBots = ['MILO', 'LUNA', 'BRUNO'];
        const desiredBots = botList.length > 0 ? Math.min(3, botList.length) : 3;
        for (let i = 0; i < desiredBots; i++) {
            activeNames.push(botList[i]?.name || fallbackBots[i]);
        }

        // Create Kart Entity Containers (immediately visible fallback chassis + async GLB swap)
        const karts = activeNames.map((name, idx) => {
            const theme = KART_THEMES[idx % KART_THEMES.length];
            const root = new THREE.Group();

            // Temporary sleek 3D kart body until GLB finishes loading
            const fallbackBody = new THREE.Group();
            const chassis = new THREE.Mesh(
                new THREE.BoxGeometry(1.7, 0.58, 2.7),
                new THREE.MeshStandardMaterial({ color: theme.color, roughness: 0.3, metalness: 0.25 })
            );
            chassis.position.y = 0.48;
            chassis.castShadow = true;
            fallbackBody.add(chassis);
            root.add(fallbackBody);

            // Exhaust turbo flame cone
            const flame = new THREE.Mesh(
                new THREE.ConeGeometry(0.42, 1.8, 8),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
            );
            flame.rotation.x = Math.PI / 2;
            flame.position.set(0, 0.55, 2.1);
            flame.visible = false;
            root.add(flame);

            scene.add(root);

            return {
                id: idx === 0 ? 'player' : `bot_${idx}`,
                name,
                isPlayer: idx === 0,
                theme,
                root,
                fallbackBody,
                flame,
                s: 4 - idx * 3.2,
                lane: idx === 0 ? 0 : (idx % 2 === 0 ? -3.4 : 3.4),
                speed: 0,
                steerAngle: 0,
                boostTimer: 0,
                stunTimer: 0,
                aiBaseSpeed: 54 + (idx * 2.2),
                aiTargetLane: idx % 2 === 0 ? -3.2 : 3.2,
                aiLaneTimer: 1.5 + idx * 0.7,
                finished: false,
            };
        });

        // 3D Particles (Star / Flame burst sprites)
        const texLoader = new THREE.TextureLoader();
        const starTex = texLoader.load(`${ASSET_ROOT}/particles/star_glow.png`);
        const particles = [];
        const spawnBurst = (worldPos, colorHex = 0xfef08a, count = 18) => {
            const mat = new THREE.SpriteMaterial({ map: starTex, color: colorHex, transparent: true, blending: THREE.AdditiveBlending });
            for (let i = 0; i < count; i++) {
                const sp = new THREE.Sprite(mat.clone());
                sp.position.copy(worldPos);
                sp.position.y += 1.2;
                const sc = 0.7 + Math.random() * 0.9;
                sp.scale.set(sc, sc, 1);
                scene.add(sp);
                particles.push({
                    sprite: sp,
                    vel: new THREE.Vector3((Math.random() - 0.5) * 14, 4 + Math.random() * 9, (Math.random() - 0.5) * 14),
                    life: 0.75 + Math.random() * 0.35,
                    maxLife: 1.0,
                });
            }
        };

        // 3D Lightning Bolt effect
        const lightningBolts = [];
        const spawnLightning = (worldPos) => {
            const pts = [];
            for (let i = 0; i <= 7; i++) {
                const t = i / 7;
                pts.push(
                    new THREE.Vector3(
                        worldPos.x + (i === 0 || i === 7 ? 0 : (Math.random() - 0.5) * 2.4),
                        worldPos.y + 1 + (1 - t) * 26,
                        worldPos.z + (i === 0 || i === 7 ? 0 : (Math.random() - 0.5) * 2.4)
                    )
                );
            }
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            const mat = new THREE.LineBasicMaterial({ color: 0xfef08a, linewidth: 3 });
            const line = new THREE.Line(geo, mat);
            scene.add(line);
            lightningBolts.push({ line, life: 0.45 });
            spawnBurst(worldPos, 0xfacc15, 20);
        };

        // 3D Shell Projectile
        const shells = [];
        const launchShell = (fromKart) => {
            const mesh = new THREE.Mesh(
                new THREE.SphereGeometry(0.75, 14, 14),
                new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.6, roughness: 0.2 })
            );
            scene.add(mesh);
            shells.push({ s: fromKart.s + 3, lane: fromKart.lane, speed: 125, life: 3.5, mesh });
        };

        // 3D Quiz Gates State (~15s lead & spacing at ~65 m/s avg speed)
        let activeGateGroup = null;
        let activeGateData = null; // { s, correctSide, q, leftText, rightText, resolved }
        let nextQuizS = 980;
        let quizCursor = 0;

        const clearQuizGate = () => {
            if (activeGateGroup) {
                scene.remove(activeGateGroup);
                activeGateGroup = null;
            }
            activeGateData = null;
        };

        const spawnQuizGate = (sPos) => {
            clearQuizGate();
            const pool = quizPoolRef.current.length > 0 ? quizPoolRef.current : FALLBACK_QUIZ;
            const item = pool[quizCursor % pool.length];
            quizCursor++;
            const correctOnLeft = Math.random() > 0.5;
            const leftText = correctOnLeft ? item.correct : item.wrong;
            const rightText = correctOnLeft ? item.wrong : item.correct;

            const { pos, right, tangent } = getTrackFrame(sPos);
            const group = new THREE.Group();

            const buildHalfGate = (xCenter, text, side) => {
                const sub = new THREE.Group();
                const accent = side === 'left' ? 0x06b6d4 : 0xf97316;
                const postMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.45 });
                const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 0.45), postMat);
                p1.position.set(xCenter - 3.6, 3.6, 0);
                const p2 = p1.clone();
                p2.position.x = xCenter + 3.6;

                // Translucent energy curtain
                const curtain = new THREE.Mesh(
                    new THREE.PlaneGeometry(7.0, 5.2),
                    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
                );
                curtain.position.set(xCenter, 2.7, 0);

                // Overhead crisp Thai Choice Signboard
                const sign = new THREE.Mesh(
                    new THREE.BoxGeometry(7.6, 3.0, 0.4),
                    new THREE.MeshBasicMaterial({ map: createGateLabelTexture(text, side) })
                );
                sign.position.set(xCenter, 6.2, 0);

                sub.add(p1, p2, curtain, sign);
                return sub;
            };

            group.add(buildHalfGate(-4.0, leftText, 'left'));
            group.add(buildHalfGate(4.0, rightText, 'right'));

            group.position.copy(pos);
            const m = new THREE.Matrix4().makeBasis(right, new THREE.Vector3(0, 1, 0), tangent.clone().negate());
            group.quaternion.setFromRotationMatrix(m);
            scene.add(group);

            activeGateGroup = group;
            activeGateData = {
                s: sPos,
                correctSide: correctOnLeft ? 'left' : 'right',
                q: item.q,
                leftText,
                rightText,
                resolved: false,
            };
        };

        // Load Real 3D .glb Models asynchronously (Karts + Trees + Buildings + Banners + Cones)
        let disposed = false;
        const loader = new GLTFLoader();
        const loadGlb = (relPath) =>
            new Promise((resolve) => {
                loader.load(
                    `${ASSET_ROOT}/${relPath}`,
                    (gltf) => resolve(gltf.scene),
                    undefined,
                    () => resolve(null)
                );
            });

        const loadGlbFull = (relPath) =>
            new Promise((resolve) => {
                loader.load(
                    `${ASSET_ROOT}/${relPath}`,
                    (gltf) => resolve(gltf),
                    undefined,
                    () => resolve(null)
                );
            });

        (async () => {
            const [
                kartModels,
                driverModels,
                treeLarge,
                treeSmall,
                buildingA,
                buildingD,
                bannerRed,
                bannerGreen,
                tents,
                hedge,
                lantern,
                cone,
            ] = await Promise.all([
                Promise.all(karts.map((k) => loadGlb(k.theme.glb))),
                Promise.all(karts.map((k) => loadGlbFull(k.theme.driverGlb))),
                loadGlb('models/city/tree-large.glb'),
                loadGlb('models/city/tree-small.glb'),
                loadGlb('models/city/building-type-a.glb'),
                loadGlb('models/city/building-type-d.glb'),
                loadGlb('models/fantasy/banner-red.glb'),
                loadGlb('models/fantasy/banner-green.glb'),
                loadGlb('models/deco_tents.glb'),
                loadGlb('models/fantasy/hedge-large.glb'),
                loadGlb('models/fantasy/lantern.glb'),
                loadGlb('models/karts/cone.glb'),
            ]);

            if (disposed) return;

            // Attach loaded 3D Kart GLB models + Cute Kenney Mini Character GLB Drivers
            karts.forEach((k, idx) => {
                const glb = kartModels[idx];
                if (glb) {
                    const model = styleKartGlbModel(glb, k.theme);
                    model.scale.setScalar(1.35);
                    model.rotation.y = Math.PI; // face forward (-Z)
                    k.root.remove(k.fallbackBody);
                    k.root.add(model);
                }
                const driverGltf = driverModels[idx];
                if (driverGltf) {
                    const mounted = mountDriverGlb(driverGltf, 1.35);
                    if (mounted) {
                        k.root.add(mounted.driverScene);
                        k.driverMixer = mounted.mixer;
                    }
                }
            });

            // Scatter 3D Roadside Scenery along the entire track
            const propPool = [
                { model: treeLarge, scale: 3.4, dist: 14 },
                { model: treeSmall, scale: 3.2, dist: 12.5 },
                { model: bannerRed, scale: 2.2, dist: 10.2 },
                { model: bannerGreen, scale: 2.2, dist: 10.2 },
                { model: hedge, scale: 2.4, dist: 10.8 },
                { model: lantern, scale: 2.3, dist: 10.0 },
                { model: buildingA, scale: 3.8, dist: 21 },
                { model: buildingD, scale: 3.6, dist: 22 },
                { model: tents, scale: 2.4, dist: 18 },
                { model: cone, scale: 1.6, dist: 9.2 },
            ].filter((p) => p.model);

            if (propPool.length > 0) {
                for (let s = 25; s < mapCfg.trackLength + 100; s += 22) {
                    const { pos, right, tangent } = getTrackFrame(s);
                    for (const side of [-1, 1]) {
                        const pick = propPool[Math.abs(Math.floor(s * 3 + (side > 0 ? 5 : 1))) % propPool.length];
                        const inst = pick.model.clone();
                        inst.scale.setScalar(pick.scale);
                        inst.position.copy(pos).addScaledVector(right, side * (pick.dist + ((s * 7) % 6)));
                        inst.position.y -= 0.1;
                        const m = new THREE.Matrix4().makeBasis(right, new THREE.Vector3(0, 1, 0), tangent.clone().negate());
                        inst.quaternion.setFromRotationMatrix(m);
                        if (side < 0) inst.rotateY(Math.PI);
                        scene.add(inst);
                    }
                }
            }

            setLoading3D(false);
        })();

        // ─── GAME LOOP STATE ───
        const state = {
            countdown: 3.0,
            lastCountInt: 3,
            elapsed: 0,
            timeLeft: mapCfg.duration,
            score: 0,
            heldItem: null,
            banner: null,
            bannerTimer: 0,
            skyFlash: 0,
            finished: false,
            hudAccum: 0,
        };

        const setBanner = (text, type = 'info', dur = 2.2) => {
            state.banner = { text, type };
            state.bannerTimer = dur;
        };

        // Resize handler
        const onResize = () => {
            if (!container) return;
            const w = container.clientWidth;
            const h = container.clientHeight;
            camera.aspect = w / Math.max(1, h);
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        };
        window.addEventListener('resize', onResize);

        // Main Animation Loop
        let rafId = 0;
        let lastTime = performance.now();

        const animate = (now) => {
            if (disposed) return;
            rafId = requestAnimationFrame(animate);
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            // Animate boost texture scroll
            boostTex.offset.y -= dt * 2.4;

            // Countdown phase
            if (state.countdown > 0) {
                state.countdown -= dt;
                const curInt = Math.ceil(state.countdown);
                if (curInt !== state.lastCountInt && curInt > 0) {
                    state.lastCountInt = curInt;
                    playSfx('tick', () => playBeep(440, 0.12));
                }
                if (state.countdown <= 0) {
                    state.countdown = 0;
                    playSfx('go', () => playBeep(880, 0.25, 'square', 0.14));
                    startRaceAudio();
                    setBanner('GO!! ซิ่งเลย!', 'good', 1.5);
                }
            } else if (!state.finished) {
                state.elapsed += dt;
                state.timeLeft = Math.max(0, mapCfg.duration - state.elapsed);

                // Player input (Auto-gas ON so mobile/desktop starts moving smoothly; GAS gives extra top speed)
                const inpLeft = keysRef.current.left || touchRef.current.left;
                const inpRight = keysRef.current.right || touchRef.current.right;
                const inpGas = keysRef.current.gas || touchRef.current.gas;
                const inpDrift = keysRef.current.drift || touchRef.current.drift;

                const player = karts[0];
                const steerInput = (inpRight ? 1 : 0) - (inpLeft ? 1 : 0);

                // Use Item if requested
                if (actionQueueRef.current.useItem) {
                    actionQueueRef.current.useItem = false;
                    if (state.heldItem) {
                        const used = state.heldItem;
                        state.heldItem = null;
                        if (used === 'TURBO') {
                            player.boostTimer = Math.max(player.boostTimer, 2.4);
                            playSfx('boost', () => playBeep(760, 0.22, 'sawtooth', 0.14));
                            setBanner('🚀 TURBO BOOST!', 'good', 1.6);
                            spawnBurst(player.root.position, 0x38bdf8, 22);
                        } else if (used === 'LIGHTNING') {
                            state.skyFlash = 0.5;
                            playSfx('lightning', () => playBeep(190, 0.35, 'sawtooth', 0.16));
                            setBanner('⚡ ฟ้าผ่าคู่แข่งทุกคัน!', 'good', 1.8);
                            karts.slice(1).forEach((b) => {
                                b.stunTimer = 2.0;
                                b.speed *= 0.35;
                                spawnLightning(b.root.position);
                            });
                        } else if (used === 'SHELL') {
                            launchShell(player);
                            playSfx('shell', () => playBeep(620, 0.16, 'triangle', 0.14));
                            setBanner('🐢 ยิงกระดอง!', 'info', 1.2);
                        }
                    }
                }

                // Update Player Physics
                if (player.stunTimer > 0) {
                    player.stunTimer -= dt;
                    player.speed = Math.max(14, player.speed - 45 * dt);
                } else {
                    const baseTop = inpGas ? 72 : 63;
                    const targetSpeed = player.boostTimer > 0 ? 104 : baseTop;
                    if (player.boostTimer > 0) player.boostTimer -= dt;
                    player.speed += (targetSpeed - player.speed) * Math.min(1, dt * 3.2);
                }

                const lateralSpeed = inpDrift ? 16.5 : 12.2;
                const dragDelta = dragSteerRef.current.deltaLane;
                dragSteerRef.current.deltaLane = 0;
                player.lane = THREE.MathUtils.clamp(player.lane + dragDelta + steerInput * lateralSpeed * dt, -6.4, 6.4);
                const visualSteer = steerInput !== 0 ? steerInput : THREE.MathUtils.clamp(dragDelta * 3.0, -1, 1);
                player.steerAngle += (visualSteer * (inpDrift ? 0.38 : 0.24) - player.steerAngle) * Math.min(1, dt * 10);
                player.s += player.speed * dt;
                updateEngineAudio(player.speed);
                state.score += Math.round(player.speed * dt * 0.45);

                // Boost Pad Collisions
                for (const bp of boostPads) {
                    if (bp.cooldown > 0) bp.cooldown -= dt;
                    if (bp.cooldown <= 0 && Math.abs(player.s - bp.s) < 6 && Math.abs(player.lane - bp.lane) < 2.6) {
                        bp.cooldown = 2.0;
                        player.boostTimer = Math.max(player.boostTimer, 1.8);
                        state.score += 100;
                        playSfx('boost', () => playBeep(820, 0.18, 'triangle', 0.13));
                        spawnBurst(player.root.position, 0x38bdf8, 16);
                        setBanner('⚡ SPEED PAD BOOST! +100', 'good', 1.1);
                    }
                }

                // Item Box Collisions
                for (const box of itemBoxes) {
                    box.mesh.rotation.y += dt * 2.2;
                    box.mesh.rotation.x += dt * 1.1;
                    if (!box.active) {
                        box.respawn -= dt;
                        if (box.respawn <= 0) {
                            box.active = true;
                            box.mesh.visible = true;
                        }
                        continue;
                    }
                    if (Math.abs(player.s - box.s) < 3.0 && Math.abs(player.lane - box.lane) < 2.0) {
                        box.active = false;
                        box.mesh.visible = false;
                        box.respawn = 6.0;
                        if (!state.heldItem) {
                            const pool = ['SHELL', 'LIGHTNING', 'TURBO'];
                            state.heldItem = pool[Math.floor(Math.random() * pool.length)];
                            playSfx('pickup', () => playBeep(920, 0.14, 'sine', 0.13));
                            setBanner(`🎁 ได้ไอเทม ${ITEMS_META[state.heldItem].icon} ${state.heldItem}!`, 'info', 1.6);
                        }
                    }
                }

                // Quiz Gate Spawning & Checking (~980m preview / 1020m spacing ~ 15s to read & think)
                if (!activeGateData && player.s + 980 >= nextQuizS && nextQuizS < mapCfg.trackLength - 180) {
                    spawnQuizGate(nextQuizS);
                    nextQuizS += 1020;
                }
                if (activeGateData && !activeGateData.resolved) {
                    if (player.s >= activeGateData.s) {
                        activeGateData.resolved = true;
                        const chosenSide = player.lane <= 0 ? 'left' : 'right';
                        if (chosenSide === activeGateData.correctSide) {
                            player.boostTimer = Math.max(player.boostTimer, 2.5);
                            state.score += 250;
                            playSfx('correct', () => playBeep(980, 0.24, 'triangle', 0.16));
                            spawnBurst(player.root.position, 0x4ade80, 26);
                            setBanner('✅ ตอบถูก! TURBO BOOST +250', 'good', 2.0);
                        } else {
                            player.stunTimer = 1.6;
                            player.speed *= 0.35;
                            state.skyFlash = 0.55;
                            playSfx('wrong', () => playBeep(170, 0.38, 'sawtooth', 0.17));
                            spawnLightning(player.root.position);
                            setBanner('⚡ ตอบผิด! โดนฟ้าผ่า!', 'bad', 2.0);
                        }
                        setTimeout(clearQuizGate, 900);
                    }
                }

                // Update AI Bots
                for (let i = 1; i < karts.length; i++) {
                    const b = karts[i];
                    if (b.stunTimer > 0) {
                        b.stunTimer -= dt;
                        b.speed = Math.max(14, b.speed - 40 * dt);
                    } else {
                        // Gentle rubber-banding so races stay exciting
                        const gap = player.s - b.s;
                        const rubber = THREE.MathUtils.clamp(gap * 0.16, -9, 13);
                        const target = b.aiBaseSpeed + rubber;
                        b.speed += (target - b.speed) * Math.min(1, dt * 2.5);
                    }
                    b.aiLaneTimer -= dt;
                    if (b.aiLaneTimer <= 0) {
                        b.aiLaneTimer = 1.6 + Math.random() * 2.2;
                        b.aiTargetLane = (Math.random() - 0.5) * 10.5;
                    }
                    b.lane += (b.aiTargetLane - b.lane) * Math.min(1, dt * 2.2);
                    b.s += b.speed * dt;
                }

                // Update Shells
                for (let i = shells.length - 1; i >= 0; i--) {
                    const sh = shells[i];
                    sh.s += sh.speed * dt;
                    sh.life -= dt;
                    const { pos, right } = getTrackFrame(sh.s);
                    sh.mesh.position.copy(pos).addScaledVector(right, sh.lane);
                    sh.mesh.position.y += 0.9;
                    sh.mesh.rotation.y += dt * 12;

                    let hit = false;
                    for (let j = 1; j < karts.length; j++) {
                        const b = karts[j];
                        if (Math.abs(sh.s - b.s) < 4.5 && Math.abs(sh.lane - b.lane) < 3.2) {
                            b.stunTimer = 2.0;
                            b.speed *= 0.3;
                            state.score += 150;
                            spawnBurst(b.root.position, 0x22c55e, 18);
                            playSfx('hit', () => playBeep(320, 0.2, 'square', 0.14));
                            setBanner(`💥 ยิงโดน ${b.name}! +150`, 'good', 1.4);
                            hit = true;
                            break;
                        }
                    }
                    if (hit || sh.life <= 0) {
                        scene.remove(sh.mesh);
                        shells.splice(i, 1);
                    }
                }

                // Finish Condition (Crossed finish line OR timer reached 0)
                if (player.s >= mapCfg.trackLength || state.timeLeft <= 0) {
                    state.finished = true;
                    const sorted = [...karts].sort((a, b) => b.s - a.s);
                    const finalRank = sorted.findIndex((k) => k.isPlayer) + 1;
                    const rankBonus = finalRank === 1 ? 500 : finalRank === 2 ? 300 : finalRank === 3 ? 150 : 50;
                    state.score += rankBonus;
                    stopRaceAudio();
                    playSfx('finish', () => playBeep(1046, 0.35, 'triangle', 0.16));
                    submitRaceScore(state.score);
                }
            }

            // Position all 3D Karts along the curved track
            for (const k of karts) {
                const { pos, right, tangent } = getTrackFrame(k.s);
                k.root.position.copy(pos).addScaledVector(right, k.lane);
                k.root.position.y += 0.08;
                const m = new THREE.Matrix4().makeBasis(right, new THREE.Vector3(0, 1, 0), tangent.clone().negate());
                k.root.quaternion.setFromRotationMatrix(m);
                k.root.rotateY(-k.steerAngle);
                if (k.stunTimer > 0) {
                    k.root.rotateY(k.stunTimer * 12);
                }
                if (k.driverMixer) {
                    k.driverMixer.update(dt);
                }
                k.flame.visible = k.boostTimer > 0;
                if (k.flame.visible) {
                    const pulse = 0.85 + Math.random() * 0.45;
                    k.flame.scale.set(pulse, pulse, 1.1 + Math.random() * 0.5);
                }
            }

            // Smooth Chase Camera behind Player Kart
            const player = karts[0];
            const pf = getTrackFrame(player.s);
            const camBack = pf.tangent.clone().multiplyScalar(-9.5);
            const desiredCamPos = player.root.position.clone().add(camBack).add(new THREE.Vector3(0, 4.4, 0));
            camera.position.lerp(desiredCamPos, Math.min(1, dt * 10));
            const lookTarget = player.root.position.clone().addScaledVector(pf.tangent, 16).add(new THREE.Vector3(0, 1.5, 0));
            camera.lookAt(lookTarget);

            // Dynamic Boost FOV
            const targetFov = player.boostTimer > 0 ? 79 : 65;
            camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
            camera.updateProjectionMatrix();

            // Keep Sky, Sun & Directional Shadow Light centered on Player
            skyDome.position.copy(player.root.position);
            sunMesh.position.copy(player.root.position).add(new THREE.Vector3(80, 150, -340));
            dirLight.position.copy(player.root.position).add(new THREE.Vector3(35, 55, 25));
            dirLight.target.position.copy(player.root.position);

            // Sky Lightning Flash
            if (state.skyFlash > 0) {
                state.skyFlash -= dt;
                scene.fog.color.setHex(state.skyFlash > 0.2 ? 0xffffff : mapCfg.fogColor);
            } else {
                scene.fog.color.setHex(mapCfg.fogColor);
            }

            // Update Particles
            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                p.life -= dt;
                p.sprite.position.addScaledVector(p.vel, dt);
                p.vel.y -= 18 * dt;
                p.sprite.material.opacity = Math.max(0, p.life / p.maxLife);
                if (p.life <= 0) {
                    scene.remove(p.sprite);
                    particles.splice(i, 1);
                }
            }

            // Update Lightning Bolts
            for (let i = lightningBolts.length - 1; i >= 0; i--) {
                const lb = lightningBolts[i];
                lb.life -= dt;
                if (lb.life <= 0) {
                    scene.remove(lb.line);
                    lightningBolts.splice(i, 1);
                }
            }

            // Banner timer
            if (state.bannerTimer > 0) {
                state.bannerTimer -= dt;
                if (state.bannerTimer <= 0) state.banner = null;
            }

            renderer.render(scene, camera);

            // Throttled React HUD Sync (12 Hz)
            state.hudAccum += dt;
            if (state.hudAccum >= 0.08 || state.finished) {
                state.hudAccum = 0;
                const sorted = [...karts].sort((a, b) => b.s - a.s);
                const rank = sorted.findIndex((k) => k.isPlayer) + 1;
                const pct = Math.min(100, Math.max(0, Math.round((player.s / mapCfg.trackLength) * 100)));
                setHud({
                    countdown: state.countdown > 0 ? Math.ceil(state.countdown) : 0,
                    timeLeft: state.timeLeft,
                    speedKmh: Math.round(player.speed * 2.15),
                    rank,
                    progressPct: pct,
                    score: state.score,
                    heldItem: state.heldItem,
                    standings: sorted.map((k, idx) => ({
                        rank: idx + 1,
                        name: k.name,
                        hex: k.theme.hex,
                        isPlayer: k.isPlayer,
                        pct: Math.min(100, Math.max(0, Math.round((k.s / mapCfg.trackLength) * 100))),
                    })),
                    activeQuiz:
                        activeGateData && !activeGateData.resolved
                            ? {
                                  q: activeGateData.q,
                                  leftText: activeGateData.leftText,
                                  rightText: activeGateData.rightText,
                              }
                            : null,
                    banner: state.banner,
                    finished: state.finished,
                });
            }
        };

        rafId = requestAnimationFrame(animate);

        return () => {
            disposed = true;
            cancelAnimationFrame(rafId);
            window.removeEventListener('resize', onResize);
            renderer.dispose();
            stopRaceAudio();
        };
    }, [mapCfg, playerName, roster, restartNonce, playBeep, playSfx, startRaceAudio, stopRaceAudio, updateEngineAudio, submitRaceScore]);

    const toggleMute = () => {
        audioRef.current.muted = !audioRef.current.muted;
        Object.values(loopsRef.current).forEach((a) => { if (a) a.muted = audioRef.current.muted; });
        setMuted(audioRef.current.muted);
    };

    const rankSuffix = hud.rank === 1 ? '1st' : hud.rank === 2 ? '2nd' : hud.rank === 3 ? '3rd' : `${hud.rank}th`;
    const activeItemMeta = hud.heldItem ? ITEMS_META[hud.heldItem] : null;

    const handleCanvasPointerDown = (e) => {
        if (hud.finished) return;
        dragSteerRef.current = {
            active: true,
            pointerId: e.pointerId,
            lastX: e.clientX,
            deltaLane: 0,
        };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    };

    const handleCanvasPointerMove = (e) => {
        const d = dragSteerRef.current;
        if (!d.active || d.pointerId !== e.pointerId) return;
        const dx = e.clientX - d.lastX;
        d.lastX = e.clientX;
        const spanPx = Math.max(240, (typeof window !== 'undefined' ? window.innerWidth : 400) * 0.55);
        d.deltaLane += (dx / spanPx) * 12.8;
    };

    const handleCanvasPointerUp = (e) => {
        const d = dragSteerRef.current;
        if (d.pointerId === e.pointerId) {
            d.active = false;
            d.pointerId = null;
        }
    };

    return (
        <div className="relative w-full h-[100dvh] bg-slate-950 overflow-hidden select-none touch-none font-sans">
            {/* Three.js WebGL Mount (Supports Direct Finger Slide Left/Right to Change Lanes) */}
            <div
                ref={mountRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                className="absolute inset-0 w-full h-full touch-none cursor-grab active:cursor-grabbing"
            />

            {/* Loading 3D Models Overlay */}
            {loading3D && (
                <div className="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center text-white">
                    <Loader2 className="w-10 h-10 animate-spin text-amber-400 mb-3" />
                    <div className="font-black text-xl">กำลังโหลดสนาม 3D {mapCfg.label}...</div>
                    <div className="text-sm text-white/70 mt-1">เตรียมรถแข่ง 3D และคลังข้อสอบ ก.พ.</div>
                </div>
            )}

            {/* ─── TOP HUD BAR ─── */}
            <div className="absolute top-0 left-0 right-0 z-20 px-2.5 sm:px-4 py-2 bg-gradient-to-b from-slate-950/85 via-slate-950/50 to-transparent flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <button
                        type="button"
                        onClick={() => onExit && onExit()}
                        className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-rose-600 text-white font-bold text-xs sm:text-sm border border-white/20 flex items-center gap-1 cursor-pointer shrink-0 backdrop-blur-md"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>ออก</span>
                    </button>
                    <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-950/60 border border-amber-400/35 text-amber-200 font-black text-xs sm:text-sm truncate backdrop-blur-md">
                        <Flag className="w-4 h-4 shrink-0" />
                        <span className="truncate">{mapCfg.label}</span>
                    </div>
                </div>

                {/* Right Stats Pills */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <div className="px-2.5 py-1 rounded-xl bg-slate-950/70 border border-white/20 text-white font-black text-xs sm:text-sm backdrop-blur-md">
                        <span className="text-amber-300">{rankSuffix}</span>
                        <span className="text-white/50 mx-1">•</span>
                        <span>{hud.progressPct}%</span>
                    </div>
                    <div className="px-2.5 py-1 rounded-xl bg-slate-950/70 border border-white/20 text-white font-black text-xs sm:text-sm backdrop-blur-md">
                        ⏱ {hud.timeLeft.toFixed(1)}s
                    </div>
                    <div className="hidden md:block px-2.5 py-1 rounded-xl bg-slate-950/70 border border-emerald-400/30 text-emerald-300 font-black text-xs sm:text-sm backdrop-blur-md">
                        {hud.speedKmh} km/h
                    </div>
                    <div className="px-2.5 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-xs sm:text-sm">
                        {hud.score.toLocaleString()} pts
                    </div>
                    <button
                        type="button"
                        onClick={toggleMute}
                        className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center border border-white/20 cursor-pointer"
                        aria-label="เสียง"
                    >
                        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                </div>
            </div>

            {/* ─── LIVE STANDINGS DASHBOARD (Top-Left) ─── */}
            <div className="absolute top-14 left-2.5 sm:left-4 z-20 w-40 sm:w-48 rounded-2xl bg-slate-950/70 border border-white/20 p-2 backdrop-blur-md shadow-xl pointer-events-none">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 mb-1 px-1">
                    LIVE STANDINGS
                </div>
                <div className="space-y-1">
                    {hud.standings.map((row) => (
                        <div
                            key={row.name + row.rank}
                            className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-xs font-black ${
                                row.isPlayer ? 'bg-amber-400/25 text-white border border-amber-300/50' : 'text-white/85'
                            }`}
                        >
                            <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                                    style={{ backgroundColor: row.hex }}
                                />
                                <span className="truncate">
                                    {row.rank}. {row.name}
                                </span>
                            </div>
                            <span className="text-[11px] text-sky-300 shrink-0">{row.pct}%</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* ─── HELD ITEM SLOT (Top-Center) ─── */}
            {activeItemMeta && !hud.activeQuiz && (
                <button
                    type="button"
                    onClick={() => { actionQueueRef.current.useItem = true; }}
                    className={`absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-2xl bg-gradient-to-r ${activeItemMeta.color} text-slate-950 font-black text-xs sm:text-sm shadow-2xl border-2 border-white flex items-center gap-2 cursor-pointer animate-bounce`}
                >
                    <span className="text-lg">{activeItemMeta.icon}</span>
                    <div className="text-left leading-tight">
                        <div>{activeItemMeta.label}</div>
                        <div className="text-[10px] opacity-80">กด Space หรือแตะเพื่อใช้</div>
                    </div>
                </button>
            )}

            {/* ─── D1 QUIZ QUESTION BANNER (When approaching 3D Quiz Gates) ─── */}
            {hud.activeQuiz && (
                <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-2xl rounded-2xl bg-slate-950/90 border-2 border-amber-400 p-3 sm:p-4 shadow-[0_16px_50px_rgba(0,0,0,0.75)] backdrop-blur-md pointer-events-none">
                    <div className="text-center text-[11px] font-black uppercase tracking-wider text-amber-300 mb-1">
                        🎯 วิ่งผ่านป้ายคำตอบที่ถูกต้องเพื่อรับ TURBO BOOST!
                    </div>
                    <div className="text-center text-white font-black text-sm sm:text-lg leading-snug mb-2.5">
                        {hud.activeQuiz.q}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm font-black">
                        <div className="px-3 py-1.5 rounded-xl bg-cyan-500/25 border border-cyan-400 text-cyan-100 text-center truncate">
                            ◀ ซ้าย: {hud.activeQuiz.leftText}
                        </div>
                        <div className="px-3 py-1.5 rounded-xl bg-orange-500/25 border border-orange-400 text-orange-100 text-center truncate">
                            ขวา: {hud.activeQuiz.rightText} ▶
                        </div>
                    </div>
                </div>
            )}

            {/* ─── STATUS TOAST BANNER ─── */}
            {hud.banner && (
                <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none">
                    <div
                        className={`px-6 py-2.5 rounded-2xl font-black text-lg sm:text-2xl shadow-2xl border-2 text-white whitespace-nowrap ${
                            hud.banner.type === 'good'
                                ? 'bg-emerald-600/95 border-emerald-200'
                                : hud.banner.type === 'bad'
                                ? 'bg-rose-600/95 border-amber-300'
                                : 'bg-indigo-700/95 border-sky-300'
                        }`}
                    >
                        {hud.banner.text}
                    </div>
                </div>
            )}

            {/* ─── 3-2-1 COUNTDOWN ─── */}
            {!loading3D && hud.countdown > 0 && (
                <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                    <div className="text-8xl sm:text-9xl font-black text-amber-300 drop-shadow-[0_10px_30px_rgba(0,0,0,0.85)] animate-ping">
                        {hud.countdown}
                    </div>
                </div>
            )}

            {/* ─── TOUCH / MOBILE CONTROLS (Strictly inside safe viewport margins) ─── */}
            {!hud.finished && (
                <div className="absolute bottom-3 left-3 right-3 z-20 flex items-end justify-between gap-2 pointer-events-none">
                    {/* Left: Steer Buttons */}
                    <div className="flex items-center gap-2 pointer-events-auto">
                        <button
                            type="button"
                            onPointerDown={() => { touchRef.current.left = true; }}
                            onPointerUp={() => { touchRef.current.left = false; }}
                            onPointerLeave={() => { touchRef.current.left = false; }}
                            onPointerCancel={() => { touchRef.current.left = false; }}
                            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-slate-950/75 active:bg-amber-400 active:text-slate-950 text-white border-2 border-white/30 font-black text-2xl flex items-center justify-center shadow-xl backdrop-blur-md cursor-pointer"
                            aria-label="เลี้ยวซ้าย"
                        >
                            ◀
                        </button>
                        <button
                            type="button"
                            onPointerDown={() => { touchRef.current.right = true; }}
                            onPointerUp={() => { touchRef.current.right = false; }}
                            onPointerLeave={() => { touchRef.current.right = false; }}
                            onPointerCancel={() => { touchRef.current.right = false; }}
                            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-slate-950/75 active:bg-amber-400 active:text-slate-950 text-white border-2 border-white/30 font-black text-2xl flex items-center justify-center shadow-xl backdrop-blur-md cursor-pointer"
                            aria-label="เลี้ยวขวา"
                        >
                            ▶
                        </button>
                    </div>

                    {/* Right: Item / Drift / Gas */}
                    <div className="flex items-center gap-2 pointer-events-auto">
                        <button
                            type="button"
                            onPointerDown={() => { actionQueueRef.current.useItem = true; }}
                            className={`h-14 px-3.5 sm:px-4 rounded-2xl font-black text-xs sm:text-sm border-2 shadow-xl flex items-center gap-1 cursor-pointer ${
                                hud.heldItem
                                    ? 'bg-amber-400 text-slate-950 border-white animate-pulse'
                                    : 'bg-slate-950/65 text-white/60 border-white/20'
                            }`}
                        >
                            <Zap className="w-4 h-4" />
                            <span>{hud.heldItem || 'ITEM'}</span>
                        </button>
                        <button
                            type="button"
                            onPointerDown={() => { touchRef.current.drift = true; }}
                            onPointerUp={() => { touchRef.current.drift = false; }}
                            onPointerLeave={() => { touchRef.current.drift = false; }}
                            onPointerCancel={() => { touchRef.current.drift = false; }}
                            className="h-14 px-3.5 sm:px-4 rounded-2xl bg-sky-600/85 active:bg-sky-400 text-white border-2 border-sky-200/50 font-black text-xs sm:text-sm shadow-xl cursor-pointer"
                        >
                            DRIFT
                        </button>
                        <button
                            type="button"
                            onPointerDown={() => { touchRef.current.gas = true; }}
                            onPointerUp={() => { touchRef.current.gas = false; }}
                            onPointerLeave={() => { touchRef.current.gas = false; }}
                            onPointerCancel={() => { touchRef.current.gas = false; }}
                            className="h-14 px-4 sm:px-5 rounded-2xl bg-emerald-500/90 active:bg-emerald-300 text-slate-950 border-2 border-emerald-200 font-black text-xs sm:text-sm shadow-xl cursor-pointer"
                        >
                            GAS
                        </button>
                    </div>
                </div>
            )}

            {/* ─── FINISH MODAL ─── */}
            {hud.finished && (
                <div className="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#1e1b4b] to-[#0f172a] border-2 border-amber-400/60 p-6 text-white shadow-2xl space-y-4">
                        <div className="text-center">
                            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center mx-auto mb-3 shadow-lg">
                                <Trophy className="w-9 h-9" />
                            </div>
                            <h2 className="text-3xl font-black text-amber-300">เข้าเส้นชัยอันดับ {rankSuffix}!</h2>
                            <p className="text-white/75 text-sm font-bold mt-1">{mapCfg.label}</p>
                            <div className="mt-3 text-4xl font-black text-emerald-300">
                                {hud.score.toLocaleString()} คะแนน
                            </div>
                            <div className="text-xs text-white/65 mt-1 flex items-center justify-center gap-1">
                                {saveStatus === 'saved' && (
                                    <>
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> บันทึกคะแนนลงอันดับแล้ว
                                    </>
                                )}
                                {saveStatus === 'guest' && (
                                    <>
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-300" /> เข้าสู่ระบบเพื่อบันทึกคะแนนขึ้นตารางอันดับ
                                    </>
                                )}
                            </div>
                        </div>

                        {leaderboard.length > 0 && (
                            <div className="rounded-2xl bg-black/30 border border-white/10 p-3 space-y-1.5">
                                <div className="text-xs font-black text-amber-300 uppercase">Top 5 Leaderboard</div>
                                {leaderboard.map((e, i) => (
                                    <div key={i} className="flex items-center justify-between text-xs sm:text-sm font-bold">
                                        <span className="truncate">
                                            {i + 1}. {e.display_name || 'นักแข่ง'}
                                        </span>
                                        <span className="text-emerald-300">{Number(e.score || 0).toLocaleString()}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3 pt-1">
                            <button
                                type="button"
                                onClick={() => setRestartNonce((n) => n + 1)}
                                className="py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                                <RotateCcw className="w-4 h-4" />
                                <span>แข่งอีกครั้ง</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => onExit && onExit()}
                                className="py-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-black text-sm border border-white/20 flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                <span>กลับล็อบบี้</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
