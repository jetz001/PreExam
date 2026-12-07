'use client';
import React, { useState } from 'react';
import {
    Users,
    Plus,
    Bot,
    Play,
    Copy,
    Check,
    Crown,
    LogOut,
    RefreshCw,
    Wifi,
    WifiOff,
    Trash2,
    Sparkles,
    Hash,
    Loader2,
    UserPlus,
    Rocket,
} from 'lucide-react';

const ASSET_BASE = '/arcade/space-quiz';

export const PLAYER_COLORS = [
    { name: 'ฟ้า', hex: '#38bdf8', bg: 'bg-sky-500/20', border: 'border-sky-400/50', text: 'text-sky-300', badge: 'bg-sky-500', ship: 'ship' },
    { name: 'แดง', hex: '#fb7185', bg: 'bg-rose-500/20', border: 'border-rose-400/50', text: 'text-rose-300', badge: 'bg-rose-500', ship: 'ship2' },
    { name: 'เขียว', hex: '#34d399', bg: 'bg-emerald-500/20', border: 'border-emerald-400/50', text: 'text-emerald-300', badge: 'bg-emerald-500', ship: 'ship' },
    { name: 'ทอง', hex: '#fbbf24', bg: 'bg-amber-500/20', border: 'border-amber-400/50', text: 'text-amber-300', badge: 'bg-amber-500', ship: 'ship2' },
];

export const BOT_DIFFICULTIES = [
    { id: 'easy', label: 'ง่าย', desc: 'ช้า • แม่น 55%', color: 'text-emerald-300 bg-emerald-500/20 border-emerald-400/40' },
    { id: 'normal', label: 'กลาง', desc: 'ไวพอดี • แม่น 75%', color: 'text-amber-300 bg-amber-500/20 border-amber-400/40' },
    { id: 'hard', label: 'โหด', desc: 'ไวมาก • แม่น 90%', color: 'text-rose-300 bg-rose-500/20 border-rose-400/40' },
];

export default function SpaceQuizLobby({
    phase, // 'lobby' | 'room'
    wsConnected,
    myId,
    nickname,
    onNicknameChange,
    openRooms,
    onRefreshRooms,
    onCreateRoom,
    onJoinRoom,
    currentRoom,
    isHost,
    botDifficulty,
    onBotDifficultyChange,
    questionCount,
    onQuestionCountChange,
    onAddBot,
    onRemoveBot,
    onStartRoomGame,
    onLeaveRoom,
    loadingQuestions,
    joinError,
}) {
    const [roomCodeInput, setRoomCodeInput] = useState('');
    const [copied, setCopied] = useState(false);

    const handleCopyCode = async () => {
        if (!currentRoom?.code) return;
        try {
            await navigator.clipboard.writeText(currentRoom.code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch {
            // fallback ignored
        }
    };

    const handleJoinSubmit = (e) => {
        e.preventDefault();
        const cleaned = roomCodeInput.trim().toUpperCase();
        if (!cleaned) return;
        onJoinRoom(cleaned);
    };

    // ── PHASE: LOBBY (Browse / Create / Join Room) ──
    if (phase === 'lobby') {
        return (
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.28),_transparent_65%)]">
                <div className="max-w-3xl mx-auto space-y-5">
                    {/* Hero Card */}
                    <div className="bg-slate-900/90 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-7 shadow-2xl">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                            <div className="flex items-center gap-3.5">
                                <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
                                    <img
                                        src={`${ASSET_BASE}/playerShip1_blue.png`}
                                        alt="ยานอวกาศ"
                                        className="w-10 h-10 object-contain drop-shadow-[0_0_10px_rgba(56,189,248,0.65)]"
                                    />
                                </div>
                                <div>
                                    <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                                        <span>ล็อบบี้ ยิงช้อยอวกาศ (เล่นกลุ่ม)</span>
                                    </h2>
                                    <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                                        สร้างห้องรอเพื่อนเข้ามา หรือเพิ่มบอท AI ลงสนามแข่งยิงคำตอบด้วยกัน!
                                    </p>
                                </div>
                            </div>

                            <div
                                className={`self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 ${
                                    wsConnected
                                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                                        : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                                }`}
                            >
                                {wsConnected ? (
                                    <>
                                        <Wifi className="w-3.5 h-3.5" />
                                        <span>ออนไลน์</span>
                                    </>
                                ) : (
                                    <>
                                        <WifiOff className="w-3.5 h-3.5" />
                                        <span>เชื่อมต่อห้อง / เล่นกับบอทได้</span>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Nickname Input */}
                        <div className="mb-5">
                            <label className="block text-xs font-bold text-slate-300 mb-1.5">
                                ชื่อนักบินของคุณ
                            </label>
                            <input
                                type="text"
                                value={nickname}
                                onChange={(e) => onNicknameChange(e.target.value.slice(0, 20))}
                                placeholder="ใส่ชื่อเล่นของคุณ..."
                                className="w-full sm:max-w-xs bg-slate-950/70 border border-white/15 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white outline-none transition-colors"
                            />
                        </div>

                        {/* Primary Actions: Create Room & Join by Code */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Create Room */}
                            <div className="bg-gradient-to-br from-indigo-500/20 to-violet-600/20 border border-indigo-400/35 rounded-2xl p-4 flex flex-col justify-between">
                                <div className="mb-3">
                                    <div className="font-black text-base text-white flex items-center gap-2 mb-1">
                                        <Rocket className="w-4 h-4 text-sky-300" />
                                        <span>สร้างห้องใหม่</span>
                                    </div>
                                    <p className="text-xs text-slate-300 leading-relaxed">
                                        เปิดห้องส่วนตัวรับเพื่อนสูงสุด 4 คน และสามารถกดเพิ่มบอทเล่นด้วยได้ทันที
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={onCreateRoom}
                                    disabled={loadingQuestions}
                                    className="w-full py-3 px-4 rounded-xl font-black text-sm sm:text-base text-white bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-600 hover:brightness-110 active:scale-[0.99] transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                >
                                    {loadingQuestions ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>กำลังโหลดข้อสอบ...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Plus className="w-5 h-5" />
                                            <span>กดสร้างห้อง</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {/* Join by Code */}
                            <form
                                onSubmit={handleJoinSubmit}
                                className="bg-white/5 border border-white/15 rounded-2xl p-4 flex flex-col justify-between"
                            >
                                <div className="mb-3">
                                    <div className="font-black text-base text-white flex items-center gap-2 mb-1">
                                        <Hash className="w-4 h-4 text-amber-300" />
                                        <span>เข้าร่วมด้วยรหัสห้อง</span>
                                    </div>
                                    <p className="text-xs text-slate-300">
                                        กรอกรหัสห้อง 4 หลักจากเพื่อนเพื่อเข้าห้องรอทันที
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={roomCodeInput}
                                        onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase().slice(0, 6))}
                                        placeholder="เช่น 4821"
                                        className="flex-1 min-w-0 bg-slate-950/75 border border-white/20 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-sm font-black tracking-widest text-white uppercase outline-none"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!roomCodeInput.trim()}
                                        className="px-4 py-2.5 rounded-xl font-black text-sm text-slate-950 bg-gradient-to-r from-amber-300 to-yellow-400 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 shrink-0"
                                    >
                                        เข้าห้อง
                                    </button>
                                </div>
                                {joinError && (
                                    <p className="text-xs font-bold text-rose-300 mt-2">{joinError}</p>
                                )}
                            </form>
                        </div>
                    </div>

                    {/* Open Rooms List */}
                    <div className="bg-slate-900/90 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-6 shadow-2xl">
                        <div className="flex items-center justify-between gap-2 mb-4">
                            <h3 className="font-black text-base sm:text-lg text-white flex items-center gap-2">
                                <Users className="w-5 h-5 text-amber-300" />
                                <span>ห้องที่เปิดรออยู่ ({openRooms.length})</span>
                            </h3>
                            <button
                                type="button"
                                onClick={onRefreshRooms}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>รีเฟรช</span>
                            </button>
                        </div>

                        {openRooms.length === 0 ? (
                            <div className="text-center py-8 px-4 bg-white/5 border border-dashed border-white/15 rounded-2xl">
                                <Sparkles className="w-8 h-8 text-indigo-300 mx-auto mb-2 opacity-80" />
                                <p className="text-sm font-bold text-slate-200">
                                    ยังไม่มีห้องที่เปิดอยู่ในขณะนี้
                                </p>
                                <p className="text-xs text-slate-400 mt-1">
                                    กดปุ่ม &ldquo;กดสร้างห้อง&rdquo; ด้านบน เพื่อเปิดห้องรอเพื่อน หรือสร้างบอทเล่นด้วยกันได้เลย!
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {openRooms.map((room) => {
                                    const isFull = (room.players?.length || 0) >= (room.maxPlayers || 4);
                                    const isPlaying = room.status === 'playing';
                                    return (
                                        <div
                                            key={room.code}
                                            className="flex flex-wrap items-center justify-between gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl p-3.5 transition-colors"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-black text-sm sm:text-base text-white truncate">
                                                        ห้องของ {room.hostName}
                                                    </span>
                                                    <span className="px-2 py-0.5 rounded-lg bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-xs font-black tracking-wider">
                                                        #{room.code}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                                                    <span>
                                                        ผู้เล่น {room.players?.length || 1}/{room.maxPlayers || 4} คน
                                                    </span>
                                                    <span>•</span>
                                                    <span>{room.questionCount || 10} ข้อ</span>
                                                    <span>•</span>
                                                    <span className={isPlaying ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                                                        {isPlaying ? 'กำลังแข่งอยู่' : 'กำลังรอผู้เล่น'}
                                                    </span>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                disabled={isFull || isPlaying}
                                                onClick={() => onJoinRoom(room.code)}
                                                className="px-4 py-2 rounded-xl font-black text-xs sm:text-sm text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                                            >
                                                {isPlaying ? 'กำลังเล่น' : isFull ? 'ห้องเต็ม' : 'เข้าร่วม'}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </main>
        );
    }

    // ── PHASE: WAITING ROOM (Inside Created / Joined Room) ──
    const players = currentRoom?.players || [];
    const maxPlayers = currentRoom?.maxPlayers || 4;
    const emptySlots = Math.max(0, maxPlayers - players.length);
    const canStart = isHost && players.length >= 2 && !loadingQuestions;

    return (
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.28),_transparent_65%)]">
            <div className="max-w-3xl mx-auto space-y-5">
                {/* Room Header Card */}
                <div className="bg-slate-900/90 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-7 shadow-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-white/10">
                        <div>
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 rounded-full mb-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                <span>กำลังรอผู้เล่นเข้ามา...</span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-white">
                                ห้องของ {currentRoom?.hostName || nickname}
                            </h2>
                        </div>

                        {/* Room Code Box */}
                        <div className="flex items-center gap-2 bg-slate-950/80 border border-indigo-400/40 rounded-2xl px-4 py-2.5">
                            <div>
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                    รหัสห้อง
                                </div>
                                <div className="text-xl sm:text-2xl font-black tracking-[0.2em] text-amber-300 leading-none">
                                    {currentRoom?.code}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCopyCode}
                                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                                title="คัดลอกรหัสห้อง"
                            >
                                {copied ? (
                                    <Check className="w-4 h-4 text-emerald-400" />
                                ) : (
                                    <Copy className="w-4 h-4" />
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Player Slots Grid */}
                    <div className="mb-5">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-black text-white flex items-center gap-2">
                                <Users className="w-4 h-4 text-sky-300" />
                                <span>สมาชิกในห้อง ({players.length}/{maxPlayers})</span>
                            </span>
                            {isHost && players.length < maxPlayers && (
                                <button
                                    type="button"
                                    onClick={onAddBot}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-black text-xs sm:text-sm text-white bg-gradient-to-r from-violet-500 to-fuchsia-600 hover:brightness-110 active:scale-[0.98] transition-all shadow-md cursor-pointer"
                                >
                                    <Bot className="w-4 h-4" />
                                    <span>+ เพิ่มบอท</span>
                                </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {players.map((p, idx) => {
                                const c = PLAYER_COLORS[p.colorIndex % PLAYER_COLORS.length] || PLAYER_COLORS[idx % PLAYER_COLORS.length];
                                const isMe = p.id === myId;
                                const diffInfo = BOT_DIFFICULTIES.find((d) => d.id === p.difficulty);
                                return (
                                    <div
                                        key={p.id}
                                        className={`flex items-center justify-between gap-3 rounded-2xl p-3.5 border ${c.bg} ${c.border}`}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-11 h-11 rounded-xl bg-slate-950/60 border border-white/15 flex items-center justify-center shrink-0 relative">
                                                <img
                                                    src={`${ASSET_BASE}/${c.ship === 'ship2' ? 'playerShip1_red.png' : 'playerShip1_blue.png'}`}
                                                    alt="ยาน"
                                                    className="w-8 h-8 object-contain"
                                                    style={{ filter: `drop-shadow(0 0 6px ${c.hex})` }}
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-black text-sm text-white truncate">
                                                        {p.name}
                                                    </span>
                                                    {p.isHost && (
                                                        <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                                    )}
                                                    {isMe && (
                                                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-white/20 text-white shrink-0">
                                                            คุณ
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 mt-0.5">
                                                    {p.isBot ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-fuchsia-200">
                                                            <Bot className="w-3 h-3" />
                                                            <span>บอท AI • {diffInfo?.label || 'กลาง'}</span>
                                                        </span>
                                                    ) : (
                                                        <span className={`text-[11px] font-bold ${c.text}`}>
                                                            {p.isHost ? 'หัวหน้าห้อง' : 'ผู้เล่นออนไลน์'} • สี{c.name}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {isHost && p.isBot && (
                                            <button
                                                type="button"
                                                onClick={() => onRemoveBot(p.id)}
                                                className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/80 text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
                                                title="ลบบอทออก"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                );
                            })}

                            {Array.from({ length: emptySlots }).map((_, i) => (
                                <div
                                    key={`empty-${i}`}
                                    className="flex items-center justify-between gap-3 rounded-2xl p-3.5 border border-dashed border-white/15 bg-white/[0.03]"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-11 h-11 rounded-xl bg-white/5 flex items-center justify-center text-slate-500">
                                            <UserPlus className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-slate-400">
                                                ช่องว่าง #{players.length + i + 1}
                                            </div>
                                            <div className="text-[11px] text-slate-500">
                                                รอเพื่อนเข้าห้อง หรือกดเพิ่มบอท
                                            </div>
                                        </div>
                                    </div>
                                    {isHost && (
                                        <button
                                            type="button"
                                            onClick={onAddBot}
                                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-violet-500/40 text-xs font-bold text-violet-200 transition-colors cursor-pointer shrink-0"
                                        >
                                            + บอท
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Host Settings (Bot Difficulty & Question Count) */}
                    {isHost && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 bg-white/5 border border-white/10 rounded-2xl p-4">
                            <div>
                                <div className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-1.5">
                                    <Bot className="w-3.5 h-3.5 text-fuchsia-300" />
                                    <span>ระดับความเก่งบอทที่จะเพิ่ม</span>
                                </div>
                                <div className="grid grid-cols-3 gap-1.5">
                                    {BOT_DIFFICULTIES.map((d) => (
                                        <button
                                            key={d.id}
                                            type="button"
                                            onClick={() => onBotDifficultyChange(d.id)}
                                            className={`py-1.5 px-2 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                                                botDifficulty === d.id
                                                    ? d.color
                                                    : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
                                            }`}
                                        >
                                            {d.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <div className="text-xs font-bold text-slate-300 mb-2">
                                    จำนวนข้อสอบในรอบนี้
                                </div>
                                <div className="grid grid-cols-3 gap-1.5">
                                    {[10, 15, 20].map((cnt) => (
                                        <button
                                            key={cnt}
                                            type="button"
                                            onClick={() => onQuestionCountChange(cnt)}
                                            className={`py-1.5 px-2 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                                                questionCount === cnt
                                                    ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                                                    : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
                                            }`}
                                        >
                                            {cnt} ข้อ
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        {isHost ? (
                            <button
                                type="button"
                                disabled={!canStart}
                                onClick={onStartRoomGame}
                                className="flex-1 py-3.5 px-6 rounded-2xl font-black text-base text-white bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-600 hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_8px_24px_rgba(16,185,129,0.35)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                                <Play className="w-5 h-5 fill-current" />
                                <span>
                                    {players.length < 2
                                        ? 'รอเพื่อนเข้าห้อง หรือกด + เพิ่มบอท ก่อนเริ่ม'
                                        : `เริ่มเกม (${players.length} ยาน • ${questionCount} ข้อ)`}
                                </span>
                            </button>
                        ) : (
                            <div className="flex-1 py-3.5 px-5 rounded-2xl bg-indigo-500/15 border border-indigo-400/35 text-indigo-200 font-bold text-sm flex items-center justify-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>รอหัวหน้าห้องกดเริ่มเกม...</span>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={onLeaveRoom}
                            className="py-3.5 px-5 rounded-2xl font-bold text-sm text-white bg-white/10 hover:bg-rose-500/80 border border-white/15 transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
                        >
                            <LogOut className="w-4 h-4" />
                            <span>{isHost ? 'ปิดห้อง' : 'ออกจากห้อง'}</span>
                        </button>
                    </div>
                </div>
            </div>
        </main>
    );
}
