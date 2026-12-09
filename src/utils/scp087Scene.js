import * as THREE from 'three';

/**
 * STAIRWELL 404 — Cinematic Realistic Horror 3D Scene Builder
 * - Ascending concrete stairwell with hanging caged flickering horror bulbs
 * - Wall-mounted high-DPI Thai question paper lit by an overhead hanging bulb
 * - 4 unmistakable steel junction doors with glowing plaques & emergency cage bulbs
 * - Realistic articulated dark-cinematic human survivor rigs (idle breathing + realistic walk cycle)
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
    PLAYER_EYE_HEIGHT: 1.68,
    DOOR_Z: -5.55,
    DOOR_XS: [-4.5, -1.5, 1.5, 4.5],
    PAPER_POS: new THREE.Vector3(-3.35, 4.95, 1.25),
};

export function getFloorElevationAt(x, z) {
    if (z <= FLOOR_LAYOUT.STAIR_END_Z) return FLOOR_LAYOUT.LANDING_Y;
    if (z >= FLOOR_LAYOUT.STAIR_START_Z) return 0;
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

    ctx.fillStyle = '#3c4048';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 6500; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const v = 42 + Math.floor(Math.random() * 40);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
        ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }

    // Damp grime streaks
    for (let i = 0; i < 24; i++) {
        const x = Math.random() * 512;
        const w = 6 + Math.random() * 22;
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, 'rgba(10, 12, 16, 0.52)');
        grad.addColorStop(0.5, 'rgba(16, 16, 20, 0.16)');
        grad.addColorStop(1, 'rgba(8, 10, 14, 0.52)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, w, 512);
    }

    ctx.strokeStyle = 'rgba(10, 12, 16, 0.42)';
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

    ctx.fillStyle = '#333130';
    ctx.fillRect(0, 0, 256, 512);

    for (let i = 0; i < 140; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 512;
        const r = 6 + Math.random() * 22;
        ctx.fillStyle = `rgba(${98 + Math.floor(Math.random() * 35)}, ${40 + Math.floor(Math.random() * 18)}, 22, ${0.12 + Math.random() * 0.16})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.strokeStyle = '#141417';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 22, 220, 210);
    ctx.strokeRect(18, 266, 220, 224);

    ctx.fillStyle = '#991b1b';
    ctx.fillRect(18, 444, 220, 16);

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 124px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(doorNumber), 128, 175);

    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 28px "Sarabun", sans-serif';
    ctx.fillText(`ประตู ${doorNumber}`, 128, 222);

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

    ctx.fillStyle = '#e5dcc4';
    ctx.fillRect(0, 0, 1024, 1024);

    const vig = ctx.createRadialGradient(512, 512, 260, 512, 512, 690);
    vig.addColorStop(0, 'rgba(229, 220, 196, 0)');
    vig.addColorStop(1, 'rgba(58, 44, 28, 0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 1024, 1024);

    // Masking tape strips
    ctx.save();
    ctx.fillStyle = 'rgba(195, 180, 138, 0.9)';
    ctx.translate(105, 42);
    ctx.rotate(-0.22);
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(195, 180, 138, 0.9)';
    ctx.translate(919, 42);
    ctx.rotate(0.22);
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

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
        ctx.fillStyle = '#991b1b';
        ctx.fillText(`ประตู ${idx + 1}:`, 68, y);
        ctx.fillStyle = '#18181b';
        const cLines = wrapThaiText(ctx, choice.text, 730).slice(0, 2);
        cLines.forEach((cl, li) => {
            ctx.fillText(cl, 210, y + li * 36);
        });
        y += cLines.length > 1 ? 86 : 64;
    });

    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 26px "Sarabun", "Prompt", sans-serif';
    ctx.fillText('⚠ เลือกผิด = ตายทันที  |  กด [E] หรือแตะ "อ่านคำถาม"', 68, 972);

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

    ctx.fillStyle = '#14090b';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#991b1b';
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
    ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
    ctx.font = 'bold 76px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`FLOOR ${String(floorNum).padStart(2, '0')}`, 256, 118);

    ctx.fillStyle = 'rgba(228, 228, 231, 0.8)';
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

/**
 * Builds a cinematic industrial hanging caged horror light bulb fixture!
 */
function createHangingBulbFixture(cordLen, bulbColorHex, lightColorHex, intensity, distance) {
    const fixture = new THREE.Group();

    const ironMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7, metalness: 0.8 });
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, cordLen, 6), ironMat);
    cord.position.y = -cordLen / 2;
    fixture.add(cord);

    // Metal cone shade
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 12, 1, true), ironMat);
    shade.position.y = -cordLen;
    fixture.add(shade);

    // Glowing glass bulb
    const bulbMat = new THREE.MeshBasicMaterial({ color: bulbColorHex });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), bulbMat);
    bulb.position.y = -cordLen - 0.08;
    fixture.add(bulb);

    // Wireframe horror cage around bulb
    const cage = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.09, 0.22, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x27272a, wireframe: true })
    );
    cage.position.y = -cordLen - 0.09;
    fixture.add(cage);

    const light = new THREE.PointLight(lightColorHex, intensity, distance, 1.5);
    light.position.y = -cordLen - 0.16;
    fixture.add(light);

    return { fixture, light, bulbMat };
}

export function buildStairwellChamber() {
    const group = new THREE.Group();
    const concreteTex = createConcreteTexture();

    const wallMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        roughness: 0.9,
        metalness: 0.06,
    });
    const floorMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        color: 0x8a919e,
        roughness: 0.92,
        metalness: 0.05,
    });
    const railMat = new THREE.MeshStandardMaterial({
        color: 0x35353c,
        roughness: 0.55,
        metalness: 0.75,
    });

    // ─── 1. ASCENDING STAIRCASE ───
    const steps = FLOOR_LAYOUT.STAIR_STEPS;
    const totalDepth = FLOOR_LAYOUT.STAIR_START_Z - FLOOR_LAYOUT.STAIR_END_Z;
    const stepDepth = totalDepth / steps;
    const stepRise = FLOOR_LAYOUT.LANDING_Y / steps;
    const stairWidth = FLOOR_LAYOUT.STAIR_HALF_WIDTH * 2;
    const stepEdgeMat = new THREE.MeshBasicMaterial({ color: 0x92400e });

    for (let i = 0; i < steps; i++) {
        const y = (i + 0.5) * stepRise;
        const z = FLOOR_LAYOUT.STAIR_START_Z - (i + 0.5) * stepDepth;
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(stairWidth, stepRise, stepDepth + 0.06), floorMat);
        stepMesh.position.set(0, y, z);
        group.add(stepMesh);

        const nosing = new THREE.Mesh(new THREE.BoxGeometry(stairWidth - 0.2, 0.025, 0.05), stepEdgeMat);
        nosing.position.set(0, y + stepRise / 2 + 0.005, z + stepDepth / 2);
        group.add(nosing);
    }

    const bottomPad = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.4, 0.3, 3.2), floorMat);
    bottomPad.position.set(0, -0.15, FLOOR_LAYOUT.STAIR_START_Z + 1.4);
    group.add(bottomPad);

    const behindWall = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.6, 5.2, 0.4), wallMat);
    behindWall.position.set(0, 2.4, FLOOR_LAYOUT.STAIR_START_Z + 2.8);
    group.add(behindWall);

    const stairWallLen = totalDepth + 3.4;
    const stairLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.6, stairWallLen), wallMat);
    stairLeftWall.position.set(-FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.2, 4.1, FLOOR_LAYOUT.STAIR_END_Z + stairWallLen / 2 - 0.2);
    group.add(stairLeftWall);

    const stairRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.6, stairWallLen), wallMat);
    stairRightWall.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH + 0.2, 4.1, FLOOR_LAYOUT.STAIR_END_Z + stairWallLen / 2 - 0.2);
    group.add(stairRightWall);

    const stairCeiling = new THREE.Mesh(new THREE.BoxGeometry(stairWidth + 0.6, 0.4, stairWallLen + 1.5), wallMat);
    stairCeiling.position.set(0, 6.2, FLOOR_LAYOUT.STAIR_END_Z + stairWallLen / 2);
    stairCeiling.rotation.x = Math.atan2(FLOOR_LAYOUT.LANDING_Y, totalDepth);
    group.add(stairCeiling);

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

    // ─── 3. QUESTION PAPER + HANGING CAGED HORROR BULBS ───
    const paperMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x3a2e1f,
        emissiveIntensity: 0.45,
        roughness: 0.85,
    });
    const paperMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), paperMat);
    paperMesh.position.set(-3.8, ly + 1.9, FLOOR_LAYOUT.STAIR_END_Z - 0.25);
    paperMesh.rotation.y = Math.PI;
    group.add(paperMesh);

    const paperMeshEntry = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 1.78), paperMat);
    paperMeshEntry.position.set(-FLOOR_LAYOUT.STAIR_HALF_WIDTH - 1.15, ly + 1.85, FLOOR_LAYOUT.STAIR_END_Z - 1.05);
    paperMeshEntry.rotation.y = 0.52;
    group.add(paperMeshEntry);

    // Hanging caged horror bulb over the question paper (warm eerie tungsten)
    const paperBulbFixture = createHangingBulbFixture(1.15, 0xfde68a, 0xffd28a, 5.2, 11.0);
    paperBulbFixture.fixture.position.set(-2.6, ly + chamberH - 0.15, 1.25);
    group.add(paperBulbFixture.fixture);

    // Hanging caged flickering horror bulb over the stairwell
    const stairBulbFixture = createHangingBulbFixture(1.0, 0xe0f2fe, 0xbae6fd, 3.8, 16.0);
    stairBulbFixture.fixture.position.set(0, 6.0, 6.6);
    group.add(stairBulbFixture.fixture);

    // Hanging eerie center landing bulb (sways slightly in animation!)
    const landingBulbFixture = createHangingBulbFixture(1.3, 0xfef08a, 0xdbeafe, 3.6, 18.0);
    landingBulbFixture.fixture.position.set(0, ly + chamberH - 0.15, -1.8);
    group.add(landingBulbFixture.fixture);

    // Floor stencil decal on stair right wall
    const stencilMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 });
    const stencilMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), stencilMat);
    stencilMesh.position.set(FLOOR_LAYOUT.STAIR_HALF_WIDTH - 0.02, 2.45, 6.2);
    stencilMesh.rotation.y = -Math.PI / 2;
    group.add(stencilMesh);

    // ─── 4. FOUR JUNCTION DOORS WITH HANGING RED/AMBER HORROR BULBS ───
    const doors = [];
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.78, metalness: 0.55 });
    const trimGlowMat = new THREE.MeshBasicMaterial({ color: 0xb91c1c });

    FLOOR_LAYOUT.DOOR_XS.forEach((dx, idx) => {
        const doorContainer = new THREE.Group();
        doorContainer.position.set(dx, ly, FLOOR_LAYOUT.DOOR_Z);

        const voidPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(1.5, 2.7),
            new THREE.MeshBasicMaterial({ color: 0x030305 })
        );
        voidPlane.position.set(0, 1.35, -0.18);
        doorContainer.add(voidPlane);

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

        const pivot = new THREE.Group();
        pivot.position.set(-0.74, 0, 0);

        const leafMat = new THREE.MeshStandardMaterial({
            map: createDoorLeafTexture(idx + 1),
            roughness: 0.7,
            metalness: 0.35,
        });
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.66, 0.12), leafMat);
        leaf.position.set(0.74, 1.33, 0);
        leaf.userData = { isDoor: true, doorIndex: idx };
        pivot.add(leaf);

        const handle = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.07, 0.16),
            new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.85, roughness: 0.25 })
        );
        handle.position.set(1.24, 1.25, 0.1);
        pivot.add(handle);

        doorContainer.add(pivot);

        // Glowing door sign plaque
        const plaqueMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.02), plaqueMat);
        plaque.position.set(0, 3.46, 0.18);
        doorContainer.add(plaque);

        // Hanging red-tinted horror bulb above each door!
        const doorBulb = createHangingBulbFixture(0.62, 0xfca5a5, 0xef4444, 2.8, 7.2);
        doorBulb.fixture.position.set(0, chamberH - 0.15, 0.85);
        doorContainer.add(doorBulb.fixture);

        group.add(doorContainer);
        doors.push({
            index: idx,
            x: dx,
            z: FLOOR_LAYOUT.DOOR_Z,
            pivot,
            leaf,
            leafMat,
            plaqueMat,
            doorLight: doorBulb.light,
            voidPlane,
            openAngle: 0,
            targetAngle: 0,
        });
    });

    // ─── 5. FLOATING DUST MOTES ───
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
        opacity: 0.42,
        depthWrite: false,
    });
    const dustParticles = new THREE.Points(dustGeo, dustMat);
    group.add(dustParticles);

    // ─── 6. SCP-087-1 ENTITY ───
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
 * First-person 3D handheld flashlight attached to camera.
 */
export function createFirstPersonFlashlightRig() {
    const rig = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.8, roughness: 0.35 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.25, roughness: 0.85 });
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
 * Cinematic realistic human survivor rig (~1.76m tall, dark tactical horror attire)
 * with realistic articulated walk cycle & idle breathing motion (NO cartoon proportions!).
 */
export function createSurvivorAvatar(name, colorHex = '#38bdf8', avatarIndex = 0) {
    const group = new THREE.Group();

    const jacketColors = [0x1c222b, 0x241e20, 0x1a2621, 0x232229];
    const jacketMat = new THREE.MeshStandardMaterial({
        color: jacketColors[Math.abs(avatarIndex) % jacketColors.length],
        roughness: 0.85,
        metalness: 0.08,
    });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.9 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc29e84, roughness: 0.72 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x121010, roughness: 0.9 });
    const accentMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5, emissive: colorHex, emissiveIntensity: 0.2 });

    const bodyRoot = new THREE.Group();
    group.add(bodyRoot);

    // Pelvis / hips (y = 0.92)
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.2), pantsMat);
    hips.position.y = 0.92;
    bodyRoot.add(hips);

    // Realistic torso + tactical coat collar + shoulder strap
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.22), jacketMat);
    torso.position.y = 1.24;
    bodyRoot.add(torso);

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.14), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 }));
    backpack.position.set(0, 1.24, 0.16);
    bodyRoot.add(backpack);

    // Subtle glowing team patch on back & chest so teammates are recognizable in darkness
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.02), accentMat);
    patch.position.set(0, 1.38, 0.235);
    bodyRoot.add(patch);

    // Neck & realistic proportioned head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), skinMat);
    neck.position.y = 1.53;
    bodyRoot.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.y = 1.65;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), skinMat);
    head.scale.set(0.92, 1.08, 0.98);
    headGroup.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hair.position.set(0, 0.02, 0.01);
    hair.scale.set(0.95, 1.06, 1.02);
    headGroup.add(hair);
    bodyRoot.add(headGroup);

    // Articulated Left & Right Legs (hip pivot -> thigh -> shin -> boot)
    const makeLeg = (xOffset) => {
        const hipPivot = new THREE.Group();
        hipPivot.position.set(xOffset, 0.88, 0);

        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.065, 0.44, 10), pantsMat);
        thigh.position.y = -0.22;
        hipPivot.add(thigh);

        const kneePivot = new THREE.Group();
        kneePivot.position.y = -0.44;
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.4, 10), pantsMat);
        shin.position.y = -0.2;
        kneePivot.add(shin);

        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.24), bootMat);
        boot.position.set(0, -0.4, -0.04);
        kneePivot.add(boot);

        hipPivot.add(kneePivot);
        bodyRoot.add(hipPivot);
        return { hipPivot, kneePivot };
    };
    const leftLeg = makeLeg(-0.11);
    const rightLeg = makeLeg(0.11);

    // Articulated Left Arm (swings naturally while walking)
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.24, 1.44, 0);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.32, 8), jacketMat);
    lUpper.position.y = -0.16;
    const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.28, 8), jacketMat);
    lFore.position.set(0, -0.44, -0.04);
    lFore.rotation.x = 0.2;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    lHand.position.set(0, -0.58, -0.07);
    leftArm.add(lUpper, lFore, lHand);
    bodyRoot.add(leftArm);

    // Articulated Right Arm (raised forward holding a real flashlight!)
    const rightArm = new THREE.Group();
    rightArm.position.set(0.24, 1.44, 0);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.3, 8), jacketMat);
    rUpper.position.set(0, -0.12, -0.08);
    rUpper.rotation.x = 0.72;
    const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.28, 8), jacketMat);
    rFore.position.set(0, -0.22, -0.28);
    rFore.rotation.x = 1.45;
    const rTorch = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.22, 8), bootMat);
    rTorch.rotation.x = Math.PI / 2;
    rTorch.position.set(0, -0.22, -0.44);
    rightArm.add(rUpper, rFore, rTorch);
    bodyRoot.add(rightArm);

    // Survivor's volumetric flashlight cone extending from hand torch
    const beamGeo = new THREE.ConeGeometry(0.72, 4.4, 14, 1, true);
    beamGeo.translate(0, -2.2, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0.24, 1.22, -0.52);
    group.add(beam);

    // Clean cinema-style nameplate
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
    sprite.position.set(0, 2.02, 0);
    group.add(sprite);

    let walkCycle = Math.random() * Math.PI * 2;
    let breathCycle = Math.random() * Math.PI * 2;
    let lastX = null;
    let lastZ = null;
    let moveBlend = 0;

    const update = (dt, x, z) => {
        let speed = 0;
        if (lastX !== null && lastZ !== null && dt > 0.0001) {
            speed = Math.hypot(x - lastX, z - lastZ) / dt;
        }
        lastX = x;
        lastZ = z;

        const targetBlend = speed > 0.25 ? 1 : 0;
        moveBlend = THREE.MathUtils.lerp(moveBlend, targetBlend, dt * 10);
        breathCycle += dt * 2.1;

        if (moveBlend > 0.02) {
            walkCycle += dt * Math.min(12, 5.5 + speed * 1.4);
        }

        const stride = Math.sin(walkCycle) * 0.62 * moveBlend;
        const oppStride = Math.sin(walkCycle + Math.PI) * 0.62 * moveBlend;

        // Natural leg stride + knee bend on back-swing
        leftLeg.hipPivot.rotation.x = stride;
        leftLeg.kneePivot.rotation.x = Math.max(0, -stride * 0.85);
        rightLeg.hipPivot.rotation.x = oppStride;
        rightLeg.kneePivot.rotation.x = Math.max(0, -oppStride * 0.85);

        // Natural counter-swing of left arm + slight torch sway on right arm
        leftArm.rotation.x = oppStride * 0.7;
        rightArm.rotation.x = Math.sin(walkCycle) * 0.08 * moveBlend + Math.sin(breathCycle) * 0.025;

        // Subtle realistic vertical stride bob + idle chest breathing
        bodyRoot.position.y = Math.abs(Math.sin(walkCycle)) * 0.045 * moveBlend + Math.sin(breathCycle) * 0.012 * (1 - moveBlend);
        headGroup.rotation.y = Math.sin(breathCycle * 0.6) * 0.14 * (1 - moveBlend);
    };

    return { group, beam, update };
}
