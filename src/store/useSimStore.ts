import { create } from 'zustand';
import type { HubMode, RealismSettings } from '../types/electronics';
import type {
  EmulatorCommandPacket,
  EmulatorRunState,
  OpModeFile,
  TelemetryLine,
} from '../types/java';
import type {
  GamePieceSnapshot,
  LiveSimFrame,
  MatchPhase,
  ScoreBreakdown,
  TelemetrySample,
  WorkspaceMode,
} from '../types/simulation';
import { DEFAULT_REALISM_SETTINGS } from '../core/physics/hardwareSim';
import { SAMPLE_OPMODES } from '../data/sampleOpModes';
import { TOTAL_MATCH_DURATION_S } from '../data/biobuzzField';
import { isSharedArrayBufferAvailable } from '../core/java/sharedBuffer';

/**
 * High-frequency mutable runtime bus shared between 120Hz Rapier3D physics,
 * Three.js useFrame animations, 60fps HTML5 Canvas telemetry charts, and the Java Worker.
 * Keeps React completely out of the 120Hz hot loop so FPS stays locked at 60-120+.
 */
export const simRuntimeBus = {
  liveFrame: null as LiveSimFrame | null,
  pieces: [] as GamePieceSnapshot[],
  telemetryHistory: [] as TelemetrySample[],
  workerCommands: null as EmulatorCommandPacket | null,
  workerActive: false,
  pendingResetCounter: 0,
  pendingPoseRequest: null as { worldX: number; worldZ: number; yawRad: number } | null,
  pendingHiveNudge: 0,
  orbitEnabled: true,
  fps: 60,
  physicsHz: 120,
  pushTelemetrySample(sample: TelemetrySample) {
    this.telemetryHistory.push(sample);
    if (this.telemetryHistory.length > 260) {
      this.telemetryHistory.shift();
    }
  },
};

export interface SimUiSnapshot {
  flywheelRpm: number;
  flywheelTargetRpm: number;
  turretAngleDeg: number;
  slideHeightIn: number;
  heldCount: number;
  heldTypes: string[];
  batteryVoltageV: number;
  totalCurrentA: number;
  loopTimeMs: number;
  hiveTiltDeg: number;
  hiveTipped: 'none' | 'red' | 'blue';
  limelightValid: boolean;
  limelightTagId: number;
  limelightTx: number;
  limelightTy: number;
  limelightTa: number;
  limelightPoseXIn: number;
  limelightPoseYIn: number;
  limelightPoseHdg: number;
  neuralTarget: string;
  neuralTx: number;
  neuralTy: number;
  pinpointXIn: number;
  pinpointYIn: number;
  pinpointHdgDeg: number;
  fps: number;
}

const initialHudSnapshot: SimUiSnapshot = {
  flywheelRpm: 0,
  flywheelTargetRpm: 0,
  turretAngleDeg: 0,
  slideHeightIn: 0,
  heldCount: 2,
  heldTypes: ['pollen', 'pollen'],
  batteryVoltageV: 13.4,
  totalCurrentA: 1.2,
  loopTimeMs: 3.6,
  hiveTiltDeg: 0,
  hiveTipped: 'none',
  limelightValid: false,
  limelightTagId: -1,
  limelightTx: 0,
  limelightTy: 0,
  limelightTa: 0,
  limelightPoseXIn: 25.5,
  limelightPoseYIn: 25.5,
  limelightPoseHdg: 0,
  neuralTarget: 'none',
  neuralTx: 0,
  neuralTy: 0,
  pinpointXIn: 25.5,
  pinpointYIn: 25.5,
  pinpointHdgDeg: 0,
  fps: 60,
};

export interface SimState {
  workspaceMode: WorkspaceMode;
  hubMode: HubMode;
  realism: RealismSettings;
  fieldCentric: boolean;
  showTrajectory: boolean;
  showLimelightPip: boolean;
  cameraPreset: 'orbit' | 'chase' | 'top';

  // Match state (2:38 BIOBUZZ timer)
  matchPhase: MatchPhase;
  matchTimeRemainingS: number;
  matchRunning: boolean;
  score: ScoreBreakdown;

  // Throttled HUD snapshot (~12Hz)
  hud: SimUiSnapshot;
  connectedGamepads: number;

  // Java IDE & Emulator state
  opModes: OpModeFile[];
  activeOpModeId: string;
  emulatorState: EmulatorRunState;
  emulatorError: string | null;
  telemetryLines: TelemetryLine[];
  sharedBufferSupported: boolean;
  loadedJars: string[];

  // Actions
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  setHubMode: (mode: HubMode) => void;
  updateRealism: (patch: Partial<RealismSettings>) => void;
  toggleFieldCentric: () => void;
  toggleTrajectory: () => void;
  toggleLimelightPip: () => void;
  setCameraPreset: (preset: 'orbit' | 'chase' | 'top') => void;
  startMatch: () => void;
  resetMatch: () => void;
  tickMatchTimer: (dt: number) => void;
  setScore: (score: ScoreBreakdown) => void;
  setHudSnapshot: (hud: SimUiSnapshot) => void;
  setConnectedGamepads: (count: number) => void;

  // Java IDE Actions
  selectOpMode: (id: string) => void;
  updateActiveOpModeCode: (code: string) => void;
  upsertGeneratedOpMode: (name: string, code: string) => void;
  setEmulatorState: (status: EmulatorRunState, error?: string | null) => void;
  setTelemetryLines: (lines: TelemetryLine[]) => void;
  addLoadedJar: (jarLabel: string) => void;
}

export const useSimStore = create<SimState>((set) => ({
  workspaceMode: 'cad',
  hubMode: 'rev_standard',
  realism: { ...DEFAULT_REALISM_SETTINGS },
  fieldCentric: true,
  showTrajectory: true,
  showLimelightPip: true,
  cameraPreset: 'orbit',

  matchPhase: 'IDLE',
  matchTimeRemainingS: TOTAL_MATCH_DURATION_S,
  matchRunning: false,
  score: {
    redPollenFlower: 0,
    redPollenGarden: 0,
    redNectar: 0,
    redHiveTip: 0,
    redTotal: 0,
    bluePollenFlower: 0,
    bluePollenGarden: 0,
    blueNectar: 0,
    blueHiveTip: 0,
    blueTotal: 0,
  },

  hud: initialHudSnapshot,
  connectedGamepads: 0,

  opModes: SAMPLE_OPMODES,
  activeOpModeId: SAMPLE_OPMODES[0].id,
  emulatorState: 'STOPPED',
  emulatorError: null,
  telemetryLines: [],
  sharedBufferSupported: isSharedArrayBufferAvailable(),
  loadedJars: ['FtcRobotController-10.2.jar (built-in)', 'PedroPathing-3.0.jar (built-in)'],

  setWorkspaceMode: (mode) => set({ workspaceMode: mode }),
  setHubMode: (hubMode) => set({ hubMode }),
  updateRealism: (patch) =>
    set((s) => ({ realism: { ...s.realism, ...patch } })),
  toggleFieldCentric: () => set((s) => ({ fieldCentric: !s.fieldCentric })),
  toggleTrajectory: () => set((s) => ({ showTrajectory: !s.showTrajectory })),
  toggleLimelightPip: () => set((s) => ({ showLimelightPip: !s.showLimelightPip })),
  setCameraPreset: (cameraPreset) => set({ cameraPreset }),

  startMatch: () =>
    set({
      matchRunning: true,
      matchPhase: 'AUTO',
      matchTimeRemainingS: TOTAL_MATCH_DURATION_S,
    }),

  resetMatch: () => {
    simRuntimeBus.pendingResetCounter += 1;
    simRuntimeBus.telemetryHistory.length = 0;
    set({
      matchRunning: false,
      matchPhase: 'IDLE',
      matchTimeRemainingS: TOTAL_MATCH_DURATION_S,
    });
  },

  tickMatchTimer: (dt) =>
    set((s) => {
      if (!s.matchRunning) return s;
      const nextTime = Math.max(0, s.matchTimeRemainingS - dt);
      const elapsed = TOTAL_MATCH_DURATION_S - nextTime;
      let phase: MatchPhase = 'AUTO';
      if (nextTime <= 0) phase = 'ENDED';
      else if (elapsed >= 38) phase = 'TELEOP';
      else if (elapsed >= 30) phase = 'TRANSITION';
      return {
        matchTimeRemainingS: nextTime,
        matchPhase: phase,
        matchRunning: nextTime > 0,
      };
    }),

  setScore: (score) => set({ score }),
  setHudSnapshot: (hud) => set({ hud }),
  setConnectedGamepads: (connectedGamepads) => set({ connectedGamepads }),

  selectOpMode: (activeOpModeId) => set({ activeOpModeId }),
  updateActiveOpModeCode: (code) =>
    set((s) => ({
      opModes: s.opModes.map((f) =>
        f.id === s.activeOpModeId ? { ...f, code } : f
      ),
    })),

  upsertGeneratedOpMode: (name, code) =>
    set((s) => {
      const existing = s.opModes.find((f) => f.id === 'pedro_generated_auto');
      if (existing) {
        return {
          opModes: s.opModes.map((f) =>
            f.id === 'pedro_generated_auto' ? { ...f, name, code } : f
          ),
          activeOpModeId: 'pedro_generated_auto',
          workspaceMode: 'code',
        };
      }
      const created: OpModeFile = {
        id: 'pedro_generated_auto',
        name,
        type: 'Autonomous',
        code,
      };
      return {
        opModes: [...s.opModes, created],
        activeOpModeId: created.id,
        workspaceMode: 'code',
      };
    }),

  setEmulatorState: (emulatorState, error = null) =>
    set({ emulatorState, emulatorError: error }),
  setTelemetryLines: (telemetryLines) => set({ telemetryLines }),
  addLoadedJar: (jarLabel) =>
    set((s) => ({
      loadedJars: s.loadedJars.includes(jarLabel)
        ? s.loadedJars
        : [...s.loadedJars, jarLabel],
    })),
}));
