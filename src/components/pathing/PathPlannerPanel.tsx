import React, { useMemo } from 'react';
import {
  Plus,
  Trash,
  Play,
  Pause,
  Code,
  ArrowCounterClockwise,
  Eye,
  EyeSlash,
  Path,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { usePathStore } from '../../store/usePathStore';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';
import { getTotalPathDuration, sampleBezierPath } from '../../core/pathing/bezierMath';
import { generatePedroJavaCode } from '../../core/pathing/pedroCodeGen';
import { FloatingSidebar, StudioTooltip } from '../ui/UiPrimitives';
import type { HeadingInterpolationMode, PathWaypoint } from '../../types/pathing';

export const PathPlannerPanel: React.FC = () => {
  const open = useUiStore((s) => s.leftSidebarOpen);
  const toggleOpen = useUiStore((s) => s.toggleLeftSidebar);

  const waypoints = usePathStore((s) => s.waypoints);
  const selectedWaypointId = usePathStore((s) => s.selectedWaypointId);
  const constraints = usePathStore((s) => s.constraints);
  const showGhost = usePathStore((s) => s.showGhost);
  const ghostPlaying = usePathStore((s) => s.ghostPlaying);
  const ghostTimeSec = usePathStore((s) => s.ghostTimeSec);

  const selectWaypoint = usePathStore((s) => s.selectWaypoint);
  const addWaypoint = usePathStore((s) => s.addWaypoint);
  const updateWaypoint = usePathStore((s) => s.updateWaypoint);
  const deleteWaypoint = usePathStore((s) => s.deleteWaypoint);
  const setConstraints = usePathStore((s) => s.setConstraints);
  const setGhostPlaying = usePathStore((s) => s.setGhostPlaying);
  const setGhostTimeSec = usePathStore((s) => s.setGhostTimeSec);
  const toggleShowGhost = usePathStore((s) => s.toggleShowGhost);
  const resetDefaultPath = usePathStore((s) => s.resetDefaultPath);

  const upsertGeneratedOpMode = useSimStore((s) => s.upsertGeneratedOpMode);

  const samples = useMemo(
    () => sampleBezierPath(waypoints, constraints, 28),
    [waypoints, constraints]
  );
  const totalTimeSec = useMemo(() => getTotalPathDuration(samples), [samples]);
  const totalDistIn = samples.length > 0 ? samples[samples.length - 1].distanceIn : 0;

  const selectedWp = waypoints.find((w) => w.id === selectedWaypointId) ?? null;

  const handleSendToJavaIde = () => {
    const code = generatePedroJavaCode(waypoints, 'GeneratedBiobuzzAuto');
    upsertGeneratedOpMode('GeneratedBiobuzzAuto.java', code);
    toast.success('Generated Pedro Pathing Java OpMode', {
      description: `${waypoints.length} waypoints exported to GeneratedBiobuzzAuto.java`,
    });
  };

  return (
    <FloatingSidebar
      side="left"
      open={open}
      onToggle={toggleOpen}
      width={326}
      title="Pedro Pathing"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Path size={15} weight="duotone" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
              Pedro Pathing Studio
            </div>
            <div className="text-[10px] text-[var(--text-muted)] truncate">
              Drag waypoints &amp; handles on the 3D field
            </div>
          </div>
        </div>
        <StudioTooltip content="Reset default BIOBUZZ autonomous path">
          <button onClick={resetDefaultPath} className="studio-btn !p-1.5">
            <ArrowCounterClockwise size={14} />
          </button>
        </StudioTooltip>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Ghost Trajectory Playback Card */}
        <section className="p-3 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">EST. DURATION</span>
            <span className="text-[var(--accent)] font-bold">
              {totalTimeSec.toFixed(2)}s · {totalDistIn.toFixed(1)}&quot;
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0.1, totalTimeSec)}
            step={0.02}
            value={Math.min(ghostTimeSec, totalTimeSec)}
            onChange={(e) => {
              setGhostPlaying(false);
              setGhostTimeSec(parseFloat(e.target.value));
            }}
            className="w-full accent-[var(--accent)]"
          />

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setGhostPlaying(!ghostPlaying)}
              className="studio-btn studio-btn-primary flex-1 !py-1.5 text-xs"
            >
              {ghostPlaying ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}
              <span>{ghostPlaying ? 'Pause Ghost' : 'Play Ghost Robot'}</span>
            </button>
            <StudioTooltip content={showGhost ? 'Hide ghost robot overlay' : 'Show ghost robot overlay'}>
              <button
                onClick={toggleShowGhost}
                className={`studio-btn !p-1.5 ${
                  showGhost ? '!border-[var(--accent)] !text-[var(--accent)]' : ''
                }`}
              >
                {showGhost ? <Eye size={15} /> : <EyeSlash size={15} />}
              </button>
            </StudioTooltip>
          </div>
        </section>

        {/* Kinematic Constraints */}
        <section className="p-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[10px] font-mono text-[var(--text-muted)] block">MAX VEL (in/s)</span>
            <input
              type="number"
              value={constraints.maxVelInPerSec}
              onChange={(e) =>
                setConstraints({ maxVelInPerSec: Math.max(15, Number(e.target.value) || 60) })
              }
              className="studio-input w-full font-mono text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono text-[var(--text-muted)] block">MAX ACCEL (in/s²)</span>
            <input
              type="number"
              value={constraints.maxAccelInPerSec2}
              onChange={(e) =>
                setConstraints({ maxAccelInPerSec2: Math.max(15, Number(e.target.value) || 50) })
              }
              className="studio-input w-full font-mono text-xs"
            />
          </label>
        </section>

        {/* Waypoints List */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Waypoints ({waypoints.length})
            </span>
            <button onClick={() => addWaypoint()} className="studio-btn !py-1 !px-2 text-[11px]">
              <Plus size={12} weight="bold" className="text-[var(--accent)]" /> Add
            </button>
          </div>

          <div className="space-y-1.5">
            {waypoints.map((wp, idx) => {
              const active = wp.id === selectedWaypointId;
              return (
                <div
                  key={wp.id}
                  onClick={() => selectWaypoint(wp.id)}
                  className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                      : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md bg-[var(--surface)] border border-[var(--border-subtle)] text-[10px] font-mono flex items-center justify-center text-[var(--accent)] font-bold shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {wp.label}
                      </span>
                    </div>
                    {waypoints.length > 2 && (
                      <StudioTooltip content="Delete waypoint">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteWaypoint(wp.id);
                          }}
                          className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer p-0.5"
                        >
                          <Trash size={13} />
                        </button>
                      </StudioTooltip>
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-1.5 text-[10px] font-mono text-[var(--text-secondary)]">
                    <span>
                      ({wp.xIn.toFixed(1)}&quot;, {wp.yIn.toFixed(1)}&quot;) · {wp.headingDeg}°
                    </span>
                    <span className="uppercase text-[var(--accent)] font-semibold">{wp.headingMode}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Selected Waypoint Precision Editor */}
        {selectedWp && (
          <section className="p-3 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2.5">
            <div className="text-[11px] font-semibold text-[var(--accent)] truncate">
              Edit: {selectedWp.label}
            </div>
            <input
              type="text"
              value={selectedWp.label}
              onChange={(e) => updateWaypoint(selectedWp.id, { label: e.target.value })}
              className="studio-input w-full text-xs"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <label className="space-y-0.5">
                <span className="text-[9px] font-mono text-[var(--text-muted)]">X (in)</span>
                <input
                  type="number"
                  step={1}
                  value={selectedWp.xIn}
                  onChange={(e) => updateWaypoint(selectedWp.id, { xIn: Number(e.target.value) })}
                  className="studio-input w-full font-mono text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[9px] font-mono text-[var(--text-muted)]">Y (in)</span>
                <input
                  type="number"
                  step={1}
                  value={selectedWp.yIn}
                  onChange={(e) => updateWaypoint(selectedWp.id, { yIn: Number(e.target.value) })}
                  className="studio-input w-full font-mono text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[9px] font-mono text-[var(--text-muted)]">HDG (°)</span>
                <input
                  type="number"
                  step={5}
                  value={selectedWp.headingDeg}
                  onChange={(e) =>
                    updateWaypoint(selectedWp.id, { headingDeg: Number(e.target.value) })
                  }
                  className="studio-input w-full font-mono text-xs"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-0.5">
                <span className="text-[9px] font-mono text-[var(--text-muted)]">HEADING MODE</span>
                <select
                  value={selectedWp.headingMode}
                  onChange={(e) =>
                    updateWaypoint(selectedWp.id, {
                      headingMode: e.target.value as HeadingInterpolationMode,
                    })
                  }
                  className="studio-input w-full text-xs"
                >
                  <option value="tangent">Tangent</option>
                  <option value="linear">Linear</option>
                  <option value="constant">Constant</option>
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[9px] font-mono text-[var(--text-muted)]">ACTION MARKER</span>
                <select
                  value={selectedWp.actionTag ?? 'none'}
                  onChange={(e) =>
                    updateWaypoint(selectedWp.id, {
                      actionTag: e.target.value as PathWaypoint['actionTag'],
                    })
                  }
                  className="studio-input w-full text-xs"
                >
                  <option value="none">None</option>
                  <option value="intake_on">Intake ON</option>
                  <option value="intake_off">Intake OFF</option>
                  <option value="shoot_burst">Shoot Burst</option>
                  <option value="tip_hive">Tip HIVE</option>
                </select>
              </label>
            </div>
          </section>
        )}
      </div>

      {/* Bottom Generate Java CTA */}
      <div className="p-3 border-t border-[var(--border-subtle)] shrink-0">
        <button
          onClick={handleSendToJavaIde}
          className="studio-btn studio-btn-primary w-full justify-center !py-2 text-xs"
        >
          <Code size={15} weight="bold" />
          <span>Generate Pedro Java &amp; Open IDE</span>
        </button>
      </div>
    </FloatingSidebar>
  );
};
