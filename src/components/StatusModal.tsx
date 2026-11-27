import React from 'react';
import { GamePhaseState, RunSummary } from '../game/types';

interface StatusModalProps {
  phase: GamePhaseState;
  summary: RunSummary | null;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  phase,
  summary,
  onResume,
  onRestart,
  onTitle,
}) => {
  if (phase !== 'paused' && phase !== 'gameover') return null;

  const isPaused = phase === 'paused';
  const victory = Boolean(summary?.victory);

  const mins = summary ? Math.floor(summary.elapsedSec / 60) : 0;
  const secs = summary ? String(summary.elapsedSec % 60).padStart(2, '0') : '00';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 12, 20, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div
        className="w-full max-w-md rounded-lg border border-slate-700 p-7 shadow-2xl space-y-6"
        style={{ backgroundColor: '#111B29' }}
      >
        <div className="space-y-1">
          <div className="text-xs font-mono-num uppercase tracking-widest text-amber-400">
            {isPaused ? 'Operation Paused' : victory ? 'Extraction Complete' : 'Squad Eliminated'}
          </div>
          <h2
            id="status-modal-title"
            className="font-display text-4xl font-extrabold uppercase tracking-wide text-slate-50"
          >
            {isPaused ? 'Öjebyn Tactical Hold' : victory ? 'Sector Cleared' : 'Fallen in Öjebyn'}
          </h2>
          {!isPaused && summary && (
            <p className="text-sm text-slate-300">{summary.reason}</p>
          )}
        </div>

        {!isPaused && summary && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] uppercase text-slate-400">Score</div>
                <div className="text-xl font-bold font-mono-num text-amber-400 mt-0.5">
                  {summary.score}
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">Best {summary.bestScore}</div>
              </div>
              <div className="p-3 rounded bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] uppercase text-slate-400">Squad Kills</div>
                <div className="text-xl font-bold font-mono-num text-slate-100 mt-0.5">
                  {summary.squadKills}/{summary.targetKills}
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">
                  You {summary.kills} · {summary.bossDefeated ? 'Varg Down' : `Z${summary.zonePhase}`}
                </div>
              </div>
              <div className="p-3 rounded bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] uppercase text-slate-400">Time</div>
                <div className="text-xl font-bold font-mono-num text-slate-100 mt-0.5">
                  {mins}:{secs}
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">
                  Dmg {summary.damageTaken}
                </div>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded bg-slate-900/90 border border-amber-500/40 flex items-center justify-between text-xs font-mono-num">
              <span className="text-slate-300 uppercase">Öje Coins Earned</span>
              <div className="flex items-center gap-3">
                <span className="text-emerald-400 font-bold">+{summary.coinsEarned.toLocaleString()}</span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-300 font-bold">Wallet {summary.ojeCoins.toLocaleString()}</span>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {isPaused ? (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="flex-1 px-5 py-2.5 rounded bg-[#F59E0B] hover:bg-[#D97706] text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Resume
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="flex-1 px-5 py-2.5 rounded bg-[#F59E0B] hover:bg-[#D97706] text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {victory ? 'Play Again' : 'Try Again'}
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="px-4 py-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Restart
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="px-4 py-2.5 rounded border border-slate-700 hover:border-slate-500 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};
