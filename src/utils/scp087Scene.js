import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Procedural 3D stairwell geometry, high-DPI Thai wall-paper textures,
 * 4 brightly-identified junction doors, SCP-087-1 entity, and
 * rigged GLB survivor characters with Idle & Walk animations.
 *
 * Coordinate system per floor (local space):
 *   Staircase starts at z = +10.2, y = 0.0 (bottom of flight)
 *   Climbs UP toward z = +2.6, y = 3.2 (top of flight / landing entry)
 *   Landing chamber spans x in [-6.4, +6.4], z in [-5.2, +2.6], y = 3.2
 *   Question Paper mounted on angled left-front board at (-3.4, 4.95, 1.35) so it NEVER blocks the 4 doors!
 *   4 Doors arranged along the back wall z = -5.55 at x = [-4.5, -1.5, +1.5, +4.5]
 */

export const FLOOR_LAYOUT = {
    STAIR_START_Z: 10.2,
    STAIR_END_Z: 2.6,
    STAIR_STEPS: 16,
    LANDING_Y: 3.2,
    LANDING_MIN_X: -6.4,
    LANDING_MAX_X: 6.4,
    LANDING_MIN_Z: -5.2,
    LANDING_MAX_Z: 2.6,
    STAIR_HALF_WIDTH: 1.9,
    PLAYER_EYE_HEIGHT: 1.65,
    DOOR_Z: -5.55,
    DOOR_XS: [-4.5, -1.5, 1.5, 4.5],
    PAPER_POS: new THREE.Vector3(-3.35, 4.95, 1.25),
};

const DRIVER_GLBS = [
    '/arcade/kart-gp/models/drivers/driver-hero.glb',
    '/arcade/kart-gp/models/drivers/driver-milo.glb',
    '/arcade/kart-gp/models/drivers/driver-luna.glb',
    '/arcade/kart-gp/models/drivers/driver-bruno.glb',
];

const sharedGltfLoader = new GLTFLoader();

export function getFloorElevationAt(x, z) {
    if (z <= FLOOR_LAYOUT.STAIR_END_Z) {
        return FLOOR_LAYOUT.LANDING_Y;
    }
    if (z >= FLOOR_LAYOUT.STAIR_START_Z) {
        return 0;
    }
    const t = (FLOOR_LAYOUT.STAIR_START_Z - z) / (FLOOR_LAYOUT.STAIR_START_Z - FLOOR_LAYOUT.STAIR_END_Z);
    return Math.max(0, Math.min(FLOOR_LAYOUT.LANDING_Y, t * FLOOR_LAYOUT.LANDING_Y));
}

export function clampPlayerPosition(x, z) {
    if (z > FLOOR_LAYOUT.STAIR_END_Z) {
        const clampedX = Math.max(-FLOOR_LAYOUT.STAIR_HALF_WIDTH + 0.35, Math.min(FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.35, x));
        const clampedZ = Math.min(FLOOR_LAYOUT.STAIR_START_Z - 0.25, z);
        return { x: clampedX, z: clampedZ };
    }
    const clampedX = Math.max(FLOOR_LAYOUT.LANDING_MIN_X + 0.45, Math.min(FLOOR_LAYOUT.LANDING_MAX_X - 0.45, x));
    const clampedZ = Math.max(FLOOR_LAYOUT.LANDING_MIN_Z + 0.55, z);
    return { x: clampedX, z: clampedZ };
}

function createConcreteTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Visible weathered concrete grey (readable under dim horror lights)
    ctx.fillStyle = '#4e525c';
    ctx.fillRect(0, 0, 512, 512);

    // Concrete grain
    for (let i = 0; i < 6000; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const v = 58 + Math.floor(Math.random() * 44);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
        ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }

    // Damp vertical streaks
    for (let i = 0; i < 20; i++) {
        const x = Math.random() * 512;
        const w = 6 + Math.random() * 22;
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, 'rgba(18, 20, 26, 0.38)');
        grad.addColorStop(0.5, 'rgba(24, 24, 28, 0.14)');
        grad.addColorStop(1, 'rgba(12, 14, 18, 0.42)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, w, 512);
    }

    // Subtle concrete seams
    ctx.strokeStyle = 'rgba(15, 17, 22, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 512, 256);
    ctx.strokeRect(0, 256, 512, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createDoorLeafTexture(doorNumber) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Industrial steel door with visible panels
    ctx.fillStyle = '#3f3d3b';
    ctx.fillRect(0, 0, 256, 512);

    // Rust & grime patches
    for (let i = 0; i < 120; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 512;
        const r = 6 + Math.random() * 22;
        ctx.fillStyle = `rgba(${105 + Math.floor(Math.random() * 35)}, ${46 + Math.floor(Math.random() * 18)}, 24, ${0.12 + Math.random() * 0.16})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Recessed door panels
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 22, 220, 210);
    ctx.strokeRect(18, 266, 220, 224);

    // Hazard stripe near bottom
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(18, 444, 220, 16);

    // Big bold stencil door number right on the door!
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 120px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(doorNumber), 128, 175);

    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 28px "Sarabun", sans-serif';
    ctx.fillText(`ประตู ${doorNumber}`, 128, 220);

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

    // Aged, stained paper background
    ctx.fillStyle = '#ece3cc';
    ctx.fillRect(0, 0, 1024, 1024);

    // Creepy grime vignette
    const vig = ctx.createRadialGradient(512, 512, 280, 512, 512, 690);
    vig.addColorStop(0, 'rgba(236, 227, 204, 0)');
    vig.addColorStop(1, 'rgba(72, 56, 36, 0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 1024, 1024);

    // Masking tape strips at top corners
    ctx.save();
    ctx.fillStyle = 'rgba(205, 190, 145, 0.9)';
    ctx.translate(105, 42);
    ctx.rotate(-0.22);
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(205, 190, 145, 0.9)';
    ctx.translate(919, 42);
    ctx.rotate(0.22);
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

    // Header stamp
    ctx.fillStyle = '#991b1b';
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

    // Question body
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 34px "Sarabun", "Prompt", sans-serif';
    const qLines = wrapThaiText(ctx, question?.question_text || 'กำลังโหลดคำถาม...', 880).slice(0, 7);
    let y = 240;
    for (const line of qLines) {
        ctx.fillText(line, 68, y);
        y += 46;
    }

    // Divider
    y = Math.max(y + 16, 540);
    ctx.strokeStyle = 'rgba(92, 75, 59, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(68, y);
    ctx.lineTo(956, y);
    ctx.stroke();
    y += 48;

    // 4 Door mappings (randomized per floor)
    ctx.font = 'bold 30px "Sarabun", "Prompt", sans-serif';
    doorChoices.forEach((choice, idx) => {
        ctx.fillStyle = '#991b1b';
        ctx.fillText(`ประตู ${idx + 1}:`, 68, y);
        ctx.fillStyle = '#18181b';
        const cLines = wrapThaiText(ctx, choice.text, 730).slice(0, 2);
        cLines.forEach((cl, li) => {
            ctx.fillText(cl, 210, y + li * 36);
        });
        y += cLines.length > 1 ? 86 : 64;
    });

    // Footer hint
    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 26px "Sarabun", "Prompt", sans-serif';
    ctx.fillText('⚠ เลือกผิด = ตายทันที  |  กด [E] เพื่อซูมอ่านกระดาษ', 68, 972);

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

    // High-contrast glowing EXIT-style sign
    ctx.fillStyle = '#180c0e';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 240);

    // Top bright red header bar
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(12, 12, 488, 66);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Sarabun", "Prompt", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ประตู ${doorNumber}`, 256, 59);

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
    ctx.fillStyle = 'rgba(239, 68, 68, 0.92)';
    ctx.font = 'bold 76px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`FLOOR ${String(floorNum).padStart(2, '0')}`, 256, 118);

    ctx.fillStyle = 'rgba(244, 244, 245, 0.85)';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`TARGET: ${totalFloors}  ▲ ASCEND`, 256, 178);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function createScpEntityTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 512, 512);

    const grad = ctx.createRadialGradient(256, 250, 30, 256, 260, 210);
    grad.addColorStop(0, '#f4f4f5');
    grad.addColorStop(0.55, '#a1a1aa');
    grad.addColorStop(0.85, '#27272a');
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(256, 256, 175, 225, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.ellipse(185, 210, 40, 56, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(327, 210, 40, 56, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(185, 210, 6, 0, Math.PI * 2);
    ctx.arc(327, 210, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.ellipse(256, 365, 68, 82, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e4e4e7';
    for (let i = -3; i <= 3; i++) {
        ctx.fillRect(252 + i * 16, 292, 8, 22);
        ctx.fillRect(252 + i * 16, 418, 8, 20);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function buildStairwellChamber() {
    const group = new THREE.Group();
    const concreteTex = createConcreteTexture();

    const wallMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        roughness: 0.88,
        metalness: 0.06,
    });
    const floorMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        color: 0x9ca3af,
        roughness: 0.92,
        metalness: 0.05,
    });
    const railMat = new THREE.MeshStandardMaterial({
        color: 0x3f3f46,
        roughness: 0.55,
        metalness: 0.72,
    });

    // ─── 1. ASCENDING STAIRCASE (z: +10.2 -> +2.6, y: 0 -> 3.2) ───
    const steps = FLOOR_LAYOUT.STAIR_STEPS;
    const totalDepth = FLOOR_LAYOUT.STAIR_START_Z - FLOOR_LAYOUT.STAIR_END_Z;
    const stepDepth = totalDepth / steps;
    const stepRise = FLOOR_LAYOUT.LANDING_Y / steps;
    const stairWidth = FLOOR_LAYOUT.STAIR_HALF_WIDTH * 2;
    const stepEdgeMat = new THREE.MeshBasicMaterial({ color: 0xb45309 });

    for (let i = 0; i < steps; i++) {
        const y = (i + 0.5) * stepRise;
        const z = FLOOR_LAYOUT.STAIR_START_Z - (i + 0.5) * stepDepth;
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(stairWidth, stepRise, stepDepth + 0.06), floorMat);
        stepMesh.position.set(0, y, z);
        group.add(stepMesh);

        // Subtle warning nosing strip so stairs are clearly visible in the dark
        const nosing = new THREE.Mesh(new THREE.BoxGeometry(stairWidth - 0.2, 0.025, 0.05), stepEdgeMat);
        nosing.position.set(0, y + stepRise / 2 + 0.005, z + stepDepth / 2);
        group.add(nosing);
    }

    // Bottom entry pad & back wall
    const bottomPad = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.4, 0.3, 3.2), floorMat);
    bottomPad.position.set(0, -0.15, FLOOR_LAYOUT.STAIR_START_Z + 1.4);
    group.add(bottomPad);

    const behindWall = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.6, 5.2, 0.4), wallMat);
    behindWall.position.set(0, 2.4, FLOOR_LAYOUT.STAIR_START_Z + 2.8);
    group.add(behindWall);

    // Stairwell enclosing walls
    const stairWallLen = totalDepth + 3.4;
    const stairLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.6, stairWallLen), wallMat);
    stairLeftWall.position.set(-FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.2, 4.1, FLOOR_LAYOUT.STAIR_END_Z + stairWallLen / 2 - 0.2);
    group.add(stairLeftWall);

    const stairRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.6, stairWallLen), wallMat);
    stairRightWall.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH + 0.2, 4.1, FLOOR_LAYOUT.STAIR_END_Z + stairWallLen / 2 - 0.2);
    group.add(stairRightWall);

    // Sloped ceiling above stairs
    const stairCeiling = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.6, 0.4, stairWallLen + 1.5), wallMat);
    stairCeiling.position.set(0, 6.2, FLOOR_LAYOUT.STAIR_END_Z + stairWallLen / 2);
    stairCeiling.rotation.x = Math.atan2(FLOOR_LAYOUT.LANDING_Y, totalDepth);
    group.add(stairCeiling);

    // Rusty iron handrails
    const railLen = Math.hypot(totalDepth, FLOOR_LAYOUT.LANDING_Y);
    const railAngle = Math.atan2(FLOOR_LAYOUT.LANDING_Y, totalDepth);
    [-1, 1].forEach((side) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, railLen, 8), railMat);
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
    const chamberD = 8.6;
    const chamberH = 4.6;
    const ly = FLOOR_LAYOUT.LANDING_Y;

    const landingFloor = new THREE.Mesh(new THREE.BoxGeometry(chamberW, 0.3, chamberD), floorMat);
    landingFloor.position.set(0, ly - 0.15, -1.6);
    group.add(landingFloor);

    const landingCeiling = new THREE.Mesh(new THREE.BoxGeometry(chamberW, 0.3, chamberD), wallMat);
    landingCeiling.position.set(0, ly + chamberH, -1.6);
    group.add(landingCeiling);

    const leftLandingWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, chamberH, chamberD), wallMat);
    leftLandingWall.position.set(-chamberW / 2, ly + chamberH / 2, -1.6);
    group.add(leftLandingWall);

    const rightLandingWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, chamberH, chamberD), wallMat);
    rightLandingWall.position.set(chamberW / 2, ly + chamberH / 2, -1.6);
    group.add(rightLandingWall);

    const wingW = (chamberW - stairWidth) / 2;
    const frontLeftWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, chamberH, 0.4), wallMat);
    frontLeftWing.position.set(-FLOOR_LAYOUT.STAIR_HALF_WIDTH - wingW / 2, ly + chamberH / 2, FLOOR_LAYOUT.STAIR_END_Z);
    group.add(frontLeftWing);

    const frontRightWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, chamberH, 0.4), wallMat);
    frontRightWing.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH + wingW / 2, ly + chamberH / 2, FLOOR_LAYOUT.STAIR_END_Z);
    group.add(frontRightWing);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(chamberW, chamberH, 0.4), wallMat);
    backWall.position.set(0, ly + chamberH / 2, -5.85);
    group.add(backWall);

    // ─── 3. QUESTION PAPER BOARD (Mounted on front-left wing so it NEVER blocks the 4 doors!) ───
    const paperMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const paperMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), paperMat);
    paperMesh.position.set(-3.8, ly + 1.9, FLOOR_LAYOUT.STAIR_END_Z - 0.25);
    paperMesh.rotation.y = Math.PI; // Faces into landing chamber (toward doors & player turning left)
    group.add(paperMesh);

    // Second copy on the stair-right front wall angled slightly so you see it immediately when climbing up!
    const paperMeshEntry = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), paperMat);
    paperMeshEntry.position.set(-FLOOR_LAYOUT.STAIR_HALF_WIDTH - 1.15, ly + 1.85, FLOOR_LAYOUT.STAIR_END_Z - 1.05);
    paperMeshEntry.rotation.y = 0.52;
    group.add(paperMeshEntry);

    // Warm overhead light on paper
    const paperLight = new THREE.PointLight(0xffebc2, 4.5, 9.0, 1.5);
    paperLight.position.set(-2.5, ly + 3.6, 1.5);
    group.add(paperLight);

    // Floor stencil decal on stair right wall
    const stencilMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 });
    const stencilMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), stencilMat);
    stencilMesh.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.02, 2.45, 6.2);
    stencilMesh.rotation.y = -Math.PI / 2;
    group.add(stencilMesh);

    // Stairwell ceiling light + Landing main eerie light (so room & doors are clearly visible!)
    const stairBulb = new THREE.PointLight(0xdbeafe, 4.8, 18.0, 1.4);
    stairBulb.position.set(0, 5.1, 6.6);
    group.add(stairBulb);

    const landingLight = new THREE.PointLight(0xcbd5e1, 5.5, 22.0, 1.25);
    landingLight.position.set(0, ly + 4.1, -1.8);
    group.add(landingLight);

    // ─── 4. FOUR CLEARLY VISIBLE JUNCTION DOORS ───
    const doors = [];
    const frameMat = new THREE.MeshStandardMaterial({
        color: 0x27272a,
        roughness: 0.75,
        metalness: 0.5,
    });
    const trimGlowMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

    FLOOR_LAYOUT.DOOR_XS.forEach((dx, idx) => {
        const doorContainer = new THREE.Group();
        doorContainer.position.set(dx, ly, FLOOR_LAYOUT.DOOR_Z);

        // Dark void behind door
        const voidPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(1.5, 2.7),
            new THREE.MeshBasicMaterial({ color: 0x050507 })
        );
        voidPlane.position.set(0, 1.35, -0.18);
        doorContainer.add(voidPlane);

        // Door frame + red emergency glow trim
        const topFrame = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.18, 0.3), frameMat);
        topFrame.position.set(0, 2.75, 0);
        doorContainer.add(topFrame);

        const topGlow = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.05, 0.32), trimGlowMat);
        topGlow.position.set(0, 2.86, 0.02);
        doorContainer.add(topGlow);

        [-0.86, 0.86].forEach((fx) => {
            const sideFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.76, 0.3), frameMat);
            sideFrame.position.set(fx, 1.38, 0);
            doorContainer.add(sideFrame);
        });

        // Hinged door leaf pivot (hinged on left edge)
        const pivot = new THREE.Group();
        pivot.position.set(-0.74, 0, 0);

        const leafMat = new THREE.MeshStandardMaterial({
            map: createDoorLeafTexture(idx + 1),
            roughness: 0.68,
            metalness: 0.35,
        });
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.66, 0.12), leafMat);
        leaf.position.set(0.74, 1.33, 0);
        leaf.userData = { isDoor: true, doorIndex: idx };
        pivot.add(leaf);

        // Bright metallic door handle
        const handle = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.07, 0.16),
            new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.85, roughness: 0.25 })
        );
        handle.position.set(1.24, 1.25, 0.1);
        pivot.add(handle);

        doorContainer.add(pivot);

        // Self-lit glowing plaque above door (MeshBasicMaterial so it ALWAYS shines clearly!)
        const plaqueMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 1.05), plaqueMat);
        plaque.position.set(0, 3.48, 0.18);
        doorContainer.add(plaque);

        // Overhead doorway lamp illuminating door & floor in front of it
        const doorLight = new THREE.PointLight(0xfca5a5, 3.6, 8.5, 1.45);
        doorLight.position.set(0, 3.1, 1.15);
        doorContainer.add(doorLight);

        group.add(doorContainer);
        doors.push({
            index: idx,
            x: dx,
            z: FLOOR_LAYOUT.DOOR_Z,
            pivot,
            leaf,
            leafMat,
            plaqueMat,
            doorLight,
            voidPlane,
            openAngle: 0,
            targetAngle: 0,
        });
    });

    // ─── 5. FLOATING DUST MOTES IN THE AIR (Horror Atmosphere) ───
    const dustCount = 180;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 12;
        dustPos[i * 3 + 1] = Math.random() * 7.5;
        dustPos[i * 3 + 2] = -5.2 + Math.random() * 15.5;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
        color: 0xd6d3d1,
        size: 0.045,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
    });
    const dustParticles = new THREE.Points(dustGeo, dustMat);
    group.add(dustParticles);

    // ─── 6. SCP-087-1 ENTITY (Hidden until jumpscare) ───
    const entityTex = createScpEntityTexture();
    const entityMat = new THREE.MeshBasicMaterial({
        map: entityTex,
        transparent: true,
        depthTest: false,
    });
    const entityMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.75), entityMat);
    entityMesh.visible = false;
    entityMesh.renderOrder = 999;
    group.add(entityMesh);

    return {
        group,
        paperMat,
        stencilMat,
        stairBulb,
        paperLight,
        doors,
        entityMesh,
        dustParticles,
    };
}

/**
 * First-person 3D handheld flashlight attached to camera for tactile game feel.
 */
export function createFirstPersonFlashlightRig() {
    const rig = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x18181b,
        metalness: 0.78,
        roughness: 0.35,
    });
    const gripMat = new THREE.MeshStandardMaterial({
        color: 0x27272a,
        metalness: 0.25,
        roughness: 0.85,
    });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.28, 12), gripMat);
    barrel.rotation.x = Math.PI / 2;
    rig.add(barrel);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.034, 0.08, 12), bodyMat);
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.16;
    rig.add(head);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 12), lensMat);
    lens.position.z = -0.201;
    lens.rotation.y = Math.PI;
    rig.add(lens);

    rig.position.set(0.28, -0.24, -0.45);
    return { rig, lensMat };
}

/**
 * Loads a real rigged 3D character (.glb) with built-in Idle & Walk AnimationMixer!
 */
export function createSurvivorAvatar(name, colorHex = '#38bdf8', avatarIndex = 0) {
    const group = new THREE.Group();

    // Temporary lightweight placeholder while GLB loads
    const placeholder = new THREE.Group();
    const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.26, 0.95, 10),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.75 })
    );
    torso.position.y = 0.9;
    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65 })
    );
    head.position.y = 1.58;
    placeholder.add(torso, head);
    group.add(placeholder);

    // Survivor's flashlight beam cone
    const beamGeo = new THREE.ConeGeometry(0.75, 4.2, 12, 1, true);
    beamGeo.translate(0, -2.1, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0.22, 1.32, -0.2);
    group.add(beam);

    // Floating nameplate
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(4, 8, 248, 48);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 8, 248, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Sarabun", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(name || 'Survivor').slice(0, 14), 128, 42);

    const nameTex = new THREE.CanvasTexture(canvas);
    nameTex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex, transparent: true }));
    sprite.scale.set(1.35, 0.34, 1);
    sprite.position.set(0, 2.2, 0);
    group.add(sprite);

    const animState = {
        mixer: null,
        idleAction: null,
        walkAction: null,
        isMoving: false,
        lastX: null,
        lastZ: null,
    };

    const glbUrl = DRIVER_GLBS[Math.abs(avatarIndex) % DRIVER_GLBS.length];
    sharedGltfLoader.load(
        glbUrl,
        (gltf) => {
            if (!gltf?.scene) return;
            const model = gltf.scene;
            model.traverse((node) => {
                if (node.isMesh) {
                    node.frustumCulled = false;
                }
            });
            // Kenney mini character scaled to realistic ~1.65m survivor height facing -Z
            model.scale.setScalar(1.95);
            model.rotation.y = Math.PI;
            model.position.set(0, 0, 0);

            placeholder.visible = false;
            group.add(model);

            if (gltf.animations && gltf.animations.length > 0) {
                const mixer = new THREE.AnimationMixer(model);
                const findClip = (names) =>
                    gltf.animations.find((a) => names.some((n) => a.name.toLowerCase().includes(n)));

                const idleClip = findClip(['idle', 'static']) || gltf.animations[0];
                const walkClip = findClip(['walk', 'sprint', 'run']) || idleClip;

                const idleAction = mixer.clipAction(idleClip);
                const walkAction = mixer.clipAction(walkClip);
                idleAction.play();

                animState.mixer = mixer;
                animState.idleAction = idleAction;
                animState.walkAction = walkAction;
            }
        },
        undefined,
        () => {
            // Keep placeholder mesh if GLB fails
        }
    );

    const setMoving = (moving) => {
        if (animState.isMoving === moving) return;
        animState.isMoving = moving;
        if (!animState.idleAction || !animState.walkAction || animState.idleAction === animState.walkAction) return;

        if (moving) {
            animState.walkAction.reset().setEffectiveTimeScale(1.15).setEffectiveWeight(1).play();
            animState.idleAction.crossFadeTo(animState.walkAction, 0.18, false);
        } else {
            animState.idleAction.reset().setEffectiveWeight(1).play();
            animState.walkAction.crossFadeTo(animState.idleAction, 0.22, false);
        }
    };

    const update = (dt, x, z) => {
        if (animState.lastX !== null && animState.lastZ !== null) {
            const movedDist = Math.hypot(x - animState.lastX, z - animState.lastZ);
            setMoving(movedDist > 0.008);
        }
        animState.lastX = x;
        animState.lastZ = z;
        if (animState.mixer) {
            animState.mixer.update(dt);
        }
    };

    return { group, beam, update, setMoving };
}
