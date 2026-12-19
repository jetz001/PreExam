/**
 * PreExam Liquid Aurora & Soft Bokeh Background Engine (.js — Pure WebGL GLSL)
 *
 * Ultra-smooth 60fps shader-driven background:
 * - Zero external dependencies & zero network assets (instant first paint)
 * - 2-pass domain-warped silk aurora waves in PreExam's royal purple palette
 *   accented with pastel rose, sky cyan, soft mint, and warm gold crests
 * - Multi-layer soft depth-of-field bokeh light motes drifting gently
 * - Smooth damped mouse-following aura + interactive mode-hover accent tint
 * - Anti-banding micro-dither for studio-grade smooth gradients
 * - Respects prefers-reduced-motion, pauses when tab is hidden, full GPU cleanup
 */

const VERTEX_SHADER = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  uniform vec2 u_resolution;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform vec3 u_accentColor;
  uniform float u_accentMix;

  // Fast 2D hash & smooth value noise
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Smooth 4-octave FBM with slight rotation per octave to eliminate grid artifacts
  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 1.92 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  // Soft depth-of-field bokeh layer
  vec3 bokehLayer(vec2 uv, float scale, float speed, float seed, float blur) {
    vec2 gv = uv * scale;
    gv.y -= u_time * speed;
    gv.x += sin(u_time * 0.25 + seed) * 0.35;

    vec2 id = floor(gv);
    vec2 f = fract(gv) - 0.5;

    vec3 col = vec3(0.0);

    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 offs = vec2(float(x), float(y));
        vec2 cellId = id + offs;
        float h1 = hash21(cellId + seed);
        if (h1 < 0.62) continue; // Keep sparse and refined

        float h2 = hash21(cellId + seed + 17.3);
        float h3 = hash21(cellId + seed + 43.7);

        vec2 pos = offs + vec2(
          (h2 - 0.5) * 0.72 + sin(u_time * (0.4 + h3 * 0.5) + h1 * 6.2831) * 0.14,
          (h3 - 0.5) * 0.72 + cos(u_time * (0.35 + h2 * 0.4) + h2 * 6.2831) * 0.14
        );

        float d = length(f - pos);
        float radius = mix(0.055, 0.19, fract(h1 * 13.7));
        float sparkle = 0.62 + 0.38 * sin(u_time * (1.1 + h2 * 1.6) + h3 * 6.2831);

        // Soft outer halo + gentle bright core
        float disc = smoothstep(radius + blur, radius * 0.25, d);
        float core = smoothstep(radius * 0.55, 0.0, d) * 0.5;
        float intensity = (disc * 0.65 + core) * sparkle;

        // Pastel palette matching reference & PreExam brand
        vec3 tint;
        if (h3 < 0.28) {
          tint = vec3(0.98, 0.55, 0.80); // Soft rose pink
        } else if (h3 < 0.56) {
          tint = vec3(0.40, 0.86, 0.99); // Sky cyan
        } else if (h3 < 0.80) {
          tint = vec3(0.99, 0.88, 0.45); // Warm butter gold
        } else {
          tint = vec3(0.75, 0.96, 0.86); // Mint pearl
        }

        col += tint * intensity;
      }
    }
    return col;
  }

  void main() {
    vec2 res = u_resolution;
    vec2 uv = gl_FragCoord.xy / res;
    vec2 aspectUv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);

    // Subtle mouse parallax offset
    vec2 mouseNorm = u_mouse;
    vec2 p = aspectUv * 1.35;
    p += mouseNorm * 0.08;

    float t = u_time * 0.14;

    // 2-pass domain warping for silky liquid aurora motion
    vec2 q = vec2(
      fbm(p + vec2(0.0, 0.0) + vec2(t * 0.7, -t * 0.4)),
      fbm(p + vec2(5.2, 1.3) + vec2(-t * 0.5, t * 0.6))
    );

    vec2 r = vec2(
      fbm(p + 2.6 * q + vec2(1.7, 9.2) + vec2(t * 0.45, t * 0.35)),
      fbm(p + 2.6 * q + vec2(8.3, 2.8) + vec2(-t * 0.35, -t * 0.5))
    );

    float flow = fbm(p + 2.4 * r);

    // Deep royal PreExam violet base (richer depth toward edges)
    vec3 colDeepViolet = vec3(0.145, 0.043, 0.325); // #250b53
    vec3 colRoyalPurple = vec3(0.325, 0.118, 0.640); // #531ea3
    vec3 colLavender = vec3(0.565, 0.275, 0.895);    // #9046e4
    vec3 colRose = vec3(0.945, 0.380, 0.680);        // #f161ad
    vec3 colCyan = vec3(0.180, 0.780, 0.955);        // #2ec7f4
    vec3 colGold = vec3(0.990, 0.835, 0.340);        // #fcd557

    // Base vertical + radial studio gradient
    float radialCenter = smoothstep(1.25, 0.0, length(aspectUv * vec2(0.85, 1.05)));
    vec3 color = mix(colDeepViolet, colRoyalPurple, clamp(radialCenter * 0.9 + uv.y * 0.35, 0.0, 1.0));

    // Blend flowing liquid silk ribbons
    float silkA = smoothstep(0.24, 0.78, flow);
    float silkB = smoothstep(0.35, 0.85, length(q) * 0.82);
    float silkCrest = smoothstep(0.56, 0.92, r.x * 0.65 + flow * 0.55);

    color = mix(color, colLavender, silkA * 0.48);

    // Push colorful aurora bands gracefully toward left/right flanks so center stays calm
    float flankMask = smoothstep(0.14, 0.82, abs(aspectUv.x));
    float upperGlow = smoothstep(-0.35, 0.65, aspectUv.y);

    // Left flank rose-magenta silk, right flank cyan-mint silk, subtle gold crests
    float leftBias = smoothstep(0.35, -0.65, aspectUv.x);
    float rightBias = smoothstep(-0.35, 0.65, aspectUv.x);

    color += colRose * silkB * leftBias * (0.28 + 0.14 * upperGlow);
    color += colCyan * silkCrest * rightBias * (0.26 + 0.14 * upperGlow);
    color += colGold * pow(silkCrest, 2.2) * (0.12 + 0.10 * flankMask);

    // Smooth interactive accent tint when user hovers a mode card
    color += u_accentColor * (silkA * 0.18 + radialCenter * 0.09) * u_accentMix;

    // Velvety cursor-following light bloom
    vec2 mouseAspect = mouseNorm * vec2(res.x / min(res.x, res.y), res.y / min(res.x, res.y)) * 0.5;
    float mouseDist = length(aspectUv - mouseAspect);
    float mouseBloom = exp(-mouseDist * mouseDist * 3.2) * 0.16;
    color += mix(vec3(0.75, 0.52, 1.0), u_accentColor, u_accentMix * 0.7) * mouseBloom;

    // Two soft depth-of-field bokeh layers (distant tiny shimmer + closer dreamy orbs)
    vec3 bokehFar = bokehLayer(aspectUv + mouseNorm * 0.03, 5.2, 0.045, 3.1, 0.075);
    vec3 bokehNear = bokehLayer(aspectUv + mouseNorm * 0.07, 2.8, 0.075, 11.7, 0.14);

    // Keep bokeh slightly softer right behind the center cards for maximum legibility
    float bokehCalm = mix(0.42, 1.0, smoothstep(0.18, 0.62, abs(aspectUv.x)));
    color += bokehFar * 0.24 * bokehCalm;
    color += bokehNear * 0.20 * bokehCalm;

    // Subtle cinematic vignette & calm center readability depth
    float vig = smoothstep(1.45, 0.35, length(aspectUv * vec2(0.78, 0.95)));
    color *= mix(0.76, 1.02, vig);

    // Anti-banding micro-dither (eliminates 8-bit gradient stripes)
    float grain = (hash21(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.014;
    color += grain;

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

const HOVER_ACCENT_RGB = {
  idle: [0.68, 0.42, 0.98], // Soft violet
  solo: [0.98, 0.36, 0.56], // Rose pink
  group: [0.14, 0.82, 0.95], // Luminous cyan
  arcade: [0.99, 0.74, 0.22], // Warm amber gold
};

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function createPreExamAuroraBg(container) {
  if (!container) return { destroy: () => {}, setHoverMode: () => {} };

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isMobile =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(max-width: 767px), (pointer: coarse)').matches;

  const canvas = document.createElement('canvas');
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.pointerEvents = 'none';
  container.appendChild(canvas);

  const gl =
    canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: isMobile ? 'low-power' : 'default',
    }) ||
    canvas.getContext('experimental-webgl');

  if (!gl) {
    // Graceful fallback if WebGL is unavailable (CSS gradient in Home.jsx stays visible)
    if (canvas.parentNode === container) container.removeChild(canvas);
    return { destroy: () => {}, setHoverMode: () => {} };
  }

  const fragmentSource = isMobile
    ? FRAGMENT_SHADER.replace('precision highp float;', 'precision mediump float;')
    : FRAGMENT_SHADER;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    if (canvas.parentNode === container) container.removeChild(canvas);
    return { destroy: () => {}, setHoverMode: () => {} };
  }

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (canvas.parentNode === container) container.removeChild(canvas);
    return { destroy: () => {}, setHoverMode: () => {} };
  }

  gl.useProgram(program);

  // Full-screen triangle-strip quad
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const posLoc = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const uResolution = gl.getUniformLocation(program, 'u_resolution');
  const uTime = gl.getUniformLocation(program, 'u_time');
  const uMouse = gl.getUniformLocation(program, 'u_mouse');
  const uAccentColor = gl.getUniformLocation(program, 'u_accentColor');
  const uAccentMix = gl.getUniformLocation(program, 'u_accentMix');

  // Resize with capped DPR (on mobile, soft aurora looks identical at ~0.55x resolution with ~8x less GPU work)
  function resize() {
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = isMobile ? Math.min(rawDpr, 0.55) : Math.min(rawDpr, 1.25);
    const w = Math.max(1, Math.floor((container.clientWidth || window.innerWidth) * dpr));
    const h = Math.max(1, Math.floor((container.clientHeight || window.innerHeight) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }
  resize();

  // Smooth interactive state
  const targetMouse = { x: 0, y: 0 };
  const smoothMouse = { x: 0, y: 0 };
  let targetAccent = HOVER_ACCENT_RGB.idle;
  const smoothAccent = [...HOVER_ACCENT_RGB.idle];
  let targetAccentMix = 0.0;
  let smoothAccentMix = 0.0;

  function onPointerMove(e) {
    if (isMobile) return;
    targetMouse.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2.0;
    targetMouse.y = -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2.0;
  }

  if (!isMobile) {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
  }
  window.addEventListener('resize', resize, { passive: true });

  let rafId = 0;
  let destroyed = false;
  let isInView = true;
  let lastTime = performance.now();
  let lastDrawTime = 0;
  let elapsed = 4.5; // Start at an already-lush wave phase
  const minFrameMs = isMobile ? 33 : 0; // ~30fps on mobile for cool battery & silky scroll

  function shouldAnimate() {
    return !destroyed && !reducedMotion && !document.hidden && isInView;
  }

  function startLoop() {
    if (shouldAnimate() && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function frame(now) {
    if (destroyed) return;
    rafId = 0;

    if (minFrameMs > 0 && lastDrawTime > 0 && now - lastDrawTime < minFrameMs) {
      if (shouldAnimate()) {
        rafId = requestAnimationFrame(frame);
      }
      return;
    }
    lastDrawTime = now;

    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (!reducedMotion) {
      elapsed += dt;
    }

    // Exponential damping for velvety feel
    const lerp = 1.0 - Math.exp(-dt * 4.5);
    smoothMouse.x += (targetMouse.x - smoothMouse.x) * lerp;
    smoothMouse.y += (targetMouse.y - smoothMouse.y) * lerp;

    for (let i = 0; i < 3; i++) {
      smoothAccent[i] += (targetAccent[i] - smoothAccent[i]) * lerp;
    }
    smoothAccentMix += (targetAccentMix - smoothAccentMix) * lerp;

    gl.uniform2f(uResolution, canvas.width, canvas.height);
    gl.uniform1f(uTime, elapsed);
    gl.uniform2f(uMouse, smoothMouse.x, smoothMouse.y);
    gl.uniform3f(uAccentColor, smoothAccent[0], smoothAccent[1], smoothAccent[2]);
    gl.uniform1f(uAccentMix, smoothAccentMix);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (shouldAnimate()) {
      rafId = requestAnimationFrame(frame);
    }
  }

  function onVisibilityChange() {
    if (document.hidden) stopLoop();
    else startLoop();
  }

  // Pause WebGL completely when hero is scrolled out of view
  let observer = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        isInView = Boolean(entries[0]?.isIntersecting);
        if (isInView) startLoop();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    observer.observe(container);
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  rafId = requestAnimationFrame(frame);

  return {
    setHoverMode(mode) {
      if (mode && mode !== 'idle' && HOVER_ACCENT_RGB[mode]) {
        targetAccent = HOVER_ACCENT_RGB[mode];
        targetAccentMix = 1.0;
      } else {
        targetAccent = HOVER_ACCENT_RGB.idle;
        targetAccentMix = 0.0;
      }
    },
    destroy() {
      destroyed = true;
      stopLoop();
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (!isMobile) {
        window.removeEventListener('pointermove', onPointerMove);
      }
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);

      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      const loseCtx = gl.getExtension('WEBGL_lose_context');
      if (loseCtx) loseCtx.loseContext();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    },
  };
}
