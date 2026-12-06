import React, { useMemo } from 'react';
import { GameController, ShieldCheck, ShieldWarning, Heart, Gauge } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore, type GraphicsQuality } from '../../store/useUiStore';
import { GRID_SPECS } from '../../core/cad/snapping';
import { buildAutoHardwareMap } from '../../core/physics/hardwareSim';
import { StudioTooltip } from '../ui/UiPrimitives';

const QUALITY_META: Record<GraphicsQuality, { label: string; detail: string }> = {
  high: { label: 'High CAD', detail: '401k tris · Official field.glb + perforated 26-hole balls + shadows' },
  balanced: { label: 'Balanced', detail: '282k tris · Official field.glb + low-poly balls, shadows off' },
  performance: { label: 'Perf LOD', detail: '15k tris (-96%) · Fast articulated BIOBUZZ field for low-end GPUs' },
};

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
  const openGuide = useUiStore((s) => s.openGuide);
  const graphicsQuality = useUiStore((s) => s.graphicsQuality);
  const cycleGraphicsQuality = useUiStore((s) => s.cycleGraphicsQuality);

  const hw = useMemo(() => buildAutoHardwareMap(parts, hubMode), [parts, hubMode]);
  const qMeta = QUALITY_META[graphicsQuality];

  return (
    <footer className="h-7 shrink-0 bg-[var(--surface)] border-t border-[var(--border-subtle)] px-3.5 flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)] select-none z-20">
      <div className="flex items-center gap-3 overflow-hidden">
        <span className="font-semibold text-[var(--text-primary)]">{parts.length} parts</span>
        <span className="opacity-30">|</span>
        <span className="truncate">{GRID_SPECS[activeGrid].label}</span>
        <span className="opacity-30 hidden md:inline">|</span>
        <span className="hidden md:inline">
          CoM ({com.positionIn.x.toFixed(1)}&quot;, {com.positionIn.y.toFixed(1)}&quot;,{' '}
          {com.positionIn.z.toFixed(1)}&quot;)
        </span>
        {lastSnapNote && workspaceMode === 'cad' && (
          <>
            <span className="opacity-30 hidden xl:inline">|</span>
            <span className="text-[var(--accent)] truncate hidden xl:inline max-w-[320px]">
              {lastSnapNote}
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span
          className={`flex items-center gap-1 ${
            hw.budget.isLegal ? 'text-emerald-500' : 'text-red-500'
          }`}
        >
          {hw.budget.isLegal ? <ShieldCheck size={14} weight="fill" /> : <ShieldWarning size={14} weight="fill" />}
          M {hw.budget.usedMotors}/{hw.budget.maxMotors} · S {hw.budget.usedServos}/{hw.budget.maxServos}
        </span>

        <span className="opacity-30 hidden sm:inline">|</span>

        <span className="hidden sm:inline text-[var(--text-secondary)]">
          {realism.enabled ? `Loop ${hud.loopTimeMs.toFixed(1)}ms` : 'Ideal 2.5ms'}
        </span>

        <span className="opacity-30 hidden sm:inline">|</span>

        <span
          className={`hidden sm:flex items-center gap-1 ${
            connectedGamepads > 0 ? 'text-emerald-500' : 'text-[var(--text-muted)]'
          }`}
        >
          <GameController size={14} weight="duotone" />
          {connectedGamepads > 0 ? `${connectedGamepads} Pad` : 'Keyboard'}
        </span>

        <span className="opacity-30 hidden lg:inline">|</span>

        <span className="hidden lg:inline text-[var(--text-muted)]">
          {workspaceMode === 'cad' || workspaceMode === 'studio' ? 'BVH' : `120Hz · ${hud.fps} FPS`}
        </span>

        <span className="opacity-30 hidden md:inline">|</span>

        <StudioTooltip content={`Graphics LOD: ${qMeta.detail} (click to cycle)`} side="top">
          <button
            onClick={() => {
              const order: GraphicsQuality[] = ['high', 'balanced', 'performance'];
              const next = order[(order.indexOf(graphicsQuality) + 1) % order.length];
              cycleGraphicsQuality();
              toast.info(`Graphics: ${QUALITY_META[next].label}`, {
                description: QUALITY_META[next].detail,
                duration: 2200,
              });
            }}
            className={`hidden md:flex items-center gap-1 cursor-pointer transition-colors ${
              graphicsQuality === 'performance'
                ? 'text-emerald-500 font-semibold'
                : graphicsQuality === 'balanced'
                  ? 'text-amber-500 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--accent)]'
            }`}
          >
            <Gauge size={13} weight="duotone" />
            <span>{qMeta.label}</span>
          </button>
        </StudioTooltip>

        <span className="opacity-30">|</span>

        <button
          onClick={() => openGuide('credits')}
          className="flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer transition-colors"
        >
          <Heart size={12} weight="fill" className="text-[var(--accent)]" />
          <span>Credits</span>
        </button>
      </div>
    </footer>
  );
};
