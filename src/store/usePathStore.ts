import { create } from 'zustand';
import type { HeadingInterpolationMode, PathConstraints, PathWaypoint } from '../types/pathing';
import { DEFAULT_PATH_CONSTRAINTS } from '../core/pathing/bezierMath';

const INITIAL_WAYPOINTS: PathWaypoint[] = [
  {
    id: 'wp_1',
    label: 'Red Start Tile',
    xIn: 25.5,
    yIn: 25.5,
    headingDeg: 0,
    ctrlInX: -8,
    ctrlInY: -8,
    ctrlOutX: 16,
    ctrlOutY: 18,
    headingMode: 'tangent',
    actionTag: 'intake_on',
  },
  {
    id: 'wp_2',
    label: 'South Pollen Cluster',
    xIn: 66,
    yIn: 36,
    headingDeg: 45,
    ctrlInX: -16,
    ctrlInY: -4,
    ctrlOutX: 16,
    ctrlOutY: 14,
    headingMode: 'tangent',
    actionTag: 'intake_on',
  },
  {
    id: 'wp_3',
    label: 'HIVE Flank Approach',
    xIn: 52,
    yIn: 88,
    headingDeg: -25,
    ctrlInX: 14,
    ctrlInY: -18,
    ctrlOutX: -14,
    ctrlOutY: 18,
    headingMode: 'linear',
    actionTag: 'shoot_burst',
  },
  {
    id: 'wp_4',
    label: 'Red Flower Shot Line',
    xIn: 30,
    yIn: 112,
    headingDeg: -35,
    ctrlInX: 12,
    ctrlInY: -12,
    ctrlOutX: -10,
    ctrlOutY: 10,
    headingMode: 'constant',
    actionTag: 'shoot_burst',
  },
];

let wpUid = 10;

export interface PathState {
  waypoints: PathWaypoint[];
  selectedWaypointId: string | null;
  constraints: PathConstraints;
  showGhost: boolean;
  ghostPlaying: boolean;
  ghostTimeSec: number;

  selectWaypoint: (id: string | null) => void;
  addWaypoint: (xIn?: number, yIn?: number) => void;
  updateWaypoint: (id: string, patch: Partial<PathWaypoint>) => void;
  deleteWaypoint: (id: string) => void;
  setConstraints: (patch: Partial<PathConstraints>) => void;
  setGhostPlaying: (playing: boolean) => void;
  setGhostTimeSec: (t: number) => void;
  toggleShowGhost: () => void;
  setWaypointHeadingMode: (id: string, mode: HeadingInterpolationMode) => void;
  resetDefaultPath: () => void;
}

export const usePathStore = create<PathState>((set) => ({
  waypoints: INITIAL_WAYPOINTS,
  selectedWaypointId: INITIAL_WAYPOINTS[0].id,
  constraints: { ...DEFAULT_PATH_CONSTRAINTS },
  showGhost: true,
  ghostPlaying: false,
  ghostTimeSec: 0,

  selectWaypoint: (selectedWaypointId) => set({ selectedWaypointId }),

  addWaypoint: (xIn, yIn) =>
    set((s) => {
      const last = s.waypoints[s.waypoints.length - 1];
      const nx = xIn ?? Math.min(132, Math.max(12, (last?.xIn ?? 48) + 18));
      const ny = yIn ?? Math.min(132, Math.max(12, (last?.yIn ?? 48) + 16));
      const newWp: PathWaypoint = {
        id: `wp_${wpUid++}`,
        label: `Waypoint ${s.waypoints.length + 1}`,
        xIn: Math.round(nx * 10) / 10,
        yIn: Math.round(ny * 10) / 10,
        headingDeg: last?.headingDeg ?? 0,
        ctrlInX: -12,
        ctrlInY: -12,
        ctrlOutX: 12,
        ctrlOutY: 12,
        headingMode: 'tangent',
        actionTag: 'none',
      };
      return {
        waypoints: [...s.waypoints, newWp],
        selectedWaypointId: newWp.id,
      };
    }),

  updateWaypoint: (id, patch) =>
    set((s) => ({
      waypoints: s.waypoints.map((wp) =>
        wp.id === id
          ? {
              ...wp,
              ...patch,
              xIn: patch.xIn !== undefined ? Math.max(8, Math.min(136, patch.xIn)) : wp.xIn,
              yIn: patch.yIn !== undefined ? Math.max(8, Math.min(136, patch.yIn)) : wp.yIn,
            }
          : wp
      ),
    })),

  deleteWaypoint: (id) =>
    set((s) => {
      if (s.waypoints.length <= 2) return s;
      const next = s.waypoints.filter((w) => w.id !== id);
      return {
        waypoints: next,
        selectedWaypointId: next[0]?.id ?? null,
      };
    }),

  setConstraints: (patch) =>
    set((s) => ({ constraints: { ...s.constraints, ...patch } })),
  setGhostPlaying: (ghostPlaying) => set({ ghostPlaying }),
  setGhostTimeSec: (ghostTimeSec) => set({ ghostTimeSec }),
  toggleShowGhost: () => set((s) => ({ showGhost: !s.showGhost })),
  setWaypointHeadingMode: (id, mode) =>
    set((s) => ({
      waypoints: s.waypoints.map((w) => (w.id === id ? { ...w, headingMode: mode } : w)),
    })),
  resetDefaultPath: () =>
    set({
      waypoints: INITIAL_WAYPOINTS,
      selectedWaypointId: INITIAL_WAYPOINTS[0].id,
      ghostTimeSec: 0,
      ghostPlaying: false,
    }),
}));
