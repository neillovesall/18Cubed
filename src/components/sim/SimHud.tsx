import React from 'react';
import {
  Play,
  ArrowCounterClockwise,
  Compass,
  Crosshair,
  Eye,
  BatteryCharging,
  Scales,
  Question,
  GameController,
  Gauge,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';
import { useCadStore } from '../../store/useCadStore';
import { useUiStore, type GraphicsQuality } from '../../store/useUiStore';
import { StudioTooltip } from '../ui/UiPrimitives';

function formatMatchTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const SimHud: React.FC = () => {
  const matchPhase = useSimStore((s) => s.matchPhase);
  const matchTimeRemainingS = useSimStore((s) => s.matchTimeRemainingS);
  const matchRunning = useSimStore((s) => s.matchRunning);
  const startMatch = useSimStore((s) => s.startMatch);
  const resetMatch = useSimStore((s) => s.resetMatch);
  const score = useSimStore((s) => s.score);
  const hud = useSimStore((s) => s.hud);
  const fieldCentric = useSimStore((s) => s.fieldCentric);
  const toggleFieldCentric = useSimStore((s) => s.toggleFieldCentric);
  const showTrajectory = useSimStore((s) => s.showTrajectory);
  const toggleTrajectory = useSimStore((s) => s.toggleTrajectory);
  const showLimelightPip = useSimStore((s) => s.showLimelightPip);
  const toggleLimelightPip = useSimStore((s) => s.toggleLimelightPip);
  const emulatorState = useSimStore((s) => s.emulatorState);

  const driveType = useCadStore((s) => s.driveType);
  const openGuide = useUiStore((s) => s.openGuide);
  const graphicsQuality = useUiStore((s) => s.graphicsQuality);
  const cycleGraphicsQuality = useUiStore((s) => s.cycleGraphicsQuality);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3.5">
      {/* TOP BAR: Mode Pill + Official BIOBUZZ Match Scoreboard */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Drive Mode & Quick Simulation Toggles */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="studio-glass rounded-xl px-2.5 py-1.5 flex items-center gap-2 text-xs">
            <span className="font-mono text-[11px] uppercase font-bold text-[var(--accent)]">
              {driveType}
            </span>
            <span className="opacity-25">|</span>
            <StudioTooltip content="Switch between Field-Centric and Robot-Centric driving" shortcut="F">
              <button
                onClick={toggleFieldCentric}
                className="flex items-center gap-1.5 font-medium text-[var(--text-primary)] hover:text-[var(--accent)] cursor-pointer transition-colors"
              >
                <Compass size={15} weight="duotone" className="text-[var(--accent)]" />
                <span>{fieldCentric ? 'Field-Centric' : 'Robot-Centric'}</span>
              </button>
            </StudioTooltip>
            <StudioTooltip content="What is Field-Centric vs Robot-Centric? (Animated guide)">
              <button
                onClick={() => openGuide('drive_modes')}
                className="p-0.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                aria-label="Explain Field-Centric vs Robot-Centric"
              >
                <Question size={15} weight="duotone" />
              </button>
            </StudioTooltip>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <StudioTooltip content="Show/hide shooter ballistic trajectory preview">
              <button
                onClick={toggleTrajectory}
                className={`studio-btn !py-1 !px-2 text-[11px] ${
                  showTrajectory ? '!border-[var(--accent)] !text-[var(--accent)]' : ''
                }`}
              >
                <Crosshair size={13} /> Arc
              </button>
            </StudioTooltip>
            <StudioTooltip content="Show/hide Limelight 3A vision overlay">
              <button
                onClick={toggleLimelightPip}
                className={`studio-btn !py-1 !px-2 text-[11px] ${
                  showLimelightPip ? '!border-emerald-500/60 !text-emerald-500' : ''
                }`}
              >
                <Eye size={13} /> Limelight
              </button>
            </StudioTooltip>
            <StudioTooltip content="Simulate a bi-stable Red HIVE tip (+20 pts)">
              <button
                onClick={() => {
                  simRuntimeBus.pendingHiveNudge = 2.6;
                }}
                className="studio-btn !py-1 !px-2 text-[11px]"
              >
                <Scales size={13} className="text-red-500" /> Tip Red
              </button>
            </StudioTooltip>
            <StudioTooltip content="Simulate a bi-stable Blue HIVE tip (+20 pts)">
              <button
                onClick={() => {
                  simRuntimeBus.pendingHiveNudge = -2.6;
                }}
                className="studio-btn !py-1 !px-2 text-[11px]"
              >
                <Scales size={13} className="text-sky-500" /> Tip Blue
              </button>
            </StudioTooltip>
            <StudioTooltip content="Cycle Graphics LOD: High CAD (401k tris) / Balanced (282k) / Performance (15k)">
              <button
                onClick={() => {
                  const order: GraphicsQuality[] = ['high', 'balanced', 'performance'];
                  const next = order[(order.indexOf(graphicsQuality) + 1) % order.length];
                  const labels: Record<GraphicsQuality, string> = {
                    high: 'High CAD (401k tris)',
                    balanced: 'Balanced (282k tris)',
                    performance: 'Performance LOD (15k tris)',
                  };
                  cycleGraphicsQuality();
                  toast.info(`Graphics set to ${labels[next]}`, { duration: 1800 });
                }}
                className={`studio-btn !py-1 !px-2 text-[11px] ${
                  graphicsQuality === 'performance'
                    ? '!border-emerald-500/60 !text-emerald-500'
                    : graphicsQuality === 'balanced'
                      ? '!border-amber-500/60 !text-amber-500'
                      : ''
                }`}
              >
                <Gauge size={13} />{' '}
                {graphicsQuality === 'high' ? 'High CAD' : graphicsQuality === 'balanced' ? 'Balanced' : 'Perf LOD'}
              </button>
            </StudioTooltip>
          </div>
        </div>

        {/* Center: BIOBUZZ Official Match Clock & Dual-Alliance Scoreboard */}
        <div className="pointer-events-auto rounded-xl studio-glass overflow-hidden flex items-stretch font-mono">
          <div className="px-4 py-2 bg-red-500/12 border-r border-red-500/25 text-center min-w-[88px]">
            <div className="text-[10px] text-red-500 font-bold tracking-wider">RED</div>
            <div className="text-xl font-bold text-red-500 leading-none mt-0.5">{score.redTotal}</div>
            <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
              Tips: {score.redHiveTipsCount}
            </div>
          </div>

          <div className="px-4 py-2 flex flex-col items-center justify-center min-w-[152px]">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] uppercase">
                {emulatorState === 'RUNNING' ? 'JAVA' : matchPhase}
              </span>
              <span className="text-base font-bold text-[var(--text-primary)]">
                {formatMatchTime(matchTimeRemainingS)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1.5">
              {!matchRunning && (
                <button
                  onClick={startMatch}
                  className="px-2.5 py-0.5 rounded-md bg-[var(--accent)] text-white text-[10px] font-bold flex items-center gap-1 hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  <Play size={10} weight="fill" /> Start 2:38
                </button>
              )}
              <button
                onClick={resetMatch}
                className="px-2 py-0.5 rounded-md bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[10px] flex items-center gap-1 cursor-pointer"
              >
                <ArrowCounterClockwise size={10} /> Reset
              </button>
            </div>
          </div>

          <div className="px-4 py-2 bg-sky-500/12 border-l border-sky-500/25 text-center min-w-[88px]">
            <div className="text-[10px] text-sky-500 font-bold tracking-wider">BLUE</div>
            <div className="text-xl font-bold text-sky-500 leading-none mt-0.5">{score.blueTotal}</div>
            <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
              Tips: {score.blueHiveTipsCount}
            </div>
          </div>
        </div>

        <div className="w-[240px] hidden md:block" />
      </div>

      {/* BOTTOM BAR: Telemetry Card + Clean Controls Trigger */}
      <div className="flex items-end justify-between gap-3">
        <div className="pointer-events-auto rounded-xl studio-glass p-3 font-mono text-[11px] space-y-2 min-w-[276px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10px] text-[var(--text-secondary)] font-semibold">
              POSSESSION ({hud.heldCount}/4)
            </span>
            <div className="flex items-center gap-1.5">
              {[0, 1, 2, 3].map((slot) => {
                const t = hud.heldTypes[slot];
                const bg =
                  t === 'pollen'
                    ? 'bg-yellow-400 border-yellow-300'
                    : t === 'nectar_red'
                      ? 'bg-red-500 border-red-300'
                      : t === 'nectar_blue'
                        ? 'bg-sky-500 border-sky-300'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-strong)]';
                return <span key={slot} className={`w-3.5 h-3.5 rounded-full border ${bg}`} />;
              })}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[10px]">
              <span className="text-[var(--text-secondary)]">FLYWHEEL</span>
              <span className="text-[var(--accent)] font-bold">{hud.flywheelRpm} RPM</span>
            </div>
            <div className="h-1.5 bg-[var(--bg-canvas)] rounded-full overflow-hidden mt-1">
              <div
                className="h-full bg-[var(--accent)] transition-all duration-75"
                style={{ width: `${Math.min(100, (hud.flywheelRpm / 4500) * 100)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] pt-1.5 border-t border-[var(--border-subtle)]">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">TURRET</span>
              <span className="text-[var(--text-primary)]">{hud.turretAngleDeg}°</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">SLIDES</span>
              <span className="text-[var(--text-primary)]">{hud.slideHeightIn}&quot;</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">RED HIVE</span>
              <span className="text-red-500 font-semibold">{hud.redHiveTiltDeg}°</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">BLUE HIVE</span>
              <span className="text-sky-500 font-semibold">{hud.blueHiveTiltDeg}°</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)] flex items-center gap-0.5">
                <BatteryCharging size={12} /> BUS
              </span>
              <span className={hud.batteryVoltageV < 11.8 ? 'text-red-500 font-bold' : 'text-emerald-500 font-semibold'}>
                {hud.batteryVoltageV.toFixed(2)}V
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">POSE</span>
              <span className="text-[var(--accent)]">
                {hud.pinpointXIn.toFixed(0)}&quot;, {hud.pinpointYIn.toFixed(0)}&quot;
              </span>
            </div>
          </div>
        </div>

        {/* Compact Controls Pill -> opens full animated Controls & Gamepad Guide */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hidden md:flex items-center gap-2.5 rounded-xl studio-glass px-3 py-2 text-[11px] text-[var(--text-secondary)]">
            <span><kbd className="kbd-badge">WASD</kbd> Drive</span>
            <span><kbd className="kbd-badge">Q/E</kbd> Turn</span>
            <span><kbd className="kbd-badge">J/L</kbd> Turret</span>
            <span><kbd className="kbd-badge">Shift</kbd> Intake</span>
            <span><kbd className="kbd-badge">Space</kbd> Shoot</span>
            <button
              onClick={() => openGuide('controls')}
              className="studio-btn !py-1 !px-2 text-[11px] text-[var(--accent)]"
            >
              <GameController size={14} weight="duotone" /> All Controls
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
