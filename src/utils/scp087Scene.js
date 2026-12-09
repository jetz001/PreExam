import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * STAIRWELL 404 — Deep Psychological Horror Scene Builder
 * - Gritty stained concrete ascending stairwell with scratched horror wall warnings
 * - 4 OPEN DARK CORRIDOR TUNNELS you physically walk into (getting darker the deeper you go!)
 * - Terrifying uncanny horror entity emerging from the pitch-black abyss on wrong corridor
 * - Rigged human survivor (.glb skeletal Idle/Walk/Run) re-textured in dark urban horror civilian attire (no military camo)
 */

const WORKER_GLB_URLS = [
    '/arcade/stairwell-404/workers/worker-1.glb',
    '/arcade/stairwell-404/workers/worker-2.glb',
    '/arcade/stairwell-404/workers/worker-3.glb',
    '/arcade/stairwell-404/workers/worker-4.glb',
];
const workerCache = new Map();

function loadWorkerTemplate(index) {
    const safeIdx = ((index % WORKER_GLB_URLS.length) + WORKER_GLB_URLS.length) % WORKER_GLB_URLS.length;
    if (!workerCache.has(safeIdx)) {
        const loader = new GLTFLoader();
        workerCache.set(
            safeIdx,
            new Promise((resolve) => {
                loader.load(
                    WORKER_GLB_URLS[safeIdx],
                    (gltf) => resolve(gltf),
                    undefined,
                    () => resolve(null)
                );
            })
        );
    }
    return workerCache.get(safeIdx);
}

export const GHOST_GLB_URLS = [
    '/arcade/stairwell-404/ghosts/ghost-1.glb',
    '/arcade/stairwell-404/ghosts/ghost-2.glb',
    '/arcade/stairwell-404/ghosts/ghost-3.glb',
    '/arcade/stairwell-404/ghosts/ghost-5.glb',
];

const ghostCache = new Map();

export function loadGhostModelByIndex(index) {
    const safeIdx = ((index % GHOST_GLB_URLS.length) + GHOST_GLB_URLS.length) % GHOST_GLB_URLS.length;
    if (!ghostCache.has(safeIdx)) {
        const loader = new GLTFLoader();
        const promise = new Promise((resolve) => {
            loader.load(
                GHOST_GLB_URLS[safeIdx],
                (gltf) => resolve({ gltf, index: safeIdx }),
                undefined,
                () => resolve(null)
            );
        });
        ghostCache.set(safeIdx, promise);
    }
    return ghostCache.get(safeIdx);
}

/**
 * Creates a reusable 3D Horror Ghost Rush controller that swaps between 5 distinct GLB ghosts,
 * auto-normalizes bounding-box height to ~1.95m grounded on the floor, plays embedded animations,
 * and drives a violent strobing corridor horror light as the ghost sprints toward the player.
 */
export function createHorrorGhostController(scene) {
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);

    // Strobing corridor horror light (flashes ON/OFF to reveal the sprinting 3D ghost!)
    const strobeLight = new THREE.PointLight(0xffffff, 0, 18, 1.0);
    scene.add(strobeLight);

    // Eerie crimson fill light right on the ghost's face during flashes
    const ghostFaceLight = new THREE.PointLight(0xff2222, 0, 9, 1.0);
    scene.add(ghostFaceLight);

    // Map of index -> { wrapperGroup, mixer } for INSTANT zero-delay switching!
    const readyGhosts = new Map();
    const state = {
        activeIndex: -1,
        activeMixer: null,
    };

    const buildNormalizedGhost = (gltf, index) => {
        const wrapper = new THREE.Group();
        const model = SkeletonUtils.clone(gltf.scene);

        const nightmareTints = [0xd4cec3, 0xb8afa3, 0x8f7a7c, 0xc9c2b6, 0xa86468];
        const tint = nightmareTints[index % nightmareTints.length];
        model.traverse((node) => {
            if (node.isMesh) {
                node.frustumCulled = false;
                const oldMat = node.material;
                node.material = new THREE.MeshStandardMaterial({
                    map: oldMat?.map || null,
                    color: new THREE.Color(tint),
                    roughness: 0.78,
                    metalness: 0.08,
                    emissive: new THREE.Color(0x280709),
                    emissiveIntensity: 0.75,
                    side: THREE.DoubleSide,
                });
            }
        });

        // Start animation FIRST so SkinnedMesh pose is evaluated before Box3 measurement
        let mixer = null;
        if (gltf.animations && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            const clip =
                gltf.animations.find((c) => /run|crawl|attack|sprint|walk/i.test(c.name)) ||
                gltf.animations[0];
            const action = mixer.clipAction(clip);
            action.setEffectiveTimeScale(1.7);
            action.play();
            mixer.update(0.05);
        }

        // CRITICAL: updateMatrixWorld(true) BEFORE & AFTER scaling so Box3 never uses stale 100x Mixamo coordinates!
        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.01);
        const isUpright = rawSize.y >= rawSize.x * 0.55;
        const targetHeight = isUpright ? 2.15 : 1.45;
        const scale = targetHeight / maxDim;

        // Slightly stretch vertically & narrow horizontally for distorted horror silhouette
        model.scale.set(scale * 0.88, scale * 1.12, scale * 0.92);
        model.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        model.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
        model.updateMatrixWorld(true);

        wrapper.add(model);
        wrapper.visible = false;
        root.add(wrapper);
        readyGhosts.set(index, { wrapper, mixer });
    };

    // Preload ALL 4 pure horror ghosts in background (smallest first)
    [0, 1, 2, 3].forEach((idx) => {
        loadGhostModelByIndex(idx).then((res) => {
            if (res && res.gltf?.scene && !readyGhosts.has(idx)) {
                buildNormalizedGhost(res.gltf, idx);
            }
        });
    });

    // Synchronously activate a ready 3D ghost on Frame 1 (ZERO network wait!)
    const activateRandomGhost = () => {
        readyGhosts.forEach((entry) => {
            entry.wrapper.visible = false;
        });
        const keys = Array.from(readyGhosts.keys());
        if (keys.length === 0) {
            state.activeIndex = -1;
            state.activeMixer = null;
            return false;
        }
        const chosenIdx = keys[Math.floor(Math.random() * keys.length)];
        const entry = readyGhosts.get(chosenIdx);
        entry.wrapper.visible = true;
        state.activeIndex = chosenIdx;
        state.activeMixer = entry.mixer;
        return true;
    };

    return {
        root,
        strobeLight,
        ghostFaceLight,
        activateRandomGhost,
        has3DModel: () => state.activeIndex >= 0 && readyGhosts.has(state.activeIndex),
        updateMixer: (dt) => {
            if (state.activeMixer) state.activeMixer.update(dt);
        },
        hide: () => {
            root.visible = false;
            strobeLight.intensity = 0;
            ghostFaceLight.intensity = 0;
        },
    };
}

function loadSurvivorTemplate() {
    if (!survivorPromise) {
        const loader = new GLTFLoader();
        survivorPromise = new Promise((resolve) => {
            loader.load(
                SURVIVOR_GLB_URL,
                (gltf) => resolve(gltf),
                undefined,
                () => resolve(null)
            );
        });
    }
    return survivorPromise;
}

export const FLOOR_LAYOUT = {
    STAIR_START_Z: 10.2,
    STAIR_END_Z: 2.6,
    STAIR_STEPS: 16,
    LANDING_Y: 3.2,
    LANDING_MIN_X: -6.4,
    LANDING_MAX_X: 6.4,
    LANDING_MIN_Z: -5.3,
    LANDING_MAX_Z: 2.6,
    STAIR_HALF_WIDTH: 1.9,
    PLAYER_EYE_HEIGHT: 1.68,
    DOOR_Z: -5.45,
    TUNNEL_END_Z: -11.4,
    TUNNEL_TRIGGER_Z: -7.45,
    TUNNEL_HALF_W: 0.94,
    DOOR_XS: [-4.5, -1.5, 1.5, 4.5],
    PAPER_POS: new THREE.Vector3(-4.15, 4.95, 2.3),
};

export function getFloorElevationAt(x, z) {
    if (z <= FLOOR_LAYOUT.STAIR_END_Z) return FLOOR_LAYOUT.LANDING_Y;
    if (z >= FLOOR_LAYOUT.STAIR_START_Z) return 0;
    const t = (FLOOR_LAYOUT.STAIR_START_Z - z) / (FLOOR_LAYOUT.STAIR_START_Z - FLOOR_LAYOUT.STAIR_END_Z);
    return Math.max(0, Math.min(FLOOR_LAYOUT.LANDING_Y, t * FLOOR_LAYOUT.LANDING_Y));
}

/**
 * Returns which tunnel index (0..3) the player is currently aligned with, or -1.
 */
export function getTunnelIndexAt(x, z) {
    if (z > FLOOR_LAYOUT.DOOR_Z + 0.35) return -1;
    for (let i = 0; i < FLOOR_LAYOUT.DOOR_XS.length; i++) {
        if (Math.abs(x - FLOOR_LAYOUT.DOOR_XS[i]) <= FLOOR_LAYOUT.TUNNEL_HALF_W + 0.12) {
            return i;
        }
    }
    return -1;
}

export function clampPlayerPosition(x, z) {
    // 1. On ascending staircase
    if (z > FLOOR_LAYOUT.STAIR_END_Z) {
        const clampedX = Math.max(-FLOOR_LAYOUT.STAIR_HALF_WIDTH + 0.35, Math.min(FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.35, x));
        const clampedZ = Math.min(FLOOR_LAYOUT.STAIR_START_Z - 0.25, z);
        return { x: clampedX, z: clampedZ };
    }

    // 2. Inside one of the 4 dark walk-in corridors (z < DOOR_Z + 0.1)
    if (z < FLOOR_LAYOUT.LANDING_MIN_Z) {
        let nearestIdx = -1;
        let nearestDist = 99;
        FLOOR_LAYOUT.DOOR_XS.forEach((dx, idx) => {
            const d = Math.abs(x - dx);
            if (d < nearestDist) {
                nearestDist = d;
                nearestIdx = idx;
            }
        });

        // Smooth doorway funnel assist so mobile players never snag on tunnel corners!
        if (nearestIdx >= 0 && nearestDist <= 1.25) {
            const cx = FLOOR_LAYOUT.DOOR_XS[nearestIdx];
            const nudgedX = nearestDist > FLOOR_LAYOUT.TUNNEL_HALF_W - 0.15
                ? cx + Math.sign(x - cx) * (FLOOR_LAYOUT.TUNNEL_HALF_W - 0.18)
                : x;
            const clampedX = Math.max(cx - FLOOR_LAYOUT.TUNNEL_HALF_W + 0.22, Math.min(cx + FLOOR_LAYOUT.TUNNEL_HALF_W - 0.22, nudgedX));
            const clampedZ = Math.max(FLOOR_LAYOUT.TUNNEL_END_Z + 0.6, z);
            return { x: clampedX, z: clampedZ };
        }
        // Blocked by wall between tunnel openings
        const clampedX = Math.max(FLOOR_LAYOUT.LANDING_MIN_X + 0.45, Math.min(FLOOR_LAYOUT.LANDING_MAX_X - 0.45, x));
        return { x: clampedX, z: FLOOR_LAYOUT.LANDING_MIN_Z };
    }

    // 3. On landing chamber
    const clampedX = Math.max(FLOOR_LAYOUT.LANDING_MIN_X + 0.45, Math.min(FLOOR_LAYOUT.LANDING_MAX_X - 0.45, x));
    return { x: clampedX, z };
}

function createHorrorConcreteTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Visible weathered asylum concrete (readable under Three.js physical lighting)
    ctx.fillStyle = '#565b66';
    ctx.fillRect(0, 0, 512, 512);

    // Coarse distressed concrete grain
    for (let i = 0; i < 9000; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const v = 64 + Math.floor(Math.random() * 44);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
        ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }

    // Mold & damp black leaks from ceiling
    for (let i = 0; i < 32; i++) {
        const x = Math.random() * 512;
        const w = 8 + Math.random() * 28;
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, 'rgba(5, 6, 8, 0.72)');
        grad.addColorStop(0.45, 'rgba(18, 16, 14, 0.25)');
        grad.addColorStop(1, 'rgba(4, 5, 7, 0.65)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, w, 512);
    }

    // Subtle dried rust/blood stains
    for (let i = 0; i < 8; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const r = 18 + Math.random() * 44;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, 'rgba(78, 14, 14, 0.28)');
        g.addColorStop(1, 'rgba(78, 14, 14, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Cracks
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = 1.6;
    for (let c = 0; c < 10; c++) {
        ctx.beginPath();
        let cx = Math.random() * 512;
        let cy = Math.random() * 512;
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 8; s++) {
            cx += (Math.random() - 0.5) * 44;
            cy += Math.random() * 34;
            ctx.lineTo(cx, cy);
        }
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Custom dark horror civilian outfit texture replacing military camo on Soldier.glb!
 */
function createCivilianSurvivorTexture(accentHex = '#38bdf8') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Dark charcoal urban hoodie / raincoat fabric base (replaces military camo completely)
    ctx.fillStyle = '#1b1d22';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle woven fabric texture & grime
    for (let i = 0; i < 6000; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const v = 18 + Math.floor(Math.random() * 24);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
        ctx.fillRect(x, y, 2, 2);
    }

    // Subtle dark seam lines & muted survivor accent stripe
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
    }

    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, 210, 512, 26);
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function wrapThaiText(ctx, text, maxWidth) {
    const lines = [];
    const paragraphs = String(text || '').split('\n');
    for (const para of paragraphs) {
        let current = '';
        for (let i = 0; i < para.length; i++) {
            const ch = para[i];
            const test = current + ch;
            if (ctx.measureText(test).width > maxWidth && current.length > 0) {
                lines.push(current);
                current = ch;
            } else {
                current = test;
            }
        }
        if (current) lines.push(current);
    }
    return lines;
}

export function createQuestionPaperTexture(floorNum, totalFloors, question, doorChoices) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ddd2b7';
    ctx.fillRect(0, 0, 1024, 1024);

    const vig = ctx.createRadialGradient(512, 512, 240, 512, 512, 680);
    vig.addColorStop(0, 'rgba(221, 210, 183, 0)');
    vig.addColorStop(1, 'rgba(42, 30, 18, 0.65)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 1024, 1024);

    // Blood fingerprint smudge
    const b = ctx.createRadialGradient(890, 880, 10, 890, 880, 125);
    b.addColorStop(0, 'rgba(115, 10, 10, 0.45)');
    b.addColorStop(1, 'rgba(115, 10, 10, 0)');
    ctx.fillStyle = b;
    ctx.fillRect(750, 740, 274, 274);

    // Masking tape
    ctx.save();
    ctx.fillStyle = 'rgba(185, 170, 128, 0.9)';
    ctx.translate(105, 42);
    ctx.rotate(-0.22);
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(185, 170, 128, 0.9)';
    ctx.translate(919, 42);
    ctx.rotate(0.22);
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

    ctx.fillStyle = '#7f1d1d';
    ctx.font = 'bold 38px "Sarabun", "Prompt", sans-serif';
    ctx.fillText(`STAIRWELL 404 // ทางแยกที่ ${floorNum} จาก ${totalFloors}`, 68, 118);

    ctx.fillStyle = '#3f362c';
    ctx.font = 'bold 26px "Sarabun", "Prompt", sans-serif';
    ctx.fillText(`หมวด: ${question?.subject || 'คลังข้อสอบ D1'}`, 68, 162);

    ctx.strokeStyle = '#5c4b3b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(68, 184);
    ctx.lineTo(956, 184);
    ctx.stroke();

    ctx.fillStyle = '#111111';
    ctx.font = 'bold 34px "Sarabun", "Prompt", sans-serif';
    const qLines = wrapThaiText(ctx, question?.question_text || 'กำลังโหลดคำถาม...', 880).slice(0, 7);
    let y = 240;
    for (const line of qLines) {
        ctx.fillText(line, 68, y);
        y += 46;
    }

    y = Math.max(y + 16, 540);
    ctx.strokeStyle = 'rgba(92, 75, 59, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(68, y);
    ctx.lineTo(956, y);
    ctx.stroke();
    y += 48;

    ctx.font = 'bold 30px "Sarabun", "Prompt", sans-serif';
    doorChoices.forEach((choice, idx) => {
        ctx.fillStyle = '#7f1d1d';
        ctx.fillText(`ทางแยก ${idx + 1}:`, 68, y);
        ctx.fillStyle = '#18181b';
        const cLines = wrapThaiText(ctx, choice.text, 700).slice(0, 2);
        cLines.forEach((cl, li) => {
            ctx.fillText(cl, 232, y + li * 36);
        });
        y += cLines.length > 1 ? 86 : 64;
    });

    ctx.fillStyle = '#7f1d1d';
    ctx.font = 'bold 26px "Sarabun", "Prompt", sans-serif';
    ctx.fillText('⚠ เดินเข้าช่องทางที่ถูก  |  เดินเข้าผิด = ตายในความมืด', 68, 972);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function createDoorPlaqueTexture(doorNumber, choiceText) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#120709';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(12, 12, 488, 66);

    ctx.fillStyle = '#fef2f2';
    ctx.font = 'bold 42px "Sarabun", "Prompt", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ทางแยก ${doorNumber}`, 256, 59);

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 30px "Sarabun", "Prompt", sans-serif';
    const lines = wrapThaiText(ctx, choiceText, 450).slice(0, 3);
    lines.forEach((line, i) => {
        ctx.fillText(line, 256, 124 + i * 40);
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function createFloorStencilTexture(floorNum, totalFloors) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.92)';
    ctx.font = 'bold 76px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`FLOOR ${String(floorNum).padStart(2, '0')}`, 256, 114);

    ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
    ctx.font = 'bold 32px "Sarabun", sans-serif';
    ctx.fillText(`อย่าหันหลังกลับ • เหลืออีก ${totalFloors - floorNum + 1} ชั้น`, 256, 174);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Genuinely terrifying uncanny horror entity texture (gaunt pale face, bloodshot hollow eyes,
 * unhinged jaw, dark abyssal tendrils — inspired by analog horror & Japanese ghost horror).
 */
export function createScpEntityTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 640);

    // Pitch-black shadow aura & dripping hair/tendrils
    const aura = ctx.createRadialGradient(256, 280, 60, 256, 310, 270);
    aura.addColorStop(0, 'rgba(0,0,0,0.96)');
    aura.addColorStop(0.7, 'rgba(8,0,0,0.85)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, 512, 640);

    // Long tangled black hair / tendrils framing gaunt head
    ctx.strokeStyle = '#050506';
    for (let i = 0; i < 42; i++) {
        ctx.lineWidth = 4 + Math.random() * 9;
        ctx.beginPath();
        const sx = 95 + Math.random() * 322;
        const sy = 50 + Math.random() * 140;
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + (Math.random() - 0.5) * 90, sy + 210, sx + (Math.random() - 0.5) * 65, 580 + Math.random() * 50);
        ctx.stroke();
    }

    // Corpse-pale hollow skull-like face
    const faceGrad = ctx.createRadialGradient(256, 255, 22, 256, 290, 175);
    faceGrad.addColorStop(0, '#dcd8cf');
    faceGrad.addColorStop(0.55, '#9d9890');
    faceGrad.addColorStop(0.86, '#383432');
    faceGrad.addColorStop(1, 'rgba(10,8,8,0)');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.moveTo(120, 210);
    ctx.bezierCurveTo(118, 70, 394, 70, 392, 210);
    ctx.bezierCurveTo(388, 355, 340, 495, 256, 520);
    ctx.bezierCurveTo(172, 495, 124, 355, 120, 210);
    ctx.fill();

    // Sunken bruised cheekbones & eye hollows
    const drawSocket = (cx, cy, tilt) => {
        const sg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 62);
        sg.addColorStop(0, '#020202');
        sg.addColorStop(0.65, 'rgba(20, 6, 8, 0.92)');
        sg.addColorStop(1, 'rgba(20, 6, 8, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 52, 64, tilt, 0, Math.PI * 2);
        ctx.fill();

        // Uncanny tiny staring bloodshot pupil
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(cx, cy + 2, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy + 2, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Dark tear / blood streak down cheek
        const tear = ctx.createLinearGradient(cx, cy + 30, cx, cy + 150);
        tear.addColorStop(0, 'rgba(18, 2, 4, 0.85)');
        tear.addColorStop(1, 'rgba(18, 2, 4, 0)');
        ctx.fillStyle = tear;
        ctx.fillRect(cx - 8, cy + 30, 16, 115);
    };
    drawSocket(186, 232, -0.14);
    drawSocket(326, 232, 0.14);

    // Skeletal nasal cavities
    ctx.fillStyle = '#090707';
    ctx.beginPath();
    ctx.ellipse(244, 305, 8, 17, -0.18, 0, Math.PI * 2);
    ctx.ellipse(268, 305, 8, 17, 0.18, 0, Math.PI * 2);
    ctx.fill();

    // Unhinged screaming jaw stretching unnaturally wide
    const mouthGrad = ctx.createRadialGradient(256, 412, 15, 256, 412, 95);
    mouthGrad.addColorStop(0, '#000000');
    mouthGrad.addColorStop(0.75, '#1c0305');
    mouthGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = mouthGrad;
    ctx.beginPath();
    ctx.ellipse(256, 418, 66, 98, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sharp irregular pale teeth
    ctx.fillStyle = '#d6d3c9';
    for (let i = -4; i <= 4; i++) {
        const tx = 256 + i * 13;
        const hTop = 18 + (Math.abs(i) % 2) * 8;
        ctx.beginPath();
        ctx.moveTo(tx - 5, 326);
        ctx.lineTo(tx, 326 + hTop);
        ctx.lineTo(tx + 5, 326);
        ctx.fill();

        const hBot = 16 + ((Math.abs(i) + 1) % 2) * 8;
        ctx.beginPath();
        ctx.moveTo(tx - 5, 504);
        ctx.lineTo(tx, 504 - hBot);
        ctx.lineTo(tx + 5, 504);
        ctx.fill();
    }

    // Cracked skin veins across forehead
    ctx.strokeStyle = 'rgba(30, 6, 8, 0.55)';
    ctx.lineWidth = 2;
    for (let v = 0; v < 7; v++) {
        ctx.beginPath();
        let vx = 160 + v * 32;
        let vy = 115 + Math.random() * 25;
        ctx.moveTo(vx, vy);
        for (let k = 0; k < 4; k++) {
            vx += (Math.random() - 0.5) * 24;
            vy += 18 + Math.random() * 14;
            ctx.lineTo(vx, vy);
        }
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createHangingBulbFixture(cordLen, bulbColorHex, lightColorHex, intensity, distance) {
    const fixture = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7, metalness: 0.8 });
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, cordLen, 6), ironMat);
    cord.position.y = -cordLen / 2;
    fixture.add(cord);

    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 12, 1, true), ironMat);
    shade.position.y = -cordLen;
    fixture.add(shade);

    const bulbMat = new THREE.MeshBasicMaterial({ color: bulbColorHex });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), bulbMat);
    bulb.position.y = -cordLen - 0.08;
    fixture.add(bulb);

    const cage = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.09, 0.22, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x27272a, wireframe: true })
    );
    cage.position.y = -cordLen - 0.09;
    fixture.add(cage);

    const light = new THREE.PointLight(lightColorHex, intensity, distance, 1.0);
    light.position.y = -cordLen - 0.16;
    fixture.add(light);

    return { fixture, light, bulbMat };
}

export function buildStairwellChamber({ isMobile = false } = {}) {
    const group = new THREE.Group();
    const concreteTex = createHorrorConcreteTexture();

    // Use lightweight Lambert shading on mobile GPUs for 3-5x higher FPS
    const MatClass = isMobile ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
    const wallMat = new MatClass({
        map: concreteTex,
        ...(isMobile ? {} : { roughness: 0.92, metalness: 0.05 }),
    });
    const darkTunnelMat = new MatClass({
        map: concreteTex,
        color: 0x3f3f46,
        ...(isMobile ? {} : { roughness: 0.96, metalness: 0.02 }),
    });
    const floorMat = new MatClass({
        map: concreteTex,
        color: 0x71717a,
        ...(isMobile ? {} : { roughness: 0.94, metalness: 0.05 }),
    });
    const railMat = new MatClass({
        color: 0x27272a,
        ...(isMobile ? {} : { roughness: 0.6, metalness: 0.78 }),
    });

    // ─── 1. ASCENDING STAIRCASE ───
    const steps = FLOOR_LAYOUT.STAIR_STEPS;
    const totalDepth = FLOOR_LAYOUT.STAIR_START_Z - FLOOR_LAYOUT.STAIR_END_Z;
    const stepDepth = totalDepth / steps;
    const stepRise = FLOOR_LAYOUT.LANDING_Y / steps;
    const stairWidth = FLOOR_LAYOUT.STAIR_HALF_WIDTH * 2;
    const stepEdgeMat = new THREE.MeshBasicMaterial({ color: 0x78350f });

    for (let i = 0; i < steps; i++) {
        const y = (i + 0.5) * stepRise;
        const z = FLOOR_LAYOUT.STAIR_START_Z - (i + 0.5) * stepDepth;
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(stairWidth, stepRise, stepDepth + 0.06), floorMat);
        stepMesh.position.set(0, y, z);
        group.add(stepMesh);

        const nosing = new THREE.Mesh(new THREE.BoxGeometry(stairWidth - 0.2, 0.022, 0.045), stepEdgeMat);
        nosing.position.set(0, y + stepRise / 2 + 0.004, z + stepDepth / 2);
        group.add(nosing);
    }

    const bottomPad = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.4, 0.3, 3.2), floorMat);
    bottomPad.position.set(0, -0.15, FLOOR_LAYOUT.STAIR_START_Z + 1.4);
    group.add(bottomPad);

    const behindWall = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.6, 5.2, 0.4), wallMat);
    behindWall.position.set(0, 2.4, FLOOR_LAYOUT.STAIR_START_Z + 2.8);
    group.add(behindWall);

    // Non-overlapping stairwell walls (zero Z-fighting)
    const stairWallLen = totalDepth + 2.6;
    const stairLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.6, stairWallLen), wallMat);
    stairLeftWall.position.set(-FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.2, 4.1, FLOOR_LAYOUT.STAIR_END_Z + 0.22 + stairWallLen / 2);
    group.add(stairLeftWall);

    const stairRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.6, stairWallLen), wallMat);
    stairRightWall.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH + 0.2, 4.1, FLOOR_LAYOUT.STAIR_END_Z + 0.22 + stairWallLen / 2);
    group.add(stairRightWall);

    const stairCeiling = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.1, 0.4, stairWallLen + 0.6), wallMat);
    stairCeiling.position.set(0, 6.2, FLOOR_LAYOUT.STAIR_END_Z + 0.4 + stairWallLen / 2);
    stairCeiling.rotation.x = Math.atan2(FLOOR_LAYOUT.LANDING_Y, totalDepth);
    group.add(stairCeiling);

    const railLen = Math.hypot(totalDepth, FLOOR_LAYOUT.LANDING_Y);
    const railAngle = Math.atan2(FLOOR_LAYOUT.LANDING_Y, totalDepth);
    [-1, 1].forEach((side) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, railLen, 8), railMat);
        rail.rotation.x = Math.PI / 2 - railAngle;
        rail.position.set(
            side * (FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.12),
            FLOOR_LAYOUT.LANDING_Y / 2 + 1.0,
            (FLOOR_LAYOUT.STAIR_START_Z + FLOOR_LAYOUT.STAIR_END_Z) / 2
        );
        group.add(rail);
    });

    // ─── 2. JUNCTION LANDING CHAMBER ───
    const chamberW = 13.6;
    const chamberD = 8.2;
    const chamberH = 4.6;
    const ly = FLOOR_LAYOUT.LANDING_Y;

    const landingFloor = new THREE.Mesh(new THREE.BoxGeometry(chamberW - 0.08, 0.3, chamberD - 0.08), floorMat);
    landingFloor.position.set(0, ly - 0.15, -1.45);
    group.add(landingFloor);

    const landingCeiling = new THREE.Mesh(new THREE.BoxGeometry(chamberW - 0.08, 0.3, chamberD - 0.08), wallMat);
    landingCeiling.position.set(0, ly + chamberH, -1.45);
    group.add(landingCeiling);

    const leftLandingWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, chamberH + 0.2, chamberD + 0.4), wallMat);
    leftLandingWall.position.set(-chamberW / 2 - 0.16, ly + chamberH / 2, -1.45);
    group.add(leftLandingWall);

    const rightLandingWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, chamberH + 0.2, chamberD + 0.4), wallMat);
    rightLandingWall.position.set(chamberW / 2 + 0.16, ly + chamberH / 2, -1.45);
    group.add(rightLandingWall);

    const wingW = (chamberW - stairWidth) / 2 - 0.04;
    const frontLeftWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, chamberH + 0.1, 0.36), wallMat);
    frontLeftWing.position.set(-FLOOR_LAYOUT.STAIR_HALF_WIDTH - wingW / 2 - 0.02, ly + chamberH / 2, FLOOR_LAYOUT.STAIR_END_Z);
    group.add(frontLeftWing);

    const frontRightWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, chamberH + 0.1, 0.36), wallMat);
    frontRightWing.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH + wingW / 2 + 0.02, ly + chamberH / 2, FLOOR_LAYOUT.STAIR_END_Z);
    group.add(frontRightWing);

    // Segmented back wall with 4 OPEN ARCHWAY GAPS for the 4 walk-in dark tunnels!
    // Openings are centered at x = [-4.5, -1.5, 1.5, 4.5] with width 1.8m (half-w 0.9m)
    const wallPillars = [
        { x1: -6.8, x2: -5.4 },
        { x1: -3.6, x2: -2.4 },
        { x1: -0.6, x2: 0.6 },
        { x1: 2.4, x2: 3.6 },
        { x1: 5.4, x2: 6.8 },
    ];
    // Pillars stop strictly at y = 2.9 (below lintel) so ZERO co-planar Z-fighting with lintel!
    wallPillars.forEach(({ x1, x2 }) => {
        const w = x2 - x1;
        const cx = (x1 + x2) / 2;
        const col = new THREE.Mesh(new THREE.BoxGeometry(w, 2.9, 0.42), wallMat);
        col.position.set(cx, ly + 1.45, FLOOR_LAYOUT.DOOR_Z);
        group.add(col);
    });
    // Header lintel sits cleanly ABOVE pillars (y: ly + 2.902 -> ly + chamberH)
    const lintelH = chamberH - 2.902;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(chamberW, lintelH, 0.42), wallMat);
    lintel.position.set(0, ly + 2.902 + lintelH / 2, FLOOR_LAYOUT.DOOR_Z);
    group.add(lintel);

    // ─── 3. QUESTION PAPER ON WALL BOARD + HANGING HORROR BULBS ───
    const paperMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x2c2216,
        emissiveIntensity: 0.42,
        roughness: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
    });
    const boardMat = new THREE.MeshStandardMaterial({ color: 0x241810, roughness: 0.92 });
    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.15, 0.08), boardMat);
    boardMesh.position.set(-4.15, ly + 1.9, FLOOR_LAYOUT.STAIR_END_Z - 0.22);
    group.add(boardMesh);

    const paperMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), paperMat);
    paperMesh.position.set(-4.15, ly + 1.9, FLOOR_LAYOUT.STAIR_END_Z - 0.28);
    paperMesh.rotation.y = Math.PI;
    group.add(paperMesh);

    const paperBulbFixture = createHangingBulbFixture(1.15, 0xfde68a, 0xffd699, 4.0, 9.0);
    paperBulbFixture.fixture.position.set(-4.15, ly + chamberH - 0.15, 1.45);
    group.add(paperBulbFixture.fixture);

    const stairBulbFixture = createHangingBulbFixture(1.0, 0x94a3b8, 0x94a3b8, 3.2, 13.0);
    stairBulbFixture.fixture.position.set(0, 6.0, 6.6);
    group.add(stairBulbFixture.fixture);

    const landingBulbFixture = createHangingBulbFixture(1.3, 0xfef08a, 0x94a3b8, 3.8, 15.0);
    landingBulbFixture.fixture.position.set(0, ly + chamberH - 0.15, -1.6);
    group.add(landingBulbFixture.fixture);

    const stencilMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.95,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
    });
    const stencilMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), stencilMat);
    stencilMesh.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.05, 2.45, 6.2);
    stencilMesh.rotation.y = -Math.PI / 2;
    group.add(stencilMesh);

    // ─── 4. FOUR OPEN WALK-IN DARK CORRIDOR TUNNELS (Extended to -15.5 so rushing ghosts never clip behind void wall!) ───
    const doors = [];
    const tunnelLen = Math.abs(FLOOR_LAYOUT.TUNNEL_END_Z - FLOOR_LAYOUT.DOOR_Z) + 4.5;
    const tunnelW = FLOOR_LAYOUT.TUNNEL_HALF_W * 2;
    const tunnelH = 2.9;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85, metalness: 0.6 });
    const trimGlowMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });

    FLOOR_LAYOUT.DOOR_XS.forEach((dx, idx) => {
        const tunnelGroup = new THREE.Group();
        tunnelGroup.position.set(dx, ly, FLOOR_LAYOUT.DOOR_Z);

        // Open concrete archway frame
        const topFrame = new THREE.Mesh(new THREE.BoxGeometry(tunnelW + 0.18, 0.14, 0.46), frameMat);
        topFrame.position.set(0, tunnelH - 0.05, 0);
        tunnelGroup.add(topFrame);

        const topGlow = new THREE.Mesh(new THREE.BoxGeometry(tunnelW + 0.2, 0.04, 0.48), trimGlowMat);
        topGlow.position.set(0, tunnelH + 0.04, 0.02);
        tunnelGroup.add(topGlow);

        // Deep dark tunnel floor, ceiling, left & right walls start at z = -0.22 (strictly behind pillars, zero Z-fighting!)
        const tZCenter = -0.22 - tunnelLen / 2;
        const tFloor = new THREE.Mesh(new THREE.BoxGeometry(tunnelW - 0.04, 0.26, tunnelLen), darkTunnelMat);
        tFloor.position.set(0, -0.13, tZCenter);
        tunnelGroup.add(tFloor);

        const tCeil = new THREE.Mesh(new THREE.BoxGeometry(tunnelW - 0.04, 0.26, tunnelLen), darkTunnelMat);
        tCeil.position.set(0, tunnelH + 0.13, tZCenter);
        tunnelGroup.add(tCeil);

        const tLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, tunnelH, tunnelLen), darkTunnelMat);
        tLeft.position.set(-tunnelW / 2 - 0.08, tunnelH / 2, tZCenter);
        tunnelGroup.add(tLeft);

        const tRight = new THREE.Mesh(new THREE.BoxGeometry(0.16, tunnelH, tunnelLen), darkTunnelMat);
        tRight.position.set(tunnelW / 2 + 0.08, tunnelH / 2, tZCenter);
        tunnelGroup.add(tRight);

        // Pitch-black abyss wall at the far end of the corridor
        const voidPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(tunnelW + 0.2, tunnelH + 0.2),
            new THREE.MeshBasicMaterial({ color: 0x000000 })
        );
        voidPlane.position.set(0, tunnelH / 2, -tunnelLen + 0.05);
        tunnelGroup.add(voidPlane);

        // Glowing sign above corridor opening
        const plaqueMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
        });
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.0), plaqueMat);
        plaque.position.set(0, 3.65, 0.24);
        tunnelGroup.add(plaque);

        // Dim flickering red bulb at tunnel entrance (skip extra PointLights on mobile for 60fps!)
        const doorBulb = createHangingBulbFixture(
            0.45,
            0xef4444,
            0xdc2626,
            isMobile ? 0 : 2.0,
            isMobile ? 0 : 5.2
        );
        if (isMobile) {
            doorBulb.fixture.remove(doorBulb.light);
        }
        doorBulb.fixture.position.set(0, chamberH - 0.15, 0.72);
        tunnelGroup.add(doorBulb.fixture);

        group.add(tunnelGroup);
        doors.push({
            index: idx,
            x: dx,
            z: FLOOR_LAYOUT.DOOR_Z,
            plaqueMat,
            doorLight: doorBulb.light,
            voidPlane,
        });
    });

    // ─── 5. FLOATING DUST / ASH MOTES ───
    const dustCount = isMobile ? 45 : 200;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 12;
        dustPos[i * 3 + 1] = Math.random() * 7.5;
        dustPos[i * 3 + 2] = -10.5 + Math.random() * 21;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
        color: 0xd6d3d1,
        size: 0.045,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
    });
    const dustParticles = new THREE.Points(dustGeo, dustMat);
    group.add(dustParticles);

    // ─── 6. TERRIFYING HORROR ENTITY (Emerges from pitch-black tunnel!) ───
    const entityTex = createScpEntityTexture();
    const entityMat = new THREE.MeshBasicMaterial({
        map: entityTex,
        transparent: true,
        depthTest: false,
    });
    const entityMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.95), entityMat);
    entityMesh.visible = false;
    entityMesh.renderOrder = 999;
    group.add(entityMesh);

    return {
        group,
        paperMat,
        stencilMat,
        stairBulb: stairBulbFixture.light,
        stairBulbMat: stairBulbFixture.bulbMat,
        landingBulbFixture: landingBulbFixture.fixture,
        paperLight: paperBulbFixture.light,
        doors,
        entityMesh,
        dustParticles,
    };
}

/**
 * Office Worker / Suit 3D rigged human survivor (.glb) with real skeletal bone
 * Idle breathing & Walk/Run stride animation (Suit Man, Suit Woman, Formal Woman, Worker).
 */
export function createSurvivorAvatar(name, colorHex = '#38bdf8', avatarIndex = 0, isMobile = false) {
    const group = new THREE.Group();

    const placeholder = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 1.65, 8),
        new THREE.MeshLambertMaterial({ color: 0x18181b })
    );
    placeholder.position.y = 0.85;
    group.add(placeholder);

    if (!isMobile) {
        const rimLight = new THREE.PointLight(0xdbeafe, 1.2, 3.2, 1.4);
        rimLight.position.set(0, 1.55, 0.45);
        group.add(rimLight);
    }

    // Nameplate
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 56;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8, 8, 12, 0.78)';
    ctx.fillRect(6, 6, 244, 44);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 244, 44);
    ctx.fillStyle = '#f4f4f5';
    ctx.font = 'bold 24px "Sarabun", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(name || 'Survivor').slice(0, 14), 128, 36);

    const nameTex = new THREE.CanvasTexture(canvas);
    nameTex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex, transparent: true }));
    sprite.scale.set(1.25, 0.28, 1);
    sprite.position.set(0, 2.08, 0);
    group.add(sprite);

    const bones = {};
    const restQuat = {};
    const boneAxes = {};
    let walkPhase = Math.random() * Math.PI * 2;
    let breathPhase = Math.random() * Math.PI * 2;
    let moveBlend = 0;
    let lastX = null;
    let lastZ = null;
    let modelRoot = null;
    const tmpQuat1 = new THREE.Quaternion();
    const tmpQuat2 = new THREE.Quaternion();

    loadWorkerTemplate(avatarIndex).then((gltf) => {
        if (!gltf || !gltf.scene) return;
        const model = SkeletonUtils.clone(gltf.scene);
        model.traverse((node) => {
            if (node.isMesh) {
                node.frustumCulled = false;
                if (isMobile && node.material && node.material.isMeshStandardMaterial) {
                    const old = node.material;
                    node.material = new THREE.MeshLambertMaterial({
                        color: old.color ? old.color.clone() : new THREE.Color(0xffffff),
                        map: old.map || null,
                    });
                }
            }
            if (node.isBone && node.name) {
                const cleanKey = node.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                bones[cleanKey] = node;
                restQuat[cleanKey] = node.quaternion.clone();
            }
        });

        // Normalize height to realistic ~1.76m office worker facing forward (-Z)
        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const scale = 1.76 / Math.max(rawSize.y, 0.01);
        model.scale.setScalar(scale);
        model.rotation.y = Math.PI;
        model.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        model.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
        model.updateMatrixWorld(true);

        // Precompute character-space Right (X), Up (Y), Forward (Z) axes inside each bone's parent space!
        // This guarantees arms lower straight down & legs swing cleanly forward regardless of Blender bone roll.
        const modelInvQuat = new THREE.Quaternion();
        model.getWorldQuaternion(modelInvQuat).invert();
        Object.entries(bones).forEach(([key, bone]) => {
            if (!bone.parent) return;
            const parentWorldQ = new THREE.Quaternion();
            bone.parent.getWorldQuaternion(parentWorldQ);
            // Transform from model-local space -> parent-local space
            const parentInModel = modelInvQuat.clone().multiply(parentWorldQ);
            const invParent = parentInModel.clone().invert();
            boneAxes[key] = {
                right: new THREE.Vector3(1, 0, 0).applyQuaternion(invParent).normalize(),
                up: new THREE.Vector3(0, 1, 0).applyQuaternion(invParent).normalize(),
                fwd: new THREE.Vector3(0, 0, 1).applyQuaternion(invParent).normalize(),
            };
        });

        placeholder.visible = false;
        group.add(model);
        modelRoot = model;
    });

    const applyBoneRot = (key, rotRight, rotUp, rotFwd) => {
        const b = bones[key];
        const rq = restQuat[key];
        const ax = boneAxes[key];
        if (!b || !rq || !ax) return;
        b.quaternion.copy(rq);
        if (rotFwd) {
            tmpQuat1.setFromAxisAngle(ax.fwd, rotFwd);
            b.quaternion.premultiply(tmpQuat1);
        }
        if (rotRight) {
            tmpQuat2.setFromAxisAngle(ax.right, rotRight);
            b.quaternion.premultiply(tmpQuat2);
        }
        if (rotUp) {
            tmpQuat1.setFromAxisAngle(ax.up, rotUp);
            b.quaternion.premultiply(tmpQuat1);
        }
    };

    const update = (dt, x, z) => {
        let speed = 0;
        if (lastX !== null && lastZ !== null && dt > 0.0001) {
            speed = Math.hypot(x - lastX, z - lastZ) / dt;
        }
        lastX = x;
        lastZ = z;

        const targetBlend = speed > 0.22 ? 1 : 0;
        moveBlend = THREE.MathUtils.lerp(moveBlend, targetBlend, dt * 10);
        breathPhase += dt * 2.2;
        if (moveBlend > 0.02) {
            walkPhase += dt * Math.min(12, 5.5 + speed * 1.4);
        }

        const stride = Math.sin(walkPhase) * 0.55 * moveBlend;
        const oppStride = Math.sin(walkPhase + Math.PI) * 0.55 * moveBlend;

        // Lower arms cleanly down from T-pose (rotate around character forward axis) + natural walk swing!
        applyBoneRot('upperarml', oppStride * 0.65, 0, -1.25);
        applyBoneRot('upperarmr', stride * 0.65, 0, 1.25);
        applyBoneRot('lowerarml', -0.22 - Math.max(0, -oppStride) * 0.45, 0, 0);
        applyBoneRot('lowerarmr', -0.22 - Math.max(0, -stride) * 0.45, 0, 0);

        // Realistic leg stride + backward knee bend
        applyBoneRot('upperlegl', stride, 0, 0);
        applyBoneRot('upperlegr', oppStride, 0, 0);
        applyBoneRot('lowerlegl', Math.max(0, -stride * 0.85), 0, 0);
        applyBoneRot('lowerlegr', Math.max(0, -oppStride * 0.85), 0, 0);

        // Idle chest breathing & subtle head look-around
        applyBoneRot('chest', Math.sin(breathPhase) * 0.03 * (1 - moveBlend), 0, 0);
        applyBoneRot('head', 0, Math.sin(breathPhase * 0.55) * 0.16 * (1 - moveBlend), 0);

        if (modelRoot) {
            modelRoot.position.y = Math.abs(Math.sin(walkPhase)) * 0.045 * moveBlend;
        }
    };

    return { group, beam: { visible: false }, update };
}
