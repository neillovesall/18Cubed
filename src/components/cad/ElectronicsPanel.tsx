import React, { useMemo } from 'react';
import { X, Cpu, Zap, AlertTriangle, CheckCircle2, Gauge } from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { buildAutoHardwareMap } from '../../core/physics/hardwareSim';
import type { LynxBulkMode } from '../../types/electronics';

interface ElectronicsPanelProps {
  onClose: () => void;
}

export const ElectronicsPanel: React.FC<ElectronicsPanelProps> = ({ onClose }) => {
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
    <div className="fixed top-12 right-3 bottom-9 w-[370px] z-40 bg-[#11141b] border border-[#2c374c] rounded shadow-2xl flex flex-col overflow-hidden">
      <div className="px-3 py-2 bg-[#0d1017] border-b border-[#242c3b] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-sky-400" />
          <span className="text-xs font-bold uppercase tracking-wide text-slate-100">
            Auto-Wiring Electronics &amp; IRL Realism
          </span>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* 1. Hub Architecture Selector */}
        <section className="space-y-2">
          <h4 className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
            Control Architecture
          </h4>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => setHubMode('rev_standard')}
              className={`p-2 rounded border text-left cursor-pointer ${
                hubMode === 'rev_standard'
                  ? 'bg-[#1a2230] border-amber-500 text-slate-100'
                  : 'bg-[#0c0f15] border-[#242c3b] text-slate-400'
              }`}
            >
              <div className="text-xs font-semibold">REV FTC Legal</div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                Control + Expansion
                <br />8 Motors · 12 Servos
              </div>
            </button>
            <button
              onClick={() => setHubMode('systemcore_beta')}
              className={`p-2 rounded border text-left cursor-pointer ${
                hubMode === 'systemcore_beta'
                  ? 'bg-[#112030] border-sky-500 text-slate-100'
                  : 'bg-[#0c0f15] border-[#242c3b] text-slate-400'
              }`}
            >
              <div className="text-xs font-semibold text-sky-300">Systemcore Beta</div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                Next-Gen CAN Bus
                <br />20 Actuators · 4 USB
              </div>
            </button>
          </div>

          {/* Actuator Budget Bars */}
          <div className="p-2 rounded bg-[#0c0f15] border border-[#222a38] space-y-1.5 font-mono text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">DC Motors</span>
              <span className={budget.usedMotors > budget.maxMotors ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                {budget.usedMotors} / {budget.maxMotors}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Servos / CRServos</span>
              <span className={budget.usedServos > budget.maxServos ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                {budget.usedServos} / {budget.maxServos}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">USB Vision Cameras</span>
              <span className={budget.usedCameras > budget.maxCameras ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                {budget.usedCameras} / {budget.maxCameras}
              </span>
            </div>
            {budget.warnings.map((w, i) => (
              <div key={i} className="text-[10px] text-red-400 flex items-center gap-1 pt-1">
                <AlertTriangle className="w-3 h-3 shrink-0" /> {w}
              </div>
            ))}
            {budget.isLegal && (
              <div className="text-[10px] text-emerald-400 flex items-center gap-1 pt-0.5">
                <CheckCircle2 className="w-3 h-3 shrink-0" /> Hardware allocation within legal limits
              </div>
            )}
          </div>
        </section>

        {/* 2. Sim-to-Real IRL Realism Settings */}
        <section className="p-2.5 rounded bg-[#0c0f15] border border-[#242c3b] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
              <Zap className="w-3.5 h-3.5" />
              <span>IRL Realism Simulation</span>
            </div>
            <label className="flex items-center gap-1.5 text-xs font-mono cursor-pointer">
              <input
                type="checkbox"
                checked={realism.enabled}
                onChange={(e) => updateRealism({ enabled: e.target.checked })}
                className="accent-amber-500"
              />
              <span>{realism.enabled ? 'ACTIVE' : 'IDEAL'}</span>
            </label>
          </div>

          <div className={`space-y-2.5 ${realism.enabled ? '' : 'opacity-45 pointer-events-none'}`}>
            {/* Limelight Pipeline Latency */}
            <div>
              <div className="flex justify-between text-[11px] font-mono mb-1">
                <span className="text-slate-400">Limelight 3A Latency</span>
                <span className="text-sky-400">{realism.limelightLatencyMs} ms</span>
              </div>
              <input
                type="range"
                min={10}
                max={45}
                step={1}
                value={realism.limelightLatencyMs}
                onChange={(e) => updateRealism({ limelightLatencyMs: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </div>

            {/* REV LynxModule Bulk Read Mode */}
            <div>
              <div className="flex justify-between text-[11px] font-mono mb-1">
                <span className="text-slate-400">LynxModule Bulk Read</span>
                <span className="text-amber-400">{hud.loopTimeMs.toFixed(1)} ms/loop</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['MANUAL', 'AUTO', 'OFF'] as LynxBulkMode[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => updateRealism({ lynxBulkMode: mode })}
                    className={`py-1 rounded text-[10px] font-mono border cursor-pointer ${
                      realism.lynxBulkMode === mode
                        ? 'bg-amber-500 text-black border-amber-400 font-bold'
                        : 'bg-[#141923] text-slate-400 border-[#263042]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Battery Voltage Sag */}
            <label className="flex items-center justify-between text-[11px] font-mono cursor-pointer">
              <span className="text-slate-300">12V NiMH Voltage Sag (13.8V→11.2V)</span>
              <input
                type="checkbox"
                checked={realism.batteryVoltageSag}
                onChange={(e) => updateRealism({ batteryVoltageSag: e.target.checked })}
                className="accent-amber-500"
              />
            </label>

            {/* Odometry Carpet Drift */}
            <label className="flex items-center justify-between text-[11px] font-mono cursor-pointer">
              <span className="text-slate-300">Dead-Wheel Carpet Slip Drift</span>
              <input
                type="checkbox"
                checked={realism.odometryDriftEnabled}
                onChange={(e) => updateRealism({ odometryDriftEnabled: e.target.checked })}
                className="accent-amber-500"
              />
            </label>

            <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-[#1d2432]">
              <span className="text-slate-400 flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-emerald-400" /> Live Bus Voltage
              </span>
              <span className={hud.batteryVoltageV < 11.8 ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
                {hud.batteryVoltageV.toFixed(2)}V ({hud.totalCurrentA.toFixed(1)}A)
              </span>
            </div>
          </div>
        </section>

        {/* 3. Auto-Generated HardwareMap Table */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
              Auto-Wired HardwareMap ({entries.length})
            </h4>
            <span className="text-[10px] font-mono text-slate-500">LIVE SYNC</span>
          </div>
          <div className="border border-[#222a38] rounded overflow-hidden">
            <table className="w-full text-[10px] font-mono">
              <thead className="bg-[#0d1017] text-slate-400 border-b border-[#222a38]">
                <tr>
                  <th className="text-left px-2 py-1">hardwareMap ID</th>
                  <th className="text-left px-2 py-1">Type</th>
                  <th className="text-left px-2 py-1">Hub / Port</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b2230]">
                {entries.map((e) => (
                  <tr key={e.id} className={e.overBudget ? 'bg-[#2a1215] text-red-300' : 'bg-[#0f131b]'}>
                    <td className="px-2 py-1 text-amber-300 font-semibold">&quot;{e.deviceName}&quot;</td>
                    <td className="px-2 py-1 text-slate-300 uppercase">{e.deviceType}</td>
                    <td className="px-2 py-1 text-slate-400">
                      {e.hubName} #{e.port}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
