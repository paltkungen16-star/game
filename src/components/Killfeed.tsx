import React from 'react';
import { Crosshair, Flame, ShieldAlert, Skull, Snowflake, Zap } from 'lucide-react';
import { KillfeedItem, formatKillfeedCause } from '../game/killfeed';

interface KillfeedProps {
  entries: KillfeedItem[];
  myPlayerId: string;
}

function CauseIcon({ cause }: { cause: KillfeedItem['cause'] }) {
  switch (cause) {
    case 'mortar':
      return <Flame className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />;
    case 'storm':
      return <Snowflake className="w-3 h-3 text-sky-300 shrink-0" aria-hidden="true" />;
    case 'bleedout':
      return <Skull className="w-3 h-3 text-red-400 shrink-0" aria-hidden="true" />;
    case 'admin':
      return <Zap className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />;
    case 'enemy':
      return <ShieldAlert className="w-3 h-3 text-red-400 shrink-0" aria-hidden="true" />;
    default:
      return <Crosshair className="w-3 h-3 text-slate-300 shrink-0" aria-hidden="true" />;
  }
}

export const Killfeed: React.FC<KillfeedProps> = ({ entries, myPlayerId }) => {
  if (entries.length === 0) return null;

  return (
    <div
      data-testid="killfeed"
      aria-label="Combat Killfeed"
      aria-live="polite"
      className="flex flex-col items-end gap-1 pointer-events-none mt-[116px] sm:mt-0 max-w-[358px] sm:max-w-[320px]"
    >
      {entries.map((entry) => {
        const isSelfKill = Boolean(myPlayerId && entry.killerId === myPlayerId);
        const isSquadVictim = entry.victimKind === 'player' || entry.victimKind === 'bot';
        const isBossKill = entry.victimKind === 'boss';

        const accentClass = isSquadVictim
          ? 'border-l-red-500 border-red-900/70'
          : isBossKill || isSelfKill
            ? 'border-l-amber-400 border-slate-700/80'
            : 'border-l-sky-400 border-slate-700/80';

        const killerClass = isSelfKill
          ? 'text-amber-300 font-bold'
          : entry.killerKind === 'player' || entry.killerKind === 'bot'
            ? 'text-sky-300 font-semibold'
            : 'text-red-400 font-semibold';

        const victimClass = isSquadVictim
          ? 'text-red-200 font-semibold'
          : isBossKill
            ? 'text-amber-300 font-bold'
            : 'text-slate-100';

        return (
          <div
            key={entry.id}
            data-testid="killfeed-item"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border border-l-2 text-[10px] sm:text-[11px] font-mono-num leading-tight shadow-sm ${accentClass}`}
            style={{ backgroundColor: 'rgba(13, 21, 32, 0.9)' }}
          >
            <span className={`truncate max-w-[92px] sm:max-w-[115px] ${killerClass}`}>
              {entry.killerName}
            </span>

            <span className="flex items-center gap-1 px-1 py-0.5 rounded bg-slate-900/90 text-[9px] text-slate-300 border border-slate-700/70 shrink-0">
              <CauseIcon cause={entry.cause} />
              <span>{entry.isDowned ? 'DOWNED' : formatKillfeedCause(entry.cause)}</span>
            </span>

            <span className={`truncate max-w-[96px] sm:max-w-[120px] ${victimClass}`}>
              {entry.victimName}
            </span>
          </div>
        );
      })}
    </div>
  );
};
