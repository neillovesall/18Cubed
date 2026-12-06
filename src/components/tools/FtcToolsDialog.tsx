import React, { useMemo, useState } from 'react';
import {
  ClipboardText,
  CheckCircle,
  XCircle,
  Warning,
  Info,
  Calculator,
} from '@phosphor-icons/react';
import { StudioDialog } from '../ui/UiPrimitives';
import { useUiStore } from '../../store/useUiStore';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { buildAutoHardwareMap } from '../../core/physics/hardwareSim';
import {
  calcBeltCenterDistance,
  calcBiobuzzShotBallistics,
  calcDrivetrainPerformance,
  evaluateFtcInspection,
} from '../../data/ftcRules';
import { MOTOR_SPECS } from '../../data/motorSpecs';

export const FtcToolsDialog: React.FC = () => {
  const open = useUiStore((s) => s.ftcToolsOpen);
  const setOpen = useUiStore((s) => s.setFtcToolsOpen);
  const [tab, setTab] = useState<'inspect' | 'drive' | 'belt' | 'shooter'>('inspect');

  const parts = useCadStore((s) => s.parts);
  const sizing = useCadStore((s) => s.sizing);
  const com = useCadStore((s) => s.com);
  const driveType = useCadStore((s) => s.driveType);
  const hubMode = useSimStore((s) => s.hubMode);

  const hw = useMemo(() => buildAutoHardwareMap(parts, hubMode), [parts, hubMode]);
  const inspection = useMemo(
    () => evaluateFtcInspection(parts, sizing, com, hw.budget),
    [parts, sizing, com, hw.budget]
  );

  // Calculator states
  const [driveMotor, setDriveMotor] = useState('gobilda_312');
  const [wheelDiaMm, setWheelDiaMm] = useState(100);
  const [extRatio, setExtRatio] = useState(1.0);

  const [beltPitch, setBeltPitch] = useState(5);
  const [beltTeeth, setBeltTeeth] = useState(80);
  const [p1Teeth, setP1Teeth] = useState(24);
  const [p2Teeth, setP2Teeth] = useState(24);

  const [fwRpm, setFwRpm] = useState(4100);
  const [fwDiaMm, setFwDiaMm] = useState(96);
  const [launchDeg, setLaunchDeg] = useState(58);
  const [distIn, setDistIn] = useState(58);

  const driveRes = useMemo(
    () =>
      calcDrivetrainPerformance({
        motorSpecId: driveMotor,
        wheelDiameterMm: wheelDiaMm,
        externalGearRatio: extRatio,
        robotMassKg: Math.max(5, com.totalMassKg + 2),
        motorCount: 4,
        driveType,
      }),
    [com.totalMassKg, driveMotor, driveType, extRatio, wheelDiaMm]
  );

  const beltRes = useMemo(
    () =>
      calcBeltCenterDistance({
        beltPitchMm: beltPitch,
        beltTeeth,
        pulley1Teeth: p1Teeth,
        pulley2Teeth: p2Teeth,
      }),
    [beltPitch, beltTeeth, p1Teeth, p2Teeth]
  );

  const shotRes = useMemo(
    () =>
      calcBiobuzzShotBallistics({
        flywheelRpm: fwRpm,
        wheelDiameterMm: fwDiaMm,
        compressionEfficiency: 0.54,
        launchAngleDeg: launchDeg,
        shooterHeightIn: 14,
        distanceToHiveIn: distIn,
      }),
    [distIn, fwDiaMm, fwRpm, launchDeg]
  );

  const passCount = inspection.filter((i) => i.status === 'pass').length;
  const failCount = inspection.filter((i) => i.status === 'fail').length;

  return (
    <StudioDialog
      open={open}
      onOpenChange={setOpen}
      title="FTC Inspection & Engineering Calculators"
      subtitle="Live 2026–2027 FTC Game Manual compliance checks and mechanism calculators"
      icon={<Calculator size={18} weight="duotone" />}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
          {[
            { id: 'inspect', label: `Inspection (${failCount === 0 ? 'PASS' : `${failCount} FAIL`})` },
            { id: 'drive', label: 'Drivetrain Calc' },
            { id: 'belt', label: 'HTD Belt C2C' },
            { id: 'shooter', label: 'BIOBUZZ HIVE Ballistics' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'inspect' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                <ClipboardText size={15} /> Evaluated live against current CAD robot assembly
              </span>
              <span className="font-mono font-semibold text-emerald-500">
                {passCount} Passed · {failCount} Failed
              </span>
            </div>
            {inspection.map((item) => (
              <div
                key={item.id}
                className="studio-card p-3 flex items-start gap-3 text-xs"
              >
                <div className="mt-0.5 shrink-0">
                  {item.status === 'pass' && <CheckCircle size={18} weight="fill" className="text-emerald-500" />}
                  {item.status === 'fail' && <XCircle size={18} weight="fill" className="text-red-500" />}
                  {item.status === 'warn' && <Warning size={18} weight="fill" className="text-amber-500" />}
                  {item.status === 'info' && <Info size={18} weight="fill" className="text-sky-500" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--surface-hover)] text-[var(--text-secondary)]">
                      {item.ruleCode}
                    </span>
                    <span className="font-semibold text-[var(--text-primary)]">{item.title}</span>
                  </div>
                  <p className="text-[var(--text-secondary)] mt-0.5">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'drive' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Drive Motor</span>
                <select
                  value={driveMotor}
                  onChange={(e) => setDriveMotor(e.target.value)}
                  className="studio-input w-full"
                >
                  {Object.values(MOTOR_SPECS).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Wheel Diameter (mm)</span>
                <input
                  type="number"
                  value={wheelDiaMm}
                  onChange={(e) => setWheelDiaMm(Math.max(32, Number(e.target.value) || 96))}
                  className="studio-input w-full font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">External Gear Ratio (:1)</span>
                <input
                  type="number"
                  step={0.1}
                  value={extRatio}
                  onChange={(e) => setExtRatio(Math.max(0.2, Number(e.target.value) || 1))}
                  className="studio-input w-full font-mono"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="studio-card p-3">
                <div className="text-[var(--text-muted)]">Free Speed</div>
                <div className="text-lg font-bold font-mono text-[var(--accent)]">
                  {driveRes.freeSpeedFtPerSec.toFixed(1)} ft/s
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">
                  {driveRes.freeSpeedMps.toFixed(2)} m/s ({driveRes.wheelRpm.toFixed(0)} RPM)
                </div>
              </div>
              <div className="studio-card p-3">
                <div className="text-[var(--text-muted)]">Strafe Speed</div>
                <div className="text-lg font-bold font-mono text-[var(--text-primary)]">
                  {driveRes.strafeSpeedFtPerSec.toFixed(1)} ft/s
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Drive: {driveType}</div>
              </div>
              <div className="studio-card p-3">
                <div className="text-[var(--text-muted)]">Peak Accel</div>
                <div className="text-lg font-bold font-mono text-emerald-500">
                  {driveRes.peakAccelMps2.toFixed(1)} m/s²
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">
                  {driveRes.tractionLimited ? 'Traction-limited' : 'Motor-limited'}
                </div>
              </div>
              <div className="studio-card p-3">
                <div className="text-[var(--text-muted)]">4-Motor Stall Draw</div>
                <div className="text-lg font-bold font-mono text-amber-500">
                  {driveRes.peakCurrentA.toFixed(1)} A
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">20A main fuse check</div>
              </div>
            </div>
          </div>
        )}

        {tab === 'belt' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">HTD Pitch (mm)</span>
                <select
                  value={beltPitch}
                  onChange={(e) => setBeltPitch(Number(e.target.value))}
                  className="studio-input w-full font-mono"
                >
                  <option value={5}>5mm HTD (goBILDA)</option>
                  <option value={3}>3mm HTD (REV)</option>
                  <option value={2}>2mm GT2</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Belt Teeth</span>
                <input
                  type="number"
                  value={beltTeeth}
                  onChange={(e) => setBeltTeeth(Math.max(20, Number(e.target.value) || 80))}
                  className="studio-input w-full font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Pulley 1 Teeth</span>
                <input
                  type="number"
                  value={p1Teeth}
                  onChange={(e) => setP1Teeth(Math.max(8, Number(e.target.value) || 24))}
                  className="studio-input w-full font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Pulley 2 Teeth</span>
                <input
                  type="number"
                  value={p2Teeth}
                  onChange={(e) => setP2Teeth(Math.max(8, Number(e.target.value) || 24))}
                  className="studio-input w-full font-mono"
                />
              </label>
            </div>
            <div className="studio-card p-4 flex items-center justify-between">
              <div>
                <div className="text-[var(--text-muted)]">Exact Center-to-Center Distance</div>
                <div className="text-2xl font-bold font-mono text-[var(--accent)] mt-0.5">
                  {beltRes.valid
                    ? `${beltRes.centerDistanceMm.toFixed(2)} mm (${beltRes.centerDistanceIn.toFixed(3)}")`
                    : 'Belt too short for pulleys'}
                </div>
              </div>
              <div className="text-right font-mono">
                <div className="text-[var(--text-muted)]">Reduction Ratio</div>
                <div className="text-base font-bold text-[var(--text-primary)]">
                  {beltRes.ratio.toFixed(2)}:1
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'shooter' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Flywheel RPM</span>
                <input type="number" step={100} value={fwRpm} onChange={(e) => setFwRpm(Number(e.target.value) || 3800)} className="studio-input w-full font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Wheel Dia (mm)</span>
                <input type="number" value={fwDiaMm} onChange={(e) => setFwDiaMm(Number(e.target.value) || 96)} className="studio-input w-full font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Hood Exit Angle (°)</span>
                <input type="number" value={launchDeg} onChange={(e) => setLaunchDeg(Number(e.target.value) || 58)} className="studio-input w-full font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] block">Distance to HIVE (in)</span>
                <input type="number" value={distIn} onChange={(e) => setDistIn(Number(e.target.value) || 58)} className="studio-input w-full font-mono" />
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="studio-card p-3">
                <div className="text-[var(--text-muted)]">Height at HIVE</div>
                <div className="text-lg font-bold font-mono text-[var(--accent)]">
                  {shotRes.heightAtTargetIn.toFixed(1)}&quot;
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Target mouth: 53.4&quot;–65.5&quot;</div>
              </div>
              <div className="studio-card p-3">
                <div className="text-[var(--text-muted)]">Apex Height</div>
                <div className="text-lg font-bold font-mono text-[var(--text-primary)]">
                  {shotRes.apexHeightIn.toFixed(1)}&quot;
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">TOF: {shotRes.timeOfFlightS.toFixed(2)}s</div>
              </div>
              <div className="studio-card p-3">
                <div className="text-[var(--text-muted)]">Ball Exit Speed</div>
                <div className="text-lg font-bold font-mono text-[var(--text-primary)]">
                  {shotRes.exitSpeedMps.toFixed(1)} m/s
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Surface: {shotRes.surfaceSpeedMps.toFixed(1)} m/s</div>
              </div>
              <div className="studio-card p-3">
                <div className="text-[var(--text-muted)]">Shot Verdict</div>
                <div
                  className={`text-sm font-bold font-mono mt-1 ${
                    shotRes.descendingIntoCell
                      ? 'text-emerald-500'
                      : shotRes.hitsHive
                        ? 'text-amber-500'
                        : 'text-red-500'
                  }`}
                >
                  {shotRes.verdict}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </StudioDialog>
  );
};
