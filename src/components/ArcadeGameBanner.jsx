'use client';
import React, { useEffect, useRef } from 'react';

/* ─────────────────────────────────────────────
   Live Animated Canvas Banner for Arcade Game Cards
   Supports: 'kart-rally' | 'space-quiz'
───────────────────────────────────────────── */
export default function ArcadeGameBanner({ gameType = 'kart-rally', className = '' }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let rafId = 0;
        let width = 520;
        let height = 160;
        let visible = true;

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = Math.max(240, rect.width || 520);
            height = Math.max(120, rect.height || 160);
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();

        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
        if (ro) ro.observe(canvas);

        const io =
            typeof IntersectionObserver !== 'undefined'
                ? new IntersectionObserver(
                      (entries) => {
                          visible = entries[0]?.isIntersecting ?? true;
                      },
                      { threshold: 0.05 }
                  )
                : null;
        if (io) io.observe(canvas);

        // ─── KART RALLY ANIMATION STATE ───
        const kartSparks = Array.from({ length: 24 }, () => ({
            x: Math.random(),
            y: Math.random(),
            speed: 0.35 + Math.random() * 0.65,
            size: 1.5 + Math.random() * 2.5,
        }));

        // ─── SPACE QUIZ ANIMATION STATE ───
        const stars = Array.from({ length: 55 }, () => ({
            x: Math.random(),
            y: Math.random(),
            r: 0.7 + Math.random() * 1.8,
            vy: 0.06 + Math.random() * 0.22,
            tw: Math.random() * Math.PI * 2,
        }));
        const meteors = [
            { x: 0.24, y: 0.15, label: 'ก', color: '#38bdf8', r: 15, vy: 0.14 },
            { x: 0.48, y: 0.45, label: 'ข', color: '#34d399', r: 16, vy: 0.12 },
            { x: 0.72, y: 0.25, label: 'ค', color: '#fbbf24', r: 15, vy: 0.16 },
            { x: 0.87, y: 0.6, label: 'ง', color: '#fb7185', r: 14, vy: 0.13 },
        ];
        const lasers = [];
        const bursts = [];
        let laserTimer = 0;

        const drawKartScene = (t) => {
            const horY = height * 0.54;

            // Sunset / Alpine sky gradient
            const sky = ctx.createLinearGradient(0, 0, 0, horY);
            sky.addColorStop(0, '#4c1d95');
            sky.addColorStop(0.55, '#db2777');
            sky.addColorStop(1, '#f97316');
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, width, horY + 2);

            // Glowing Sun
            const sunX = width * 0.74;
            const sunY = horY - 12;
            const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 58);
            sunGlow.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
            sunGlow.addColorStop(0.45, 'rgba(251, 146, 60, 0.55)');
            sunGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
            ctx.fillStyle = sunGlow;
            ctx.beginPath();
            ctx.arc(sunX, sunY, 58, 0, Math.PI * 2);
            ctx.fill();

            // Scrolling layered mountains
            ctx.fillStyle = '#3b1c63';
            ctx.beginPath();
            ctx.moveTo(0, horY);
            const mScroll = (t * 24) % 90;
            for (let x = -90; x <= width + 90; x += 45) {
                const px = x - mScroll;
                const peak = 18 + Math.abs(Math.sin(x * 0.04)) * 22;
                ctx.lineTo(px, horY - peak);
                ctx.lineTo(px + 22, horY - peak * 0.35);
            }
            ctx.lineTo(width, horY);
            ctx.closePath();
            ctx.fill();

            // Lush green roadside grass
            const grass = ctx.createLinearGradient(0, horY, 0, height);
            grass.addColorStop(0, '#166534');
            grass.addColorStop(1, '#15803d');
            ctx.fillStyle = grass;
            ctx.fillRect(0, horY, width, height - horY);

            // Perspective Curved Road
            const curve = Math.sin(t * 1.15) * 34;
            const cxTop = width * 0.64 + curve;
            const cxBot = width * 0.62;
            const topW = 36;
            const botW = width * 0.56;

            // Road surface
            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            ctx.moveTo(cxTop - topW / 2, horY);
            ctx.lineTo(cxTop + topW / 2, horY);
            ctx.lineTo(cxBot + botW / 2, height);
            ctx.lineTo(cxBot - botW / 2, height);
            ctx.closePath();
            ctx.fill();

            // Animated red/white curbs & dashed yellow centerline
            const strips = 10;
            const phase = (t * 7.5) % 1;
            for (let i = 0; i < strips; i++) {
                const p0 = (i + phase) / strips;
                const p1 = Math.min(1, (i + phase + 0.55) / strips);
                const z0 = p0 * p0;
                const z1 = p1 * p1;
                const y0 = horY + z0 * (height - horY);
                const y1 = horY + z1 * (height - horY);
                const c0 = cxTop + (cxBot - cxTop) * z0;
                const c1 = cxTop + (cxBot - cxTop) * z1;
                const w0 = topW + (botW - topW) * z0;
                const w1 = topW + (botW - topW) * z1;

                // Curbs
                const isRed = i % 2 === 0;
                ctx.fillStyle = isRed ? '#ef4444' : '#f8fafc';
                const cw0 = Math.max(3, w0 * 0.09);
                const cw1 = Math.max(5, w1 * 0.09);
                // Left curb
                ctx.beginPath();
                ctx.moveTo(c0 - w0 / 2 - cw0, y0);
                ctx.lineTo(c0 - w0 / 2, y0);
                ctx.lineTo(c1 - w1 / 2, y1);
                ctx.lineTo(c1 - w1 / 2 - cw1, y1);
                ctx.closePath();
                ctx.fill();
                // Right curb
                ctx.beginPath();
                ctx.moveTo(c0 + w0 / 2, y0);
                ctx.lineTo(c0 + w0 / 2 + cw0, y0);
                ctx.lineTo(c1 + w1 / 2 + cw1, y1);
                ctx.lineTo(c1 + w1 / 2, y1);
                ctx.closePath();
                ctx.fill();

                // Yellow center dash
                ctx.fillStyle = '#facc15';
                const dw0 = Math.max(1.5, w0 * 0.025);
                const dw1 = Math.max(2.5, w1 * 0.025);
                ctx.beginPath();
                ctx.moveTo(c0 - dw0, y0);
                ctx.lineTo(c0 + dw0, y0);
                ctx.lineTo(c1 + dw1, y1);
                ctx.lineTo(c1 - dw1, y1);
                ctx.closePath();
                ctx.fill();
            }

            // Glowing Cyan Boost Strip zipping along right lane
            const bp = (t * 1.45) % 1;
            const bz = bp * bp;
            const by = horY + bz * (height - horY);
            const bx = cxTop + (cxBot - cxTop) * bz + (topW + (botW - topW) * bz) * 0.16;
            const bw = 12 + bz * 34;
            const bh = 5 + bz * 14;
            ctx.save();
            ctx.fillStyle = 'rgba(6, 182, 212, 0.85)';
            ctx.shadowColor = '#22d3ee';
            ctx.shadowBlur = 12;
            ctx.fillRect(bx - bw / 2, by - bh / 2, bw, bh);
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(bx - bw * 0.3, by + bh * 0.25);
            ctx.lineTo(bx, by - bh * 0.25);
            ctx.lineTo(bx + bw * 0.3, by + bh * 0.25);
            ctx.stroke();
            ctx.restore();

            // Helper to draw stylized mini 3D Kart with Disney ears + turbo flame
            const drawMiniKart = (kx, ky, scale, bodyColor, earColor, boost) => {
                ctx.save();
                ctx.translate(kx, ky);
                ctx.scale(scale, scale);

                // Ground shadow
                ctx.fillStyle = 'rgba(0,0,0,0.45)';
                ctx.beginPath();
                ctx.ellipse(0, 12, 22, 6, 0, 0, Math.PI * 2);
                ctx.fill();

                // Turbo exhaust flames
                if (boost) {
                    const fl = 10 + Math.sin(t * 45) * 4;
                    ctx.fillStyle = '#38bdf8';
                    ctx.beginPath();
                    ctx.moveTo(-7, 8);
                    ctx.lineTo(0, 14 + fl);
                    ctx.lineTo(7, 8);
                    ctx.closePath();
                    ctx.fill();
                }

                // Tires
                ctx.fillStyle = '#0f172a';
                ctx.fillRect(-20, 0, 8, 12);
                ctx.fillRect(12, 0, 8, 12);

                // Kart chassis
                ctx.fillStyle = bodyColor;
                ctx.beginPath();
                ctx.roundRect(-16, -4, 32, 14, 6);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(-6, -2, 12, 4);

                // Cute rounded ears + head
                ctx.fillStyle = earColor;
                ctx.beginPath();
                ctx.arc(-8, -17, 5, 0, Math.PI * 2);
                ctx.arc(8, -17, 5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = bodyColor;
                ctx.beginPath();
                ctx.arc(0, -10, 8, 0, Math.PI * 2);
                ctx.fill();

                ctx.restore();
            };

            // Rival green kart ahead
            const bob1 = Math.sin(t * 9) * 1.6;
            drawMiniKart(cxTop + (cxBot - cxTop) * 0.35 - 24 + Math.sin(t * 2) * 10, horY + (height - horY) * 0.36 + bob1, 0.72, '#22c55e', '#14532d', false);
            // Rival blue kart mid
            const bob2 = Math.cos(t * 10) * 1.8;
            drawMiniKart(cxTop + (cxBot - cxTop) * 0.56 + 34 + Math.cos(t * 1.7) * 12, horY + (height - horY) * 0.56 + bob2, 0.9, '#3b82f6', '#1e3a8a', true);
            // Hero red kart foreground
            const bobHero = Math.sin(t * 12) * 1.5;
            drawMiniKart(cxBot - 6 + Math.sin(t * 2.2) * 18, height - 24 + bobHero, 1.18, '#ef4444', '#1e293b', true);

            // Speed sparkles
            ctx.fillStyle = 'rgba(254, 240, 138, 0.8)';
            for (const sp of kartSparks) {
                const sx = ((sp.x - t * sp.speed * 0.6) % 1 + 1) % 1;
                const sy = sp.y * horY;
                ctx.fillRect(sx * width, sy, sp.size * 5, 1.5);
            }
        };

        const drawSpaceScene = (t, dt) => {
            // Deep cosmic gradient
            const bg = ctx.createLinearGradient(0, 0, width, height);
            bg.addColorStop(0, '#0f0a2c');
            bg.addColorStop(0.55, '#1e1b4b');
            bg.addColorStop(1, '#0c4a6e');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, width, height);

            // Nebula glow blobs
            const n1 = ctx.createRadialGradient(width * 0.72, height * 0.35, 8, width * 0.72, height * 0.35, 110);
            n1.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
            n1.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = n1;
            ctx.fillRect(0, 0, width, height);

            const n2 = ctx.createRadialGradient(width * 0.3, height * 0.6, 8, width * 0.3, height * 0.6, 100);
            n2.addColorStop(0, 'rgba(168, 85, 247, 0.32)');
            n2.addColorStop(1, 'rgba(168, 85, 247, 0)');
            ctx.fillStyle = n2;
            ctx.fillRect(0, 0, width, height);

            // Parallax starfield
            for (const st of stars) {
                st.y = (st.y + st.vy * dt) % 1;
                const alpha = 0.45 + 0.55 * Math.sin(t * 3.5 + st.tw);
                ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
                ctx.beginPath();
                ctx.arc(st.x * width, st.y * height, st.r, 0, Math.PI * 2);
                ctx.fill();
            }

            // Hero spaceship position (gliding right-center)
            const shipX = width * 0.64 + Math.sin(t * 1.9) * (width * 0.2);
            const shipY = height - 24 + Math.cos(t * 4) * 2;

            // Fire neon lasers periodically
            laserTimer -= dt;
            if (laserTimer <= 0) {
                laserTimer = 0.48;
                lasers.push({ x: shipX, y: shipY - 14 });
            }

            // Update & draw lasers
            ctx.save();
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 10;
            ctx.fillStyle = '#7dd3fc';
            for (let i = lasers.length - 1; i >= 0; i--) {
                const l = lasers[i];
                l.y -= 260 * dt;
                ctx.fillRect(l.x - 2, l.y - 10, 4, 14);
                if (l.y < -16) {
                    lasers.splice(i, 1);
                    continue;
                }
                // Check meteor hits
                for (const m of meteors) {
                    const mx = m.x * width;
                    const my = m.y * height;
                    if (Math.hypot(l.x - mx, l.y - my) < m.r + 6) {
                        lasers.splice(i, 1);
                        for (let k = 0; k < 10; k++) {
                            const ang = (k / 10) * Math.PI * 2;
                            bursts.push({
                                x: mx,
                                y: my,
                                vx: Math.cos(ang) * (45 + Math.random() * 45),
                                vy: Math.sin(ang) * (45 + Math.random() * 45),
                                color: m.color,
                                life: 0.45,
                            });
                        }
                        m.y = -0.12;
                        m.x = 0.35 + Math.random() * 0.56;
                        break;
                    }
                }
            }
            ctx.restore();

            // Update & draw Quiz Choice Meteors
            for (const m of meteors) {
                m.y += m.vy * dt;
                if (m.y > 1.15) {
                    m.y = -0.12;
                    m.x = 0.32 + Math.random() * 0.6;
                }
                const mx = m.x * width;
                const my = m.y * height;
                ctx.save();
                ctx.shadowColor = m.color;
                ctx.shadowBlur = 12;
                ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                ctx.strokeStyle = m.color;
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(mx, my, m.r, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.shadowBlur = 0;
                ctx.fillStyle = '#ffffff';
                ctx.font = '900 13px Sarabun, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(m.label, mx, my + 1);
                ctx.restore();
            }

            // Update & draw particle bursts
            for (let i = bursts.length - 1; i >= 0; i--) {
                const b = bursts[i];
                b.life -= dt;
                b.x += b.vx * dt;
                b.y += b.vy * dt;
                if (b.life <= 0) {
                    bursts.splice(i, 1);
                    continue;
                }
                ctx.fillStyle = b.color;
                ctx.globalAlpha = Math.max(0, b.life / 0.45);
                ctx.beginPath();
                ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalAlpha = 1;
            }

            // Draw Hero Spaceship
            ctx.save();
            ctx.translate(shipX, shipY);
            // Thruster flame
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(-5, 10);
            ctx.lineTo(0, 18 + Math.sin(t * 40) * 4);
            ctx.lineTo(5, 10);
            ctx.closePath();
            ctx.fill();
            // Wings
            ctx.fillStyle = '#6366f1';
            ctx.beginPath();
            ctx.moveTo(0, -14);
            ctx.lineTo(16, 10);
            ctx.lineTo(5, 8);
            ctx.lineTo(-5, 8);
            ctx.lineTo(-16, 10);
            ctx.closePath();
            ctx.fill();
            // Cockpit
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.ellipse(0, -2, 4, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        };

        let lastTs = performance.now();
        const loop = (now) => {
            rafId = requestAnimationFrame(loop);
            const dt = Math.min(0.05, (now - lastTs) / 1000);
            lastTs = now;
            if (!visible) return;
            const t = now / 1000;
            if (gameType === 'space-quiz') {
                drawSpaceScene(t, dt);
            } else {
                drawKartScene(t);
            }
        };
        rafId = requestAnimationFrame(loop);

        return () => {
            cancelAnimationFrame(rafId);
            if (ro) ro.disconnect();
            if (io) io.disconnect();
        };
    }, [gameType]);

    return (
        <canvas
            ref={canvasRef}
            className={`w-full h-full block ${className}`}
            aria-hidden="true"
        />
    );
}
