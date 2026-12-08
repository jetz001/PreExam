import * as THREE from 'three';

/* ─────────────────────────────────────────────
   Shared 3D Kart Customizer & GLB Driver Mounter
   Used by both KartRallyGame.jsx and SteamArcadeBanner.jsx
   Driver assets: Kenney Mini Characters (CC0 1.0)
───────────────────────────────────────────── */

export const KART_COLOR_THEMES = [
    {
        glb: 'models/karts/kart-oobi.glb',
        driverGlb: 'models/drivers/driver-hero.glb',
        color: 0xef4444, // Racing Red
        hex: '#ef4444',
        label: 'YOU',
    },
    {
        glb: 'models/karts/kart-oodi.glb',
        driverGlb: 'models/drivers/driver-milo.glb',
        color: 0x22c55e, // Emerald Green
        hex: '#22c55e',
        label: 'MILO',
    },
    {
        glb: 'models/karts/kart-ooli.glb',
        driverGlb: 'models/drivers/driver-luna.glb',
        color: 0x3b82f6, // Electric Blue
        hex: '#3b82f6',
        label: 'LUNA',
    },
    {
        glb: 'models/karts/kart-oopi.glb',
        driverGlb: 'models/drivers/driver-bruno.glb',
        color: 0xeab308, // Sunshine Yellow
        hex: '#eab308',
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
        // Hide the baked plain white-ball character so our GLB driver sits cleanly in the seat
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
 * Mounts a loaded Kenney Mini Character GLTF asset into the kart seat,
 * facing forward (-Z), with its built-in 'drive' animation active.
 */
export function mountDriverGlb(gltf, kartScale = 1.35) {
    if (!gltf || !gltf.scene) return null;

    const driverScene = gltf.scene;
    driverScene.traverse((node) => {
        if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
            node.frustumCulled = false;
        }
    });

    driverScene.scale.setScalar(kartScale * 1.25);
    driverScene.position.set(0, kartScale * 0.28, kartScale * 0.06);
    driverScene.rotation.y = Math.PI; // face forward (-Z)

    let mixer = null;
    if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(driverScene);
        const clip =
            gltf.animations.find((a) => a.name === 'drive') ||
            gltf.animations.find((a) => a.name === 'sit') ||
            gltf.animations.find((a) => a.name === 'idle') ||
            gltf.animations[0];
        if (clip) {
            const action = mixer.clipAction(clip);
            action.play();
            mixer.update(0.1);
        }
    }

    return { driverScene, mixer };
}
