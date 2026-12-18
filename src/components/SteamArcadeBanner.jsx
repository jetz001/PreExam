'use client';
import React, { useState, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ChevronLeft, ChevronRight, TrendingUp } from 'lucide-react';
import { KART_COLOR_THEMES, styleKartGlbModel, mountDriverGlb } from '../utils/kartBuilder3D';
import {
    buildStairwellChamber,
    createFloorStencilTexture,
    createDoorPlaqueTexture,
    createQuestionPaperTexture,
} from '../utils/scp087Scene';
import { startNumberSeriesBannerLoop } from '../utils/numberSeriesBannerAnim';

function NumberSeriesHeroArt({ variant = 0 }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        return startNumberSeriesBannerLoop(canvasRef.current, variant);
    }, [variant]);

    return <canvas ref={canvasRef} className="w-full h-full block" />;
}

/* ─────────────────────────────────────────────
   Real 3D Three.js Diorama Cover for Kart GP
   (Renders actual .glb karts & scenery like a Steam Hero Art)
───────────────────────────────────────────── */
function Kart3DHeroArt({ variant = 0 }) {
    const mountRef = useRef(null);

    useEffect(() => {
        const el = mountRef.current;
        if (!el) return;

        const w = el.clientWidth || 720;
        const h = el.clientHeight || 360;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.2;
        el.innerHTML = '';
        el.appendChild(renderer.domElement);

        const palettes = [
            { top: '#1d4ed8', mid: '#38bdf8', bot: '#fde68a', fog: 0x93c5fd, ground: 0x16a34a }, // Alpine
            { top: '#7c2d12', mid: '#ea580c', bot: '#fde047', fog: 0xfdba74, ground: 0xb45309 }, // Canyon
            { top: '#312e81', mid: '#9333ea', bot: '#fb923c', fog: 0xfb923c, ground: 0x166534 }, // Sunset
            { top: '#0f172a', mid: '#0284c7', bot: '#22d3ee', fog: 0x38bdf8, ground: 0x0f766e }, // Quiz Gate
        ];
        const pal = palettes[variant % palettes.length];

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(pal.fog, 0.018);

        // Sky backdrop
        const sc = document.createElement('canvas');
        sc.width = 16;
        sc.height = 256;
        const sctx = sc.getContext('2d');
        const g = sctx.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, pal.top);
        g.addColorStop(0.55, pal.mid);
        g.addColorStop(1, pal.bot);
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, 16, 256);
        const skyTex = new THREE.CanvasTexture(sc);
        skyTex.colorSpace = THREE.SRGBColorSpace;
        scene.background = skyTex;

        const camera = new THREE.PerspectiveCamera(44, w / Math.max(1, h), 0.2, 200);
        camera.position.set(0, 3.1, 8.6);
        camera.lookAt(0, 0.9, -4);

        scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.3));
        const sun = new THREE.DirectionalLight(0xfff7ed, 2.0);
        sun.position.set(12, 18, 10);
        scene.add(sun);

        // Ground & Road
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(180, 180),
            new THREE.MeshStandardMaterial({ color: pal.ground, roughness: 0.9 })
        );
        ground.rotation.x = -Math.PI / 2;
        scene.add(ground);

        const road = new THREE.Mesh(
            new THREE.PlaneGeometry(10.5, 120),
            new THREE.MeshStandardMaterial({ color: 0x272c36, roughness: 0.7 })
        );
        road.rotation.x = -Math.PI / 2;
        road.position.y = 0.03;
        scene.add(road);

        // Red/White Curbs + Yellow center stripes
        for (let z = -50; z <= 12; z += 3.2) {
            const isRed = Math.abs(Math.round(z / 3.2)) % 2 === 0;
            const curbMat = new THREE.MeshStandardMaterial({ color: isRed ? 0xef4444 : 0xf8fafc });
            const cL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 3.2), curbMat);
            cL.position.set(-5.4, 0.07, z);
            const cR = cL.clone();
            cR.position.x = 5.4;
            scene.add(cL, cR);

            if (isRed) {
                const dash = new THREE.Mesh(
                    new THREE.PlaneGeometry(0.28, 1.8),
                    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
                );
                dash.rotation.x = -Math.PI / 2;
                dash.position.set(0, 0.05, z);
                scene.add(dash);
            }
        }

        // Glowing cyan boost pads
        for (let i = 0; i < 3; i++) {
            const pad = new THREE.Mesh(
                new THREE.PlaneGeometry(2.6, 2.2),
                new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 })
            );
            pad.rotation.x = -Math.PI / 2;
            pad.position.set(2.4, 0.06, -4 - i * 2.8);
            scene.add(pad);
        }

        // Distant mountains
        const mMat = new THREE.MeshStandardMaterial({ color: 0x475569, flatShading: true });
        for (let i = -4; i <= 4; i++) {
            if (i === 0) continue;
            const cone = new THREE.Mesh(new THREE.ConeGeometry(8 + Math.abs(i) * 2, 16 + (Math.abs(i * 5) % 10), 6), mMat);
            cone.position.set(i * 11, 7, -42 - Math.abs(i) * 4);
            scene.add(cone);
        }

        // Load Real GLB Karts + Scenery
        let disposed = false;
        const loader = new GLTFLoader();
        const kartsGroup = new THREE.Group();
        scene.add(kartsGroup);

        const load = (p) => new Promise((res) => loader.load(`/arcade/kart-gp/${p}`, (g) => res(g.scene), undefined, () => res(null)));
        const loadFull = (p) => new Promise((res) => loader.load(`/arcade/kart-gp/${p}`, (g) => res(g), undefined, () => res(null)));
        const mixers = [];

        (async () => {
            const [k1, k2, k3, d1, d2, d3, tree, banner] = await Promise.all([
                load('models/karts/kart-oobi.glb'),
                load('models/karts/kart-oodi.glb'),
                load('models/karts/kart-ooli.glb'),
                loadFull(KART_COLOR_THEMES[0].driverGlb),
                loadFull(KART_COLOR_THEMES[1].driverGlb),
                loadFull(KART_COLOR_THEMES[2].driverGlb),
                load('models/city/tree-large.glb'),
                load('models/fantasy/banner-red.glb'),
            ]);
            if (disposed) return;

            const mountStyledKart = (glb, driverGltf, theme, scale, pos, rotY) => {
                if (!glb) return;
                const holder = new THREE.Group();
                const body = styleKartGlbModel(glb, theme);
                body.scale.setScalar(scale);
                body.rotation.y = Math.PI;
                holder.add(body);
                const mounted = mountDriverGlb(driverGltf, scale);
                if (mounted) {
                    holder.add(mounted.driverScene);
                    if (mounted.mixer) mixers.push(mounted.mixer);
                }
                holder.position.set(pos[0], pos[1], pos[2]);
                holder.rotation.y = rotY;
                kartsGroup.add(holder);
            };

            mountStyledKart(k1, d1, KART_COLOR_THEMES[0], 1.7, [0.2, 0.05, 1.4], -0.14); // Red Hero
            mountStyledKart(k2, d2, KART_COLOR_THEMES[1], 1.5, [-2.9, 0.05, -2.5], 0.1); // Green Rival
            mountStyledKart(k3, d3, KART_COLOR_THEMES[2], 1.5, [3.0, 0.05, -4.2], -0.12); // Blue Rival
            if (tree) {
                for (let z = -34; z <= 4; z += 8) {
                    const tL = tree.clone();
                    tL.scale.setScalar(2.6);
                    tL.position.set(-9.5, 0, z);
                    const tR = tree.clone();
                    tR.scale.setScalar(2.6);
                    tR.position.set(9.5, 0, z - 3);
                    scene.add(tL, tR);
                }
            }
            if (banner) {
                for (let z = -22; z <= 2; z += 12) {
                    const bL = banner.clone();
                    bL.scale.setScalar(1.8);
                    bL.position.set(-6.8, 0, z);
                    const bR = banner.clone();
                    bR.scale.setScalar(1.8);
                    bR.position.set(6.8, 0, z);
                    scene.add(bL, bR);
                }
            }
            renderer.render(scene, camera);
        })();

        // Very gentle Steam showcase camera sway
        let raf = 0;
        const start = performance.now();
        let lastNow = start;
        const tick = (now) => {
            if (disposed) return;
            raf = requestAnimationFrame(tick);
            const dt = Math.min(0.05, (now - lastNow) / 1000);
            lastNow = now;
            for (const m of mixers) m.update(dt);
            const t = (now - start) / 1000;
            camera.position.x = Math.sin(t * 0.45) * 1.1;
            camera.position.y = 3.0 + Math.sin(t * 0.7) * 0.15;
            camera.lookAt(0, 1.0, -3.5);
            renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(tick);

        const onResize = () => {
            if (!el || disposed) return;
            const nw = el.clientWidth || 720;
            const nh = el.clientHeight || 360;
            camera.aspect = nw / Math.max(1, nh);
            camera.updateProjectionMatrix();
            renderer.setSize(nw, nh);
        };
        window.addEventListener('resize', onResize);

        return () => {
            disposed = true;
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', onResize);
            renderer.dispose();
        };
    }, [variant]);

    return <div ref={mountRef} className="w-full h-full" />;
}

/* ─────────────────────────────────────────────
   Space Quiz Hero Key Art (Using Real Sprites)
───────────────────────────────────────────── */
function SpaceHeroArt({ variant = 0 }) {
    const bgGradients = [
        'from-[#0f0a2c] via-[#1e1b4b] to-[#0c4a6e]',
        'from-[#1a0b2e] via-[#4c1d95] to-[#0f172a]',
        'from-[#020617] via-[#172554] to-[#164e63]',
        'from-[#1e1b4b] via-[#312e81] to-[#701a75]',
    ];
    return (
        <div className={`relative w-full h-full bg-gradient-to-br ${bgGradients[variant % bgGradients.length]} overflow-hidden`}>
            {/* Nebula Glows */}
            <div className="absolute -top-12 right-12 w-72 h-72 rounded-full bg-cyan-500/25 blur-3xl" />
            <div className="absolute bottom-4 left-1/4 w-64 h-64 rounded-full bg-fuchsia-500/25 blur-3xl" />

            {/* Starfield dots */}
            <div
                className="absolute inset-0 opacity-60"
                style={{
                    backgroundImage:
                        'radial-gradient(2px 2px at 14% 22%, #fff, transparent), radial-gradient(1.5px 1.5px at 38% 16%, #bae6fd, transparent), radial-gradient(2px 2px at 64% 28%, #fde68a, transparent), radial-gradient(1.5px 1.5px at 82% 18%, #fff, transparent), radial-gradient(2px 2px at 26% 62%, #fff, transparent), radial-gradient(2px 2px at 74% 58%, #7dd3fc, transparent)',
                }}
            />

            {/* Real Space Quiz Meteors */}
            <img
                src="/arcade/space-quiz/meteor1.png"
                alt=""
                className="absolute top-6 left-[22%] w-14 sm:w-16 drop-shadow-[0_0_18px_rgba(56,189,248,0.65)] -rotate-12"
            />
            <img
                src="/arcade/space-quiz/meteor2.png"
                alt=""
                className="absolute top-10 right-[26%] w-16 sm:w-20 drop-shadow-[0_0_20px_rgba(52,211,153,0.65)] rotate-12"
            />
            <img
                src="/arcade/space-quiz/meteor3.png"
                alt=""
                className="absolute top-24 right-[10%] w-12 sm:w-14 drop-shadow-[0_0_16px_rgba(251,191,36,0.65)]"
            />

            {/* Laser Beams */}
            <img
                src="/arcade/space-quiz/laserBlue01.png"
                alt=""
                className="absolute top-[28%] left-[52%] h-12 drop-shadow-[0_0_14px_#38bdf8] rotate-6"
            />
            <img
                src="/arcade/space-quiz/laserRed01.png"
                alt=""
                className="absolute top-[36%] left-[38%] h-10 drop-shadow-[0_0_14px_#fb7185] -rotate-12"
            />

            {/* Hero Starships */}
            <div className="absolute bottom-[24%] left-[50%] -translate-x-1/2 flex items-center gap-10">
                <img
                    src="/arcade/space-quiz/playerShip1_blue.png"
                    alt=""
                    className="w-20 sm:w-24 drop-shadow-[0_0_28px_rgba(56,189,248,0.9)] -rotate-6"
                />
                <img
                    src="/arcade/space-quiz/playerShip1_red.png"
                    alt=""
                    className="w-16 sm:w-20 drop-shadow-[0_0_24px_rgba(251,113,133,0.85)] rotate-12 translate-y-3"
                />
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────
   Live Animated 3D Three.js Horror Banner for STAIRWELL 404
   (Real-time stairwell camera dolly, swaying caged bulbs, flickering doorway & ghost glimpse)
───────────────────────────────────────────── */
function Stairwell404HeroArt({ variant = 0 }) {
    const mountRef = useRef(null);
    const floorLabels = ['REC ● FLOOR 01 / 10', 'REC ● FLOOR 14 / 20', 'REC ● FLOOR 29 / 30', 'REC ● SPECTATOR CAM'];

    useEffect(() => {
        const el = mountRef.current;
        if (!el) return;

        const w = el.clientWidth || 720;
        const h = el.clientHeight || 310;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(w, h);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;
        el.innerHTML = '';
        el.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x040507);
        scene.fog = new THREE.FogExp2(0x040507, 0.062);

        const camera = new THREE.PerspectiveCamera(64, w / Math.max(1, h), 0.1, 45);
        camera.rotation.order = 'YXZ';

        scene.add(new THREE.HemisphereLight(0x64748b, 0x16171f, 0.55));
        scene.add(new THREE.AmbientLight(0x282d3a, 0.45));

        const spot = new THREE.SpotLight(0xffe9c7, 10.5, 24, Math.PI / 3.8, 0.65, 1.25);
        const spotTarget = new THREE.Object3D();
        scene.add(spot, spotTarget);
        spot.target = spotTarget;

        const chamber = buildStairwellChamber({ isMobile: false });
        scene.add(chamber.group);

        const floorNums = [1, 14, 29, 7];
        const totalFloors = [10, 20, 30, 20];
        const fNum = floorNums[variant % 4];
        const fTot = totalFloors[variant % 4];

        chamber.stencilMat.map = createFloorStencilTexture(fNum, fTot);
        chamber.stencilMat.needsUpdate = true;

        const demoChoices = [
            { text: 'ก. ราชการส่วนกลาง' },
            { text: 'ข. 3 ส่วนหลัก' },
            { text: 'ค. 5 ส่วนงาน' },
            { text: 'ง. ส่วนท้องถิ่น' },
        ];
        chamber.paperMat.map = createQuestionPaperTexture(
            fNum,
            fTot,
            { subject: 'คลังข้อสอบ D1', question_text: 'จงเลือกทางแยกที่ถูกต้องเพื่อขึ้นสู่ชั้นถัดไป อย่าเดินเข้าช่องที่ผิด...' },
            demoChoices
        );
        chamber.paperMat.needsUpdate = true;

        chamber.doors.forEach((d, idx) => {
            d.plaqueMat.map = createDoorPlaqueTexture(idx + 1, demoChoices[idx].text);
            d.plaqueMat.needsUpdate = true;
        });

        let raf = 0;
        const start = performance.now();

        const animate = (now) => {
            raf = requestAnimationFrame(animate);
            const t = (now - start) * 0.001;

            // Slow eerie camera creep up the stairs & panning across the 4 dark corridors
            const cycle = (Math.sin(t * 0.35) + 1) * 0.5; // 0..1 smooth loop
            const camZ = variant === 3 ? -0.8 - cycle * 2.2 : 6.8 - cycle * 6.4;
            const camY = (camZ > 2.6 ? ((10.2 - camZ) / 7.6) * 3.2 : 3.2) + 1.65 + Math.sin(t * 2.4) * 0.04;
            const camX = Math.sin(t * 0.45 + variant) * (camZ < 2.2 ? 1.45 : 0.25);

            camera.position.set(camX, camY, camZ);
            camera.rotation.y = Math.sin(t * 0.55 + variant) * 0.28;
            camera.rotation.x = camZ > 2.6 ? 0.12 : 0.02;

            spot.position.copy(camera.position);
            const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
            spotTarget.position.copy(camera.position).addScaledVector(dir, 8);
            spotTarget.updateMatrixWorld();

            // Flicker stairwell bulb & sway center horror lamp
            const flk = Math.sin(now * 0.019) * Math.sin(now * 0.051);
            chamber.stairBulb.intensity = flk > 0.85 ? 0.3 : 2.6 + Math.sin(now * 0.005) * 0.3;
            if (chamber.landingBulbFixture) {
                chamber.landingBulbFixture.rotation.z = Math.sin(t * 1.4) * 0.07;
            }
            if (chamber.dustParticles) {
                chamber.dustParticles.rotation.y += 0.0005;
            }

            // Brief ghostly face flash deep inside tunnel #2 every ~5 seconds!
            const ghostBeat = t % 5.2;
            const showGhost = ghostBeat > 4.45 && ghostBeat < 4.82 && Math.sin(now * 0.07) > -0.2;
            chamber.entityMesh.visible = showGhost;
            if (showGhost) {
                chamber.entityMesh.position.set(-1.5, 4.95, -7.2 + (ghostBeat - 4.45) * 3.2);
                chamber.entityMesh.lookAt(camera.position);
            }

            renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(animate);

        return () => {
            cancelAnimationFrame(raf);
            renderer.dispose();
        };
    }, [variant]);

    return (
        <div className="relative w-full h-full overflow-hidden bg-[#050507]">
            <div ref={mountRef} className="w-full h-full" />

            {/* Subtle VHS bodycam scanlines */}
            <div
                className="absolute inset-0 pointer-events-none opacity-25"
                style={{
                    backgroundImage:
                        'repeating-linear-gradient(0deg, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 1px, transparent 2px, transparent 4px)',
                }}
            />

            {/* Top-left REC horror bodycam stamp */}
            <div className="absolute top-3.5 left-4 flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/65 border border-red-600/50 backdrop-blur-sm pointer-events-none">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                <span className="font-mono text-[11px] sm:text-xs font-black tracking-[0.18em] text-red-300">
                    {floorLabels[variant % 4]}
                </span>
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────
   Steam Store Featured Banner (Pure Showcase, No Action Buttons)
───────────────────────────────────────────── */
const FEATURED_GAMES = [
    {
        id: 'number-series',
        title: 'อนุกรม (Number Series Arena)',
        logoTop: 'NUMBER SERIES',
        logoMain: 'อนุกรม ก.พ.',
        ribbonText: 'NEW MATH ARENA',
        ribbonColor: 'bg-emerald-600',
        ratingLine: 'โจทย์อนุกรมจริงจากคลัง D1 • เครื่องคิดเลขในตัว',
        trendTitle: 'ฝึกคิดความถี่อนุกรม ก.พ.!',
        trendSub: 'โหมด 10 / 20 / 30 ข้อ • แข่งกับบอท & เพื่อน • สกอร์บอร์ด',
        priceBadge: 'เล่นฟรี',
        thumbs: [
            { label: 'โหมด 10 ข้อ', grad: 'from-emerald-900 via-teal-900 to-cyan-900' },
            { label: 'โหมด 20 ข้อ', grad: 'from-teal-900 via-emerald-800 to-slate-900' },
            { label: 'โหมด 30 ข้อ', grad: 'from-cyan-950 via-teal-900 to-emerald-950' },
            { label: 'เครื่องคิดเลข + บอท', grad: 'from-slate-900 via-emerald-900 to-teal-950' },
        ],
    },
    {
        id: 'scp-087',
        title: 'STAIRWELL 404: บันไดมรณะขึ้นชั้น',
        logoTop: 'STAIRWELL 404',
        logoMain: 'บันไดมรณะขึ้นชั้น',
        ribbonText: 'NEW HORROR 3D',
        ribbonColor: 'bg-red-700',
        ratingLine: '',
        trendTitle: 'เกมสยองขวัญใหม่ล่าสุด!',
        trendSub: 'ยิ่งเดินยิ่งมืด • ผีหลอกตายทันที • 1-4P Spectator',
        priceBadge: 'เล่นฟรี',
        thumbs: [
            { label: '10 ทางแยก', grad: 'from-zinc-900 via-red-950 to-rose-900' },
            { label: '20 ทางแยก', grad: 'from-stone-900 via-red-900 to-zinc-950' },
            { label: '30 ทางแยกนรก', grad: 'from-black via-rose-950 to-red-800' },
            { label: '1-4P Spectator', grad: 'from-zinc-900 via-amber-950 to-red-950' },
        ],
    },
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
        }, 8000);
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
            {/* Steam Main Featured Container */}
            <div className="relative flex flex-col lg:flex-row rounded-2xl overflow-hidden bg-[#121a24] border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
                {/* Left 65%: Widescreen Hero Key Art + Steam Bottom Title Strip */}
                <div className="relative w-full lg:w-[65%] h-56 sm:h-72 lg:h-[310px] bg-slate-950 overflow-hidden shrink-0">
                    {game.id === 'number-series' ? (
                        <NumberSeriesHeroArt variant={thumbHover} />
                    ) : game.id === 'scp-087' ? (
                        <Stairwell404HeroArt variant={thumbHover} />
                    ) : game.id === 'kart-rally' ? (
                        <Kart3DHeroArt variant={thumbHover} />
                    ) : (
                        <SpaceHeroArt variant={thumbHover} />
                    )}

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

                {/* Right 35%: Steam Dark Info & 2x2 Thumbnail Panel (No Action Buttons) */}
                <div className="w-full lg:w-[35%] bg-gradient-to-b from-[#172230] to-[#0f1722] p-4 sm:p-5 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-white/10">
                    <div>
                        <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                            {game.title}
                        </h2>
                        {game.ratingLine && (
                            <p className="text-[#66c0f4] text-xs sm:text-sm font-bold mt-1">
                                {game.ratingLine}
                            </p>
                        )}

                        {/* Steam 2x2 Screenshot Preview Grid */}
                        <div className="grid grid-cols-2 gap-2 mt-3.5">
                            {game.thumbs.map((th, idx) => (
                                <div
                                    key={th.label}
                                    onMouseEnter={() => setThumbHover(idx)}
                                    onClick={() => setThumbHover(idx)}
                                    className={`relative h-16 sm:h-[72px] rounded-md overflow-hidden bg-gradient-to-br ${th.grad} cursor-pointer transition-all ${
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

                    {/* Steam Bottom Trend & Free Badge */}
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
