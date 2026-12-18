// Live animated gameplay preview for Number Series Arena in SteamArcadeBanner
// Cycles through authentic D1 series puzzles, calculator step evaluations, green/red box feedback, and bot race.

const SCENES = [
    {
        // Variant 0: โหมด 10 ข้อ — อนุกรมพื้นฐาน
        label: 'โหมด 10 ข้อ (Speed)',
        palette: ['#064e3b', '#0f766e', '#042f2e'],
        accent: '#34d399',
        seq: ['3', '5', '7', '9', '11'],
        answer: '13',
        stepsRow2: ['+2', '+2', '+2', '+2', '+2'],
        stepsRow3: [],
        wrongAt: 1, // briefly show red on box 1 then green
        bots: [
            { name: 'YOU', score: 1240, isYou: true },
            { name: 'MILO', score: 1110, isYou: false },
            { name: 'LUNA', score: 980, isYou: false },
        ],
    },
    {
        // Variant 1: โหมด 20 ข้อ — อนุกรม 2 ชั้น (Fibonacci / Addition)
        label: 'โหมด 20 ข้อ (Standard)',
        palette: ['#0f172a', '#115e59', '#064e3b'],
        accent: '#2dd4bf',
        seq: ['4', '7', '11', '18', '29'],
        answer: '47',
        stepsRow2: ['+3', '+4', '+7', '+11', '+18'],
        stepsRow3: ['+1', '+3', '+4', '+7'],
        wrongAt: -1,
        bots: [
            { name: 'YOU', score: 2480, isYou: true },
            { name: 'LUNA', score: 2290, isYou: false },
            { name: 'BRUNO', score: 1940, isYou: false },
        ],
    },
    {
        // Variant 2: โหมด 30 ข้อ — เครื่องคิดเลขสูตรซ้อน
        label: 'โหมด 30 ข้อ (Marathon)',
        palette: ['#083344', '#155e75', '#0f172a'],
        accent: '#38bdf8',
        seq: ['9', '19', '39', '79', '159'],
        answer: '319',
        stepsRow2: ['9+1=10', '20', '40', '80', '160'],
        stepsRow3: ['×2', '×2', '×2', '×2'],
        wrongAt: 2,
        bots: [
            { name: 'YOU', score: 3650, isYou: true },
            { name: 'MILO', score: 3420, isYou: false },
            { name: 'BRUNO', score: 3100, isYou: false },
        ],
    },
    {
        // Variant 3: เครื่องคิดเลข + บอท
        label: 'เครื่องคิดเลข + แข่งบอท',
        palette: ['#1e1b4b', '#065f46', '#0f172a'],
        accent: '#fbbf24',
        seq: ['114', '107', '93', '72', '44'],
        answer: '9',
        stepsRow2: ['-7', '-14', '-21', '-28', '-35'],
        stepsRow3: ['-7', '-7', '-7', '-7'],
        wrongAt: -1,
        bots: [
            { name: 'YOU', score: 1890, isYou: true },
            { name: 'MILO', score: 1750, isYou: false },
            { name: 'LUNA', score: 1620, isYou: false },
        ],
    },
];

function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

export function startNumberSeriesBannerLoop(canvas, variant = 0) {
    if (!canvas) return () => {};
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};

    const scene = SCENES[variant % SCENES.length];
    let rafId = 0;
    const startTime = performance.now();

    const draw = (now) => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cw = canvas.clientWidth || 720;
        const ch = canvas.clientHeight || 310;
        if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
            canvas.width = Math.round(cw * dpr);
            canvas.height = Math.round(ch * dpr);
        }

        ctx.save();
        ctx.scale(dpr, dpr);

        const t = ((now - startTime) / 1000) % 7.5; // 7.5s seamless loop

        // Background gradient
        const bg = ctx.createLinearGradient(0, 0, cw, ch);
        bg.addColorStop(0, scene.palette[0]);
        bg.addColorStop(0.55, scene.palette[1]);
        bg.addColorStop(1, scene.palette[2]);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);

        // Subtle math grid lines
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx < cw; gx += 32) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, ch);
            ctx.stroke();
        }
        for (let gy = 0; gy < ch; gy += 32) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(cw, gy);
            ctx.stroke();
        }

        // Top HUD pill
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        roundRect(ctx, 18, 14, 210, 28, 10);
        ctx.fill();
        ctx.fillStyle = scene.accent;
        ctx.font = '800 12px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`🔢 ${scene.label}`, 30, 28);

        // Mini Live Scoreboard on top-right
        const sbW = 165;
        const sbX = cw - sbW - 18;
        const sbY = 14;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        roundRect(ctx, sbX, sbY, sbW, 82, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();

        scene.bots.forEach((b, bi) => {
            const by = sbY + 18 + bi * 22;
            const liveBonus = b.isYou ? Math.floor(Math.min(1, t / 5.5) * 145) : Math.floor(Math.min(1, t / 6.2) * 90);
            ctx.fillStyle = b.isYou ? '#34d399' : '#e2e8f0';
            ctx.font = b.isYou ? '900 11px system-ui, sans-serif' : '700 11px system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(`${bi === 0 ? '👑' : `#${bi + 1}`} ${b.name}`, sbX + 10, by);
            ctx.textAlign = 'right';
            ctx.fillStyle = '#fbbf24';
            ctx.fillText(`${(b.score + liveBonus).toLocaleString()}`, sbX + sbW - 10, by);
        });

        // Sequence Board Layout (centered left-to-right)
        const boxCount = scene.seq.length + 1; // +1 for '?'
        const boxW = Math.min(62, (cw - 80) / (boxCount + 0.6));
        const boxH = 48;
        const gap = 10;
        const totalW = boxCount * boxW + (boxCount - 1) * gap;
        const startX = Math.max(20, (cw - totalW) / 2 - 20);
        const row1Y = 74;
        const row2Y = row1Y + boxH + 18;
        const row3Y = row2Y + 34 + 14;

        // Animation progress: 5 steps fill from t=0.5s to t=5.0s
        const stepInterval = 0.82;
        const activeStep = Math.floor((t - 0.5) / stepInterval);

        // Draw Row 1 Boxes
        scene.seq.forEach((val, idx) => {
            const x = startX + idx * (boxW + gap);
            let borderCol = 'rgba(255,255,255,0.32)';
            let fillCol = 'rgba(255,255,255,0.12)';

            if (idx > 0) {
                const incomingIdx = idx - 1;
                const stepAge = t - (0.5 + incomingIdx * stepInterval);
                if (stepAge > 0.25) {
                    if (scene.wrongAt === incomingIdx && stepAge < 0.75) {
                        borderCol = '#fb7185';
                        fillCol = 'rgba(244,63,94,0.28)';
                    } else {
                        borderCol = '#34d399';
                        fillCol = 'rgba(16,185,129,0.26)';
                    }
                }
            }

            ctx.fillStyle = fillCol;
            roundRect(ctx, x, row1Y, boxW, boxH, 12);
            ctx.fill();
            ctx.strokeStyle = borderCol;
            ctx.lineWidth = 2.5;
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = '900 18px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(val, x + boxW / 2, row1Y + boxH / 2);
        });

        // Final '?' Box
        const qX = startX + scene.seq.length * (boxW + gap);
        const ansRevealed = t >= 0.5 + scene.seq.length * stepInterval;
        ctx.fillStyle = ansRevealed ? 'rgba(16,185,129,0.32)' : 'rgba(251,191,36,0.2)';
        roundRect(ctx, qX, row1Y, boxW + 10, boxH, 12);
        ctx.fill();
        ctx.strokeStyle = ansRevealed ? '#34d399' : '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = ansRevealed ? '#ffffff' : '#fde68a';
        ctx.font = '900 19px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ansRevealed ? scene.answer : '?', qX + (boxW + 10) / 2, row1Y + boxH / 2);

        // Draw Row 2 Calculator Step Boxes (staggered)
        scene.stepsRow2.forEach((stepTxt, idx) => {
            const x = startX + idx * (boxW + gap) + (boxW + gap) / 2;
            const stepAge = t - (0.5 + idx * stepInterval);
            const filled = stepAge >= 0;
            const isEvaluating = stepAge >= 0 && stepAge < 0.25;

            ctx.fillStyle = filled ? 'rgba(16,185,129,0.2)' : 'rgba(15,23,42,0.45)';
            roundRect(ctx, x, row2Y, boxW, 30, 8);
            ctx.fill();
            ctx.strokeStyle = isEvaluating
                ? '#fbbf24'
                : filled
                    ? (scene.wrongAt === idx && stepAge < 0.75 ? '#fb7185' : '#34d399')
                    : 'rgba(255,255,255,0.22)';
            ctx.lineWidth = 2;
            ctx.stroke();

            if (filled) {
                ctx.fillStyle = '#ffffff';
                ctx.font = '800 12px system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(stepTxt, x + boxW / 2, row2Y + 15);
            }
        });

        // Draw Row 3 Boxes if present
        if (scene.stepsRow3.length > 0) {
            scene.stepsRow3.forEach((stepTxt, idx) => {
                const x = startX + (idx + 1) * (boxW + gap);
                const filled = t >= 1.2 + idx * 0.55;
                ctx.fillStyle = filled ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.35)';
                roundRect(ctx, x, row3Y, boxW, 26, 7);
                ctx.fill();
                ctx.strokeStyle = filled ? '#38bdf8' : 'rgba(255,255,255,0.16)';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                if (filled) {
                    ctx.fillStyle = '#e0f2fe';
                    ctx.font = '800 11px system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(stepTxt, x + boxW / 2, row3Y + 13);
                }
            });
        }

        // Floating '+145 PTS!' celebration when solved
        if (ansRevealed) {
            const popAlpha = Math.max(0, Math.min(1, (7.2 - t) * 2));
            ctx.save();
            ctx.globalAlpha = popAlpha;
            ctx.fillStyle = '#10b981';
            roundRect(ctx, qX - 18, row1Y - 34, 96, 24, 999);
            ctx.fill();
            ctx.fillStyle = '#022c22';
            ctx.font = '900 12px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('✓ +145 PTS!', qX + 30, row1Y - 22);
            ctx.restore();
        }

        ctx.restore();
        rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
}
