import React from 'react';
import {
  Crosshair,
  HeartPulse,
  Package,
  Radio,
  Shield,
  Skull,
  Sparkles,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  AdminCommand,
  AdminConfigState,
  GamePhaseState,
  HudSnapshot,
  SquadPlayerNetState,
} from '../game/types';

interface AdminPanelProps {
  isOpen: boolean;
  phase: GamePhaseState;
  myPlayerId: string;
  hostId: string;
  isAdmin: boolean;
  hud: HudSnapshot;
  adminConfig: AdminConfigState;
  players: SquadPlayerNetState[];
  onCommand: (cmd: AdminCommand) => void;
  onClose: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isOpen,
  phase,
  myPlayerId,
  hostId,
  isAdmin,
  hud,
  adminConfig,
  players,
  onCommand,
  onClose,
}) => {
  if (!isOpen || !isAdmin) return null;

  const isPlaying = phase === 'playing';
  const isHost = myPlayerId === hostId;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 pointer-events-auto"
      style={{ backgroundColor: 'rgba(6, 11, 19, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Squad Admin Console"
      data-testid="admin-panel"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-md border border-amber-500/60 shadow-2xl text-slate-100"
        style={{ backgroundColor: 'rgba(11, 18, 29, 0.97)' }}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 border-b border-slate-700/80 bg-[#0b121d]">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide uppercase text-amber-400 leading-none">
                Öjebyn Command · Admin Console
              </h2>
              <p className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                Room {hud.roomCode} · {isHost ? 'Host Authority' : 'Co-Admin'} · [F9] Toggle
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-admin"
            aria-label="Close Admin Console"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded border border-slate-700 hover:border-amber-400 text-xs font-mono-num text-slate-300 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* 1. Operator & Squad Cheats */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-amber-400">
              <Zap className="w-3.5 h-3.5" />
              <span>Operator &amp; Squad Cheats</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                data-testid="admin-god-mode"
                onClick={() => onCommand({ action: 'toggle_god_mode' })}
                className={`px-3 py-2 rounded border text-xs font-mono-num font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  hud.godMode
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-slate-500'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>God: {hud.godMode ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                data-testid="admin-infinite-ammo"
                onClick={() => onCommand({ action: 'toggle_infinite_ammo' })}
                className={`px-3 py-2 rounded border text-xs font-mono-num font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  adminConfig.infiniteAmmo
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-slate-500'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>∞ Ammo: {adminConfig.infiniteAmmo ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                data-testid="admin-heal-all"
                onClick={() => onCommand({ action: 'heal_revive_all' })}
                className="px-3 py-2 rounded border border-emerald-600/70 bg-emerald-950/50 hover:bg-emerald-900/60 text-xs font-mono-num font-semibold text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <HeartPulse className="w-3.5 h-3.5" />
                <span>Heal &amp; Revive</span>
              </button>

              <button
                type="button"
                data-testid="admin-max-core"
                onClick={() => onCommand({ action: 'max_upgrade_squad' })}
                className="px-3 py-2 rounded border border-amber-600/70 bg-amber-950/40 hover:bg-amber-900/50 text-xs font-mono-num font-semibold text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Max Core +3</span>
              </button>
            </div>
          </section>

          {/* 2. World & Wave Director */}
          <section className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono-num uppercase tracking-wider text-sky-300">
              <div className="flex items-center gap-1.5">
                <Skull className="w-3.5 h-3.5" />
                <span>Wave &amp; World Director</span>
              </div>
              {!isPlaying && (
                <span className="text-[10px] text-slate-400 normal-case">
                  Deploy to enable spawns &amp; evac
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={!isPlaying}
                onClick={() => onCommand({ action: 'spawn_enemy', archetype: 'scout' })}
                className="px-2.5 py-2 rounded border border-slate-700 bg-slate-900/90 hover:border-slate-500 disabled:opacity-45 text-xs font-mono-num text-slate-200 cursor-pointer disabled:cursor-not-allowed"
              >
                + Scout
              </button>
              <button
                type="button"
                disabled={!isPlaying}
                onClick={() => onCommand({ action: 'spawn_enemy', archetype: 'breacher' })}
                className="px-2.5 py-2 rounded border border-slate-700 bg-slate-900/90 hover:border-slate-500 disabled:opacity-45 text-xs font-mono-num text-slate-200 cursor-pointer disabled:cursor-not-allowed"
              >
                + Breacher
              </button>
              <button
                type="button"
                disabled={!isPlaying}
                onClick={() => onCommand({ action: 'spawn_enemy', archetype: 'marksman' })}
                className="px-2.5 py-2 rounded border border-slate-700 bg-slate-900/90 hover:border-slate-500 disabled:opacity-45 text-xs font-mono-num text-slate-200 cursor-pointer disabled:cursor-not-allowed"
              >
                + Marksman
              </button>
              <button
                type="button"
                data-testid="admin-spawn-boss"
                disabled={!isPlaying}
                onClick={() => onCommand({ action: 'spawn_enemy', archetype: 'boss' })}
                className="px-2.5 py-2 rounded border border-red-600/70 bg-red-950/50 hover:bg-red-900/60 disabled:opacity-45 text-xs font-mono-num font-semibold text-red-300 cursor-pointer disabled:cursor-not-allowed"
              >
                + Boss (Varg)
              </button>
              <button
                type="button"
                data-testid="admin-spawn-crate"
                disabled={!isPlaying}
                onClick={() => onCommand({ action: 'spawn_crate' })}
                className="px-2.5 py-2 rounded border border-amber-500/60 bg-slate-900/90 hover:border-amber-400 disabled:opacity-45 text-xs font-mono-num text-amber-300 flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Drop Crate</span>
              </button>
              <button
                type="button"
                data-testid="admin-clear-enemies"
                disabled={!isPlaying}
                onClick={() => onCommand({ action: 'clear_enemies' })}
                className="px-2.5 py-2 rounded border border-slate-700 bg-slate-900/90 hover:border-red-400 disabled:opacity-45 text-xs font-mono-num text-slate-200 cursor-pointer disabled:cursor-not-allowed"
              >
                Clear Hostiles
              </button>
              <button
                type="button"
                data-testid="admin-trigger-evac"
                disabled={!isPlaying}
                onClick={() => onCommand({ action: 'trigger_evac' })}
                className="col-span-2 px-2.5 py-2 rounded border border-sky-500/70 bg-sky-950/50 hover:bg-sky-900/60 disabled:opacity-45 text-xs font-mono-num font-semibold text-sky-300 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Activate Evac Pad Now</span>
              </button>
            </div>
          </section>

          {/* 3. Physics, Blizzard & Enemy Tuning */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-slate-300">
              <Wind className="w-3.5 h-3.5" />
              <span>Physics &amp; Arctic Blizzard</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                data-testid="admin-low-gravity"
                onClick={() => onCommand({ action: 'toggle_low_gravity' })}
                className={`px-2.5 py-2 rounded border text-xs font-mono-num font-semibold cursor-pointer ${
                  adminConfig.lowGravity
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-slate-500'
                }`}
              >
                Low-G: {adminConfig.lowGravity ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                data-testid="admin-freeze-storm"
                onClick={() => onCommand({ action: 'toggle_storm_freeze' })}
                className={`px-2.5 py-2 rounded border text-xs font-mono-num font-semibold cursor-pointer ${
                  adminConfig.stormFrozen
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-slate-500'
                }`}
              >
                Storm: {adminConfig.stormFrozen ? 'FROZEN' : 'ACTIVE'}
              </button>
              <button
                type="button"
                onClick={() => onCommand({ action: 'adjust_storm', deltaRadius: -10 })}
                className="px-2.5 py-2 rounded border border-slate-700 bg-slate-900/90 hover:border-slate-500 text-xs font-mono-num text-slate-200 cursor-pointer"
              >
                Shrink -10m
              </button>
              <button
                type="button"
                onClick={() => onCommand({ action: 'adjust_storm', deltaRadius: 10 })}
                className="px-2.5 py-2 rounded border border-slate-700 bg-slate-900/90 hover:border-slate-500 text-xs font-mono-num text-slate-200 cursor-pointer"
              >
                Expand +10m
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-slate-800 bg-slate-950/70">
                <span className="text-[11px] font-mono-num text-slate-400">Enemy Speed</span>
                <div className="flex items-center gap-1">
                  {[0.5, 1, 1.5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onCommand({ action: 'set_enemy_tuning', speedScale: s })}
                      className={`px-2 py-1 rounded text-[11px] font-mono-num cursor-pointer ${
                        Math.abs(adminConfig.enemySpeedScale - s) < 0.05
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-slate-800 bg-slate-950/70">
                <span className="text-[11px] font-mono-num text-slate-400">Enemy Damage</span>
                <div className="flex items-center gap-1">
                  {[0.25, 1, 2].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onCommand({ action: 'set_enemy_tuning', damageScale: d })}
                      className={`px-2 py-1 rounded text-[11px] font-mono-num cursor-pointer ${
                        Math.abs(adminConfig.enemyDamageScale - d) < 0.05
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {d}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 4. Connected Squad Moderation */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-slate-300">
              <Users className="w-3.5 h-3.5" />
              <span>Squad Moderation ({players.length})</span>
            </div>
            <div className="space-y-1.5">
              {players.map((p) => {
                const isSelf = p.id === myPlayerId;
                const isTargetHost = p.id === hostId;
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded border border-slate-800 bg-slate-950/75 text-xs font-mono-num"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`font-semibold truncate ${isSelf ? 'text-amber-300' : 'text-slate-100'}`}>
                        {p.name}
                      </span>
                      {isTargetHost && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] border border-amber-500/40">
                          HOST
                        </span>
                      )}
                      {p.isAdmin && !isTargetHost && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] border border-sky-500/40">
                          ADMIN
                        </span>
                      )}
                      {p.godMode && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] border border-emerald-500/40">
                          GOD
                        </span>
                      )}
                      <span className="text-slate-400 text-[11px]">
                        HP {p.hp} · K {p.kills}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onCommand({ action: 'toggle_god_mode', targetPlayerId: p.id })}
                        className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                          p.godMode
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        God
                      </button>

                      {!isSelf && (
                        <button
                          type="button"
                          disabled={!isPlaying}
                          onClick={() => onCommand({ action: 'teleport_to_me', targetPlayerId: p.id })}
                          className="px-2 py-1 rounded border border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400 hover:text-sky-300 disabled:opacity-45 text-[11px] cursor-pointer"
                        >
                          TP Here
                        </button>
                      )}

                      {isHost && !p.isBot && !isTargetHost && (
                        <button
                          type="button"
                          onClick={() => onCommand({ action: 'toggle_admin', targetPlayerId: p.id })}
                          className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                            p.isAdmin
                              ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {p.isAdmin ? 'Revoke' : 'Admin'}
                        </button>
                      )}

                      {!p.isBot && !isSelf && !isTargetHost && (
                        <button
                          type="button"
                          onClick={() => onCommand({ action: 'kick_player', targetPlayerId: p.id })}
                          className="px-2 py-1 rounded border border-red-700/70 bg-red-950/50 text-red-300 hover:bg-red-900/70 text-[11px] cursor-pointer"
                        >
                          Kick
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
