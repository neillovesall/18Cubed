import React from 'react';
import {
  Play,
  RotateCcw,
  Compass,
  Crosshair,
  Eye,
  Battery,
  Scale,
} from 'lucide-react';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';
import { useCadStore } from '../../store/useCadStore';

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

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3">
      {/* TOP BAR: Match Clock + BIOBUZZ Scoreboard */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Live Mode & Drive State */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="bg-[#0e1118]/92 border border-[#263042] rounded px-2.5 py-1.5 flex items-center gap-2 text-[11px] font-mono">
            <span className="uppercase text-amber-400 font-bold">{driveType}</span>
            <span className="text-slate-600">|</span>
            <button
              onClick={toggleFieldCentric}
              className="flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
              title="Toggle Field-Centric vs Robot-Centric (F)"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{fieldCentric ? 'FIELD-CENTRIC' : 'ROBOT-CENTRIC'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleTrajectory}
              className={`cad-btn !py-1 !px-2 text-[10px] font-mono ${
                showTrajectory ? '!border-amber-500/70 !text-amber-300' : ''
              }`}
            >
              <Crosshair className="w-3 h-3" /> Arc
            </button>
            <button
              onClick={toggleLimelightPip}
              className={`cad-btn !py-1 !px-2 text-[10px] font-mono ${
                showLimelightPip ? '!border-emerald-500/70 !text-emerald-300' : ''
              }`}
            >
              <Eye className="w-3 h-3" /> LL3A
            </button>
            <button
              onClick={() => {
                simRuntimeBus.pendingHiveNudge = 1.6;
              }}
              className="cad-btn !py-1 !px-2 text-[10px] font-mono"
              title="Apply torque impulse to center HIVE seesaw"
            >
              <Scale className="w-3 h-3 text-amber-400" /> Tip HIVE
            </button>
          </div>
        </div>

        {/* Center: Official 2:38 Match Timer & Alliance Scores */}
        <div className="pointer-events-auto bg-[#0d1017]/95 border border-[#293548] rounded shadow-xl overflow-hidden flex items-stretch font-mono">
          {/* Red Alliance Score */}
          <div className="px-3.5 py-1.5 bg-[#2a1114] border-r border-red-500/30 text-center min-w-[82px]">
            <div className="text-[9px] text-red-300 uppercase tracking-wider">RED</div>
            <div className="text-xl font-bold text-red-400 leading-none mt-0.5">
              {score.redTotal}
            </div>
            <div className="text-[9px] text-red-300/70 mt-0.5">
              {score.redHiveTip > 0 ? 'HIVE +20' : `F:${score.redPollenFlower} N:${score.redNectar}`}
            </div>
          </div>

          {/* Match Clock */}
          <div className="px-4 py-1.5 flex flex-col items-center justify-center min-w-[138px]">
            <div className="flex items-center gap-1.5">
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                  matchPhase === 'AUTO'
                    ? 'bg-amber-500/20 text-amber-400'
                    : matchPhase === 'TELEOP'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : matchPhase === 'TRANSITION'
                        ? 'bg-sky-500/20 text-sky-400'
                        : 'bg-[#1a2130] text-slate-400'
                }`}
              >
                {emulatorState === 'RUNNING' ? 'JAVA OPMODE' : matchPhase}
              </span>
              <span className="text-base font-bold text-slate-100">
                {formatMatchTime(matchTimeRemainingS)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              {!matchRunning && (
                <button
                  onClick={startMatch}
                  className="px-2 py-0.5 rounded bg-amber-500 text-black text-[10px] font-bold flex items-center gap-1 hover:bg-amber-400 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5 fill-current" /> 2:38 Match
                </button>
              )}
              <button
                onClick={resetMatch}
                className="px-2 py-0.5 rounded bg-[#181f2c] border border-[#2d394d] text-slate-300 text-[10px] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" /> R
              </button>
            </div>
          </div>

          {/* Blue Alliance Score */}
          <div className="px-3.5 py-1.5 bg-[#101c31] border-l border-blue-500/30 text-center min-w-[82px]">
            <div className="text-[9px] text-blue-300 uppercase tracking-wider">BLUE</div>
            <div className="text-xl font-bold text-blue-400 leading-none mt-0.5">
              {score.blueTotal}
            </div>
            <div className="text-[9px] text-blue-300/70 mt-0.5">
              {score.blueHiveTip > 0 ? 'HIVE +20' : `F:${score.bluePollenFlower} N:${score.blueNectar}`}
            </div>
          </div>
        </div>

        {/* Right spacer to leave room for Limelight PiP */}
        <div className="w-[215px] hidden md:block" />
      </div>

      {/* BOTTOM BAR: Robot Telemetry + DSIM Control Legend */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom Left: Mechanism & Odometry Telemetry */}
        <div className="bg-[#0d1017]/92 border border-[#253044] rounded p-2.5 font-mono text-[11px] space-y-2 min-w-[265px]">
          {/* 4-Piece Possession Slots */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10px] text-slate-400">MAGAZINE ({hud.heldCount}/4)</span>
            <div className="flex items-center gap-1.5">
              {[0, 1, 2, 3].map((slot) => {
                const t = hud.heldTypes[slot];
                const bg =
                  t === 'pollen'
                    ? 'bg-yellow-400 border-yellow-300'
                    : t === 'nectar_red'
                      ? 'bg-red-500 border-red-300'
                      : t === 'nectar_blue'
                        ? 'bg-blue-500 border-blue-300'
                        : 'bg-[#161c26] border-[#2c384e]';
                return <span key={slot} className={`w-3.5 h-3.5 rounded-full border ${bg}`} />;
              })}
            </div>
          </div>

          {/* Flywheel RPM Gauge */}
          <div>
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-400">FLYWHEEL</span>
              <span className="text-amber-400 font-bold">{hud.flywheelRpm} RPM</span>
            </div>
            <div className="h-1.5 bg-[#181f2c] rounded overflow-hidden mt-0.5">
              <div
                className="h-full bg-amber-500 transition-all duration-75"
                style={{ width: `${Math.min(100, (hud.flywheelRpm / 4500) * 100)}%` }}
              />
            </div>
          </div>

          {/* Turret, Slides, HIVE, Battery, Pinpoint */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] pt-0.5 border-t border-[#1e2636]">
            <div className="flex justify-between">
              <span className="text-slate-500">TURRET</span>
              <span className="text-slate-200">{hud.turretAngleDeg}°</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">SLIDES</span>
              <span className="text-slate-200">{hud.slideHeightIn}&quot;</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">HIVE TILT</span>
              <span
                className={
                  hud.hiveTipped === 'red'
                    ? 'text-red-400 font-bold'
                    : hud.hiveTipped === 'blue'
                      ? 'text-blue-400 font-bold'
                      : 'text-amber-300'
                }
              >
                {hud.hiveTiltDeg}°
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 flex items-center gap-0.5">
                <Battery className="w-3 h-3" /> BUS
              </span>
              <span className={hud.batteryVoltageV < 11.8 ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                {hud.batteryVoltageV.toFixed(2)}V
              </span>
            </div>
            <div className="col-span-2 flex justify-between text-sky-400 pt-0.5">
              <span className="text-slate-500">PINPOINT</span>
              <span>
                X:{hud.pinpointXIn.toFixed(1)}&quot; Y:{hud.pinpointYIn.toFixed(1)}&quot; H:
                {hud.pinpointHdgDeg.toFixed(0)}°
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Right: Clean DSIM Controls Legend */}
        <div className="hidden sm:block bg-[#0d1017]/90 border border-[#253044] rounded px-3 py-2 font-mono text-[10px] text-slate-400 space-y-1">
          <div className="text-slate-300 font-semibold uppercase tracking-wider text-[9px]">
            Drive &amp; Mechanism Controls
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
            <span><kbd className="text-amber-400">W A S D</kbd> Drive / Strafe</span>
            <span><kbd className="text-amber-400">Q / E</kbd> Rotate Chassis</span>
            <span><kbd className="text-amber-400">J / L</kbd> Aim Turret</span>
            <span><kbd className="text-amber-400">I / K</kbd> Linear Slides</span>
            <span><kbd className="text-amber-400">SHIFT</kbd> Toggle Intake</span>
            <span><kbd className="text-amber-400">SPACE</kbd> Spin &amp; Shoot</span>
            <span><kbd className="text-amber-400">F</kbd> Field/Robot Centric</span>
            <span><kbd className="text-amber-400">R</kbd> Reset Field</span>
          </div>
        </div>
      </div>
    </div>
  );
};
