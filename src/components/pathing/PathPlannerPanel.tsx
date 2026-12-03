import React, { useMemo } from 'react';
import {
  Plus,
  Trash2,
  Play,
  Pause,
  Code2,
  RotateCcw,
  Eye,
  Route,
} from 'lucide-react';
import { usePathStore } from '../../store/usePathStore';
import { useSimStore } from '../../store/useSimStore';
import { getTotalPathDuration, sampleBezierPath } from '../../core/pathing/bezierMath';
import { generatePedroJavaCode } from '../../core/pathing/pedroCodeGen';
import type { HeadingInterpolationMode, PathWaypoint } from '../../types/pathing';

export const PathPlannerPanel: React.FC = () => {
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
  };

  return (
    <aside className="w-[330px] shrink-0 bg-[#11141b] border-r border-[#242c3b] flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-2.5 bg-[#0e1118] border-b border-[#242c3b] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Route className="w-4 h-4 text-amber-400" />
          <div>
            <div className="text-xs font-bold text-slate-100 uppercase tracking-wide">
              Pedro Pathing 3.0 Studio
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              Drag waypoints &amp; handles on 3D field
            </div>
          </div>
        </div>
        <button
          onClick={resetDefaultPath}
          className="cad-btn !p-1.5"
          title="Reset default BIOBUZZ autonomous path"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {/* Ghost Trajectory Playback Card */}
        <section className="p-2.5 rounded bg-[#0d1017] border border-[#222a38] space-y-2">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="text-slate-400">PATH DURATION</span>
            <span className="text-amber-400 font-bold">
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
            className="w-full accent-sky-400"
          />

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setGhostPlaying(!ghostPlaying)}
              className="cad-btn cad-btn-primary flex-1 !py-1 text-xs"
            >
              {ghostPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{ghostPlaying ? 'Pause Ghost' : 'Play Ghost Robot'}</span>
            </button>
            <button
              onClick={toggleShowGhost}
              className={`cad-btn !py-1 !px-2 text-xs ${
                showGhost ? '!border-sky-500/60 !text-sky-400' : ''
              }`}
              title="Toggle ghost target overlay"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Constraints */}
        <section className="p-2 rounded bg-[#0d1017] border border-[#222a38] grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <span className="text-[10px] font-mono text-slate-500 block">MAX VEL (in/s)</span>
            <input
              type="number"
              value={constraints.maxVelInPerSec}
              onChange={(e) =>
                setConstraints({ maxVelInPerSec: Math.max(15, Number(e.target.value) || 60) })
              }
              className="cad-input w-full"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] font-mono text-slate-500 block">MAX ACCEL (in/s²)</span>
            <input
              type="number"
              value={constraints.maxAccelInPerSec2}
              onChange={(e) =>
                setConstraints({ maxAccelInPerSec2: Math.max(15, Number(e.target.value) || 50) })
              }
              className="cad-input w-full"
            />
          </label>
        </section>

        {/* Waypoints List */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
              Waypoints ({waypoints.length})
            </span>
            <button onClick={() => addWaypoint()} className="cad-btn !py-0.5 !px-2 text-[11px]">
              <Plus className="w-3 h-3 text-amber-400" /> Add
            </button>
          </div>

          <div className="space-y-1">
            {waypoints.map((wp, idx) => {
              const active = wp.id === selectedWaypointId;
              return (
                <div
                  key={wp.id}
                  onClick={() => selectWaypoint(wp.id)}
                  className={`p-2 rounded border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#19202e] border-amber-500/70'
                      : 'bg-[#0d1017] border-[#222a38] hover:border-[#344258]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-4 h-4 rounded bg-[#232d40] text-[10px] font-mono flex items-center justify-center text-sky-400 font-bold shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-medium text-slate-100 truncate">
                        {wp.label}
                      </span>
                    </div>
                    {waypoints.length > 2 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteWaypoint(wp.id);
                        }}
                        className="text-slate-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-slate-400">
                    <span>
                      ({wp.xIn.toFixed(1)}&quot;, {wp.yIn.toFixed(1)}&quot;) · {wp.headingDeg}°
                    </span>
                    <span className="uppercase text-sky-400">{wp.headingMode}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Selected Waypoint Precision Editor */}
        {selectedWp && (
          <section className="p-2.5 rounded bg-[#0d1017] border border-[#222a38] space-y-2">
            <div className="text-[11px] font-mono uppercase text-amber-400 font-semibold">
              Edit: {selectedWp.label}
            </div>
            <input
              type="text"
              value={selectedWp.label}
              onChange={(e) => updateWaypoint(selectedWp.id, { label: e.target.value })}
              className="cad-input w-full text-xs"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <label>
                <span className="text-[9px] font-mono text-slate-500">X (in)</span>
                <input
                  type="number"
                  step={1}
                  value={selectedWp.xIn}
                  onChange={(e) => updateWaypoint(selectedWp.id, { xIn: Number(e.target.value) })}
                  className="cad-input w-full"
                />
              </label>
              <label>
                <span className="text-[9px] font-mono text-slate-500">Y (in)</span>
                <input
                  type="number"
                  step={1}
                  value={selectedWp.yIn}
                  onChange={(e) => updateWaypoint(selectedWp.id, { yIn: Number(e.target.value) })}
                  className="cad-input w-full"
                />
              </label>
              <label>
                <span className="text-[9px] font-mono text-slate-500">HDG (deg)</span>
                <input
                  type="number"
                  step={5}
                  value={selectedWp.headingDeg}
                  onChange={(e) =>
                    updateWaypoint(selectedWp.id, { headingDeg: Number(e.target.value) })
                  }
                  className="cad-input w-full"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label>
                <span className="text-[9px] font-mono text-slate-500">HEADING MODE</span>
                <select
                  value={selectedWp.headingMode}
                  onChange={(e) =>
                    updateWaypoint(selectedWp.id, {
                      headingMode: e.target.value as HeadingInterpolationMode,
                    })
                  }
                  className="cad-input w-full"
                >
                  <option value="tangent">Tangent</option>
                  <option value="linear">Linear</option>
                  <option value="constant">Constant</option>
                </select>
              </label>
              <label>
                <span className="text-[9px] font-mono text-slate-500">ACTION MARKER</span>
                <select
                  value={selectedWp.actionTag ?? 'none'}
                  onChange={(e) =>
                    updateWaypoint(selectedWp.id, {
                      actionTag: e.target.value as PathWaypoint['actionTag'],
                    })
                  }
                  className="cad-input w-full"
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
      <div className="p-2.5 border-t border-[#242c3b] bg-[#0e1118]">
        <button
          onClick={handleSendToJavaIde}
          className="cad-btn cad-btn-primary w-full justify-center !py-2 text-xs"
        >
          <Code2 className="w-4 h-4" />
          <span>Generate Pedro Java &amp; Open IDE</span>
        </button>
      </div>
    </aside>
  );
};
