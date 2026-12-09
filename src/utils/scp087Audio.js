/**
 * SCP-087: Ascent — Horror Audio Engine
 * Automatically loads ElevenLabs SFX from /audio/scp087/*.mp3 if available,
 * and seamlessly falls back to procedural Web Audio API synthesis so horror
 * audio works 100% reliably in every environment.
 */

const SFX_PATHS = {
    ambience: '/audio/scp087/ambience.mp3',
    jumpscare: '/audio/scp087/jumpscare.mp3',
    doorOpen: '/audio/scp087/door-open.mp3',
    footstep: '/audio/scp087/footstep.mp3',
    whisper: '/audio/scp087/whisper.mp3',
    escape: '/audio/scp087/escape.mp3',
};

export class Scp087Audio {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.initialized = false;
        this.buffers = {};
        this.ambienceNode = null;
        this.ambienceGain = null;
        this.droneNodes = [];
        this.heartbeatTimer = null;
        this.whisperTimer = null;
        this.heartbeatBpm = 62;
        this.lastStepTime = 0;
    }

    init() {
        if (this.initialized) {
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            return;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();
            this.initialized = true;
            this._preloadElevenLabsFiles();
        } catch {
            // ignore audio init error
        }
    }

    async _preloadElevenLabsFiles() {
        if (!this.ctx) return;
        const entries = Object.entries(SFX_PATHS);
        await Promise.all(
            entries.map(async ([key, url]) => {
                try {
                    const res = await fetch(url);
                    if (!res.ok) return;
                    const ct = res.headers.get('content-type') || '';
                    if (!ct.includes('audio') && !ct.includes('octet-stream')) return;
                    const arr = await res.arrayBuffer();
                    const decoded = await this.ctx.decodeAudioData(arr);
                    this.buffers[key] = decoded;
                    if (key === 'ambience' && this.ambienceGain && !this.ambienceNode) {
                        this._startAmbienceBuffer();
                    }
                } catch {
                    // fallback to procedural audio
                }
            })
        );
    }

    setMuted(muted) {
        this.muted = !!muted;
        if (this.ambienceGain && this.ctx) {
            this.ambienceGain.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.1);
        }
    }

    setTension(ratio) {
        // ratio 0..1 increases heartbeat speed from 58 BPM to 126 BPM
        const clamped = Math.max(0, Math.min(1, ratio));
        this.heartbeatBpm = 58 + clamped * 68;
    }

    startAmbience() {
        this.init();
        if (!this.ctx) return;

        if (!this.ambienceGain) {
            this.ambienceGain = this.ctx.createGain();
            this.ambienceGain.gain.value = this.muted ? 0 : 0.28;
            this.ambienceGain.connect(this.ctx.destination);
        }

        if (this.buffers.ambience) {
            this._startAmbienceBuffer();
        } else if (this.droneNodes.length === 0) {
            this._startProceduralDrone();
        }

        this._startHeartbeatLoop();
        this._startWhisperLoop();
    }

    _startAmbienceBuffer() {
        if (!this.ctx || !this.buffers.ambience || this.ambienceNode) return;
        // Stop procedural drone if real ElevenLabs ambience loaded
        this.droneNodes.forEach((n) => {
            try { n.stop(); } catch { /* ignore */ }
        });
        this.droneNodes = [];

        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers.ambience;
        src.loop = true;
        src.connect(this.ambienceGain);
        src.start();
        this.ambienceNode = src;
    }

    _startProceduralDrone() {
        if (!this.ctx || !this.ambienceGain) return;
        const now = this.ctx.currentTime;

        // Deep sub-bass concrete rumble
        const osc1 = this.ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(38, now);

        const osc2 = this.ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(55.5, now); // eerie slight dissonance

        const lfo = this.ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.14, now);
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.setValueAtTime(6, now);
        lfo.connect(lfoGain);
        lfoGain.connect(osc2.frequency);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(115, now);

        const droneGain = this.ctx.createGain();
        droneGain.gain.setValueAtTime(0.45, now);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(droneGain);
        droneGain.connect(this.ambienceGain);

        osc1.start();
        osc2.start();
        lfo.start();
        this.droneNodes.push(osc1, osc2, lfo);
    }

    _startHeartbeatLoop() {
        if (this.heartbeatTimer) return;
        const beat = () => {
            if (!this.muted && this.ctx && this.ctx.state === 'running') {
                this._playHeartbeatThump(0);
                this._playHeartbeatThump(0.19);
            }
            const intervalMs = Math.max(450, (60 / this.heartbeatBpm) * 1000);
            this.heartbeatTimer = setTimeout(beat, intervalMs);
        };
        this.heartbeatTimer = setTimeout(beat, 1200);
    }

    _playHeartbeatThump(delay) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(62, t);
        osc.frequency.exponentialRampToValueAtTime(28, t + 0.14);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
    }

    _startWhisperLoop() {
        if (this.whisperTimer) return;
        const schedule = () => {
            const delay = 11000 + Math.random() * 14000;
            this.whisperTimer = setTimeout(() => {
                if (!this.muted && this.ctx && this.ctx.state === 'running') {
                    this.playWhisper();
                }
                schedule();
            }, delay);
        };
        schedule();
    }

    _playBuffer(key, volume = 0.7, rate = 1.0) {
        if (this.muted || !this.ctx || !this.buffers[key]) return false;
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers[key];
        src.playbackRate.value = rate;
        const g = this.ctx.createGain();
        g.gain.value = volume;
        src.connect(g);
        g.connect(this.ctx.destination);
        src.start();
        return true;
    }

    playFootstep() {
        if (this.muted || !this.ctx) return;
        const now = performance.now();
        if (now - this.lastStepTime < 340) return;
        this.lastStepTime = now;

        if (this._playBuffer('footstep', 0.35, 0.9 + Math.random() * 0.2)) return;

        // Procedural echoing concrete step
        const t = this.ctx.currentTime;
        const bufSize = Math.floor(this.ctx.sampleRate * 0.09);
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.25));
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(240 + Math.random() * 80, t);
        filter.Q.setValueAtTime(1.5, t);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

        noise.connect(filter);
        filter.connect(g);
        g.connect(this.ctx.destination);
        noise.start(t);
    }

    playDoorOpen() {
        this.init();
        if (this.muted || !this.ctx) return;
        if (this._playBuffer('doorOpen', 0.75)) return;

        // Procedural heavy steel creak
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(125, t);
        osc.frequency.linearRampToValueAtTime(92, t + 0.35);
        osc.frequency.linearRampToValueAtTime(140, t + 0.65);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(420, t);
        filter.Q.setValueAtTime(6, t);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.24, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);

        osc.connect(filter);
        filter.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.78);
    }

    playWhisper() {
        if (this.muted || !this.ctx) return;
        if (this._playBuffer('whisper', 0.38, 0.92 + Math.random() * 0.15)) return;

        // Procedural ghostly breathy whisper
        const t = this.ctx.currentTime;
        const dur = 1.4;
        const bufSize = Math.floor(this.ctx.sampleRate * dur);
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
            const env = Math.sin((i / bufSize) * Math.PI);
            data[i] = (Math.random() * 2 - 1) * env * 0.5;
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400 + Math.random() * 900, t);
        filter.Q.setValueAtTime(8, t);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.11, t);

        noise.connect(filter);
        filter.connect(g);
        g.connect(this.ctx.destination);
        noise.start(t);
    }

    playPaperRustle() {
        this.init();
        if (this.muted || !this.ctx) return;
        const t = this.ctx.currentTime;
        const bufSize = Math.floor(this.ctx.sampleRate * 0.18);
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1800, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.14, t);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.ctx.destination);
        src.start(t);
    }

    playJumpscare() {
        this.init();
        if (this.muted || !this.ctx) return;
        if (this._playBuffer('jumpscare', 0.95)) return;

        // Intense dissonant SCP-087-1 screech + sub slam
        const t = this.ctx.currentTime;
        const freqs = [185, 277, 466, 880, 1318];
        freqs.forEach((f, idx) => {
            const osc = this.ctx.createOscillator();
            osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
            osc.frequency.setValueAtTime(f * 1.15, t);
            osc.frequency.exponentialRampToValueAtTime(f * 0.62, t + 1.5);

            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.22, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);

            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 1.65);
        });

        // Distortion noise burst
        const bufSize = Math.floor(this.ctx.sampleRate * 1.3);
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.45));
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.45, t);
        noise.connect(ng);
        ng.connect(this.ctx.destination);
        noise.start(t);
    }

    playEscape() {
        this.init();
        if (this.muted || !this.ctx) return;
        if (this._playBuffer('escape', 0.8)) return;

        const t = this.ctx.currentTime;
        const chord = [261.63, 329.63, 392.0, 523.25];
        chord.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t + i * 0.08);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, t + i * 0.08);
            g.gain.linearRampToValueAtTime(0.14, t + i * 0.08 + 0.12);
            g.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(t + i * 0.08);
            osc.stop(t + 2.5);
        });
    }

    dispose() {
        if (this.heartbeatTimer) clearTimeout(this.heartbeatTimer);
        if (this.whisperTimer) clearTimeout(this.whisperTimer);
        this.heartbeatTimer = null;
        this.whisperTimer = null;
        try {
            if (this.ambienceNode) this.ambienceNode.stop();
        } catch { /* ignore */ }
        this.droneNodes.forEach((n) => {
            try { n.stop(); } catch { /* ignore */ }
        });
        this.droneNodes = [];
        if (this.ctx) {
            this.ctx.close().catch(() => {});
            this.ctx = null;
        }
        this.initialized = false;
    }
}
