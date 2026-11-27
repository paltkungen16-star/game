import { AdminCommand, DifficultyMode, RoomEventMessage, RoomSnapshot, WeaponId } from './types';

export interface CoopClientCallbacks {
  onWelcome: (playerId: string, roomCode: string, snapshot: RoomSnapshot) => void;
  onState: (snapshot: RoomSnapshot) => void;
  onEvents: (events: RoomEventMessage[]) => void;
  onConnectionChange: (connected: boolean) => void;
  onKicked?: (reason: string) => void;
}

export class CoopClient {
  private ws: WebSocket | null = null;
  private callbacks: CoopClientCallbacks;
  private roomCode = '';
  private playerName = '';
  private destroyed = false;
  private reconnectTimer: number | null = null;
  private pendingDifficulty: DifficultyMode = 'standard';
  private pendingWingman = true;

  public playerId = '';

  constructor(callbacks: CoopClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(initialRoomCode?: string, name = ''): void {
    if (initialRoomCode) this.roomCode = initialRoomCode.toUpperCase();
    this.playerName = name;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.destroyed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.callbacks.onConnectionChange(true);
      this.send({
        type: 'room:join',
        roomCode: this.roomCode,
        name: this.playerName,
        difficulty: this.pendingDifficulty,
        includeWingman: this.pendingWingman,
      });
    });

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'room:welcome') {
          this.playerId = msg.playerId;
          this.roomCode = msg.roomCode;
          this.callbacks.onWelcome(msg.playerId, msg.roomCode, msg.snapshot);
        } else if (msg.type === 'room:state') {
          this.callbacks.onState(msg.snapshot);
        } else if (msg.type === 'room:events' && Array.isArray(msg.events)) {
          this.callbacks.onEvents(msg.events);
        } else if (msg.type === 'room:kicked') {
          this.callbacks.onKicked?.(String(msg.reason || 'Removed from room'));
        }
      } catch {
        // ignore malformed packets
      }
    });

    ws.addEventListener('close', () => {
      this.callbacks.onConnectionChange(false);
      if (!this.destroyed && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.openSocket();
        }, 1200);
      }
    });
  }

  public joinRoom(code: string, name?: string): void {
    this.roomCode = code.trim().toUpperCase();
    if (name) this.playerName = name;
    this.send({
      type: 'room:join',
      roomCode: this.roomCode,
      name: this.playerName,
      difficulty: this.pendingDifficulty,
      includeWingman: this.pendingWingman,
    });
  }

  public updateSettings(difficulty: DifficultyMode, includeWingman: boolean): void {
    this.pendingDifficulty = difficulty;
    this.pendingWingman = includeWingman;
    this.send({ type: 'room:settings', difficulty, includeWingman });
  }

  public startRun(difficulty: DifficultyMode, includeWingman: boolean): void {
    this.pendingDifficulty = difficulty;
    this.pendingWingman = includeWingman;
    this.send({ type: 'room:start', difficulty, includeWingman });
  }

  public sendPose(x: number, y: number, z: number, yaw: number, pitch: number, weaponId: WeaponId): void {
    this.send({ type: 'player:pose', x, y, z, yaw, pitch, weaponId });
  }

  public sendFire(
    origin: { x: number; y: number; z: number },
    rays: { dx: number; dy: number; dz: number }[],
    weaponId: WeaponId,
    baseDamage: number,
    maxRange: number,
    color: string
  ): void {
    this.send({ type: 'player:fire', origin, rays, weaponId, baseDamage, maxRange, color });
  }

  public sendCrateOpen(crateId?: number): void {
    this.send({ type: 'crate:open', crateId });
  }

  public sendRevive(): void {
    this.send({ type: 'player:revive' });
  }

  public sendAdminCommand(command: AdminCommand): void {
    this.send({ type: 'admin:command', command });
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
