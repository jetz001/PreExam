# SCP-087: Ascent — Design Specification

**Date:** 2026-12-09  
**Project:** PreExamV2 Arcade  
**Status:** Draft for Approval

---

## 1. Intent & Why

Create a tense, first-person 3D horror staircase escape game inspired by **SCP-087** for the PreExamV2 Arcade, flipping the descent into an **upward climb** (`SCP-087: Ascent`). Players (1–4) must read randomized exam questions pulled from Cloudflare **D1** taped to the stairwell wall at each landing and choose the correct door out of 4 randomized doors to ascend. A wrong choice triggers a lethal jumpscare and transitions the player into a live first-person spectator mode watching surviving teammates/rivals.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **True First-Person 3D Horror:** Concrete stairwell climbing upward in pitch darkness with a flashlight cone, dense black fog, flickering lights, and eerie entity sightings.
- **3 Mode Lengths:** `10`, `20`, and `30` junctions/floors.
- **D1 Randomized Questions & Shuffled Doors:** Questions are drawn randomly from D1 (`examService.getQuestions`), and the 4 answer choices (`A/B/C/D`) are randomly mapped to the 4 physical doors on every floor.
- **High-Stakes Permadeath + Live First-Person Spectator Mode:** Opening a wrong door triggers an SCP-087-1 jumpscare and instant death. Dead players automatically spectate a randomly selected surviving player's live first-person camera and can cycle/randomize between remaining survivors.
- **1–4 Player Multiplayer:** Integrated into PreExamV2's existing Unified Live Arcade Lobby (`Arcade.jsx`) with real-time state sync via Cloudflare Durable Objects (`RealtimeDO` WebSocket) and optional AI survivor bots.
- **Horror Soundscape:** ElevenLabs-generated horror SFX stored in `public/audio/scp087/` with a complete procedural Web Audio API fallback.
- **Cross-Device Playable:** Full PC controls (Pointer Lock + WASD + Mouse) and Mobile controls (virtual thumbstick + touch-look + action buttons).

### Non-Goals
- No combat, weapons, or inventory crafting.
- No live voice chat (WebRTC).
- No new backend database tables or separate game servers (reuses existing `arcade_rooms`, `arcade_scores`, `questions`, and `RealtimeDO`).

### Anti-Goals
- Unreadable Thai text on 3D walls (must use high-DPI CanvasTexture + one-tap/key HUD paper zoom).
- Predictable door positions (correct answer must never correlate with door index).
- Dead players stuck staring at a static Game Over screen while others are still climbing.

---

## 3. Approaches Considered

### Approach 1 (Selected): Full Free-Roam 3D First-Person (Three.js) + Arcade Lobby + RealtimeDO Sync
- Players physically climb dark 3D stairs, aim their flashlight at the wall-taped question paper, and walk up to/open one of 4 physical doors.
- Real-time player transforms (`floor, x, y, z, yaw, pitch, status, flashlightOn`) broadcast over existing `RealtimeDO` room channels (`join_room` / `send_message`), powering both in-world survivor silhouettes and live first-person Spectator Mode.
- **Why selected:** Delivers authentic SCP-087 dread and tension, reuses PreExamV2's existing Three.js + Arcade + RealtimeDO stack with zero new dependencies.

### Approach 2 (Rejected): Rail-Camera / Auto-Walk Point-and-Click
- Camera automatically climbs stairs and stops in front of 4 doors for clicking.
- **Why rejected:** Removes player agency and the claustrophobic feeling of walking through dark stairwells with a flashlight.

---

## 4. Gameplay & System Design

### 4.1 Modes (Registered in `ARCADE_CATALOG['scp-087']`)
| Map ID | Label | Floors / Junctions |
|---|---|---|
| `scp-10` | บันไดมรณะ 10 ทางแยก | 10 floors |
| `scp-20` | บันไดมรณะ 20 ทางแยก | 20 floors |
| `scp-30` | บันไดมรณะ 30 ทางแยก | 30 floors |

### 4.2 Floor Layout & Procedural Ascending Stairwell
Each floor `F` (from `1` to `totalFloors`) is built procedurally in Three.js with dynamic recycling (keeping active floors `[F-1, F, F+1]` mounted for smooth 60fps even in 30-floor mode):
1. **Staircase Segment:** Concrete steps ascending to Landing `F`, flanked by stained concrete walls, rusty iron handrails, stenciled floor number (`FLOOR 01 / 10`), and a dim flickering cage light.
2. **Junction Landing `F`:**
   - **Question Paper on Wall:** Mounted prominently on the wall facing the player before the 4-door junction, taped with masking tape and illuminated by a dim overhead spotlight. Rendered via high-DPI `THREE.CanvasTexture` (1024×1024) with crisp Thai font (`Sarabun` / `Prompt` / system sans), subject badge, question text, and choice legend.
   - **Quick-Read Paper Zoom:** Pressing `E` / `Q` / tapping `อ่านกระดาษ` opens a weathered paper overlay on the HUD so long Thai exam questions are effortlessly legible without pausing the eerie atmosphere.
   - **4 Doors (Junctions):** Four heavy industrial/steel doors arranged across the junction corridor, each with a glowing/illuminated door plaque (`ประตู 1`–`ประตู 4`) showing one shuffled choice text. Walking up to a door highlights it with a `[E / คลิก] เปิดประตู` prompt (or pressing keys `1`–`4` when at the junction).

### 4.3 D1 Question Fetching & Seeded Randomization
- Fetches `totalFloors + 10` questions from D1 via `examService.getQuestions({ limit: totalFloors + 15, random: true })`, falling back to a built-in exam pool if the API returns fewer than needed.
- Uses a deterministic seeded PRNG derived from `roomId` (for multiplayer rooms so all 1–4 players face the same randomized stairwell questions and door layout) or `Math.random()` (for solo runs).
- For every floor `i`, the 4 choices `{A, B, C, D}` are Fisher-Yates shuffled into `doors[0..3]`. `correctDoorIndex` is the shuffled index matching `question.correct_answer`.

### 4.4 Outcomes: Correct, Wrong (Permadeath), and Escape
- **Correct Door:** Heavy steel creak SFX, door swings open revealing the next upward flight of stairs, subtle green/warm dim corridor light, `floor` increments (`F → F+1`), and a brief confirmation indicator.
- **Final Floor Escape (`F === totalFloors`):** Opening the correct door on the final floor floods the doorway with bright daylight + relief audio → status becomes `'escaped'`, recording completion time and score.
- **Wrong Door (Permadeath):**
  - Door bursts open into pitch black.
  - **SCP-087-1 Entity** (pale gaunt horror face with hollow eyes and wide unsettling grin) lunges straight into the first-person camera with violent screen shake, red/white strobe flashes, and ElevenLabs jumpscare shriek (2.2s sequence).
  - Player status becomes `'dead'`.

### 4.5 1–4 Player Multiplayer & Live First-Person Spectator Mode
- **Lobby Integration:** Uses existing `Arcade.jsx` Create/Join Room flow (`maxPlayers: 4`, optional AI bots). Also accessible directly via `/arcade/scp-087` for quick solo/bot play.
- **Realtime Sync (`RealtimeDO`):**
  - Joins WebSocket room `scp087_<roomId>` via `createRoomRealtimeClient`.
  - Broadcasts compact state packets at ~12 Hz (`type: 'scp_state'`, `playerId, name, floor, localX, localY, localZ, yaw, pitch, status, flashlightOn`) plus event packets (`scp_door_result`, `scp_escaped`, `scp_died`).
  - Remote alive players on the same/adjacent floor appear as shadowy 3D survivor figures with active flashlight beams and nameplates.
- **AI Survivor Bots:** When fewer than 4 human players are in the room (and bots are enabled), bots climb floor-by-floor with realistic pacing, pause to inspect the wall paper, and choose doors (~78% accuracy), updating their 3D coordinates/yaw/pitch every frame so dead players can spectate them too.
- **First-Person Spectator Mode:**
  - Triggered automatically after the 2.2s death sequence if at least 1 other survivor (human or bot) is still `'alive'`.
  - Automatically picks a **random surviving player** as the initial target.
  - Renders the exact 3D scene of the spectated player's current floor from their **first-person camera** (smoothly lerped position, yaw, pitch, flashlight cone) with a grainy VHS/bodycam HUD (`REC ● SPECTATING: <Name> | ชั้น X/N`).
  - Controls to switch targets: `◀ คนก่อนหน้า`, `🎲 สุ่มคนอื่น`, `คนถัดไป ▶` (or `A` / `Space` / `D`).
  - If the watched player dies, the spectator sees the jumpscare/death feed and auto-switches to another random survivor after 1.5s.
  - When all players have either `'escaped'` or `'dead'`, displays the **Escape Report** with survival rankings, floor reached, time taken, and missed-question review, and posts scores via `/arcade/scores`.

### 4.6 Audio Architecture (ElevenLabs + Procedural Fallback)
- Audio manager module `src/utils/scp087Audio.js` attempts to load ElevenLabs SFX from `/audio/scp087/`:
  - `ambience.mp3` — dark stairwell drone
  - `jumpscare.mp3` — terrifying SCP-087-1 shriek
  - `door-open.mp3` — heavy creaking metal door
  - `footstep.mp3` — concrete stairwell footsteps
  - `whisper.mp3` — eerie distant whisper
  - `escape.mp3` — daylight exit wind/chime
- Every sound has a built-in Web Audio API procedural fallback (filtered noise drones, dissonant screech oscillator bursts, heartbeat thumps, metallic door resonance) so audio works 100% reliably even offline or if a file isn't generated yet.

---

## 5. File & Component Map

- `src/views/Scp087Game.jsx` — Main Three.js 3D First-Person game view, HUD, Paper Zoom modal, Spectator Mode UI, Escape Report, PC/Mobile controls, and RealtimeDO multiplayer sync.
- `src/utils/scp087Scene.js` — Three.js procedural stairwell builder, high-DPI Thai wall-paper CanvasTexture generator, 4-door junction builder, SCP-087-1 entity mesh, survivor silhouette meshes, and flashlight/fog lighting.
- `src/utils/scp087Audio.js` — Audio engine supporting ElevenLabs `.mp3` files in `public/audio/scp087/` with procedural Web Audio API fallback.
- `src/views/Arcade.jsx` — Register `scp-087` in `ARCADE_CATALOG`, filter tabs, and fullscreen launcher.
- `src/App.jsx` — Add `/arcade/scp-087` route for direct access.
- `public/audio/scp087/*.mp3` — Horror SFX assets (generated via ElevenLabs).

---

## 6. Builder Calls (Defaults Chosen)
- **Stairwell Floor Recycling:** Keep 3 floors mounted (`current-1`, `current`, `current+1`) to guarantee 60fps in 30-floor mode without memory bloat.
- **Match End Condition:** Match ends when all human players have either escaped or died (or when a solo player escapes/dies and chooses to exit spectator).
- **Heartbeat Tension:** Dynamic heartbeat tempo speeds up as `floor / totalFloors` progresses and when standing near doors.
