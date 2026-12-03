import React, { useMemo } from 'react';
import { Gamepad2, Cpu, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { GRID_SPECS } from '../../core/cad/snapping';
import { buildAutoHardwareMap } from '../../core/physics/hardwareSim';
import { checkWebGpuAvailable } from '../viewport/bvhSetup';

export const StatusBar: React.FC = () => {
  const parts = useCadStore((s) => s.parts);
  const activeGrid = useCadStore((s) => s.activeGrid);
  const com = useCadStore((s) => s.com);
  const lastSnapNote = useCadStore((s) => s.lastSnapNote);

  const workspaceMode = useSimStore((s) => s.workspaceMode);
  const hubMode = useSimStore((s) => s.hubMode);
  const realism = useSimStore((s) => s.realism);
  const hud = useSimStore((s) => s.hud);
  const connectedGamepads = useSimStore((s) => s.connectedGamepads);
  const sharedBufferSupported = useSimStore((s) => s.sharedBufferSupported);

  const hw = useMemo(() => buildAutoHardwareMap(parts, hubMode), [parts, hubMode]);
  const hasWebGpu = useMemo(() => checkWebGpuAvailable(), []);

  return (
    <footer className="h-7 shrink-0 bg-[#0c0f15] border-t border-[#222a38] px-3 flex items-center justify-between text-[11px] font-mono text-slate-400 select-none">
      <div className="flex items-center gap-3 overflow-hidden">
        <span className="text-slate-300 font-semibold">{parts.length} PARTS</span>
        <span className="text-slate-600">|</span>
        <span>GRID: {GRID_SPECS[activeGrid].label}</span>
        <span className="text-slate-600 hidden md:inline">|</span>
        <span className="hidden md:inline">
          CoM: ({com.positionIn.x.toFixed(2)}&quot;, {com.positionIn.y.toFixed(2)}&quot;,{' '}
          {com.positionIn.z.toFixed(2)}&quot;)
        </span>
        {lastSnapNote && workspaceMode === 'cad' && (
          <>
            <span className="text-slate-600 hidden xl:inline">|</span>
            <span className="text-amber-400 truncate hidden xl:inline max-w-[340px]">
              {lastSnapNote}
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* Hardware Budget Indicator */}
        <span
          className={`flex items-center gap-1 ${
            hw.budget.isLegal ? 'text-emerald-400' : 'text-red-400'
          }`}
        >
          {hw.budget.isLegal ? (
            <ShieldCheck className="w-3.5 h-3.5" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5" />
          )}
          M:{hw.budget.usedMotors}/{hw.budget.maxMotors} S:{hw.budget.usedServos}/{hw.budget.maxServos}
        </span>

        <span className="text-slate-600">|</span>

        {/* Realism / Loop Status */}
        <span className="flex items-center gap-1 text-slate-300">
          <Cpu className="w-3 h-3 text-sky-400" />
          {realism.enabled ? `IRL ${hud.loopTimeMs.toFixed(1)}ms` : 'IDEAL 2.5ms'}
        </span>

        <span className="text-slate-600 hidden sm:inline">|</span>

        {/* Gamepad status */}
        <span
          className={`hidden sm:flex items-center gap-1 ${
            connectedGamepads > 0 ? 'text-emerald-400' : 'text-slate-500'
          }`}
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          {connectedGamepads > 0 ? `${connectedGamepads} PAD` : 'KB/WASD'}
        </span>

        <span className="text-slate-600 hidden lg:inline">|</span>

        <span className="hidden lg:inline text-slate-500">
          {hasWebGpu ? 'WebGPU-Ready/GL2' : 'WebGL2'} | {sharedBufferSupported ? 'SAB' : 'MSG'} |{' '}
          {workspaceMode === 'cad' ? 'BVH' : `120Hz ${hud.fps}FPS`}
        </span>
      </div>
    </footer>
  );
};
