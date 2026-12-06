import React, { useMemo } from 'react';
import {
  Cpu,
  Lightning,
  Warning,
  CheckCircle,
  Gauge,
} from '@phosphor-icons/react';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';
import { buildAutoHardwareMap } from '../../core/physics/hardwareSim';
import { StudioDialog } from '../ui/UiPrimitives';
import type { LynxBulkMode } from '../../types/electronics';

export const ElectronicsPanel: React.FC = () => {
  const open = useUiStore((s) => s.electronicsOpen);
  const setOpen = useUiStore((s) => s.setElectronicsOpen);

  const parts = useCadStore((s) => s.parts);
  const hubMode = useSimStore((s) => s.hubMode);
  const setHubMode = useSimStore((s) => s.setHubMode);
  const realism = useSimStore((s) => s.realism);
  const updateRealism = useSimStore((s) => s.updateRealism);
  const hud = useSimStore((s) => s.hud);

  const { entries, budget } = useMemo(
    () => buildAutoHardwareMap(parts, hubMode),
    [parts, hubMode]
  );

  return (
    <StudioDialog
      open={open}
      onOpenChange={setOpen}
      title="Electronics, Hub Budget & Realism"
      subtitle="Auto-wired FTC HardwareMap synced to your 3D robot assembly"
      icon={<Cpu size={18} weight="duotone" />}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        {/* 1. Hub Architecture Selector */}
        <section className="space-y-2.5">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Control Architecture
          </h4>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => setHubMode('rev_standard')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                hubMode === 'rev_standard'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--text-primary)]'
                  : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="text-xs font-bold text-[var(--text-primary)]">REV FTC Legal</div>
              <div className="text-[11px] font-mono text-[var(--text-secondary)] mt-1 leading-relaxed">
                Control + Expansion Hub
                <br />8 Motors · 12 Servos · 2 USB
              </div>
            </button>
            <button
              onClick={() => setHubMode('systemcore_beta')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                hubMode === 'systemcore_beta'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--text-primary)]'
                  : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="text-xs font-bold text-[var(--accent)]">Systemcore Beta</div>
              <div className="text-[11px] font-mono text-[var(--text-secondary)] mt-1 leading-relaxed">
                Next-Gen CAN Bus
                <br />20 Actuators · 4 USB
              </div>
            </button>
          </div>

          {/* Actuator Budget */}
          <div className="p-3 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2 font-mono text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">DC Motors (R501)</span>
              <span className={budget.usedMotors > budget.maxMotors ? 'text-red-500 font-bold' : 'text-emerald-500 font-semibold'}>
                {budget.usedMotors} / {budget.maxMotors}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Servos / CRServos (R503)</span>
              <span className={budget.usedServos > budget.maxServos ? 'text-red-500 font-bold' : 'text-emerald-500 font-semibold'}>
                {budget.usedServos} / {budget.maxServos}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">USB Vision Cameras</span>
              <span className={budget.usedCameras > budget.maxCameras ? 'text-red-500 font-bold' : 'text-emerald-500 font-semibold'}>
                {budget.usedCameras} / {budget.maxCameras}
              </span>
            </div>
            {budget.warnings.map((w, i) => (
              <div key={i} className="text-[11px] text-red-500 flex items-center gap-1.5 pt-1">
                <Warning size={14} weight="fill" className="shrink-0" /> {w}
              </div>
            ))}
            {budget.isLegal && (
              <div className="text-[11px] text-emerald-500 flex items-center gap-1.5 pt-1">
                <CheckCircle size={14} weight="fill" className="shrink-0" /> Hardware allocation within legal FTC limits
              </div>
            )}
          </div>
        </section>

        {/* 2. Sim-to-Real IRL Realism Settings */}
        <section className="p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-500">
              <Lightning size={15} weight="duotone" />
              <span>Sim-to-Real Hardware Bottlenecks</span>
            </div>
            <label className="flex items-center gap-1.5 text-xs font-mono cursor-pointer text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={realism.enabled}
                onChange={(e) => updateRealism({ enabled: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <span>{realism.enabled ? 'ACTIVE' : 'IDEAL'}</span>
            </label>
          </div>

          <div className={`space-y-3 ${realism.enabled ? '' : 'opacity-45 pointer-events-none'}`}>
            <div>
              <div className="flex justify-between text-[11px] font-mono mb-1">
                <span className="text-[var(--text-secondary)]">Limelight 3A Pipeline Latency</span>
                <span className="text-[var(--accent)] font-semibold">{realism.limelightLatencyMs} ms</span>
              </div>
              <input
                type="range"
                min={10}
                max={45}
                step={1}
                value={realism.limelightLatencyMs}
                onChange={(e) => updateRealism({ limelightLatencyMs: Number(e.target.value) })}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-mono mb-1.5">
                <span className="text-[var(--text-secondary)]">LynxModule Bulk Caching</span>
                <span className="text-amber-500 font-semibold">{hud.loopTimeMs.toFixed(1)} ms/loop</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['MANUAL', 'AUTO', 'OFF'] as LynxBulkMode[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => updateRealism({ lynxBulkMode: mode })}
                    className={`py-1.5 rounded-lg text-[11px] font-mono border cursor-pointer transition-colors ${
                      realism.lynxBulkMode === mode
                        ? 'bg-[var(--accent)] text-white border-[var(--accent)] font-bold'
                        : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between text-xs cursor-pointer text-[var(--text-primary)]">
              <span>12V NiMH Voltage Sag (13.8V → 11.2V)</span>
              <input
                type="checkbox"
                checked={realism.batteryVoltageSag}
                onChange={(e) => updateRealism({ batteryVoltageSag: e.target.checked })}
                className="accent-[var(--accent)]"
              />
            </label>

            <label className="flex items-center justify-between text-xs cursor-pointer text-[var(--text-primary)]">
              <span>Dead-Wheel Carpet Slip Drift</span>
              <input
                type="checkbox"
                checked={realism.odometryDriftEnabled}
                onChange={(e) => updateRealism({ odometryDriftEnabled: e.target.checked })}
                className="accent-[var(--accent)]"
              />
            </label>

            <div className="flex items-center justify-between text-[11px] font-mono pt-2 border-t border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                <Gauge size={14} weight="duotone" className="text-emerald-500" /> Live Bus Voltage
              </span>
              <span className={hud.batteryVoltageV < 11.8 ? 'text-red-500 font-bold' : 'text-emerald-500 font-bold'}>
                {hud.batteryVoltageV.toFixed(2)}V ({hud.totalCurrentA.toFixed(1)}A)
              </span>
            </div>
          </div>
        </section>

        {/* 3. Auto-Generated HardwareMap Table */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Auto-Wired HardwareMap ({entries.length})
            </h4>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-semibold">
              LIVE SYNC
            </span>
          </div>
          <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
            <table className="w-full text-[11px] font-mono">
              <thead className="bg-[var(--surface-elevated)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">hardwareMap ID</th>
                  <th className="text-left px-3 py-2 font-medium">Type</th>
                  <th className="text-left px-3 py-2 font-medium">Hub / Port</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {entries.map((e) => (
                  <tr
                    key={e.id}
                    className={
                      e.overBudget
                        ? 'bg-[var(--danger-soft)] text-red-500'
                        : 'bg-[var(--surface)]'
                    }
                  >
                    <td className="px-3 py-1.5 text-[var(--accent)] font-semibold">
                      &quot;{e.deviceName}&quot;
                    </td>
                    <td className="px-3 py-1.5 text-[var(--text-primary)] uppercase">
                      {e.deviceType}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--text-secondary)]">
                      {e.hubName} #{e.port}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </StudioDialog>
  );
};
