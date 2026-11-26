import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { CoopClient } from './game/coopClient';
import { OjebnFpsEngine } from './game/fpsEngine';
import {
  DifficultyMode,
  GamePhaseState,
  HudSnapshot,
  RunSummary,
  SquadPlayerNetState,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  hpTrail: 100,
  armor: 50,
  maxArmor: 100,
  downed: false,
  downedTimer: 0,
  activeSlot: 1,
  weapons: [
    { id: 'rifle', slot: 1, name: 'AK-5C Norrland', role: 'Auto Rifle', ammoInMag: 28, magSize: 28, reserveAmmo: -1, reloading: false, reloadProgress: 1 },
    { id: 'shotgun', slot: 2, name: 'Piteå Pump', role: 'Close Burst', ammoInMag: 6, magSize: 6, reserveAmmo: 24, reloading: false, reloadProgress: 1 },
    { id: 'marksman', slot: 3, name: 'Ksp-90 Carbine', role: 'Heavy Precision', ammoInMag: 8, magSize: 8, reserveAmmo: 24, reloading: false, reloadProgress: 1 },
  ],
  dashReady: 1,
  kills: 0,
  squadKills: 0,
  targetKills: 14,
  score: 0,
  bestScore: 0,
  zonePhase: 1,
  zoneShrinking: false,
  zoneTimerSec: 20,
  inStorm: false,
  extractionActive: false,
  extractionProgress: 0,
  bossActive: false,
  bossHp: 0,
  bossMaxHp: 1,
  damageUpgradeLevel: 0,
  landmarkName: 'Öjebyn Torg · Kyrka',
  interactPrompt: null,
  elapsedSec: 0,
  pointerLocked: false,
  roomCode: '----',
  connectedCount: 1,
  squad: [],
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<OjebnFpsEngine | null>(null);
  const coopRef = useRef<CoopClient | null>(null);
  const hitmarkerTimerRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<GamePhaseState>('title');
  const [difficulty, setDifficulty] = useState<DifficultyMode>('standard');
  const [includeWingman, setIncludeWingman] = useState(true);
  const [connected, setConnected] = useState(false);
  const [roomCode, setRoomCode] = useState('');
  const [roomPlayers, setRoomPlayers] = useState<SquadPlayerNetState[]>([]);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [muted, setMuted] = useState(false);
  const [hitmarker, setHitmarker] = useState<'none' | 'hit' | 'kill'>('none');
  const [callout, setCallout] = useState<string | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    document.body.dataset.state = 'title';

    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room') || undefined;
    const autoStart = params.get('autostart') === '1';
    let didAutoStart = false;

    const coop = new CoopClient({
      onConnectionChange: (isConn) => setConnected(isConn),
      onWelcome: (playerId, code, snapshot) => {
        setRoomCode(code);
        setRoomPlayers(snapshot.players);
        setDifficulty(snapshot.difficulty);
        setIncludeWingman(snapshot.includeWingman);
        engineRef.current?.setMyPlayerId(playerId);
        engineRef.current?.applyRoomSnapshot(snapshot);
        if (autoStart && !didAutoStart && snapshot.phase === 'title') {
          didAutoStart = true;
          coop.startRun(snapshot.difficulty, snapshot.includeWingman);
        }
      },
      onState: (snapshot) => {
        setRoomCode(snapshot.roomCode);
        setRoomPlayers(snapshot.players);
        setDifficulty(snapshot.difficulty);
        setIncludeWingman(snapshot.includeWingman);
        engineRef.current?.applyRoomSnapshot(snapshot);
      },
      onEvents: (events) => {
        engineRef.current?.applyRoomEvents(events);
      },
    });
    coopRef.current = coop;

    const engine = new OjebnFpsEngine(mount, coop, {
      onPhaseChange: (nextPhase) => setPhase(nextPhase),
      onHudUpdate: (snapshot) => setHud(snapshot),
      onGameOver: (runSummary) => setSummary(runSummary),
      onMuteChange: (nextMuted) => setMuted(nextMuted),
      onCallout: (text) => setCallout(text),
      onHitmarker: (killed) => {
        setHitmarker(killed ? 'kill' : 'hit');
        if (hitmarkerTimerRef.current !== null) clearTimeout(hitmarkerTimerRef.current);
        hitmarkerTimerRef.current = window.setTimeout(() => setHitmarker('none'), 140);
      },
    });
    engineRef.current = engine;
    engine.pushHudSnapshot();

    coop.connect(urlRoom);

    return () => {
      if (hitmarkerTimerRef.current !== null) clearTimeout(hitmarkerTimerRef.current);
      engine.destroy();
      coop.destroy();
      engineRef.current = null;
      coopRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setMinimapCanvas(phase === 'playing' ? minimapRef.current : null);
    }
  }, [phase]);

  const handleSelectDifficulty = (mode: DifficultyMode) => {
    setDifficulty(mode);
    engineRef.current?.setDifficulty(mode);
    coopRef.current?.updateSettings(mode, includeWingman);
  };

  const handleToggleWingman = (next: boolean) => {
    setIncludeWingman(next);
    coopRef.current?.updateSettings(difficulty, next);
  };

  const handleJoinRoom = (code: string) => {
    coopRef.current?.joinRoom(code);
  };

  const handleStart = () => {
    setSummary(null);
    coopRef.current?.startRun(difficulty, includeWingman);
  };

  const handleResume = () => {
    engineRef.current?.resumeGame();
  };

  const handlePause = () => {
    engineRef.current?.pauseGame();
  };

  const handleReturnTitle = () => {
    setSummary(null);
    engineRef.current?.returnToTitle();
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0d1520]">
      {/* Empty WebGL mount point owned purely by OjebnFpsEngine */}
      <div
        ref={mountRef}
        className={`absolute inset-0 ${phase === 'playing' ? 'cursor-crosshair' : 'cursor-default'}`}
      />

      {phase === 'title' && (
        <TitleOverlay
          difficulty={difficulty}
          bestScore={hud.bestScore}
          roomCode={roomCode}
          connected={connected}
          includeWingman={includeWingman}
          players={roomPlayers}
          onSelectDifficulty={handleSelectDifficulty}
          onToggleWingman={handleToggleWingman}
          onJoinRoom={handleJoinRoom}
          onStart={handleStart}
        />
      )}

      {phase === 'playing' && (
        <HudOverlay
          hud={hud}
          muted={muted}
          hitmarker={hitmarker}
          callout={callout}
          minimapRef={minimapRef}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
        />
      )}

      <StatusModal
        phase={phase}
        summary={summary}
        onResume={handleResume}
        onRestart={handleStart}
        onTitle={handleReturnTitle}
      />
    </main>
  );
}
