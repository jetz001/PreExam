import * as THREE from 'three';

/**
 * Procedural 3D stairwell geometry, high-DPI Thai wall-paper textures,
 * 4-door junction chamber, SCP-087-1 entity, and survivor silhouettes.
 *
 * Coordinate system per floor (local space):
 *   Staircase starts at z = +10.5, y = 0.0 (bottom of flight)
 *   Climbs UP toward z = +2.5, y = 3.2 (top of flight / landing entry)
 *   Landing chamber spans x in [-6.8, +6.8], z in [-5.8, +2.8], y = 3.2
 *   Question Paper taped on central pillar/wall at (0, 5.1, -1.8) facing +Z (toward stairs)
 *   4 Doors arranged along the back wall z = -5.6 at x = [-4.5, -1.5, +1.5, +4.5]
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
    STAIR_HALF_WIDTH: 1.85,
    PLAYER_EYE_HEIGHT: 1.65,
    DOOR_Z: -5.55,
    DOOR_XS: [-4.5, -1.5, 1.5, 4.5],
    PAPER_POS: new THREE.Vector3(0, 4.95, 0.2),
};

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
    // On staircase corridor
    if (z > FLOOR_LAYOUT.STAIR_END_Z) {
        const clampedX = Math.max(-FLOOR_LAYOUT.STAIR_HALF_WIDTH + 0.35, Math.min(FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.35, x));
        const clampedZ = Math.min(FLOOR_LAYOUT.STAIR_START_Z - 0.25, z);
        return { x: clampedX, z: clampedZ };
    }
    // On landing chamber
    let clampedX = Math.max(FLOOR_LAYOUT.LANDING_MIN_X + 0.45, Math.min(FLOOR_LAYOUT.LANDING_MAX_X - 0.45, x));
    let clampedZ = Math.max(FLOOR_LAYOUT.LANDING_MIN_Z + 0.55, z);

    // Avoid walking through central question wall pillar (x in [-1.15, 1.15], z in [-0.15, 0.55])
    if (clampedX > -1.2 && clampedX < 1.2 && clampedZ > -0.25 && clampedZ < 0.65) {
        const dxLeft = Math.abs(clampedX - -1.2);
        const dxRight = Math.abs(1.2 - clampedX);
        const dzFront = Math.abs(0.65 - clampedZ);
        const dzBack = Math.abs(clampedZ - -0.25);
        const minPen = Math.min(dxLeft, dxRight, dzFront, dzBack);
        if (minPen === dzFront) clampedZ = 0.65;
        else if (minPen === dzBack) clampedZ = -0.25;
        else if (minPen === dxLeft) clampedX = -1.2;
        else clampedX = 1.2;
    }

    return { x: clampedX, z: clampedZ };
}

function createConcreteTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#242528';
    ctx.fillRect(0, 0, 512, 512);

    // Grime & noise
    for (let i = 0; i < 6500; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const v = 22 + Math.floor(Math.random() * 34);
        ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
        ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }

    // Damp vertical streaks
    for (let i = 0; i < 24; i++) {
        const x = Math.random() * 512;
        const w = 6 + Math.random() * 24;
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, 'rgba(8, 10, 12, 0.45)');
        grad.addColorStop(0.5, 'rgba(12, 12, 10, 0.15)');
        grad.addColorStop(1, 'rgba(5, 5, 5, 0.5)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, w, 512);
    }

    // Cracks
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    for (let c = 0; c < 6; c++) {
        ctx.beginPath();
        let cx = Math.random() * 512;
        let cy = Math.random() * 512;
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 7; s++) {
            cx += (Math.random() - 0.5) * 40;
            cy += Math.random() * 35;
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

function createRustyMetalTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#2c2927';
    ctx.fillRect(0, 0, 256, 512);

    // Rust patches
    for (let i = 0; i < 180; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 512;
        const r = 6 + Math.random() * 26;
        ctx.fillStyle = `rgba(${75 + Math.floor(Math.random() * 35)}, ${34 + Math.floor(Math.random() * 18)}, 18, ${0.08 + Math.random() * 0.16})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Steel panel borders
    ctx.strokeStyle = '#151414';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 18, 228, 220);
    ctx.strokeRect(14, 260, 228, 234);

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
    ctx.fillStyle = '#dfd6be';
    ctx.fillRect(0, 0, 1024, 1024);

    // Creepy grime vignette & stains
    const vig = ctx.createRadialGradient(512, 512, 260, 512, 512, 680);
    vig.addColorStop(0, 'rgba(223, 214, 190, 0)');
    vig.addColorStop(1, 'rgba(65, 50, 32, 0.58)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle blood/rust smudge in corner
    const smudge = ctx.createRadialGradient(910, 910, 10, 910, 910, 130);
    smudge.addColorStop(0, 'rgba(110, 14, 14, 0.35)');
    smudge.addColorStop(1, 'rgba(110, 14, 14, 0)');
    ctx.fillStyle = smudge;
    ctx.fillRect(760, 760, 264, 264);

    // Masking tape strips at top corners
    ctx.save();
    ctx.fillStyle = 'rgba(205, 190, 145, 0.85)';
    ctx.translate(105, 42);
    ctx.rotate(-0.22);
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(205, 190, 145, 0.85)';
    ctx.translate(919, 42);
    ctx.rotate(0.22);
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

    // Header stamp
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

    // Question body
    ctx.fillStyle = '#181411';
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

    // 4 Door mappings (already randomized!)
    ctx.font = 'bold 30px "Sarabun", "Prompt", sans-serif';
    doorChoices.forEach((choice, idx) => {
        ctx.fillStyle = '#7f1d1d';
        ctx.fillText(`ประตู ${idx + 1}:`, 68, y);
        ctx.fillStyle = '#1c1917';
        const cLines = wrapThaiText(ctx, choice.text, 730).slice(0, 2);
        cLines.forEach((cl, li) => {
            ctx.fillText(cl, 210, y + li * 36);
        });
        y += cLines.length > 1 ? 86 : 64;
    });

    // Footer hint
    ctx.fillStyle = '#7f1d1d';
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

    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 46px "Sarabun", "Prompt", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ประตู ${doorNumber}`, 256, 66);

    ctx.fillStyle = '#f4f4f5';
    ctx.font = 'bold 30px "Sarabun", "Prompt", sans-serif';
    const lines = wrapThaiText(ctx, choiceText, 440).slice(0, 3);
    lines.forEach((line, i) => {
        ctx.fillText(line, 256, 122 + i * 40);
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
    ctx.fillStyle = 'rgba(185, 28, 28, 0.78)';
    ctx.font = 'bold 74px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`FLOOR ${String(floorNum).padStart(2, '0')}`, 256, 118);

    ctx.fillStyle = 'rgba(212, 212, 216, 0.55)';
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

    // Pale, gaunt floating face (SCP-087-1 inspired)
    const grad = ctx.createRadialGradient(256, 250, 30, 256, 260, 210);
    grad.addColorStop(0, '#e5e5e5');
    grad.addColorStop(0.55, '#a3a3a3');
    grad.addColorStop(0.85, '#262626');
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(256, 256, 175, 225, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hollow black eyes with pinpoint pale glow
    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.ellipse(185, 210, 40, 56, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(327, 210, 40, 56, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(185, 210, 5, 0, Math.PI * 2);
    ctx.arc(327, 210, 5, 0, Math.PI * 2);
    ctx.fill();

    // Uncanny wide open mouth
    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.ellipse(256, 365, 68, 82, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jagged faint teeth
    ctx.fillStyle = '#d4d4d8';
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
    const rustyTex = createRustyMetalTexture();

    const wallMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        roughness: 0.92,
        metalness: 0.06,
    });
    const floorMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        color: 0x77777b,
        roughness: 0.95,
        metalness: 0.05,
    });
    const railMat = new THREE.MeshStandardMaterial({
        color: 0x262626,
        roughness: 0.65,
        metalness: 0.75,
    });

    // ─── 1. ASCENDING STAIRCASE (z: +10.2 -> +2.6, y: 0 -> 3.2) ───
    const steps = FLOOR_LAYOUT.STAIR_STEPS;
    const totalDepth = FLOOR_LAYOUT.STAIR_START_Z - FLOOR_LAYOUT.STAIR_END_Z;
    const stepDepth = totalDepth / steps;
    const stepRise = FLOOR_LAYOUT.LANDING_Y / steps;
    const stairWidth = FLOOR_LAYOUT.STAIR_HALF_WIDTH * 2;

    for (let i = 0; i < steps; i++) {
        const y = (i + 0.5) * stepRise;
        const z = FLOOR_LAYOUT.STAIR_START_Z - (i + 0.5) * stepDepth;
        const stepGeo = new THREE.BoxGeometry(stairWidth, stepRise, stepDepth + 0.06);
        const stepMesh = new THREE.Mesh(stepGeo, floorMat);
        stepMesh.position.set(0, y, z);
        group.add(stepMesh);
    }

    // Bottom entry pad
    const bottomPad = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.4, 0.3, 3.2), floorMat);
    bottomPad.position.set(0, -0.15, FLOOR_LAYOUT.STAIR_START_Z + 1.4);
    group.add(bottomPad);

    // Back wall behind spawn
    const behindWall = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.6, 5.2, 0.4), wallMat);
    behindWall.position.set(0, 2.4, FLOOR_LAYOUT.STAIR_START_Z + 2.8);
    group.add(behindWall);

    // Stairwell left & right enclosing walls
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
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, railLen, 8), railMat);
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
    const chamberH = 4.5;
    const ly = FLOOR_LAYOUT.LANDING_Y;

    const landingFloor = new THREE.Mesh(new THREE.BoxGeometry(chamberW, 0.3, chamberD), floorMat);
    landingFloor.position.set(0, ly - 0.15, -1.6);
    group.add(landingFloor);

    const landingCeiling = new THREE.Mesh(new THREE.BoxGeometry(chamberW, 0.3, chamberD), wallMat);
    landingCeiling.position.set(0, ly + chamberH, -1.6);
    group.add(landingCeiling);

    // Left & right walls of landing
    const leftLandingWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, chamberH, chamberD), wallMat);
    leftLandingWall.position.set(-chamberW / 2, ly + chamberH / 2, -1.6);
    group.add(leftLandingWall);

    const rightLandingWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, chamberH, chamberD), wallMat);
    rightLandingWall.position.set(chamberW / 2, ly + chamberH / 2, -1.6);
    group.add(rightLandingWall);

    // Front landing wall wings (framing stair opening)
    const wingW = (chamberW - stairWidth) / 2;
    const frontLeftWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, chamberH, 0.4), wallMat);
    frontLeftWing.position.set(-FLOOR_LAYOUT.STAIR_HALF_WIDTH - wingW / 2, ly + chamberH / 2, FLOOR_LAYOUT.STAIR_END_Z);
    group.add(frontLeftWing);

    const frontRightWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, chamberH, 0.4), wallMat);
    frontRightWing.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH + wingW / 2, ly + chamberH / 2, FLOOR_LAYOUT.STAIR_END_Z);
    group.add(frontRightWing);

    // Back wall behind 4 doors
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(chamberW, chamberH, 0.4), wallMat);
    backWall.position.set(0, ly + chamberH / 2, -5.85);
    group.add(backWall);

    // ─── 3. CENTRAL QUESTION WALL PILLAR (Directly in front of stairs!) ───
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.1, chamberH, 0.45), wallMat);
    pillar.position.set(0, ly + chamberH / 2, 0.2);
    group.add(pillar);

    // Question paper mesh taped on pillar (+Z face, facing ascending player)
    const paperMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.02,
    });
    const paperMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.68), paperMat);
    paperMesh.position.set(0, ly + 1.82, 0.435);
    group.add(paperMesh);

    // Dim overhead spotlight shining down on the question paper
    const paperLight = new THREE.PointLight(0xffddb0, 2.2, 5.5, 1.8);
    paperLight.position.set(0, ly + 3.4, 1.15);
    group.add(paperLight);

    // Floor stencil decal on stair right wall
    const stencilMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 });
    const stencilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), stencilMat);
    stencilMesh.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.02, 2.35, 6.2);
    stencilMesh.rotation.y = -Math.PI / 2;
    group.add(stencilMesh);

    // Flickering stairwell ceiling bulb
    const stairBulb = new THREE.PointLight(0x9ca3af, 1.2, 9.5, 2.0);
    stairBulb.position.set(0, 4.9, 6.4);
    group.add(stairBulb);

    // ─── 4. FOUR JUNCTION DOORS ───
    const doors = [];
    const doorMatBase = new THREE.MeshStandardMaterial({
        map: rustyTex,
        roughness: 0.72,
        metalness: 0.45,
    });
    const frameMat = new THREE.MeshStandardMaterial({
        color: 0x171717,
        roughness: 0.85,
        metalness: 0.6,
    });

    FLOOR_LAYOUT.DOOR_XS.forEach((dx, idx) => {
        const doorContainer = new THREE.Group();
        doorContainer.position.set(dx, ly, FLOOR_LAYOUT.DOOR_Z);

        // Dark void behind door
        const voidPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(1.5, 2.7),
            new THREE.MeshBasicMaterial({ color: 0x020202 })
        );
        voidPlane.position.set(0, 1.35, -0.18);
        doorContainer.add(voidPlane);

        // Door frame
        const topFrame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 0.28), frameMat);
        topFrame.position.set(0, 2.74, 0);
        doorContainer.add(topFrame);

        [-0.82, 0.82].forEach((fx) => {
            const sideFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.74, 0.28), frameMat);
            sideFrame.position.set(fx, 1.37, 0);
            doorContainer.add(sideFrame);
        });

        // Hinged door leaf pivot (hinged on left edge)
        const pivot = new THREE.Group();
        pivot.position.set(-0.74, 0, 0);

        const leafMat = doorMatBase.clone();
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.66, 0.12), leafMat);
        leaf.position.set(0.74, 1.33, 0);
        leaf.userData = { isDoor: true, doorIndex: idx };
        pivot.add(leaf);

        // Rusty door handle
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.14), railMat);
        handle.position.set(1.26, 1.25, 0.09);
        pivot.add(handle);

        doorContainer.add(pivot);

        // Plaque above door showing choice text
        const plaqueMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0x220808,
            emissiveIntensity: 0.55,
            roughness: 0.6,
        });
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.92), plaqueMat);
        plaque.position.set(0, 3.36, 0.14);
        doorContainer.add(plaque);

        // Subtle red/amber door light
        const doorLight = new THREE.PointLight(0x991b1b, 0.75, 4.2, 2.0);
        doorLight.position.set(0, 2.95, 0.85);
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

    // ─── 5. SCP-087-1 ENTITY (Hidden until jumpscare or distant sighting) ───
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
    };
}

export function createSurvivorAvatar(name, colorHex = '#38bdf8') {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.85,
    });
    const headMat = new THREE.MeshStandardMaterial({
        color: 0xd6d3d1,
        roughness: 0.7,
    });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.05, 10), bodyMat);
    torso.position.y = 0.95;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 12), headMat);
    head.position.y = 1.65;
    group.add(head);

    // Survivor's flashlight beam cone
    const beamGeo = new THREE.ConeGeometry(0.7, 3.6, 12, 1, true);
    beamGeo.translate(0, -1.8, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0.2, 1.38, -0.2);
    group.add(beam);

    // Floating nameplate
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(4, 8, 248, 48);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 8, 248, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Sarabun", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(name || 'Survivor').slice(0, 14), 128, 42);

    const nameTex = new THREE.CanvasTexture(canvas);
    nameTex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex, transparent: true }));
    sprite.scale.set(1.3, 0.32, 1);
    sprite.position.set(0, 2.15, 0);
    group.add(sprite);

    return { group, beam };
}
