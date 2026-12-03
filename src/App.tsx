import React, { Suspense, useEffect, useState } from 'react';
import { TopBar } from './components/layout/TopBar';
import { StatusBar } from './components/layout/StatusBar';
import { SceneViewport } from './components/viewport/SceneViewport';
import { LoadoutPanel } from './components/cad/LoadoutPanel';
import { InspectorPanel } from './components/cad/InspectorPanel';
import { ElectronicsPanel } from './components/cad/ElectronicsPanel';
import { SimHud } from './components/sim/SimHud';
import { LimelightPip } from './components/sim/LimelightPip';
import { PathPlannerPanel } from './components/pathing/PathPlannerPanel';
import { useSimStore } from './store/useSimStore';
import { useCadStore } from './store/useCadStore';
import { sharedInputController } from './core/physics/inputController';

const JavaIdePanel = React.lazy(() =>
  import('./components/code/JavaIdePanel').then((m) => ({ default: m.JavaIdePanel }))
);

class ViewportErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#0b0e14] p-6 font-mono text-xs text-red-400">
          <div className="max-w-md border border-red-500/50 bg-[#181014] rounded p-4 space-y-2">
            <div className="font-bold uppercase">3D Viewport Context Error</div>
            <p className="text-slate-300">{this.state.error.message}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const workspaceMode = useSimStore((s) => s.workspaceMode);
  const resetMatch = useSimStore((s) => s.resetMatch);
  const toggleFieldCentric = useSimStore((s) => s.toggleFieldCentric);
  const setConnectedGamepads = useSimStore((s) => s.setConnectedGamepads);

  const undo = useCadStore((s) => s.undo);
  const redo = useCadStore((s) => s.redo);
  const deleteSelectedPart = useCadStore((s) => s.deleteSelectedPart);

  const [showElectronics, setShowElectronics] = useState(false);

  // Attach global drive & gamepad controls
  useEffect(() => {
    return sharedInputController.attach({
      onQuickReset: resetMatch,
      onToggleFieldCentric: toggleFieldCentric,
      onGamepadCountChange: setConnectedGamepads,
    });
  }, [resetMatch, toggleFieldCentric, setConnectedGamepads]);

  // CAD keyboard shortcuts (Ctrl+Z, Ctrl+Y, Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.closest('.monaco-editor'))
      ) {
        return;
      }

      if (workspaceMode === 'cad') {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          redo();
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          deleteSelectedPart();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspaceMode, undo, redo, deleteSelectedPart]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0d11] text-slate-100 overflow-hidden">
      <TopBar
        showElectronicsDrawer={showElectronics}
        onToggleElectronicsDrawer={() => setShowElectronics((v) => !v)}
      />

      <main className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Left Context Panel */}
        {workspaceMode === 'cad' && <LoadoutPanel />}
        {workspaceMode === 'path' && <PathPlannerPanel />}
        {workspaceMode === 'code' && (
          <Suspense
            fallback={
              <div className="w-[52%] min-w-[440px] max-w-[780px] shrink-0 bg-[#0f131a] border-r border-[#242c3b] flex items-center justify-center font-mono text-xs text-slate-400">
                Loading Monaco FTC Java IDE...
              </div>
            }
          >
            <JavaIdePanel />
          </Suspense>
        )}

        {/* Center 3D CAD / BIOBUZZ Viewport */}
        <div className="flex-1 min-w-0 h-full relative">
          <ViewportErrorBoundary>
            <SceneViewport />
          </ViewportErrorBoundary>

          {workspaceMode === 'sim' && <SimHud />}
          {(workspaceMode === 'sim' || workspaceMode === 'code') && <LimelightPip />}
        </div>

        {/* Right Context Panel (CAD Precision & BOM) */}
        {workspaceMode === 'cad' && <InspectorPanel />}

        {/* Floating Hardware / Electronics / Realism Drawer */}
        {showElectronics && <ElectronicsPanel onClose={() => setShowElectronics(false)} />}
      </main>

      <StatusBar />
    </div>
  );
};

export default App;
