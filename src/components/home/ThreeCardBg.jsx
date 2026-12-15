import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Lightweight, IntersectionObserver-aware Three.js animated 3D background
 * designed to sit behind card content (alpha: true).
 */
export default function ThreeCardBg({
  variant = 'math',
  accentColor = '#ffffff',
  className = '',
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
    camera.position.set(0, 0, 5.2);

    const color = new THREE.Color(accentColor);
    const disposables = [];
    const register = (obj) => {
      disposables.push(obj);
      return obj;
    };

    const group = new THREE.Group();
    // Offset slightly to the right so left-aligned Thai titles stay crisp
    group.position.set(1.15, -0.1, 0);
    scene.add(group);

    let waveGeo = null;
    let waveBasePos = null;
    let particles = null;

    const wireMat = register(
      new THREE.MeshBasicMaterial({
        color,
        wireframe: true,
        transparent: true,
        opacity: 0.34,
      })
    );
    const softMat = register(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.12,
      })
    );

    if (variant === 'math') {
      const icoGeo = register(new THREE.IcosahedronGeometry(1.35, 0));
      group.add(new THREE.Mesh(icoGeo, wireMat));
      group.add(new THREE.Mesh(icoGeo, softMat));

      const boxGeo = register(new THREE.BoxGeometry(0.45, 0.45, 0.45));
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(boxGeo, wireMat);
        const angle = (i / 4) * Math.PI * 2;
        m.position.set(Math.cos(angle) * 1.9, Math.sin(angle) * 1.3, -0.5);
        group.add(m);
      }
    } else if (variant === 'thai') {
      waveGeo = register(new THREE.PlaneGeometry(5.5, 3.2, 22, 12));
      waveBasePos = new Float32Array(waveGeo.attributes.position.array);
      const waveMesh = new THREE.Mesh(waveGeo, wireMat);
      waveMesh.rotation.set(-0.85, 0.15, -0.2);
      waveMesh.position.set(-0.3, -0.35, -0.4);
      group.add(waveMesh);
    } else if (variant === 'english') {
      const sphereGeo = register(new THREE.SphereGeometry(1.3, 16, 12));
      group.add(new THREE.Mesh(sphereGeo, wireMat));

      const ringGeo = register(new THREE.TorusGeometry(1.8, 0.03, 8, 48));
      const ring = new THREE.Mesh(ringGeo, wireMat);
      ring.rotation.set(1.1, 0.4, 0);
      group.add(ring);
    } else if (variant === 'law') {
      const octGeo = register(new THREE.OctahedronGeometry(1.3, 0));
      group.add(new THREE.Mesh(octGeo, wireMat));
      group.add(new THREE.Mesh(octGeo, softMat));

      const ringGeo = register(new THREE.TorusGeometry(1.75, 0.04, 8, 36));
      const r1 = new THREE.Mesh(ringGeo, wireMat);
      const r2 = new THREE.Mesh(ringGeo, wireMat);
      r1.rotation.x = Math.PI / 3;
      r2.rotation.y = Math.PI / 3;
      group.add(r1, r2);
    } else if (variant === 'arena') {
      group.position.set(1.4, -0.2, 0);
      waveGeo = register(new THREE.PlaneGeometry(7.2, 4.4, 24, 14));
      waveBasePos = new Float32Array(waveGeo.attributes.position.array);
      const grid = new THREE.Mesh(waveGeo, wireMat);
      grid.rotation.set(-1.05, 0, -0.15);
      grid.position.set(-0.6, -0.9, -0.8);
      group.add(grid);

      const knotGeo = register(new THREE.TorusKnotGeometry(0.95, 0.24, 64, 10));
      const knot = new THREE.Mesh(knotGeo, wireMat);
      knot.position.set(0.3, 0.25, 0.2);
      group.add(knot);
    } else {
      // arcade
      group.position.set(1.4, 0, 0);
      const knotGeo = register(new THREE.TorusKnotGeometry(1.0, 0.28, 72, 10, 2, 3));
      group.add(new THREE.Mesh(knotGeo, wireMat));
      group.add(new THREE.Mesh(knotGeo, softMat));
    }

    // Subtle floating 3D star/dust particles
    const count = 36;
    const pGeo = register(new THREE.BufferGeometry());
    const pArr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 7.5;
      pArr[i * 3 + 1] = (Math.random() - 0.5) * 4.5;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 3;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const pMat = register(
      new THREE.PointsMaterial({
        color,
        size: 0.075,
        transparent: true,
        opacity: 0.55,
      })
    );
    particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    const updateSize = () => {
      if (!container) return;
      const w = container.clientWidth || 300;
      const h = container.clientHeight || 220;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    updateSize();

    const resizeObs = new ResizeObserver(updateSize);
    resizeObs.observe(container);

    let visible = true;
    const interObs = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    interObs.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!visible) return;

      const t = clock.getElapsedTime();

      if (waveGeo && waveBasePos) {
        const pos = waveGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = waveBasePos[i * 3];
          const y = waveBasePos[i * 3 + 1];
          pos.setZ(i, Math.sin(x * 1.1 + t * 1.6) * 0.28 + Math.cos(y * 1.2 + t * 1.3) * 0.22);
        }
        pos.needsUpdate = true;
      }

      if (variant !== 'thai') {
        group.rotation.y = t * 0.42;
        group.rotation.x = Math.sin(t * 0.5) * 0.22;
      }

      if (particles) {
        particles.rotation.y = t * 0.08;
        particles.position.y = Math.sin(t * 0.6) * 0.12;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      interObs.disconnect();
      for (const d of disposables) {
        d.dispose?.();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant, accentColor]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden opacity-70 transition-opacity duration-300 group-hover:opacity-100 ${className}`}
    />
  );
}
