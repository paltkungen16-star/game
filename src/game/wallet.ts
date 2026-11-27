import { DifficultyMode, EnemyArchetype } from './types';

export const WALLET_STORAGE_KEY = 'ojebn_warzone_wallet_v1';

export interface PlayerWalletState {
  ojeCoins: number;
  lifetimeKills: number;
  lifetimeExtractions: number;
  lastUpdatedAt: number;
}

export const KILL_COIN_REWARDS: Record<EnemyArchetype, number> = {
  scout: 15,
  breacher: 25,
  marksman: 30,
  boss: 150,
};

export const EXTRACTION_COIN_BONUS: Record<DifficultyMode, number> = {
  standard: 200,
  hardcore: 320,
};

export function getKillCoinReward(archetype: EnemyArchetype, difficulty: DifficultyMode): number {
  const base = KILL_COIN_REWARDS[archetype] ?? 15;
  return difficulty === 'hardcore' ? Math.round(base * 1.25) : base;
}

export function getExtractionCoinBonus(difficulty: DifficultyMode): number {
  return EXTRACTION_COIN_BONUS[difficulty] ?? 200;
}

export function createDefaultWallet(nowMs = Date.now()): PlayerWalletState {
  return {
    ojeCoins: 0,
    lifetimeKills: 0,
    lifetimeExtractions: 0,
    lastUpdatedAt: nowMs,
  };
}

export function parseWalletJson(raw: string | null, nowMs = Date.now()): PlayerWalletState {
  if (!raw) return createDefaultWallet(nowMs);
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerWalletState>;
    const toNonNegInt = (val: unknown) =>
      typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
    return {
      ojeCoins: toNonNegInt(parsed.ojeCoins),
      lifetimeKills: toNonNegInt(parsed.lifetimeKills),
      lifetimeExtractions: toNonNegInt(parsed.lifetimeExtractions),
      lastUpdatedAt: toNonNegInt(parsed.lastUpdatedAt) || nowMs,
    };
  } catch {
    return createDefaultWallet(nowMs);
  }
}

export function loadWalletState(storage?: Pick<Storage, 'getItem'>): PlayerWalletState {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return createDefaultWallet();
    return parseWalletJson(store.getItem(WALLET_STORAGE_KEY));
  } catch {
    return createDefaultWallet();
  }
}

export function saveWalletState(
  wallet: PlayerWalletState,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return;
    store.setItem(WALLET_STORAGE_KEY, JSON.stringify(wallet));
  } catch {
    // ignore storage quota/private mode errors
  }
}

export interface WalletSyncResult {
  wallet: PlayerWalletState;
  syncedMatchCoins: number;
  syncedMatchKills: number;
  creditedCoins: number;
  changed: boolean;
}

export function syncWalletFromMatchProgress(
  wallet: PlayerWalletState,
  syncedMatchCoins: number,
  serverMatchCoins: number,
  syncedMatchKills: number,
  serverMatchKills: number,
  extractedNow: boolean,
  nowMs = Date.now()
): WalletSyncResult {
  const safeCoins = Math.max(0, Math.floor(serverMatchCoins));
  const safeKills = Math.max(0, Math.floor(serverMatchKills));

  const coinDelta = Math.max(0, safeCoins - syncedMatchCoins);
  const killDelta = Math.max(0, safeKills - syncedMatchKills);
  const extractionDelta = extractedNow ? 1 : 0;

  if (coinDelta === 0 && killDelta === 0 && extractionDelta === 0) {
    return {
      wallet,
      syncedMatchCoins: Math.max(syncedMatchCoins, safeCoins),
      syncedMatchKills: Math.max(syncedMatchKills, safeKills),
      creditedCoins: 0,
      changed: false,
    };
  }

  return {
    wallet: {
      ojeCoins: wallet.ojeCoins + coinDelta,
      lifetimeKills: wallet.lifetimeKills + killDelta,
      lifetimeExtractions: wallet.lifetimeExtractions + extractionDelta,
      lastUpdatedAt: nowMs,
    },
    syncedMatchCoins: Math.max(syncedMatchCoins, safeCoins),
    syncedMatchKills: Math.max(syncedMatchKills, safeKills),
    creditedCoins: coinDelta,
    changed: true,
  };
}
