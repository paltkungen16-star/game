import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { CoopRoom } from './src/game/coopRoom';
import { DifficultyMode, RoomEventMessage, WeaponId } from './src/game/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

interface ClientConn {
  ws: WebSocket;
  playerId: string;
  roomCode: string;
}

const rooms = new Map<string, CoopRoom>();
const clients = new Map<WebSocket, ClientConn>();
let nextPlayerSeq = 1;

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? makeRoomCode() : code;
}

function getOrCreateRoom(code?: string): CoopRoom {
  const clean = (code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const finalCode = clean || makeRoomCode();
  let room = rooms.get(finalCode);
  if (!room) {
    room = new CoopRoom(finalCode);
    rooms.set(finalCode, room);
  }
  return room;
}

function broadcastToRoom(roomCode: string, payload: unknown): void {
  const msg = JSON.stringify(payload);
  for (const conn of clients.values()) {
    if (conn.roomCode === roomCode && conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(msg);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, clients: clients.size });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = `op-${nextPlayerSeq++}`;
    let conn: ClientConn = { ws, playerId, roomCode: '' };
    clients.set(ws, conn);

    ws.on('message', (raw) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(data.type || '');

      if (type === 'room:join') {
        if (conn.roomCode) {
          const oldRoom = rooms.get(conn.roomCode);
          oldRoom?.removePlayer(conn.playerId);
          if (oldRoom && oldRoom.getHumanCount() === 0) {
            rooms.delete(conn.roomCode);
          } else if (oldRoom) {
            broadcastToRoom(conn.roomCode, { type: 'room:state', snapshot: oldRoom.getSnapshot() });
          }
        }

        const room = getOrCreateRoom(typeof data.roomCode === 'string' ? data.roomCode : undefined);
        conn.roomCode = room.roomCode;
        const name = typeof data.name === 'string' ? data.name.slice(0, 18) : `Operator ${room.getHumanCount() + 1}`;
        room.addPlayer(conn.playerId, name);

        if (typeof data.difficulty === 'string' || typeof data.includeWingman === 'boolean') {
          if (room.getPhase() === 'title') {
            room.setSettings({
              difficulty: data.difficulty === 'hardcore' ? 'hardcore' : 'standard',
              includeWingman: typeof data.includeWingman === 'boolean' ? data.includeWingman : undefined,
            });
          }
        }

        const snapshot = room.getSnapshot();
        ws.send(JSON.stringify({ type: 'room:welcome', playerId: conn.playerId, roomCode: room.roomCode, snapshot }));
        broadcastToRoom(room.roomCode, { type: 'room:state', snapshot });
        return;
      }

      const room = rooms.get(conn.roomCode);
      if (!room) return;

      if (type === 'room:settings') {
        room.setSettings({
          difficulty: data.difficulty === 'hardcore' ? 'hardcore' : data.difficulty === 'standard' ? 'standard' : undefined,
          includeWingman: typeof data.includeWingman === 'boolean' ? data.includeWingman : undefined,
        });
        broadcastToRoom(room.roomCode, { type: 'room:state', snapshot: room.getSnapshot() });
      } else if (type === 'room:start') {
        room.setSettings({
          difficulty: (data.difficulty as DifficultyMode) || undefined,
          includeWingman: typeof data.includeWingman === 'boolean' ? data.includeWingman : undefined,
        });
        room.startRun();
        broadcastToRoom(room.roomCode, { type: 'room:state', snapshot: room.getSnapshot() });
      } else if (type === 'player:pose') {
        room.updatePlayerPose(conn.playerId, {
          x: Number(data.x) || 0,
          y: Number(data.y) || 0,
          z: Number(data.z) || 0,
          yaw: Number(data.yaw) || 0,
          pitch: Number(data.pitch) || 0,
          weaponId: (data.weaponId as WeaponId) || 'rifle',
        });
      } else if (type === 'player:fire') {
        const origin = (data.origin || { x: 0, y: 1.6, z: 0 }) as { x: number; y: number; z: number };
        const rays = Array.isArray(data.rays)
          ? (data.rays as { dx: number; dy: number; dz: number }[])
          : [];
        room.handlePlayerFire(
          conn.playerId,
          origin,
          rays.slice(0, 8),
          (data.weaponId as WeaponId) || 'rifle',
          Number(data.baseDamage) || 26,
          Number(data.maxRange) || 85,
          typeof data.color === 'string' ? data.color : '#FDE68A'
        );
      } else if (type === 'crate:open') {
        const res = room.handleCrateOpen(conn.playerId, typeof data.crateId === 'number' ? data.crateId : undefined);
        if (res.opened) {
          broadcastToRoom(room.roomCode, { type: 'room:state', snapshot: room.getSnapshot() });
        }
      } else if (type === 'player:revive') {
        if (room.handleReviveAttempt(conn.playerId)) {
          broadcastToRoom(room.roomCode, { type: 'room:state', snapshot: room.getSnapshot() });
        }
      } else if (type === 'admin:command' && data.command && typeof data.command === 'object') {
        const res = room.handleAdminCommand(conn.playerId, data.command as import('./src/game/types').AdminCommand);
        if (res.ok) {
          if (res.kickTargetId) {
            for (const [targetWs, targetConn] of clients.entries()) {
              if (targetConn.playerId === res.kickTargetId && targetConn.roomCode === room.roomCode) {
                targetWs.send(JSON.stringify({ type: 'room:kicked', reason: 'Removed by Room Admin' }));
                targetConn.roomCode = '';
                targetWs.close();
                break;
              }
            }
          }
          if (res.events.length > 0) {
            broadcastToRoom(room.roomCode, { type: 'room:events', events: res.events });
          }
          broadcastToRoom(room.roomCode, { type: 'room:state', snapshot: room.getSnapshot() });
        }
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      if (conn.roomCode) {
        const room = rooms.get(conn.roomCode);
        if (room) {
          room.removePlayer(conn.playerId);
          if (room.getHumanCount() === 0) {
            rooms.delete(conn.roomCode);
          } else {
            broadcastToRoom(conn.roomCode, { type: 'room:state', snapshot: room.getSnapshot() });
          }
        }
      }
    });
  });

  // 20Hz server-authoritative tick for active co-op rooms
  setInterval(() => {
    for (const [code, room] of rooms.entries()) {
      if (room.getPhase() !== 'playing') continue;
      const events: RoomEventMessage[] = room.tick(0.05);
      if (events.length > 0) {
        broadcastToRoom(code, { type: 'room:events', events });
      }
      broadcastToRoom(code, { type: 'room:state', snapshot: room.getSnapshot() });
    }
  }, 50);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Öjebn Warzone server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Öjebn Warzone server:', err);
  process.exit(1);
});
