import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sliders, Copy, ArrowCounterClockwise } from '@phosphor-icons/react';
import { toast } from 'sonner';
import {
  generatePidJavaSnippet,
  PID_MECHANISM_SPECS,
  simulatePidStepResponse,
  type PidMechanismId,
} from '../../core/physics/pidTuner';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';

export const PidTunerPanel: React.FC = () => {
  const [mech, setMech] = useState<PidMechanismId>('flywheel');
  const pidGains = useSimStore((s) => s.pidGains);
  const updatePidGains = useSimStore((s) => s.updatePidGains);
  const theme = useUiStore((s) => s.theme);

  const spec = PID_MECHANISM_SPECS[mech];
  const gains = pidGains[mech];
  const response = useMemo(() => simulatePidStepResponse(mech, gains), [mech, gains]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [resizeTick, setResizeTick] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setResizeTick((t) => t + 1));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, rect.width);
    const h = Math.max(140, rect.height);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.save();
    ctx.scale(dpr, dpr);

    const isLight = theme === 'light';
    ctx.fillStyle = isLight ? '#f8fafc' : '#0c0f15';
    ctx.fillRect(0, 0, w, h);

    const pad = { top: 18, right: 14, bottom: 22, left: 42 };
    const pw = w - pad.left - pad.right;
    const ph = h - pad.top - pad.bottom;

    // Determine Y bounds
    let yMin = Math.min(0, gains.setpoint * 1.25);
    let yMax = Math.max(gains.setpoint * 1.35, 10);
    for (const pt of response.points) {
      if (pt.actual < yMin) yMin = pt.actual;
      if (pt.actual > yMax) yMax = pt.actual;
    }
    if (yMax - yMin < 1) yMax = yMin + 10;

    const mapX = (t: number) => pad.left + (t / 2.0) * pw;
    const mapY = (v: number) => pad.top + ph * (1 - (v - yMin) / (yMax - yMin));

    // Grid lines
    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const gy = pad.top + (g / 4) * ph;
      ctx.beginPath();
      ctx.moveTo(pad.left, gy);
      ctx.lineTo(w - pad.right, gy);
      ctx.stroke();
      const val = yMax - (g / 4) * (yMax - yMin);
      ctx.fillStyle = isLight ? '#64748b' : '#707b90';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.fillText(val.toFixed(0), 4, gy + 3);
    }

    // ±2.5% Settling tolerance band around setpoint
    const bandTop = mapY(gains.setpoint * 1.025);
    const bandBot = mapY(gains.setpoint * 0.975);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.11)';
    ctx.fillRect(pad.left, Math.min(bandTop, bandBot), pw, Math.max(2, Math.abs(bandBot - bandTop)));

    // Setpoint dashed trace
    ctx.strokeStyle = isLight ? '#64748b' : '#94a3b8';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    response.points.forEach((pt, i) => {
      const x = mapX(pt.timeS);
      const y = mapY(pt.setpoint);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Actual mechanism step-response curve
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    response.points.forEach((pt, i) => {
      const x = mapX(pt.timeS);
      const y = mapY(pt.actual);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Disturbance annotation for flywheel launch recovery
    if (mech === 'flywheel') {
      const dx = mapX(1.25);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(dx, pad.top);
      ctx.lineTo(dx, h - pad.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f59e0b';
      ctx.font = '600 9px JetBrains Mono, monospace';
      ctx.fillText('Ball Shot', dx + 4, pad.top + 10);
    }

    // X-axis time labels
    ctx.fillStyle = isLight ? '#64748b' : '#707b90';
    ctx.font = '10px JetBrains Mono, monospace';
    for (const ts of [0, 0.5, 1.0, 1.5, 2.0]) {
      ctx.fillText(`${ts.toFixed(1)}s`, mapX(ts) - 10, h - 6);
    }

    ctx.restore();
  }, [gains.setpoint, mech, response, theme, resizeTick]);

  const handleCopyJava = () => {
    const snippet = generatePidJavaSnippet(mech, gains);
    navigator.clipboard?.writeText(snippet).catch(() => {});
    toast.success(`Copied ${spec.label} Java constants to clipboard`);
  };

  return (
    <div className="h-full overflow-y-auto p-3.5 space-y-3.5 text-xs">
      {/* Mechanism Tabs */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 flex-wrap">
          {(Object.keys(PID_MECHANISM_SPECS) as PidMechanismId[]).map((id) => (
            <button
              key={id}
              onClick={() => setMech(id)}
              className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors ${
                mech === id
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {PID_MECHANISM_SPECS[id].label.split(' ')[0]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => updatePidGains(mech, { ...spec.defaultGains })}
            className="studio-btn !py-1 !px-2 text-[11px]"
          >
            <ArrowCounterClockwise size={13} /> Reset
          </button>
          <button onClick={handleCopyJava} className="studio-btn studio-btn-primary !py-1 !px-2.5 text-[11px]">
            <Copy size={13} /> Copy Java PIDF
          </button>
        </div>
      </div>

      {/* Step Response Plot */}
      <div className="studio-card overflow-hidden">
        <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <Sliders size={13} className="text-[var(--accent)]" />
            {spec.label} Step Response (100Hz Loop)
          </span>
          <span className="font-mono text-[var(--text-muted)]">
            Target: {gains.setpoint} {spec.unit}
          </span>
        </div>
        <div className="h-[170px] w-full">
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>
      </div>

      {/* Live Control Metrics */}
      <div className="grid grid-cols-4 gap-2 font-mono">
        <div className="studio-card p-2 text-center">
          <div className="text-[10px] text-[var(--text-muted)]">Rise Time</div>
          <div className="text-xs font-bold text-[var(--text-primary)]">
            {response.riseTimeMs !== null ? `${response.riseTimeMs} ms` : '—'}
          </div>
        </div>
        <div className="studio-card p-2 text-center">
          <div className="text-[10px] text-[var(--text-muted)]">Overshoot</div>
          <div
            className={`text-xs font-bold ${
              response.overshootPct > 15 ? 'text-red-500' : response.overshootPct > 5 ? 'text-amber-500' : 'text-emerald-500'
            }`}
          >
            {response.overshootPct.toFixed(1)}%
          </div>
        </div>
        <div className="studio-card p-2 text-center">
          <div className="text-[10px] text-[var(--text-muted)]">Settling</div>
          <div className="text-xs font-bold text-[var(--text-primary)]">
            {response.settlingTimeMs !== null ? `${response.settlingTimeMs} ms` : '>2000ms'}
          </div>
        </div>
        <div className="studio-card p-2 text-center">
          <div className="text-[10px] text-[var(--text-muted)]">SS Error</div>
          <div className="text-xs font-bold text-[var(--accent)]">
            {response.steadyStateError.toFixed(1)} {spec.unit}
          </div>
        </div>
      </div>

      {/* Interactive PIDF Sliders */}
      <div className="studio-card p-3 space-y-2.5">
        {(
          [
            ['kP', 'kP (Proportional)', spec.maxRange.kP, spec.maxRange.kP / 200],
            ['kI', 'kI (Integral)', spec.maxRange.kI, spec.maxRange.kI / 200],
            ['kD', 'kD (Derivative)', spec.maxRange.kD, spec.maxRange.kD / 200],
            ['kF', spec.ffLabel, spec.maxRange.kF, spec.maxRange.kF / 200],
          ] as const
        ).map(([key, label, max, step]) => (
          <div key={key} className="space-y-0.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-secondary)] font-medium">{label}</span>
              <input
                type="number"
                step={step}
                value={gains[key]}
                onChange={(e) => updatePidGains(mech, { [key]: Math.max(0, Number(e.target.value) || 0) })}
                className="studio-input !py-0.5 !px-1.5 w-24 text-right font-mono text-[11px]"
              />
            </div>
            <input
              type="range"
              min={0}
              max={max}
              step={step}
              value={Math.min(max, gains[key])}
              onChange={(e) => updatePidGains(mech, { [key]: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        ))}

        <div className="space-y-0.5 pt-1 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--text-secondary)] font-medium">
              Test Setpoint ({spec.unit})
            </span>
            <span className="font-mono font-bold text-[var(--accent)]">
              {gains.setpoint} {spec.unit}
            </span>
          </div>
          <input
            type="range"
            min={spec.minSetpoint}
            max={spec.maxSetpoint}
            step={mech === 'flywheel' ? 50 : 1}
            value={gains.setpoint}
            onChange={(e) => updatePidGains(mech, { setpoint: Number(e.target.value) })}
            className="w-full"
          />
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">{spec.ffHint}</p>
      </div>
    </div>
  );
};
