'use client';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    Gamepad2,
    Trophy,
    Play,
    X,
    Crown,
    Medal,
    Award,
    Loader2,
    Plus,
    RefreshCw,
    Bot,
    User,
    Users,
    Flag,
    Rocket,
    MapPin,
    Trash2,
    LogOut,
    Sparkles,
    Radio,
    CheckCircle2,
} from 'lucide-react';
import HomeNavbar from '../components/HomeNavbar';
import api from '../services/api';
import ArcadeChat from '../components/ArcadeChat';
import SpaceQuizShooter from './SpaceQuizShooter';
import KartRallyGame, { KART_MAPS } from './KartRallyGame';
import Scp087Game, { SCP_MAPS } from './Scp087Game';
import NumberSeriesGame, { SERIES_MAPS } from './NumberSeriesGame';
import SteamArcadeBanner from '../components/SteamArcadeBanner';

/* ─────────────────────────────────────────────
   Game Catalog & Map Definitions
───────────────────────────────────────────── */
const ARCADE_CATALOG = {
    'kart-rally': {
        type: 'kart-rally',
        gameId: 'kart-rally-gp',
        title: 'PreExam Kart GP',
        shortTitle: 'Kart GP',
        subtitle: 'ซิ่ง 3D ตอบคำถาม ก.พ. ป้ายบูสท์ & ฟ้าผ่า',
        badgeText: 'KART RACING',
        maxPlayers: 4,
        defaultBots: 3,
        headerGradient: 'from-rose-600 via-orange-500 to-amber-500',
        borderAccent: 'border-amber-400/50',
        glowColor: 'rgba(249, 115, 22, 0.35)',
        maps: KART_MAPS.map((m) => ({
            id: m.id,
            label: `${m.label} (${m.duration} วิ)`,
            desc: m.desc,
            duration: m.duration,
        })),
    },
    'space-quiz': {
        type: 'space-quiz',
        gameId: 'space-quiz-shooter',
        title: 'Space Quiz Shooter',
        shortTitle: 'Space Quiz',
        subtitle: 'ยิงอุกกาบาตคำตอบ ก.พ. เก็บคอมโบทะลุจักรวาล',
        badgeText: 'SPACE SHOOTER',
        maxPlayers: 4,
        defaultBots: 0,
        headerGradient: 'from-indigo-600 via-violet-600 to-cyan-500',
        borderAccent: 'border-cyan-400/50',
        glowColor: 'rgba(56, 189, 248, 0.35)',
        maps: [
            { id: 'standard-10', label: 'ตะลุยอวกาศ 10 ข้อ', desc: 'รอบมาตรฐาน รวดเร็วทันใจ', questionLimit: 10, playMode: 'solo' },
            { id: 'marathon-20', label: 'มาราธอน 20 ข้อ', desc: 'จัดเต็มคลังข้อสอบ เก็บแต้มยาวๆ', questionLimit: 20, playMode: 'solo' },
            { id: 'battle-2p', label: 'ดวล 2P บนจอเดียว', desc: 'แข่งยิงคำตอบ 2 คนพร้อมกัน', questionLimit: 10, playMode: 'multi' },
        ],
    },
    'scp-087': {
        type: 'scp-087',
        gameId: 'scp-087-ascent',
        title: 'STAIRWELL 404: บันไดมรณะขึ้นชั้น',
        shortTitle: 'Stairwell 404',
        subtitle: 'หนีตาย 3D มุมมองบุคคลที่ 1 สุ่มข้อสอบ D1 & ประตูทางแยก',
        badgeText: 'HORROR ESCAPE',
        maxPlayers: 4,
        defaultBots: 3,
        headerGradient: 'from-red-900 via-rose-800 to-zinc-900',
        borderAccent: 'border-red-500/60',
        glowColor: 'rgba(220, 38, 38, 0.45)',
        maps: SCP_MAPS.map((m) => ({
            id: m.id,
            label: m.label,
            desc: m.desc,
            floors: m.floors,
        })),
    },
    'number-series': {
        type: 'number-series',
        gameId: 'number-series-arena',
        title: 'อนุกรม (Number Series Arena)',
        shortTitle: 'อนุกรม',
        subtitle: 'ฝึกหาความถี่อนุกรม ก.พ. จาก D1 พร้อมเครื่องคิดเลขในตัว & แข่งกับบอท',
        badgeText: 'MATH SPEED',
        maxPlayers: 4,
        defaultBots: 3,
        headerGradient: 'from-emerald-600 via-teal-600 to-cyan-600',
        borderAccent: 'border-emerald-400/60',
        glowColor: 'rgba(16, 185, 129, 0.4)',
        maps: SERIES_MAPS.map((m) => ({
            id: m.id,
            label: m.label,
            desc: m.desc,
            questionLimit: m.questionLimit,
        })),
    },
};

function getGameMeta(gameType) {
    return ARCADE_CATALOG[gameType] || ARCADE_CATALOG['kart-rally'];
}

function getOrCreatePlayerIdentity() {
    if (typeof window === 'undefined') {
        return { id: 'guest_ssr', name: 'ผู้เล่น' };
    }
    try {
        const userStr = localStorage.getItem('user');
        if (userStr) {
            const u = JSON.parse(userStr);
            const name = u.display_name || u.username || u.name || 'ผู้เล่น';
            const id = String(u.id || u.user_id || `u_${name}`);
            return { id, name };
        }
    } catch {
        // ignore JSON parse error
    }
    let guestId = localStorage.getItem('preexam_arcade_guest_id');
    if (!guestId) {
        guestId = 'guest_' + Math.random().toString(36).slice(2, 8);
        localStorage.setItem('preexam_arcade_guest_id', guestId);
    }
    const savedName = localStorage.getItem('preexam_arcade_guest_name') || `นักแข่ง_${guestId.slice(-3).toUpperCase()}`;
    return { id: guestId, name: savedName };
}

/* ─────────────────────────────────────────────
   Unified Live Arcade Lobby
───────────────────────────────────────────── */
export default function Arcade() {
    const [player, setPlayer] = useState({ id: 'guest', name: 'ผู้เล่น' });

    // Live rooms state
    const [rooms, setRooms] = useState([]);
    const [loadingRooms, setLoadingRooms] = useState(true);
    const [filterGame, setFilterGame] = useState('all'); // 'all' | 'kart-rally' | 'space-quiz'
    const [actionBusy, setActionBusy] = useState(false);
    const [toast, setToast] = useState(null);

    // Create Room Modal state
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [createGameType, setCreateGameType] = useState('kart-rally');
    const [createMapId, setCreateMapId] = useState('alpine-30');
    const [createBotCount, setCreateBotCount] = useState(3);
    const [createName, setCreateName] = useState('');

    // Active Waiting Room & Active Playing Session
    const [activeRoom, setActiveRoom] = useState(null);
    const [playingSession, setPlayingSession] = useState(null); // { roomId, gameType, mapId, roster, isHost }

    // Leaderboard Modal
    const [leaderboardGame, setLeaderboardGame] = useState(null);
    const [leaderboardData, setLeaderboardData] = useState([]);
    const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);

    const activeRoomRef = useRef(null);
    activeRoomRef.current = activeRoom;

    const showToast = useCallback((msg, tone = 'info') => {
        setToast({ msg, tone });
        setTimeout(() => setToast(null), 3200);
    }, []);

    useEffect(() => {
        const ident = getOrCreatePlayerIdentity();
        setPlayer(ident);
        setCreateName(ident.name);
    }, []);

    // Fetch live rooms
    const fetchRooms = useCallback(async (silent = false) => {
        if (!silent) setLoadingRooms(true);
        try {
            const res = await api.get('/arcade/rooms');
            if (res?.data?.success && Array.isArray(res.data.data)) {
                setRooms(res.data.data);
            }
        } catch (err) {
            console.error('Failed to fetch arcade rooms:', err);
        } finally {
            if (!silent) setLoadingRooms(false);
        }
    }, []);

    // Poll lobby rooms every 4s when not inside a game
    useEffect(() => {
        if (playingSession) return;
        fetchRooms(false);
        const timer = setInterval(() => fetchRooms(true), 4000);
        return () => clearInterval(timer);
    }, [playingSession, fetchRooms]);

    // Poll active waiting room every 2.5s so joiners see updates & auto-start
    useEffect(() => {
        if (!activeRoom || playingSession) return;
        const timer = setInterval(async () => {
            try {
                const res = await api.get(`/arcade/rooms/${activeRoom.id}`);
                if (res?.data?.success && res.data.data) {
                    const updated = res.data.data;
                    setActiveRoom(updated);
                    if (updated.status === 'playing') {
                        setPlayingSession({
                            roomId: updated.id,
                            gameType: updated.game_type,
                            mapId: updated.map_id,
                            roster: updated.players || [],
                            isHost: updated.host_id === player.id,
                        });
                        setActiveRoom(null);
                    }
                }
            } catch (err) {
                if (err?.response?.status === 404) {
                    setActiveRoom(null);
                    showToast('ห้องถูกปิดหรือจบเกมแล้ว', 'warn');
                    fetchRooms(true);
                }
            }
        }, 2500);
        return () => clearInterval(timer);
    }, [activeRoom, playingSession, player.id, fetchRooms, showToast]);

    // Host Heartbeat + Auto-Close Room on Mobile App Minimize / Tab Close (pagehide / visibilitychange)
    useEffect(() => {
        const hostedRoomId =
            playingSession?.isHost && playingSession?.roomId
                ? playingSession.roomId
                : activeRoom?.host_id === player.id
                ? activeRoom.id
                : null;
        if (!hostedRoomId) return;

        // Keep room alive while host is actively playing/waiting
        const hbTimer = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            api.post(`/arcade/rooms/${hostedRoomId}/heartbeat`).catch(() => {});
        }, 20000);

        const getFinishUrl = () => {
            const base = (api.defaults.baseURL || '/api').replace(/\/$/, '');
            return `${base}/arcade/rooms/${hostedRoomId}/finish`;
        };

        const beaconClose = () => {
            const url = getFinishUrl();
            try {
                if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
                    navigator.sendBeacon(url, new Blob(['{}'], { type: 'application/json' }));
                    return;
                }
            } catch {
                // fallback below
            }
            try {
                fetch(url, { method: 'POST', keepalive: true }).catch(() => {});
            } catch {
                // ignore
            }
        };

        const onPageHide = () => {
            beaconClose();
        };

        // On mobile, minimizing/switching apps fires visibilitychange -> hidden
        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden' && playingSession?.isHost) {
                beaconClose();
                setPlayingSession(null);
            }
        };

        window.addEventListener('pagehide', onPageHide);
        window.addEventListener('beforeunload', onPageHide);
        document.addEventListener('visibilitychange', onVisibilityChange);

        return () => {
            clearInterval(hbTimer);
            window.removeEventListener('pagehide', onPageHide);
            window.removeEventListener('beforeunload', onPageHide);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [playingSession, activeRoom, player.id]);

    // Escape key closes modals
    useEffect(() => {
        const handleKey = (e) => {
            if (e.key === 'Escape') {
                setLeaderboardGame(null);
                setShowCreateModal(false);
            }
        };
        document.addEventListener('keydown', handleKey);
        return () => document.removeEventListener('keydown', handleKey);
    }, []);

    // Open Create Modal with pre-selected game
    const openCreateModal = (gameType = 'kart-rally') => {
        const meta = getGameMeta(gameType);
        setCreateGameType(meta.type);
        setCreateMapId(meta.maps[0].id);
        setCreateBotCount(meta.defaultBots);
        setShowCreateModal(true);
    };

    const handleSelectCreateGame = (gameType) => {
        const meta = getGameMeta(gameType);
        setCreateGameType(meta.type);
        setCreateMapId(meta.maps[0].id);
        setCreateBotCount(meta.defaultBots);
    };

    // Create Room API
    const handleCreateRoom = async (e) => {
        e.preventDefault();
        if (actionBusy) return;
        setActionBusy(true);
        try {
            const meta = getGameMeta(createGameType);
            const mapObj = meta.maps.find((m) => m.id === createMapId) || meta.maps[0];
            const finalName = (createName || player.name || 'ผู้เล่น').trim().slice(0, 24);
            if (finalName && finalName !== player.name) {
                setPlayer((prev) => ({ ...prev, name: finalName }));
                if (typeof window !== 'undefined' && player.id.startsWith('guest_')) {
                    localStorage.setItem('preexam_arcade_guest_name', finalName);
                }
            }
            const res = await api.post('/arcade/rooms', {
                game_type: meta.type,
                game_title: meta.title,
                map_id: mapObj.id,
                map_label: mapObj.label,
                host_id: player.id,
                host_name: finalName,
                max_players: meta.maxPlayers,
                bot_count: createBotCount,
            });
            if (res?.data?.success && res.data.data) {
                setActiveRoom(res.data.data);
                setShowCreateModal(false);
                fetchRooms(true);
                showToast(`สร้างห้อง ${meta.title} สำเร็จ!`, 'success');
            }
        } catch (err) {
            console.error('Create room failed:', err);
            showToast('สร้างห้องไม่สำเร็จ กรุณาลองใหม่', 'error');
        } finally {
            setActionBusy(false);
        }
    };

    // Join existing waiting room
    const handleJoinRoom = async (room) => {
        if (room.status === 'playing' || actionBusy) return;
        setActionBusy(true);
        try {
            const res = await api.post(`/arcade/rooms/${room.id}/join`, {
                player_id: player.id,
                player_name: player.name,
            });
            if (res?.data?.success && res.data.data) {
                setActiveRoom(res.data.data);
                fetchRooms(true);
                showToast(`เข้าห้อง #${room.id} แล้ว!`, 'success');
            }
        } catch (err) {
            const msg = err?.response?.data?.message || 'ไม่สามารถเข้าห้องได้';
            showToast(msg, 'error');
            fetchRooms(true);
        } finally {
            setActionBusy(false);
        }
    };

    // Add or remove bot in waiting room
    const handleBotChange = async (op) => {
        if (!activeRoom || actionBusy) return;
        setActionBusy(true);
        try {
            const res = await api.post(`/arcade/rooms/${activeRoom.id}/bots`, { op });
            if (res?.data?.success && res.data.data) {
                setActiveRoom(res.data.data);
                fetchRooms(true);
            }
        } catch (err) {
            showToast(err?.response?.data?.message || 'ปรับจำนวนบอทไม่สำเร็จ', 'warn');
        } finally {
            setActionBusy(false);
        }
    };

    // Start game from waiting room
    const handleStartRoom = async () => {
        if (!activeRoom || actionBusy) return;
        setActionBusy(true);
        try {
            const res = await api.post(`/arcade/rooms/${activeRoom.id}/start`);
            const started = res?.data?.data || activeRoom;
            setPlayingSession({
                roomId: started.id,
                gameType: started.game_type,
                mapId: started.map_id,
                roster: started.players || [],
                isHost: started.host_id === player.id,
            });
            setActiveRoom(null);
        } catch (err) {
            console.error('Start room error:', err);
            showToast('เริ่มเกมไม่สำเร็จ', 'error');
        } finally {
            setActionBusy(false);
        }
    };

    // Leave or delete waiting room
    const handleLeaveWaitingRoom = async () => {
        if (!activeRoom) return;
        const roomToClose = activeRoom;
        setActiveRoom(null);
        if (roomToClose.host_id === player.id) {
            try {
                await api.delete(`/arcade/rooms/${roomToClose.id}`);
            } catch {
                // ignore
            }
        }
        fetchRooms(true);
    };

    // Auto-delete room from D1 as soon as game finishes!
    const handleGameFinish = useCallback(async () => {
        const roomId = playingSession?.roomId;
        if (!roomId) return;
        try {
            await api.post(`/arcade/rooms/${roomId}/finish`);
        } catch {
            try {
                await api.delete(`/arcade/rooms/${roomId}`);
            } catch {
                // ignore
            }
        }
        fetchRooms(true);
    }, [playingSession?.roomId, fetchRooms]);

    // Exit game back to lobby (also removes room so finished/aborted rooms disappear)
    const handleExitGame = useCallback(async () => {
        const roomId = playingSession?.roomId;
        const isHost = playingSession?.isHost;
        setPlayingSession(null);
        if (roomId && isHost) {
            try {
                await api.post(`/arcade/rooms/${roomId}/finish`);
            } catch {
                // ignore
            }
        }
        fetchRooms(false);
    }, [playingSession, fetchRooms]);

    // Leaderboard fetch
    const fetchLeaderboard = async (gameMeta) => {
        setLeaderboardGame(gameMeta);
        setLoadingLeaderboard(true);
        setLeaderboardData([]);
        try {
            const res = await api.get(`/arcade/${gameMeta.gameId}/leaderboard`);
            if (res?.data?.success && Array.isArray(res.data.data)) {
                setLeaderboardData(res.data.data);
            }
        } catch (err) {
            console.error('Failed to fetch leaderboard:', err);
        } finally {
            setLoadingLeaderboard(false);
        }
    };

    // ─── RENDER ACTIVE GAME FULLSCREEN ───
    if (playingSession) {
        if (playingSession.gameType === 'number-series') {
            const seriesMeta = ARCADE_CATALOG['number-series'];
            const mapCfg = seriesMeta.maps.find((m) => m.id === playingSession.mapId) || seriesMeta.maps[0];
            return (
                <div className="fixed inset-0 z-[120] bg-[#0f0c29] flex flex-col overflow-hidden">
                    <NumberSeriesGame
                        mapId={playingSession.mapId}
                        roster={playingSession.roster}
                        playerName={player.name}
                        gameId="number-series-arena"
                        questionLimit={mapCfg.questionLimit || 10}
                        onRaceFinish={handleGameFinish}
                        onExit={handleExitGame}
                    />
                </div>
            );
        }
        if (playingSession.gameType === 'scp-087') {
            return (
                <div className="fixed inset-0 z-[120] bg-black flex flex-col overflow-hidden">
                    <Scp087Game
                        mapId={playingSession.mapId}
                        roomId={playingSession.roomId}
                        roster={playingSession.roster}
                        playerName={player.name}
                        gameId="scp-087-ascent"
                        onRaceFinish={handleGameFinish}
                        onExit={handleExitGame}
                    />
                </div>
            );
        }
        if (playingSession.gameType === 'kart-rally') {
            return (
                <div className="fixed inset-0 z-[120] bg-[#0b132b] flex flex-col overflow-hidden">
                    <KartRallyGame
                        mapId={playingSession.mapId}
                        roster={playingSession.roster}
                        playerName={player.name}
                        gameId="kart-rally-gp"
                        onRaceFinish={handleGameFinish}
                        onExit={handleExitGame}
                    />
                </div>
            );
        }
        const spaceMeta = ARCADE_CATALOG['space-quiz'];
        const mapCfg = spaceMeta.maps.find((m) => m.id === playingSession.mapId) || spaceMeta.maps[0];
        return (
            <div className="fixed inset-0 z-[120] bg-[#0d081d] flex flex-col overflow-hidden">
                <SpaceQuizShooter
                    gameId="space-quiz-shooter"
                    initialPlayMode={mapCfg.playMode || 'solo'}
                    questionLimit={mapCfg.questionLimit || 10}
                    onRaceFinish={handleGameFinish}
                    onExit={handleExitGame}
                />
            </div>
        );
    }

    const filteredRooms = filterGame === 'all' ? rooms : rooms.filter((r) => r.game_type === filterGame);
    const waitingCount = rooms.filter((r) => r.status === 'waiting').length;
    const playingCount = rooms.filter((r) => r.status === 'playing').length;

    return (
        <>
            {/* Toast Notification */}
            {toast && (
                <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[300] px-5 py-3 rounded-2xl bg-slate-900/95 border border-amber-400/50 text-white font-bold text-sm shadow-2xl flex items-center gap-2 backdrop-blur-md">
                    <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>{toast.msg}</span>
                </div>
            )}

            {/* Create Room Modal */}
            {showCreateModal && (
                <div
                    className="fixed inset-0 z-[240] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3.5 sm:p-5"
                    role="dialog"
                    aria-modal="true"
                >
                    <form
                        onSubmit={handleCreateRoom}
                        className="bg-gradient-to-b from-[#1e1b4b] to-[#120f2e] border-2 border-indigo-400/40 rounded-3xl w-full max-w-xl shadow-[0_24px_70px_rgba(0,0,0,0.7)] overflow-hidden max-h-[92vh] flex flex-col"
                    >
                        <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between bg-white/5">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg">
                                    <Plus className="w-6 h-6 text-slate-950" strokeWidth={3} />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black text-white leading-tight">สร้างห้องเกมใหม่</h3>
                                    <p className="text-indigo-200 text-xs font-semibold">เลือกเกม เลือกด่าน และตั้งค่าบอทได้ทันที</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCreateModal(false)}
                                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-5">
                            {/* Step 1: Choose Game (Scalable Dropdown + Selected Game Preview) */}
                            <div>
                                <label
                                    htmlFor="arcade-create-game-select"
                                    className="block text-xs font-black uppercase tracking-wider text-amber-300 mb-2"
                                >
                                    1. เลือกเกมที่จะสร้างห้อง ({Object.keys(ARCADE_CATALOG).length} เกม)
                                </label>
                                <select
                                    id="arcade-create-game-select"
                                    value={createGameType}
                                    onChange={(e) => handleSelectCreateGame(e.target.value)}
                                    className="w-full px-4 py-3.5 rounded-2xl bg-slate-950/90 border-2 border-indigo-400/50 focus:border-amber-400 text-white font-black text-sm sm:text-base outline-none cursor-pointer shadow-inner"
                                >
                                    {Object.values(ARCADE_CATALOG).map((g) => (
                                        <option key={g.type} value={g.type} className="bg-slate-900 text-white">
                                            {g.type === 'scp-087' ? '👻 ' : g.type === 'kart-rally' ? '🏎️ ' : g.type === 'number-series' ? '🔢 ' : '🚀 '}
                                            {g.title} ({g.badgeText})
                                        </option>
                                    ))}
                                </select>

                                {(() => {
                                    const g = getGameMeta(createGameType);
                                    return (
                                        <div className={`mt-2.5 p-3.5 rounded-2xl border border-white/20 bg-gradient-to-r ${g.headerGradient} text-white shadow-lg`}>
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="font-black text-sm sm:text-base truncate">{g.title}</div>
                                                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-black/30 shrink-0">
                                                    สูงสุด {g.maxPlayers} คน
                                                </span>
                                            </div>
                                            <p className="text-xs text-white/90 mt-1">{g.subtitle}</p>
                                        </div>
                                    );
                                })()}
                            </div>

                            {/* Step 2: Choose Map / Track */}
                            <div>
                                <label className="block text-xs font-black uppercase tracking-wider text-amber-300 mb-2">
                                    2. เลือกด่าน / สนามแข่ง
                                </label>
                                <div className="grid grid-cols-1 gap-2">
                                    {getGameMeta(createGameType).maps.map((m) => {
                                        const active = createMapId === m.id;
                                        return (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => setCreateMapId(m.id)}
                                                className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                                                    active
                                                        ? 'bg-amber-400/20 border-amber-300 text-white'
                                                        : 'bg-white/6 border-white/12 text-white/80 hover:bg-white/12'
                                                }`}
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <MapPin className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-white/50'}`} />
                                                    <div className="min-w-0">
                                                        <div className="font-black text-sm sm:text-base truncate">{m.label}</div>
                                                        <div className="text-xs text-white/70 truncate">{m.desc}</div>
                                                    </div>
                                                </div>
                                                {active && (
                                                    <span className="px-2.5 py-0.5 rounded-full bg-amber-300 text-slate-950 font-black text-xs shrink-0">
                                                        เลือกแล้ว
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Step 3: Bots + Host Name */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-black uppercase tracking-wider text-amber-300 mb-2">
                                        3. จำนวนบอทเริ่มต้น (🤖)
                                    </label>
                                    <div className="grid grid-cols-4 gap-2">
                                        {[0, 1, 2, 3].map((n) => (
                                            <button
                                                key={n}
                                                type="button"
                                                onClick={() => setCreateBotCount(n)}
                                                className={`py-2.5 rounded-xl font-black text-sm border-2 transition-all cursor-pointer ${
                                                    createBotCount === n
                                                        ? 'bg-emerald-500 border-emerald-200 text-white shadow-md'
                                                        : 'bg-white/8 border-white/15 text-white/80 hover:bg-white/15'
                                                }`}
                                            >
                                                {n === 0 ? 'ไม่มี' : `${n} บอท`}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-black uppercase tracking-wider text-amber-300 mb-2">
                                        ชื่อหัวหน้าห้อง (👤)
                                    </label>
                                    <input
                                        type="text"
                                        value={createName}
                                        onChange={(e) => setCreateName(e.target.value)}
                                        maxLength={24}
                                        placeholder="ใส่ชื่อของคุณ..."
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border-2 border-white/20 text-white font-bold text-sm focus:outline-none focus:border-amber-300"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="px-5 py-4 border-t border-white/15 bg-black/25 flex items-center justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setShowCreateModal(false)}
                                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm cursor-pointer"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="submit"
                                disabled={actionBusy}
                                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-sm sm:text-base shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-60"
                            >
                                {actionBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                                <span>เปิดห้องล็อบบี้เลย</span>
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Leaderboard Modal */}
            {leaderboardGame && (
                <div
                    className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-3.5 sm:p-4"
                    role="dialog"
                    aria-modal="true"
                >
                    <div className="bg-gradient-to-b from-[#1e1b4b]/95 to-[#151236]/95 backdrop-blur-xl border border-indigo-400/40 rounded-3xl w-full max-w-lg shadow-[0_24px_60px_rgba(0,0,0,0.6)] overflow-hidden flex flex-col max-h-[88vh]">
                        <div className="p-5 sm:p-6 border-b border-indigo-400/25 flex justify-between items-center gap-3 bg-indigo-950/50">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shrink-0">
                                    <Trophy className="w-5 h-5" />
                                </span>
                                <div className="min-w-0">
                                    <h3 className="text-xl sm:text-2xl font-black text-white leading-tight">อันดับคะแนนสูงสุด</h3>
                                    <p className="text-indigo-200 text-xs sm:text-sm mt-0.5 truncate">{leaderboardGame.title}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setLeaderboardGame(null)}
                                className="text-white/75 hover:text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-full w-10 h-10 flex items-center justify-center cursor-pointer shrink-0"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
                            {loadingLeaderboard ? (
                                <div className="flex flex-col items-center justify-center py-10 text-white font-bold">
                                    <Loader2 className="w-8 h-8 animate-spin text-amber-300 mb-2" />
                                    <span>กำลังโหลดอันดับ...</span>
                                </div>
                            ) : leaderboardData.length === 0 ? (
                                <div className="text-center py-10 text-white/75 font-medium">
                                    ยังไม่มีคะแนนบันทึกในเกมนี้ มาสร้างสถิติคนแรกกันเลย!
                                </div>
                            ) : (
                                <div className="flex flex-col gap-3">
                                    {leaderboardData.map((entry, idx) => (
                                        <div
                                            key={idx}
                                            className={`flex items-center gap-3 p-3.5 rounded-2xl border ${
                                                idx === 0
                                                    ? 'bg-amber-500/20 border-amber-400/50'
                                                    : idx === 1
                                                    ? 'bg-slate-300/15 border-slate-300/35'
                                                    : idx === 2
                                                    ? 'bg-orange-500/20 border-orange-400/40'
                                                    : 'bg-white/8 border-white/10'
                                            }`}
                                        >
                                            <div
                                                className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-base shrink-0 ${
                                                    idx === 0
                                                        ? 'bg-amber-400 text-amber-950'
                                                        : idx === 1
                                                        ? 'bg-slate-200 text-slate-900'
                                                        : idx === 2
                                                        ? 'bg-orange-500 text-white'
                                                        : 'bg-white/15 text-white'
                                                }`}
                                            >
                                                {idx === 0 ? <Crown className="w-5 h-5" /> : idx === 1 ? <Medal className="w-5 h-5" /> : idx === 2 ? <Award className="w-5 h-5" /> : idx + 1}
                                            </div>
                                            <img
                                                src={entry.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + (entry.display_name || idx)}
                                                alt={entry.display_name || 'Anonymous'}
                                                className="w-10 h-10 rounded-full bg-white/10 object-cover shrink-0 border border-white/20"
                                            />
                                            <div className="flex-1 min-w-0">
                                                <div className="font-bold text-white text-base truncate">{entry.display_name || 'นักแข่งนิรนาม'}</div>
                                                <div className="text-white/65 text-xs">
                                                    {entry.created_at ? new Date(entry.created_at).toLocaleDateString('th-TH') : ''}
                                                </div>
                                            </div>
                                            <div className="font-black text-xl text-emerald-300 shrink-0">
                                                {Number(entry.score || 0).toLocaleString()}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                .arcade-root {
                    min-height: 100vh;
                    width: 100%;
                    background: radial-gradient(circle at 18% 12%, #4c1d95 0%, #2e1065 45%, #0f172a 100%);
                    position: relative;
                    overflow-x: hidden;
                    padding: 88px 14px 96px;
                    font-family: 'Sarabun', 'Nunito', sans-serif;
                }
            `}</style>

            <div className="arcade-root">
                <HomeNavbar />

                <div
                    className={`${
                        activeRoom ? 'max-w-[1440px] grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start' : 'max-w-6xl'
                    } mx-auto relative z-10`}
                >
                    {/* ─── MAIN LEFT COLUMN (Never interrupted by Waiting Room) ─── */}
                    <div className="space-y-6 min-w-0">
                    {/* ─── TOP LOBBY HERO BAR ─── */}
                    <div className="rounded-3xl bg-white/10 backdrop-blur-xl border border-white/20 p-5 sm:p-6 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 flex items-center justify-center shadow-[0_10px_28px_rgba(249,115,22,0.45)] shrink-0">
                                <Gamepad2 className="w-8 h-8 sm:w-9 sm:h-9 text-white" strokeWidth={2.3} />
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                                        PreExam Arcade Lobby
                                    </h1>
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black">
                                        <Radio className="w-3.5 h-3.5 animate-pulse" />
                                        LIVE LOBBY
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => openCreateModal('kart-rally')}
                                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 font-black text-sm sm:text-base shadow-[0_6px_0_#9a3412,0_14px_28px_rgba(0,0,0,0.35)] active:translate-y-1 transition-all flex items-center gap-2 cursor-pointer"
                            >
                                <Plus className="w-5 h-5" strokeWidth={3} />
                                <span>สร้างห้องเกม</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => fetchLeaderboard(ARCADE_CATALOG['kart-rally'])}
                                className="px-4 py-3 rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 font-bold text-sm border border-amber-300/35 flex items-center gap-2 cursor-pointer"
                                title="ดูอันดับคะแนน"
                            >
                                <Trophy className="w-4 h-4" />
                                <span className="hidden sm:inline">อันดับ</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => fetchRooms(false)}
                                className="px-4 py-3 rounded-2xl bg-white/12 hover:bg-white/20 text-white font-bold text-sm border border-white/20 flex items-center gap-2 cursor-pointer"
                                title="รีเฟรชรายการห้อง"
                            >
                                <RefreshCw className={`w-4 h-4 ${loadingRooms ? 'animate-spin' : ''}`} />
                                <span className="hidden sm:inline">รีเฟรช</span>
                            </button>
                        </div>
                    </div>

                    {/* ─── STEAM-STYLE FEATURED GAME BANNER (Pure Showcase) ─── */}
                    <SteamArcadeBanner />

                    {/* ─── LIVE LOBBY ROOMS LIST ─── */}
                    <div className="rounded-3xl bg-white/8 backdrop-blur-xl border border-white/15 p-5 sm:p-6 shadow-2xl">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                            <div>
                                <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                                    <Users className="w-6 h-6 text-amber-300" />
                                    <span>ห้องล็อบบี้ที่เปิดอยู่ตอนนี้</span>
                                    <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-amber-300 text-sm font-black">
                                        {filteredRooms.length} ห้อง
                                    </span>
                                </h2>
                                <p className="text-white/70 text-xs sm:text-sm font-semibold mt-0.5">
                                    รอผู้เล่น {waitingCount} ห้อง • กำลังแข่งอยู่ {playingCount} ห้อง
                                </p>
                            </div>

                            {/* Scalable Game Filter Dropdown */}
                            <div className="flex items-center gap-2 self-start sm:self-auto">
                                <select
                                    aria-label="กรองห้องตามเกม"
                                    value={filterGame}
                                    onChange={(e) => setFilterGame(e.target.value)}
                                    className="px-4 py-2 rounded-xl bg-slate-950/85 border border-white/20 hover:border-amber-400/70 text-white font-black text-xs sm:text-sm outline-none cursor-pointer shadow-md"
                                >
                                    <option value="all" className="bg-slate-900 text-white">🎮 ทุกเกม ({Object.keys(ARCADE_CATALOG).length} เกม)</option>
                                    {Object.values(ARCADE_CATALOG).map((g) => (
                                        <option key={g.type} value={g.type} className="bg-slate-900 text-white">
                                            {g.type === 'scp-087' ? '👻 ' : g.type === 'kart-rally' ? '🏎️ ' : g.type === 'number-series' ? '🔢 ' : '🚀 '}
                                            {g.shortTitle}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {loadingRooms && rooms.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-14 text-white">
                                <Loader2 className="w-9 h-9 animate-spin text-amber-300 mb-3" />
                                <p className="font-bold">กำลังโหลดห้องล็อบบี้...</p>
                            </div>
                        ) : filteredRooms.length === 0 ? (
                            <div className="text-center py-14 px-5 rounded-2xl bg-black/20 border border-dashed border-white/20">
                                <h3 className="text-xl font-black text-white mb-1">ยังไม่มีห้องเปิดอยู่ในตอนนี้</h3>
                                <p className="text-white/75 text-sm font-semibold mb-5">
                                    กดสร้างห้องใหม่ เลือกด่าน ใส่บอท แล้วเริ่มแข่งได้เลย!
                                </p>
                                <button
                                    type="button"
                                    onClick={() => openCreateModal(filterGame === 'all' ? 'scp-087' : filterGame)}
                                    className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-sm sm:text-base shadow-lg inline-flex items-center gap-2 cursor-pointer"
                                >
                                    <Plus className="w-5 h-5" strokeWidth={3} />
                                    <span>สร้างห้องแรกเลย</span>
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {filteredRooms.map((room) => {
                                    const meta = getGameMeta(room.game_type);
                                    const isPlaying = room.status === 'playing';
                                    const roster = room.players || [];
                                    const bots = roster.filter((p) => p.is_bot).length;
                                    const humans = roster.length - bots;
                                    const isMyActive = activeRoom?.id === room.id;

                                    return (
                                        <div
                                            key={room.id}
                                            className={`rounded-2xl overflow-hidden border-2 bg-slate-950/75 flex flex-col shadow-xl transition-transform hover:-translate-y-0.5 ${
                                                isPlaying ? 'border-rose-400/50' : 'border-emerald-400/50'
                                            }`}
                                        >
                                            {/* Colored Game Logo Bar */}
                                            <div className={`px-4 py-2.5 bg-gradient-to-r ${meta.headerGradient} flex items-center justify-between gap-2`}>
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="w-7 h-7 rounded-lg bg-black/25 flex items-center justify-center shrink-0">
                                                        {meta.type === 'kart-rally' ? (
                                                            <Flag className="w-4 h-4 text-white" />
                                                        ) : (
                                                            <Rocket className="w-4 h-4 text-white" />
                                                        )}
                                                    </span>
                                                    <span className="font-black text-white text-sm truncate">{meta.title}</span>
                                                </div>
                                                <span className="text-[11px] font-black px-2 py-0.5 rounded bg-black/30 text-white shrink-0">
                                                    #{room.id}
                                                </span>
                                            </div>

                                            {/* Clear Status Bar */}
                                            <div
                                                className={`px-4 py-1.5 text-xs font-black flex items-center justify-between ${
                                                    isPlaying
                                                        ? 'bg-rose-500/25 text-rose-200 border-b border-rose-400/25'
                                                        : 'bg-emerald-500/20 text-emerald-200 border-b border-emerald-400/25'
                                                }`}
                                            >
                                                <span>
                                                    {isPlaying ? '🔴 กำลังแข่ง • เริ่มไปแล้ว' : '🟢 รอผู้เล่น • เปิดรับคนเข้าห้อง'}
                                                </span>
                                                <span>
                                                    {roster.length}/{room.max_players}
                                                </span>
                                            </div>

                                            {/* Room Body */}
                                            <div className="p-4 flex flex-col flex-1 gap-3">
                                                <div className="flex items-center gap-2 text-amber-200 font-black text-sm">
                                                    <MapPin className="w-4 h-4 shrink-0" />
                                                    <span className="truncate">{room.map_label || room.map_id}</span>
                                                </div>

                                                <div className="text-xs text-white/75 font-semibold">
                                                    หัวหน้าห้อง: <span className="text-white font-bold">{room.host_name}</span>
                                                </div>

                                                {/* Player & Bot Pills */}
                                                <div className="flex flex-wrap gap-1.5">
                                                    {roster.map((p, i) => (
                                                        <span
                                                            key={p.id || i}
                                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                                                                p.is_bot
                                                                    ? 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                                                                    : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
                                                            }`}
                                                        >
                                                            {p.is_bot ? <Bot className="w-3 h-3" /> : <User className="w-3 h-3" />}
                                                            <span className="truncate max-w-[90px]">{p.name}</span>
                                                        </span>
                                                    ))}
                                                </div>

                                                <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-xs text-white/60">
                                                    <span>👤 {humans} คน • 🤖 {bots} บอท</span>
                                                    {isMyActive ? (
                                                        <span className="px-3 py-1.5 rounded-xl bg-amber-400/20 text-amber-200 font-black">
                                                            อยู่ในห้องนี้
                                                        </span>
                                                    ) : room.host_id === player.id ? (
                                                        <button
                                                            type="button"
                                                            disabled={actionBusy}
                                                            onClick={async () => {
                                                                try {
                                                                    await api.post(`/arcade/rooms/${room.id}/finish`);
                                                                    showToast(`ปิดห้อง #${room.id} แล้ว`, 'info');
                                                                    fetchRooms(true);
                                                                } catch { /* ignore */ }
                                                            }}
                                                            className="px-3 py-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500 text-rose-200 hover:text-white border border-rose-400/40 font-black text-xs cursor-pointer transition-colors"
                                                        >
                                                            ปิดห้อง
                                                        </button>
                                                    ) : isPlaying ? (
                                                        <span className="px-3 py-1.5 rounded-xl bg-white/10 text-white/50 font-bold">
                                                            เริ่มไปแล้ว
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={actionBusy}
                                                            onClick={() => handleJoinRoom(room)}
                                                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm cursor-pointer shadow"
                                                        >
                                                            เข้าร่วมห้อง
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    </div>

                    {/* ─── RIGHT SIDEBAR: WAITING ROOM PANEL (Docked on Right, never interrupts middle) ─── */}
                    {activeRoom && (() => {
                        const meta = getGameMeta(activeRoom.game_type);
                        const isHost = activeRoom.host_id === player.id;
                        const roster = activeRoom.players || [];
                        const botCount = roster.filter((p) => p.is_bot).length;
                        const humanCount = roster.length - botCount;

                        return (
                            <aside className="xl:sticky xl:top-24 rounded-3xl overflow-hidden border-2 border-amber-300/70 bg-slate-950/90 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.65)] order-first xl:order-last">
                                {/* Game Logo Header Bar */}
                                <div className={`p-4 bg-gradient-to-r ${meta.headerGradient} space-y-2`}>
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                            <span className="px-2 py-0.5 rounded-md bg-black/30 text-white text-[11px] font-black tracking-wider">
                                                ห้อง #{activeRoom.id}
                                            </span>
                                            <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[11px] font-black">
                                                🟢 รอเริ่มเกม
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleLeaveWaitingRoom}
                                            className="px-2.5 py-1 rounded-lg bg-black/35 hover:bg-rose-600 text-white font-bold text-xs border border-white/25 flex items-center gap-1 cursor-pointer shrink-0"
                                        >
                                            {isHost ? <Trash2 className="w-3.5 h-3.5" /> : <LogOut className="w-3.5 h-3.5" />}
                                            <span>{isHost ? 'ปิดห้อง' : 'ออก'}</span>
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-9 h-9 rounded-xl bg-black/25 border border-white/30 flex items-center justify-center shrink-0">
                                            {meta.type === 'kart-rally' ? (
                                                <Flag className="w-5 h-5 text-white" />
                                            ) : (
                                                <Rocket className="w-5 h-5 text-white" />
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <h2 className="text-base sm:text-lg font-black text-white leading-tight truncate">
                                                {meta.title}
                                            </h2>
                                            <p className="text-white/90 text-xs font-bold truncate">
                                                {activeRoom.map_label}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Roster & Controls */}
                                <div className="p-4 space-y-4">
                                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                                        <div className="flex items-center gap-1.5">
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/35 text-sky-200">
                                                <User className="w-3.5 h-3.5" /> คน {humanCount}
                                            </span>
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/35 text-amber-200">
                                                <Bot className="w-3.5 h-3.5" /> บอท {botCount}
                                            </span>
                                        </div>
                                        <span className="text-white/60">
                                            {roster.length}/{activeRoom.max_players} ที่นั่ง
                                        </span>
                                    </div>

                                    {isHost && (
                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                disabled={actionBusy || roster.length >= activeRoom.max_players}
                                                onClick={() => handleBotChange('add')}
                                                className="py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 font-black text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                                            >
                                                <Bot className="w-3.5 h-3.5" /> + เพิ่มบอท
                                            </button>
                                            <button
                                                type="button"
                                                disabled={actionBusy || botCount === 0}
                                                onClick={() => handleBotChange('remove')}
                                                className="py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 font-black text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                                            >
                                                - ลบบอท
                                            </button>
                                        </div>
                                    )}

                                    <div className="space-y-2">
                                        {Array.from({ length: activeRoom.max_players }).map((_, idx) => {
                                            const p = roster[idx];
                                            if (!p) {
                                                return (
                                                    <div
                                                        key={idx}
                                                        className="p-2.5 rounded-xl border border-dashed border-white/15 bg-white/5 text-white/40 font-bold text-xs flex items-center justify-center"
                                                    >
                                                        ว่าง • รอผู้เล่นหรือบอท
                                                    </div>
                                                );
                                            }
                                            return (
                                                <div
                                                    key={p.id || idx}
                                                    className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                                                        p.is_bot
                                                            ? 'bg-amber-500/10 border-amber-400/35'
                                                            : 'bg-sky-500/15 border-sky-400/45'
                                                    }`}
                                                >
                                                    <div
                                                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-black ${
                                                            p.is_bot ? 'bg-amber-400 text-slate-950' : 'bg-sky-400 text-slate-950'
                                                        }`}
                                                    >
                                                        {p.is_bot ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="font-black text-white text-sm truncate flex items-center gap-1.5">
                                                            <span>{p.name}</span>
                                                            {p.id === activeRoom.host_id && (
                                                                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] font-bold text-white/65">
                                                            {p.is_bot ? 'AI Bot' : p.id === activeRoom.host_id ? 'หัวหน้าห้อง' : 'ผู้เล่น'}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <div className="pt-2 border-t border-white/10 space-y-2.5">
                                        {isHost ? (
                                            <button
                                                type="button"
                                                disabled={actionBusy}
                                                onClick={handleStartRoom}
                                                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 hover:brightness-110 text-slate-950 font-black text-base shadow-[0_5px_0_#065f46] active:translate-y-1 transition-all flex items-center justify-center gap-2 cursor-pointer"
                                            >
                                                {actionBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5 fill-current" />}
                                                <span>เริ่มเกมเลย!</span>
                                            </button>
                                        ) : (
                                            <p className="text-xs text-center text-indigo-200/85 font-semibold">
                                                รอหัวหน้าห้องกดเริ่มเกม ระบบจะพาเข้าเกมอัตโนมัติ
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </aside>
                        );
                    })()}
                </div>

                <ArcadeChat />
            </div>
        </>
    );
}
