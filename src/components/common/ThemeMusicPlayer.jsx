import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Music, Pause, Play, Volume2, VolumeX } from 'lucide-react';

const HIDDEN_PREFIXES = ['/exam', '/room', '/admin'];

export default function ThemeMusicPlayer() {
  const { pathname } = useLocation();
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);

  const isHidden = HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  useEffect(() => {
    if (isHidden && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [isHidden]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
    setIsMuted(audio.muted);
  };

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio || !audio.duration) return;
    setProgress((audio.currentTime / audio.duration) * 100);
  };

  if (isHidden) {
    return (
      <audio
        ref={audioRef}
        src="/audio/preexam-theme.mp3"
        preload="none"
        loop
        onTimeUpdate={handleTimeUpdate}
        onEnded={() => setIsPlaying(false)}
      />
    );
  }

  return (
    <div className="fixed bottom-5 left-5 z-40">
      <audio
        ref={audioRef}
        src="/audio/preexam-theme.mp3"
        preload="none"
        loop
        onTimeUpdate={handleTimeUpdate}
        onEnded={() => setIsPlaying(false)}
      />

      <div className="flex items-center gap-2.5 rounded-full border border-white/25 bg-slate-900/80 px-3 py-2 text-white shadow-2xl backdrop-blur-md transition-all hover:bg-slate-900/90">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'หยุดเพลง PreExam' : 'เล่นเพลง PreExam'}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md transition-transform hover:scale-105 active:scale-95"
        >
          {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 translate-x-[1px] fill-current" />}
        </button>

        <div className="flex min-w-[116px] flex-col pr-1">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-amber-300">
            <Music className={`h-3.5 w-3.5 ${isPlaying ? 'animate-bounce' : ''}`} />
            <span>PreExam Theme</span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {isPlaying && (
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
            className="flex h-7 w-7 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        )}
      </div>
    </div>
  );
}
