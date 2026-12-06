import { create } from 'zustand';

export type ThemeMode = 'dark' | 'light';
export type GraphicsQuality = 'high' | 'balanced' | 'performance';

export type GuideTopicId =
  | 'drive_modes'
  | 'controls'
  | 'limelight'
  | 'biobuzz_rules'
  | 'credits';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = window.localStorage.getItem('18cubed-theme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function getInitialGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'high';
  try {
    const stored = window.localStorage.getItem('18cubed-graphics-quality');
    if (stored === 'high' || stored === 'balanced' || stored === 'performance') return stored;
  } catch {
    // ignore storage errors
  }
  return 'high';
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('light', theme === 'light');
  root.dataset.theme = theme;
}

const initialTheme = getInitialTheme();
applyThemeToDom(initialTheme);
const initialGraphicsQuality = getInitialGraphicsQuality();

export interface UiState {
  theme: ThemeMode;
  graphicsQuality: GraphicsQuality;
  lowFpsPromptDismissed: boolean;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  activeGuideTopic: GuideTopicId | null;
  commandPaletteOpen: boolean;
  ftcToolsOpen: boolean;
  electronicsOpen: boolean;
  hasSeenDriveHint: boolean;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  cycleGraphicsQuality: () => void;
  dismissLowFpsPrompt: () => void;
  setLeftSidebarOpen: (open: boolean) => void;
  toggleLeftSidebar: () => void;
  setRightSidebarOpen: (open: boolean) => void;
  toggleRightSidebar: () => void;
  openGuide: (topic: GuideTopicId) => void;
  closeGuide: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleCommandPalette: () => void;
  setFtcToolsOpen: (open: boolean) => void;
  setElectronicsOpen: (open: boolean) => void;
  markDriveHintSeen: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  theme: initialTheme,
  graphicsQuality: initialGraphicsQuality,
  lowFpsPromptDismissed: false,
  leftSidebarOpen: true,
  rightSidebarOpen: true,
  activeGuideTopic: null,
  commandPaletteOpen: false,
  ftcToolsOpen: false,
  electronicsOpen: false,
  hasSeenDriveHint: false,

  setTheme: (theme) => {
    applyThemeToDom(theme);
    try {
      window.localStorage.setItem('18cubed-theme', theme);
    } catch {
      // ignore
    }
    set({ theme });
  },
  toggleTheme: () =>
    set((s) => {
      const next: ThemeMode = s.theme === 'dark' ? 'light' : 'dark';
      applyThemeToDom(next);
      try {
        window.localStorage.setItem('18cubed-theme', next);
      } catch {
        // ignore
      }
      return { theme: next };
    }),
  setGraphicsQuality: (graphicsQuality) => {
    try {
      window.localStorage.setItem('18cubed-graphics-quality', graphicsQuality);
    } catch {
      // ignore
    }
    set({ graphicsQuality });
  },
  cycleGraphicsQuality: () =>
    set((s) => {
      const order: GraphicsQuality[] = ['high', 'balanced', 'performance'];
      const next = order[(order.indexOf(s.graphicsQuality) + 1) % order.length];
      try {
        window.localStorage.setItem('18cubed-graphics-quality', next);
      } catch {
        // ignore
      }
      return { graphicsQuality: next };
    }),
  dismissLowFpsPrompt: () => set({ lowFpsPromptDismissed: true }),
  setLeftSidebarOpen: (leftSidebarOpen) => set({ leftSidebarOpen }),
  toggleLeftSidebar: () => set((s) => ({ leftSidebarOpen: !s.leftSidebarOpen })),
  setRightSidebarOpen: (rightSidebarOpen) => set({ rightSidebarOpen }),
  toggleRightSidebar: () => set((s) => ({ rightSidebarOpen: !s.rightSidebarOpen })),
  openGuide: (activeGuideTopic) => set({ activeGuideTopic }),
  closeGuide: () => set({ activeGuideTopic: null }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  toggleCommandPalette: () => set((s) => ({ commandPaletteOpen: !s.commandPaletteOpen })),
  setFtcToolsOpen: (ftcToolsOpen) => set({ ftcToolsOpen }),
  setElectronicsOpen: (electronicsOpen) => set({ electronicsOpen }),
  markDriveHintSeen: () => set({ hasSeenDriveHint: true }),
}));
