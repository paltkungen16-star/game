import React from 'react';
import { Coins, Shield } from 'lucide-react';
import { KillfeedItem } from '../game/killfeed';
import { HudSnapshot } from '../game/types';
import { Killfeed } from './Killfeed';

interface HudOverlayProps {
  hud: HudSnapshot;
  myPlayerId: string;
  killfeed: KillfeedItem[];
  muted: boolean;
  hitmarker: 'none' | 'hit' | 'kill';
  callout: string | null;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenAdmin: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  myPlayerId,
  killfeed,
  muted,
  hitmarker,
  callout,
  minimapRef,
  onToggleMute,
  onPause,
  onOpenAdmin,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const trailPct = Math.max(hpPct, Math.min(100, (hud.hpTrail / hud.maxHp) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100));

  const activeWeapon = hud.weapons.find((w) => w.slot === hud.activeSlot);
  const mins = Math.floor(hud.elapsedSec / 60);
  const secs = String(hud.elapsedSec % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* First-Person Center Reticle + Hitmarker + Reload Bar */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center">
        <div
          className={`relative w-8 h-8 flex items-center justify-center transition-transform duration-100 ${
            hud.aimingDownSights ? 'scale-75 opacity-45' : 'scale-100 opacity-100'
          }`}
        >
          <span className="absolute top-0.5 w-0.5 h-2 bg-slate-100/90" />
          <span className="absolute bottom-0.5 w-0.5 h-2 bg-slate-100/90" />
          <span className="absolute left-0.5 h-0.5 w-2 bg-slate-100/90" />
          <span className="absolute right-0.5 h-0.5 w-2 bg-slate-100/90" />
          <span className="w-1 h-1 rounded-full bg-amber-400" />

          {hitmarker !== 'none' && (
            <svg viewBox="0 0 24 24" className="absolute inset-0 w-8 h-8">
              <line
                x1="5"
                y1="5"
                x2="9"
                y2="9"
                stroke={hitmarker === 'kill' ? '#F59E0B' : '#F8FAFC'}
                strokeWidth="2"
              />
              <line
                x1="19"
                y1="5"
                x2="15"
                y2="9"
                stroke={hitmarker === 'kill' ? '#F59E0B' : '#F8FAFC'}
                strokeWidth="2"
              />
              <line
                x1="5"
                y1="19"
                x2="9"
                y2="15"
                stroke={hitmarker === 'kill' ? '#F59E0B' : '#F8FAFC'}
                strokeWidth="2"
              />
              <line
                x1="19"
                y1="19"
                x2="15"
                y2="15"
                stroke={hitmarker === 'kill' ? '#F59E0B' : '#F8FAFC'}
                strokeWidth="2"
              />
            </svg>
          )}
        </div>

        {activeWeapon?.reloading && (
          <div className="mt-2 w-16 h-1 rounded-sm bg-slate-900 overflow-hidden border border-slate-700">
            <div
              className="h-full bg-amber-400"
              style={{ width: `${Math.round(activeWeapon.reloadProgress * 100)}%` }}
            />
          </div>
        )}
      </div>

      {/* Center-Bottom Prompt / Downed / Callout / Pointer Lock Cue */}
      <div className="fixed left-1/2 bottom-24 -translate-x-1/2 pointer-events-none flex flex-col items-center gap-1.5">
        {hud.downed && (
          <div
            className="px-4 py-1.5 rounded border border-red-500 text-xs font-bold font-mono-num text-red-200 uppercase tracking-wider"
            style={{ backgroundColor: 'rgba(69, 10, 10, 0.92)' }}
          >
            DOWNED · SQUADMATE CAN REVIVE [F] ({hud.downedTimer}s)
          </div>
        )}

        {!hud.downed && hud.interactPrompt && (
          <div
            className="px-3.5 py-1.5 rounded border border-amber-400/90 text-xs font-bold font-mono-num text-amber-300 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(13, 21, 32, 0.9)' }}
          >
            {hud.interactPrompt}
          </div>
        )}

        {callout && (
          <div
            className="px-3.5 py-1 rounded border border-sky-400/80 text-xs font-bold font-mono-num text-sky-200 uppercase tracking-wider whitespace-nowrap"
            style={{ backgroundColor: 'rgba(13, 21, 32, 0.9)' }}
          >
            {callout}
          </div>
        )}

        {!hud.pointerLocked && (
          <div className="text-[11px] font-mono-num text-slate-200/85 hud-text-shadow whitespace-nowrap">
            Click viewport to lock mouse aim · Arrow keys also turn
          </div>
        )}
      </div>

      {/* Top Row */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left Cluster: Vitality + Squad Roster */}
        <div className="flex flex-col gap-2 min-w-0">
          <div
            className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-md border border-slate-700/80 min-w-[168px] sm:min-w-[238px]"
            style={{ backgroundColor: 'rgba(13, 21, 32, 0.88)' }}
          >
            <div className="flex items-baseline justify-between gap-4 mb-1.5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">HP</span>
                <span
                  className={`text-xl font-bold font-mono-num leading-none ${
                    hud.hp <= 28 ? 'text-red-400' : 'text-slate-100'
                  }`}
                >
                  {hud.hp}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">ARM</span>
                <span className="text-base font-bold font-mono-num leading-none text-sky-300">
                  {hud.armor}
                </span>
              </div>
            </div>

            <div className="relative h-2.5 w-full rounded-sm bg-slate-900 overflow-hidden mb-1.5">
              <div className="absolute inset-y-0 left-0 bg-amber-200/70" style={{ width: `${trailPct}%` }} />
              <div
                className={`absolute inset-y-0 left-0 ${hud.hp <= 28 ? 'bg-red-500' : 'bg-emerald-500'}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>

            <div className="relative h-1.5 w-full rounded-sm bg-slate-900 overflow-hidden mb-2">
              <div className="absolute inset-y-0 left-0 bg-sky-400" style={{ width: `${armorPct}%` }} />
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono-num text-slate-300">
              <span>
                SQUAD <strong className="text-amber-400">{hud.squadKills}</strong>/{hud.targetKills}
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>SCORE {hud.score}</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>{mins}:{secs}</span>
            </div>

            <div className="mt-1.5 pt-1.5 border-t border-slate-700/70 flex items-center justify-between gap-2 text-[11px] font-mono-num">
              <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
                <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                <span>ÖJE COINS</span>
              </div>
              <div className="flex items-center gap-1.5">
                {hud.runCoinsEarned > 0 && (
                  <span className="text-emerald-400 text-[10px] font-semibold">
                    +{hud.runCoinsEarned}
                  </span>
                )}
                <span data-testid="hud-oje-coins" className="text-amber-300 font-bold">
                  {hud.ojeCoins.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Active Admin Cheats / Physics Indicators */}
          {(hud.godMode || hud.infiniteAmmo || hud.lowGravity || hud.stormFrozen) && (
            <div className="flex flex-wrap gap-1 text-[10px] font-mono-num font-bold">
              {hud.godMode && (
                <span className="px-1.5 py-0.5 rounded border border-emerald-400/80 bg-emerald-950/90 text-emerald-300">
                  GOD
                </span>
              )}
              {hud.infiniteAmmo && (
                <span className="px-1.5 py-0.5 rounded border border-sky-400/80 bg-sky-950/90 text-sky-300">
                  ∞ AMMO
                </span>
              )}
              {hud.lowGravity && (
                <span className="px-1.5 py-0.5 rounded border border-sky-400/80 bg-sky-950/90 text-sky-300">
                  LOW-G
                </span>
              )}
              {hud.stormFrozen && (
                <span className="px-1.5 py-0.5 rounded border border-amber-400/80 bg-amber-950/90 text-amber-300">
                  STORM FROZEN
                </span>
              )}
            </div>
          )}

          {/* Co-op Squad Roster */}
          {hud.squad.length > 1 && (
            <div
              className="hidden sm:flex flex-col gap-1 px-3 py-2 rounded-md border border-slate-700/80 min-w-[238px]"
              style={{ backgroundColor: 'rgba(13, 21, 32, 0.85)' }}
            >
              {hud.squad.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                  <div className="flex items-center gap-1 min-w-0 flex-1">
                    <span className={`truncate ${m.isSelf ? 'text-amber-300 font-bold' : 'text-sky-200'}`}>
                      {m.name}{m.isSelf ? ' (YOU)' : ''}
                    </span>
                    {m.godMode && (
                      <span className="px-1 rounded bg-emerald-500/20 text-emerald-300 text-[9px] shrink-0">
                        GOD
                      </span>
                    )}
                  </div>
                  {m.downed ? (
                    <span className="text-red-400 font-bold">DOWNED</span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <div className="w-12 h-1.5 bg-slate-900 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-sky-400"
                          style={{ width: `${Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100))}%` }}
                        />
                      </div>
                      <span className="text-slate-300 w-7 text-right">{m.hp}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Center Alert */}
        <div className="hidden sm:flex flex-col items-center gap-1.5 max-w-xs">
          <div
            className="px-3 py-1 rounded border border-slate-700/80 text-xs font-mono-num text-slate-200 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(13, 21, 32, 0.85)' }}
          >
            {hud.landmarkName} · Zone {hud.zonePhase} {hud.zoneShrinking ? 'Closing' : `${hud.zoneTimerSec}s`}
          </div>

          {hud.inStorm && (
            <div
              className="px-3 py-1 rounded border border-sky-400 text-xs font-bold text-sky-300 uppercase tracking-wider"
              style={{ backgroundColor: 'rgba(12, 34, 56, 0.92)' }}
            >
              Arctic Blizzard — Return to Safe Zone
            </div>
          )}

          {hud.bossActive && (
            <div
              className="w-64 px-3 py-1.5 rounded border border-amber-500/80"
              style={{ backgroundColor: 'rgba(13, 21, 32, 0.9)' }}
            >
              <div className="flex justify-between text-[11px] font-bold text-amber-400 mb-1 font-mono-num">
                <span>KOMMANDANT VARG</span>
                <span>{hud.bossHp}</span>
              </div>
              <div className="h-2 w-full bg-slate-900 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-amber-500"
                  style={{ width: `${Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100))}%` }}
                />
              </div>
            </div>
          )}

          {hud.extractionActive && (
            <div
              className="w-64 px-3 py-1.5 rounded border border-sky-400"
              style={{ backgroundColor: 'rgba(13, 21, 32, 0.92)' }}
            >
              <div className="flex justify-between text-[11px] font-bold text-sky-300 mb-1 font-mono-num">
                <span>EVAC PAD ACTIVE</span>
                <span>{Math.round(hud.extractionProgress * 100)}%</span>
              </div>
              <div className="h-2 w-full bg-slate-900 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${Math.round(hud.extractionProgress * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Cluster: Room Code, Utility Icons & Minimap */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
            <div
              className="px-2 sm:px-2.5 h-8 sm:h-9 rounded border border-slate-700/80 flex items-center text-[11px] sm:text-xs font-mono-num text-amber-400 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(13, 21, 32, 0.88)' }}
            >
              <span className="hidden sm:inline mr-1">ROOM</span>
              {hud.roomCode}
            </div>

            {hud.isAdmin && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-admin-btn"
                aria-label="Admin Console (F9)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenAdmin();
                }}
                className="h-8 sm:h-9 px-2 sm:px-2.5 rounded border border-amber-500/70 flex items-center gap-1 text-amber-300 hover:border-amber-400 hover:text-amber-200 text-xs font-mono-num cursor-pointer"
                style={{ backgroundColor: 'rgba(13, 21, 32, 0.92)' }}
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded border border-slate-700/80 flex items-center justify-center text-slate-200 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 21, 32, 0.88)' }}
            >
              {muted ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M18.5 5.5a9 9 0 0 1 0 13" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game (Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded border border-slate-700/80 flex items-center justify-center text-slate-200 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 21, 32, 0.88)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>
          </div>

          <div
            className="hidden sm:block p-1 rounded border border-slate-700/80"
            style={{ backgroundColor: 'rgba(13, 21, 32, 0.88)' }}
          >
            <canvas
              ref={minimapRef}
              width={156}
              height={117}
              className="block rounded-sm"
              aria-label="Öjebyn Tactical Minimap"
            />
          </div>

          <Killfeed entries={killfeed} myPlayerId={myPlayerId} />
        </div>
      </div>

      {/* Bottom Row: Weapon Slots & Dash Readiness */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        <div className="flex items-end gap-1.5 sm:gap-2 min-w-0 flex-1">
          {hud.weapons.map((w) => {
            const active = w.slot === hud.activeSlot;
            return (
              <div
                key={w.id}
                className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-md border min-w-0 flex-1 sm:flex-none sm:min-w-[132px] ${
                  active ? 'border-amber-400' : 'border-slate-700/75 opacity-75'
                }`}
                style={{ backgroundColor: 'rgba(13, 21, 32, 0.88)' }}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-mono-num truncate">
                  <span className={`truncate ${active ? 'text-amber-400 font-bold' : 'text-slate-400'}`}>
                    [{w.slot}] {w.name}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 mt-0.5">
                  <span className="hidden sm:inline text-[10px] text-slate-400">{w.role}</span>
                  <span className="text-xs sm:text-sm font-bold font-mono-num text-slate-100">
                    {w.reloading
                      ? 'RELOAD'
                      : `${w.ammoInMag}/${w.reserveAmmo < 0 ? '∞' : w.reserveAmmo}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom-Right: Dash & Core Level */}
        <div
          className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-md border border-slate-700/80 flex items-center gap-2 sm:gap-3 shrink-0"
          style={{ backgroundColor: 'rgba(13, 21, 32, 0.88)' }}
        >
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-mono-num whitespace-nowrap">
              [Shift] Dash
            </div>
            <div className="h-1.5 w-16 sm:w-24 bg-slate-900 rounded-sm overflow-hidden mt-1">
              <div
                className={`h-full ${hud.dashReady >= 1 ? 'bg-sky-400' : 'bg-slate-500'}`}
                style={{ width: `${Math.round(hud.dashReady * 100)}%` }}
              />
            </div>
          </div>
          {hud.damageUpgradeLevel > 0 && (
            <div className="text-xs font-mono-num font-bold text-amber-400 whitespace-nowrap">
              CORE +{hud.damageUpgradeLevel}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
