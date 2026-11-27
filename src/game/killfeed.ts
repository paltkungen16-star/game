import { KillfeedCause, KillfeedEventPayload } from './types';

export const KILLFEED_MAX_ITEMS = 5;
export const KILLFEED_TTL_MS = 6000;

export interface KillfeedItem extends KillfeedEventPayload {
  createdAt: number;
  expiresAt: number;
}

export function appendKillfeedItems(
  current: KillfeedItem[],
  incoming: KillfeedEventPayload[],
  nowMs: number,
  ttlMs = KILLFEED_TTL_MS,
  maxItems = KILLFEED_MAX_ITEMS
): KillfeedItem[] {
  const active = current.filter((item) => item.expiresAt > nowMs);
  if (incoming.length === 0) return active;

  const existingIds = new Set(active.map((item) => item.id));
  const additions: KillfeedItem[] = [];
  for (const ev of incoming) {
    if (existingIds.has(ev.id)) continue;
    existingIds.add(ev.id);
    additions.push({
      ...ev,
      createdAt: nowMs,
      expiresAt: nowMs + ttlMs,
    });
  }

  const combined = [...active, ...additions];
  if (combined.length > maxItems) {
    return combined.slice(combined.length - maxItems);
  }
  return combined;
}

export function pruneExpiredKillfeed(current: KillfeedItem[], nowMs: number): KillfeedItem[] {
  const next = current.filter((item) => item.expiresAt > nowMs);
  return next.length === current.length ? current : next;
}

export function formatKillfeedCause(cause: KillfeedCause): string {
  switch (cause) {
    case 'rifle':
      return 'AK-5C';
    case 'shotgun':
      return 'PUMP';
    case 'marksman':
      return 'KSP-90';
    case 'mortar':
      return 'MORTAR';
    case 'storm':
      return 'BLIZZARD';
    case 'bleedout':
      return 'BLEEDOUT';
    case 'admin':
      return 'ADMIN';
    default:
      return 'FIRE';
  }
}
