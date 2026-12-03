import React from 'react';
import { useSimStore } from '../../store/useSimStore';

/**
 * Virtual Limelight 3A Picture-in-Picture HUD showing live AprilTag 36h11 crosshair,
 * fiducial ID, tx/ty/ta, MegaTag 3D BotPose, and neural Pollen/Nectar detection.
 */
export const LimelightPip: React.FC = () => {
  const show = useSimStore((s) => s.showLimelightPip);
  const hud = useSimStore((s) => s.hud);
  const realism = useSimStore((s) => s.realism);

  if (!show) return null;

  // Map tx (-31.6..31.6 deg) & ty (-24.8..24.8 deg) to 0..100% reticle coords
  const tagLeftPct = Math.max(6, Math.min(94, 50 + (hud.limelightTx / 31.6) * 44));
  const tagTopPct = Math.max(8, Math.min(92, 50 - (hud.limelightTy / 24.8) * 42));

  const neuralLeftPct = Math.max(6, Math.min(94, 50 + (hud.neuralTx / 31.6) * 44));
  const neuralTopPct = Math.max(8, Math.min(92, 50 - (hud.neuralTy / 24.8) * 42));

  return (
    <div className="absolute top-3 right-3 z-20 w-[212px] bg-[#090d11]/95 border border-emerald-500/45 rounded shadow-xl overflow-hidden font-mono select-none">
      {/* Header */}
      <div className="px-2 py-1 bg-[#0d1912] border-b border-emerald-500/30 flex items-center justify-between text-[10px]">
        <span className="text-emerald-400 font-bold tracking-wide">LIMELIGHT 3A</span>
        <span className="text-slate-400">
          {realism.enabled ? `${realism.limelightLatencyMs}ms` : '0ms'}
        </span>
      </div>

      {/* Simulated Vision Reticle Frame */}
      <div className="relative h-[108px] bg-[#06090c] overflow-hidden">
        {/* Center crosshair */}
        <div className="absolute inset-x-0 top-1/2 h-px bg-emerald-500/25" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-emerald-500/25" />

        {/* AprilTag Target Box */}
        {hud.limelightValid ? (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 border-2 border-emerald-400 bg-emerald-400/15 flex items-center justify-center"
            style={{ left: `${tagLeftPct}%`, top: `${tagTopPct}%` }}
          >
            <span className="text-[9px] font-bold text-emerald-300">#{hud.limelightTagId}</span>
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-[10px] text-slate-600">
            NO APRILTAG IN FOV
          </div>
        )}

        {/* Neural Game Piece Marker */}
        {hud.neuralTarget !== 'none' && (
          <div
            className={`absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 ${
              hud.neuralTarget === 'pollen'
                ? 'border-yellow-400 bg-yellow-400/25'
                : hud.neuralTarget === 'nectar_red'
                  ? 'border-red-400 bg-red-500/25'
                  : 'border-blue-400 bg-blue-500/25'
            }`}
            style={{ left: `${neuralLeftPct}%`, top: `${neuralTopPct}%` }}
            title={`Neural Lock: ${hud.neuralTarget}`}
          />
        )}

        {/* Corner status tags */}
        <div className="absolute top-1 left-1.5 text-[9px] text-emerald-400/90">
          {hud.limelightValid ? `LOCK ID:${hud.limelightTagId}` : 'SCAN'}
        </div>
        <div className="absolute bottom-1 right-1.5 text-[9px] text-amber-300/90 uppercase">
          {hud.neuralTarget !== 'none' ? `NN:${hud.neuralTarget}` : 'NN:IDLE'}
        </div>
      </div>

      {/* Telemetry Readouts */}
      <div className="p-1.5 bg-[#0c1016] border-t border-[#1e2736] grid grid-cols-3 gap-1 text-[9px] text-center">
        <div>
          <span className="text-slate-500 block">TX</span>
          <span className="text-emerald-400 font-bold">{hud.limelightTx.toFixed(1)}°</span>
        </div>
        <div>
          <span className="text-slate-500 block">TY</span>
          <span className="text-emerald-400 font-bold">{hud.limelightTy.toFixed(1)}°</span>
        </div>
        <div>
          <span className="text-slate-500 block">TA</span>
          <span className="text-emerald-400 font-bold">{hud.limelightTa.toFixed(1)}%</span>
        </div>
        <div className="col-span-3 pt-1 border-t border-[#1a2230] text-sky-400 flex justify-between px-1">
          <span className="text-slate-500">MEGATAG</span>
          <span>
            ({hud.limelightPoseXIn.toFixed(0)}&quot;, {hud.limelightPoseYIn.toFixed(0)}&quot;,{' '}
            {hud.limelightPoseHdg.toFixed(0)}°)
          </span>
        </div>
      </div>
    </div>
  );
};
