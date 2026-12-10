import math, random, struct, subprocess, wave
from pathlib import Path

OUT = Path(r"D:\DEV\PreExamV2\public\arcade\kart-gp\audio")
SR = 44100
rng = random.Random(7)


def write_mp3(name, samples, bitrate="128k"):
    wav = OUT / f"{name}.wav"
    buf = bytearray()
    for s in samples:
        v = int(max(-32767, min(32767, math.tanh(s) * 32767)))
        buf += struct.pack("<h", v)
    with wave.open(str(wav), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes(bytes(buf))
    mp3 = OUT / f"{name}.mp3"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-b:a", bitrate, str(mp3)], check=True)
    wav.unlink()
    print(name, mp3.stat().st_size)


def tone(f, t):
    return math.sin(2 * math.pi * f * t)


# 1) Finish fanfare (3s): rising major arpeggio + cheer noise burst
def finish():
    n = int(3.0 * SR); out = []
    notes = [(523.25, 0.0), (659.25, 0.18), (783.99, 0.36), (1046.5, 0.54)]
    for i in range(n):
        t = i / SR; s = 0.0
        for f, st in notes:
            dt = t - st
            if dt >= 0:
                env = math.exp(-dt * 1.6) * min(1, dt * 60)
                s += 0.22 * env * (tone(f, dt) + 0.4 * tone(2 * f, dt))
        # chord sustain
        if t > 0.54:
            env = math.exp(-(t - 0.54) * 1.1)
            s += 0.12 * env * (tone(523.25, t) + tone(659.25, t) + tone(783.99, t) + tone(1046.5, t))
        # crowd cheer (filtered noise swell)
        env = max(0.0, math.sin(math.pi * min(1, t / 2.6))) ** 1.5
        s += 0.10 * env * (rng.random() * 2 - 1)
        out.append(s * 0.9)
    write_mp3("kart_finish", out)


# 2) Engine loop (3s, seamless): harmonic stack w/ cycle-aligned frequencies
def engine():
    n = int(3.0 * SR); out = []
    base = 66.0  # integer cycles over 3s -> 198 cycles => seamless
    for i in range(n):
        t = i / SR
        wob = 1.0 + 0.04 * math.sin(2 * math.pi * 4 * t)
        s = (0.5 * tone(base, t) + 0.28 * tone(base * 2, t) + 0.18 * tone(base * 3, t) + 0.1 * tone(base * 4, t))
        s *= wob
        s += 0.05 * (rng.random() * 2 - 1)
        out.append(s * 0.55)
    write_mp3("kart_engine_loop", out)


# 3) Crowd ambience (6s loop): smoothed noise murmur + faint swell
def crowd():
    n = int(6.0 * SR); out = []; lp = 0.0; lp2 = 0.0
    for i in range(n):
        t = i / SR
        x = rng.random() * 2 - 1
        lp += 0.08 * (x - lp); lp2 += 0.02 * (x - lp2)
        swell = 0.75 + 0.25 * math.sin(2 * math.pi * t / 6.0)
        out.append((1.9 * lp + 2.4 * lp2) * swell * 0.7)
    # crossfade ends for loop
    xf = int(0.4 * SR)
    for i in range(xf):
        a = i / xf
        out[i] = out[i] * a + out[n - xf + i] * (1 - a)
    write_mp3("kart_crowd_ambience", out[: n - xf])


# 4) Race BGM (~48s loop): 138 BPM synth-pop arcade racer (bass + arp + lead + kick/hat)
def bgm():
    bpm = 138.0; beat = 60.0 / bpm; bars = 24; n = int(bars * 4 * beat * SR); out = []
    prog = [(220.0, [220.0, 261.63, 329.63]), (174.61, [174.61, 220.0, 261.63]), (261.63, [261.63, 329.63, 392.0]), (196.0, [196.0, 246.94, 293.66])]
    lead = [659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 659.25, 523.25]
    for i in range(n):
        t = i / SR
        b = t / beat
        bar = int(b // 4) % len(prog)
        root, chord = prog[bar]
        s = 0.0
        # bass (8th notes)
        st = (b * 2) % 1.0
        s += 0.30 * math.exp(-st * 2.2) * tone(root / 2, t)
        # arpeggio (16th)
        k = int(b * 4) % 3
        sp = (b * 4) % 1.0
        s += 0.12 * math.exp(-sp * 3.0) * (tone(chord[k] * 2, t) + 0.3 * tone(chord[k] * 4, t))
        # kick on beats
        kp = (b % 1.0) * beat
        s += 0.55 * math.exp(-kp * 18) * tone(110 * math.exp(-kp * 14) + 40, t)
        # hat on off-beats
        hp = ((b + 0.5) % 1.0) * beat
        s += 0.07 * math.exp(-hp * 60) * (rng.random() * 2 - 1)
        # lead melody enters from bar 8
        if bar >= 0 and (int(b // 4)) >= 8:
            ln = int(b * 2) % len(lead)
            lp = (b * 2) % 1.0
            s += 0.10 * math.exp(-lp * 1.8) * (tone(lead[ln], t) + 0.25 * tone(lead[ln] * 2, t))
        out.append(s * 0.8)
    write_mp3("kart_race_bgm", out, bitrate="112k")


if __name__ == "__main__":
    finish(); engine(); crowd(); bgm()
