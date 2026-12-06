import React, { Suspense, useEffect } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { Toaster, toast } from 'sonner';
import { TopBar } from './components/layout/TopBar';
import { StatusBar } from './components/layout/StatusBar';
import { SceneViewport } from './components/viewport/SceneViewport';
import { LoadoutPanel } from './components/cad/LoadoutPanel';
import { InspectorPanel } from './components/cad/InspectorPanel';
import { ElectronicsPanel } from './components/cad/ElectronicsPanel';
import { SimHud } from './components/sim/SimHud';
import { LimelightPip } from './components/sim/LimelightPip';
import { PathPlannerPanel } from './components/pathing/PathPlannerPanel';
import { AnimatedGuidesModal } from './components/guides/AnimatedGuidesModal';
import { FtcToolsDialog } from './components/tools/FtcToolsDialog';
import { CommandPalette } from './components/ui/CommandPalette';
import { useSimStore } from './store/useSimStore';
import { useCadStore } from './store/useCadStore';
import { useUiStore } from './store/useUiStore';
import { sharedInputController } from './core/physics/inputController';

const JavaIdePanel = React.lazy(() =>
  import('./components/code/JavaIdePanel').then((m) => ({ default: m.JavaIdePanel }))
);

const PartStudioWorkspace = React.lazy(() =>
  import('./components/cad/PartStudioWorkspace').then((m) => ({ default: m.PartStudioWorkspace }))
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
        <div className="w-full h-full flex items-center justify-center bg-[var(--bg-canvas)] p-6 font-mono text-xs text-red-500">
          <div className="max-w-md border border-red-500/40 bg-[var(--surface)] rounded-xl p-4 space-y-2 shadow-lg">
            <div className="font-bold uppercase">3D Viewport Context Error</div>
            <p className="text-[var(--text-secondary)]">{this.state.error.message}</p>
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
  const duplicateSelectedPart = useCadStore((s) => s.duplicateSelectedPart);

  const theme = useUiStore((s) => s.theme);
  const toggleCommandPalette = useUiStore((s) => s.toggleCommandPalette);

  // Attach global drive & gamepad controls (gated to Field/Code modes with no modal open)
  useEffect(() => {
    return sharedInputController.attach({
      isDriveModeActive: () => {
        const mode = useSimStore.getState().workspaceMode;
        const ui = useUiStore.getState();
        const modalOpen =
          ui.commandPaletteOpen ||
          ui.ftcToolsOpen ||
          ui.electronicsOpen ||
          ui.activeGuideTopic !== null;
        return !modalOpen && (mode === 'sim' || mode === 'code');
      },
      onQuickReset: () => {
        resetMatch();
        toast.info('BIOBUZZ field reset', { duration: 1600 });
      },
      onToggleFieldCentric: () => {
        const nextIsFieldCentric = !useSimStore.getState().fieldCentric;
        toggleFieldCentric();
        toast.info(
          nextIsFieldCentric ? 'Switched to Field-Centric Drive' : 'Switched to Robot-Centric Drive',
          {
            description: nextIsFieldCentric
              ? 'W always drives toward the Rear Wall regardless of robot yaw.'
              : 'W drives toward the front of your robot chassis.',
            duration: 2400,
          }
        );
      },
      onGamepadCountChange: setConnectedGamepads,
    });
  }, [resetMatch, toggleFieldCentric, setConnectedGamepads]);

  // Global keyboard shortcuts (Ctrl+K Command Palette, Ctrl+Z/Y/D & Delete in CAD)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      const el = target instanceof Element ? target : null;
      const inEditable =
        el !== null &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          (el as HTMLElement).isContentEditable ||
          Boolean(el.closest('.monaco-editor')));

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggleCommandPalette();
        return;
      }

      if (inEditable) return;

      if (workspaceMode === 'cad') {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          redo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
          e.preventDefault();
          duplicateSelectedPart();
          toast.success('Duplicated selected part', { duration: 1500 });
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          deleteSelectedPart();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspaceMode, undo, redo, deleteSelectedPart, duplicateSelectedPart, toggleCommandPalette]);

  return (
    <Tooltip.Provider delayDuration={240} skipDelayDuration={120}>
      <div className="h-screen w-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden transition-colors duration-200">
        <TopBar />

        <main className="flex-1 min-h-0 flex relative overflow-hidden">
          {workspaceMode === 'studio' ? (
            <Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center font-mono text-xs text-[var(--text-secondary)]">
                  Loading Parametric 3D Part Studio (CSG Kernel)...
                </div>
              }
            >
              <PartStudioWorkspace />
            </Suspense>
          ) : (
            <>
              {/* Split IDE Panel in Code & PID mode */}
              {workspaceMode === 'code' && (
                <Suspense
                  fallback={
                    <div className="w-[52%] min-w-[440px] max-w-[820px] shrink-0 bg-[var(--surface)] border-r border-[var(--border-subtle)] flex items-center justify-center font-mono text-xs text-[var(--text-secondary)]">
                      Loading FTC Java IDE &amp; Compiler...
                    </div>
                  }
                >
                  <JavaIdePanel />
                </Suspense>
              )}

              {/* Full-Bleed 3D CAD / BIOBUZZ Viewport with Collapsible Floating Sidebars */}
              <div className="flex-1 min-w-0 h-full relative">
                <ViewportErrorBoundary>
                  <SceneViewport />
                </ViewportErrorBoundary>

                {workspaceMode === 'cad' && <LoadoutPanel />}
                {workspaceMode === 'cad' && <InspectorPanel />}
                {workspaceMode === 'path' && <PathPlannerPanel />}

                {workspaceMode === 'sim' && <SimHud />}
                {(workspaceMode === 'sim' || workspaceMode === 'code') && <LimelightPip />}
              </div>
            </>
          )}
        </main>

        <StatusBar />

        {/* Global Studio Dialogs & Command Palette */}
        <ElectronicsPanel />
        <AnimatedGuidesModal />
        <FtcToolsDialog />
        <CommandPalette />

        <Toaster
          position="bottom-center"
          theme={theme}
          richColors
          toastOptions={{
            style: {
              fontSize: '12px',
            },
          }}
        />
      </div>
    </Tooltip.Provider>
  );
};

export default App;
