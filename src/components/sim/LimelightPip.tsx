import React, { useState } from 'react';
import { Sliders, Question } from '@phosphor-icons/react';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';
import { StudioTooltip } from '../ui/UiPrimitives';

/**
 * Calibrated Virtual Limelight 3A Picture-in-Picture HUD.
 * Uses exact Limelight 3A optical FOV (54.5° H × 42.0° V -> ±27.25° tx, ±21.0° ty),
 * honest MegaTag BotPose validity, and live pitch/height calibration controls.
 */
export const LimelightPip: React.FC = () => {
  const show = useSimStore((s) => s.showLimelightPip);
  const hud = useSimStore((s) => s.hud);
  const realism = useSimStore((s) => s.realism);
  const cal = useSimStore((s) => s.limelightCalibration);
  const updateCal = useSimStore((s) => s.updateLimelightCalibration);
  const openGuide = useUiStore((s) => s.openGuide);

  const [showCal, setShowCal] = useState(false);

  if (!show) return null;

  const halfHfov = cal.hfovDeg / 2; // 27.25 deg
  const halfVfov = cal.vfovDeg / 2; // 21.00 deg

  // Exact pinhole mapping: +tx -> RIGHT, +ty -> UP
  const tagLeftPct = Math.max(6, Math.min(94, 50 + (hud.limelightTx / halfHfov) * 44));
  const tagTopPct = Math.max(8, Math.min(92, 50 - (hud.limelightTy / halfVfov) * 42));

  const neuralLeftPct = Math.max(6, Math.min(94, 50 + (hud.neuralTx / halfHfov) * 44));
  const neuralTopPct = Math.max(8, Math.min(92, 50 - (hud.neuralTy / halfVfov) * 42));

  return (
    <div className="absolute top-3 right-3 z-20 w-[236px] rounded-xl studio-glass overflow-hidden font-mono select-none">
      {/* Header */}
      <div className="px-2.5 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between text-[10px]">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-emerald-500 font-bold tracking-wide">LIMELIGHT 3A</span>
          <span className="text-[var(--text-muted)]">
            {cal.hfovDeg}°×{cal.vfovDeg}°
          </span>
        </div>
        <div className="flex items-center gap-1">
          <StudioTooltip content="Adjust camera mount pitch & calibration">
            <button
              onClick={() => setShowCal((v) => !v)}
              className={`p-1 rounded cursor-pointer transition-colors ${
                showCal ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sliders size={12} />
            </button>
          </StudioTooltip>
          <StudioTooltip content="Limelight 3A FOV & AprilTag calibration guide">
            <button
              onClick={() => openGuide('limelight')}
              className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Question size={12} />
            </button>
          </StudioTooltip>
        </div>
      </div>

      {/* Calibrated Vision Reticle Frame */}
      <div className="relative h-[116px] bg-[#070b0f] overflow-hidden">
        {/* Reticle crosshair & FOV tick marks */}
        <div className="absolute inset-x-0 top-1/2 h-px bg-emerald-500/25" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-emerald-500/25" />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full border border-emerald-500/40" />

        {/* AprilTag 36h11 Target Box */}
        {hud.limelightValid ? (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded border-2 border-emerald-400 bg-emerald-400/15 flex items-center justify-center shadow"
            style={{ left: `${tagLeftPct}%`, top: `${tagTopPct}%` }}
          >
            <span className="text-[9px] font-bold text-emerald-300">#{hud.limelightTagId}</span>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-[10px] text-slate-500">
            <span>NO APRILTAG IN FOV</span>
            <span className="text-[9px] opacity-75">Aim at HIVE Tags #30–45</span>
          </div>
        )}

        {/* Neural Game Piece Marker */}
        {hud.neuralTarget !== 'none' && (
          <div
            className={`absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 ${
              hud.neuralTarget === 'pollen'
                ? 'border-yellow-400 bg-yellow-400/30'
                : hud.neuralTarget === 'nectar_red'
                  ? 'border-red-400 bg-red-500/30'
                  : 'border-sky-400 bg-sky-500/30'
            }`}
            style={{ left: `${neuralLeftPct}%`, top: `${neuralTopPct}%` }}
          />
        )}

        {/* Overlay Corner Badges */}
        <div className="absolute top-1 left-1.5 text-[9px] text-emerald-400">
          {hud.limelightValid ? `36h11 #${hud.limelightTagId}` : 'SCAN'}
        </div>
        <div className="absolute top-1 right-1.5 text-[9px] text-slate-400">
          {realism.enabled ? `${realism.limelightLatencyMs}ms` : '0ms'} · {cal.mountPitchDeg >= 0 ? '+' : ''}{cal.mountPitchDeg.toFixed(0)}°
        </div>
        <div className="absolute bottom-1 right-1.5 text-[9px] text-amber-300 uppercase">
          {hud.neuralTarget !== 'none' ? `NN:${hud.neuralTarget.replace('_', ' ')}` : 'NN:IDLE'}
        </div>
      </div>

      {/* Inline Calibration Controls */}
      {showCal && (
        <div className="p-2.5 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2 text-[10px]">
          <div className="space-y-0.5">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Mount Pitch (Up)</span>
              <span className="font-bold text-[var(--accent)]">
                {cal.mountPitchDeg >= 0 ? '+' : ''}{cal.mountPitchDeg.toFixed(0)}°
              </span>
            </div>
            <input
              type="range"
              min={-5}
              max={35}
              step={1}
              value={cal.mountPitchDeg}
              onChange={(e) => updateCal({ mountPitchDeg: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-0.5">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Mount Height</span>
              <span className="font-bold text-[var(--text-primary)]">
                {(cal.mountHeightM / 0.0254).toFixed(1)}&quot;
              </span>
            </div>
            <input
              type="range"
              min={0.18}
              max={0.45}
              step={0.01}
              value={cal.mountHeightM}
              onChange={(e) => updateCal({ mountHeightM: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </div>
      )}

      {/* Telemetry Readouts */}
      <div className="p-2 border-t border-[var(--border-subtle)] grid grid-cols-3 gap-1 text-[10px] text-center">
        <div>
          <span className="text-[var(--text-muted)] block text-[9px]">TX</span>
          <span className="text-emerald-500 font-bold">{hud.limelightTx.toFixed(1)}°</span>
        </div>
        <div>
          <span className="text-[var(--text-muted)] block text-[9px]">TY</span>
          <span className="text-emerald-500 font-bold">{hud.limelightTy.toFixed(1)}°</span>
        </div>
        <div>
          <span className="text-[var(--text-muted)] block text-[9px]">TA</span>
          <span className="text-emerald-500 font-bold">{hud.limelightTa.toFixed(1)}%</span>
        </div>
        <div className="col-span-3 pt-1.5 mt-0.5 border-t border-[var(--border-subtle)] flex justify-between px-1 text-[10px]">
          <span className="text-[var(--text-muted)]">MEGATAG</span>
          <span className={hud.limelightBotPoseValid ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'}>
            {hud.limelightBotPoseValid
              ? `(${hud.limelightPoseXIn.toFixed(0)}", ${hud.limelightPoseYIn.toFixed(0)}", ${hud.limelightPoseHdg.toFixed(0)}°)`
              : 'NO TAG LOCK'}
          </span>
        </div>
      </div>
    </div>
  );
};
