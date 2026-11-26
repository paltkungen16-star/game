import React, { useState } from 'react';
import { DifficultyMode, SquadPlayerNetState } from '../game/types';

interface TitleOverlayProps {
  difficulty: DifficultyMode;
  bestScore: number;
  roomCode: string;
  connected: boolean;
  includeWingman: boolean;
  players: SquadPlayerNetState[];
  onSelectDifficulty: (mode: DifficultyMode) => void;
  onToggleWingman: (include: boolean) => void;
  onJoinRoom: (code: string) => void;
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  difficulty,
  bestScore,
  roomCode,
  connected,
  includeWingman,
  players,
  onSelectDifficulty,
  onToggleWingman,
  onJoinRoom,
  onStart,
}) => {
  const [joinInput, setJoinInput] = useState('');
  const [copied, setCopied] = useState(false);

  const humanCount = players.filter((p) => !p.isBot).length;

  const handleCopyInvite = () => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinInput.trim().toUpperCase();
    if (cleaned.length >= 2) {
      onJoinRoom(cleaned);
      setJoinInput('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-10"
      style={{
        background:
          'linear-gradient(90deg, rgba(10, 17, 27, 0.92) 0%, rgba(10, 17, 27, 0.78) 46%, rgba(10, 17, 27, 0.28) 78%, rgba(10, 17, 27, 0.1) 100%)',
      }}
    >
      {/* Top quiet location & best score line */}
      <div className="flex items-center justify-between text-xs tracking-wider text-slate-300/90 uppercase font-mono-num hud-text-shadow">
        <span>65°19′N 21°23′E · Norrbotten First-Person Co-op</span>
        {bestScore > 0 && <span>Best Score {bestScore.toLocaleString()}</span>}
      </div>

      {/* Left-third hero lockup over calm scrim */}
      <div className="max-w-md my-auto space-y-5">
        <div className="space-y-2.5">
          <svg
            viewBox="0 0 360 116"
            className="w-full max-w-[340px] h-auto"
            role="img"
            aria-label="Öjebn Warzone"
          >
            <polygon
              points="28,8 52,32 28,56 4,32"
              fill="#8C2D25"
              stroke="#F59E0B"
              strokeWidth="2.5"
            />
            <polygon points="28,18 40,32 28,46 16,32" fill="#0F172A" />
            <circle cx="28" cy="32" r="3.5" fill="#F59E0B" />
            <line x1="66" y1="32" x2="348" y2="32" stroke="#334155" strokeWidth="1.5" />
            <text
              x="68"
              y="22"
              fill="#F59E0B"
              fontFamily="JetBrains Mono, monospace"
              fontSize="11"
              fontWeight="700"
              letterSpacing="2.5"
            >
              KYRKSTADEN · PITEÄLVEN
            </text>
            <text
              x="2"
              y="105"
              fill="#F8FAFC"
              fontFamily="Barlow Condensed, sans-serif"
              fontSize="52"
              fontWeight="800"
              letterSpacing="1.5"
            >
              ÖJEBN WARZONE
            </text>
          </svg>

          <p className="text-sm text-slate-200 leading-relaxed max-w-sm hud-text-shadow">
            First-person co-op across snow-swept Kyrkstaden. Defend your squad, defeat Kommandant Varg, and hold the Evac Pad.
          </p>
        </div>

        {/* Co-op Squad Room Panel */}
        <div
          className="p-3.5 rounded-md border border-slate-700/80 space-y-3"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono-num">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span className="text-slate-400 uppercase">Room</span>
              <span data-testid="room-code" className="text-amber-400 font-bold tracking-widest text-sm">
                {roomCode || '----'}
              </span>
              <span className="text-slate-400">·</span>
              <span data-testid="squad-count" className="text-slate-200">
                {humanCount} {humanCount === 1 ? 'Player' : 'Players'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyInvite}
              className="px-2.5 py-1 rounded border border-slate-600 hover:border-amber-400 text-[11px] font-mono-num text-slate-200 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? 'Link Copied' : 'Copy Invite'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <form onSubmit={handleJoinSubmit} className="flex items-center gap-1.5 flex-1">
              <input
                type="text"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                placeholder="Join Code"
                maxLength={6}
                aria-label="Co-op Room Code"
                className="w-28 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs font-mono-num text-slate-100 placeholder:text-slate-500 uppercase focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Join
              </button>
            </form>

            <button
              type="button"
              onClick={() => onToggleWingman(!includeWingman)}
              className={`px-2.5 py-1.5 rounded border text-[11px] font-mono-num transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                includeWingman
                  ? 'border-sky-400/70 bg-sky-950/60 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              Bot Wingman: {includeWingman ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Difficulty + Deploy CTA Row */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex p-1 rounded-md bg-[#0F172A] border border-slate-700/80">
            <button
              type="button"
              onClick={() => onSelectDifficulty('standard')}
              className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                difficulty === 'standard'
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => onSelectDifficulty('hardcore')}
              className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                difficulty === 'hardcore'
                  ? 'bg-[#8C2D25] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Hardcore
            </button>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-7 py-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] active:scale-[0.99] text-slate-950 font-display text-xl font-bold tracking-wide uppercase transition-transform cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            Deploy to Öjebyn
          </button>
        </div>
      </div>

      {/* Single flat FPS control hint line in bottom safe margin */}
      <div className="text-xs md:text-sm text-slate-100 font-mono-num tracking-tight hud-text-shadow">
        WASD Move · Mouse Look &amp; Fire · Space Jump · Shift Dash · 1-3 Weapons · R Reload · E Crate · F Revive · Esc Pause
      </div>
    </div>
  );
};
