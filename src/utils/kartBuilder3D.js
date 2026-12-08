import * as THREE from 'three';

/* ─────────────────────────────────────────────
   Shared 3D Kart Customizer & Disney-style Driver
   Used by both KartRallyGame.jsx and SteamArcadeBanner.jsx
───────────────────────────────────────────── */

export const KART_COLOR_THEMES = [
    {
        glb: 'models/karts/kart-oobi.glb',
        color: 0xef4444, // Racing Red
        hex: '#ef4444',
        capColor: 0xdc2626,
        earColor: 0x1e293b,
        scarfColor: 0xfef08a,
        label: 'YOU',
    },
    {
        glb: 'models/karts/kart-oodi.glb',
        color: 0x22c55e, // Emerald Green
        hex: '#22c55e',
        capColor: 0x16a34a,
        earColor: 0x78350f,
        scarfColor: 0xffffff,
        label: 'MILO',
    },
    {
        glb: 'models/karts/kart-ooli.glb',
        color: 0x3b82f6, // Electric Blue
        hex: '#3b82f6',
        capColor: 0x2563eb,
        earColor: 0x1e1b4b,
        scarfColor: 0xfde047,
        label: 'LUNA',
    },
    {
        glb: 'models/karts/kart-oopi.glb',
        color: 0xeab308, // Sunshine Yellow
        hex: '#eab308',
        capColor: 0xd97706,
        earColor: 0x451a03,
        scarfColor: 0xf8fafc,
        label: 'BRUNO',
    },
];

/**
 * Strips the default plain white-ball "character" mesh from the GLB kart
 * and applies a distinct vibrant car paint color to the kart chassis (keeping wheels dark).
 */
export function styleKartGlbModel(glbScene, theme) {
    const model = glbScene.clone(true);
    const bodyTint = new THREE.Color(theme.color);

    model.traverse((node) => {
        const lower = (node.name || '').toLowerCase();
        // Hide the baked plain white-ball character so our Disney driver sits cleanly in the seat
        if (lower.includes('character')) {
            node.visible = false;
            return;
        }
        if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
            const isWheel = lower.includes('wheel');
            if (!isWheel && node.material) {
                const cloneMat = (m) => {
                    const next = m.clone();
                    // Tint chassis body strongly to the distinct kart color
                    next.color = bodyTint.clone();
                    if (next.roughness !== undefined) next.roughness = 0.28;
                    if (next.metalness !== undefined) next.metalness = 0.22;
                    return next;
                };
                node.material = Array.isArray(node.material)
                    ? node.material.map(cloneMat)
                    : cloneMat(node.material);
            }
        }
    });

    return model;
}

/**
 * Builds a cute stylized Disney-inspired 3D driver with rounded ears,
 * colorful racing helmet/cap, racing goggles, and scarf.
 */
export function buildDisneyDriver3D(theme) {
    const group = new THREE.Group();

    // Racing suit torso
    const torso = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.34, 8, 12),
        new THREE.MeshStandardMaterial({ color: theme.color, roughness: 0.38 })
    );
    torso.position.y = 0.72;
    torso.castShadow = true;
    group.add(torso);

    // Racing stripe vest accent on back (visible in chase camera)
    const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.42, 0.56),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
    );
    stripe.position.set(0, 0.74, 0.06);
    group.add(stripe);

    // Warm cartoon head
    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.37, 18, 18),
        new THREE.MeshStandardMaterial({ color: 0xfde2c4, roughness: 0.48 })
    );
    head.position.y = 1.26;
    head.castShadow = true;
    group.add(head);

    // Big cute Disney round ears
    const earMat = new THREE.MeshStandardMaterial({ color: theme.earColor, roughness: 0.45 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.5 });

    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 14), earMat);
    earL.position.set(-0.32, 1.58, 0.02);
    earL.scale.set(1, 1, 0.42);
    const earR = earL.clone();
    earR.position.x = 0.32;

    const innerL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), earInnerMat);
    innerL.position.set(-0.32, 1.58, -0.05);
    innerL.scale.set(1, 1, 0.35);
    const innerR = innerL.clone();
    innerR.position.x = 0.32;
    group.add(earL, earR, innerL, innerR);

    // Colored Racing Cap / Helmet dome
    const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.39, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        new THREE.MeshStandardMaterial({ color: theme.capColor, roughness: 0.28, metalness: 0.15 })
    );
    cap.position.y = 1.29;
    cap.castShadow = true;
    group.add(cap);

    // Cap front brim + white racing badge on back of helmet
    const brim = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.07, 0.26),
        new THREE.MeshStandardMaterial({ color: theme.capColor, roughness: 0.3 })
    );
    brim.position.set(0, 1.32, -0.34);
    brim.rotation.x = 0.14;
    group.add(brim);

    const backBadge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.04, 14),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
    );
    backBadge.rotation.x = Math.PI / 2;
    backBadge.position.set(0, 1.44, 0.35);
    group.add(backBadge);

    // Racing goggles strap around helmet
    const strap = new THREE.Mesh(
        new THREE.TorusGeometry(0.37, 0.045, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
    );
    strap.rotation.x = Math.PI / 2;
    strap.position.y = 1.32;
    group.add(strap);

    // Fluttering Scarf + Tail
    const scarfMat = new THREE.MeshStandardMaterial({ color: theme.scarfColor, roughness: 0.45 });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.075, 8, 16), scarfMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.96;
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.46), scarfMat);
    scarfTail.position.set(0.1, 0.94, 0.34);
    scarfTail.rotation.x = -0.18;
    scarfTail.rotation.y = 0.2;
    group.add(collar, scarfTail);

    return group;
}
