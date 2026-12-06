import React from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'motion/react';
import { CaretLeft, CaretRight, X } from '@phosphor-icons/react';

/**
 * Accessible Radix UI Tooltip with crisp studio styling and optional keyboard shortcut badge.
 */
export const StudioTooltip: React.FC<{
  content: React.ReactNode;
  shortcut?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  children: React.ReactNode;
}> = ({ content, shortcut, side = 'bottom', children }) => (
  <Tooltip.Root delayDuration={240}>
    <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Content
        side={side}
        sideOffset={6}
        className="z-50 px-2.5 py-1.5 rounded-lg studio-glass text-[11px] font-medium text-[var(--text-primary)] flex items-center gap-2 max-w-[260px] select-none animate-in fade-in-0 zoom-in-95"
      >
        <span>{content}</span>
        {shortcut && <kbd className="kbd-badge">{shortcut}</kbd>}
        <Tooltip.Arrow className="fill-[var(--surface)]" />
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>
);

/**
 * Animated Collapsible Floating Sidebar (Plasticity / Spline / Shapr3D pattern).
 * Smoothly slides in/out with spring physics and pins a floating expand/minimize pill handle
 * so the 3D viewport can expand to full canvas width at any time.
 */
export const FloatingSidebar: React.FC<{
  side: 'left' | 'right';
  open: boolean;
  onToggle: () => void;
  width?: number;
  title?: string;
  children: React.ReactNode;
}> = ({ side, open, onToggle, width = 312, title, children }) => {
  const isLeft = side === 'left';

  return (
    <div
      className={`pointer-events-none absolute top-3 bottom-3 z-20 flex items-start ${
        isLeft ? 'left-3 flex-row' : 'right-3 flex-row-reverse'
      }`}
    >
      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            key={`${side}-sidebar`}
            initial={{ x: isLeft ? -width - 16 : width + 16, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: isLeft ? -width - 16 : width + 16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.8 }}
            style={{ width }}
            className="pointer-events-auto h-full rounded-xl studio-glass flex flex-col overflow-hidden"
          >
            {children}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Animated Floating Collapse / Expand Pill Handle */}
      <StudioTooltip
        content={open ? `Minimize ${title ?? 'panel'}` : `Expand ${title ?? 'panel'}`}
        side={isLeft ? 'right' : 'left'}
      >
        <motion.button
          layout
          onClick={onToggle}
          aria-label={open ? `Minimize ${title ?? side} sidebar` : `Expand ${title ?? side} sidebar`}
          className={`pointer-events-auto mt-3 h-10 w-6 rounded-lg studio-glass flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors ${
            open ? (isLeft ? 'ml-1.5' : 'mr-1.5') : ''
          }`}
        >
          {isLeft ? (
            open ? <CaretLeft size={14} weight="bold" /> : <CaretRight size={14} weight="bold" />
          ) : open ? (
            <CaretRight size={14} weight="bold" />
          ) : (
            <CaretLeft size={14} weight="bold" />
          )}
        </motion.button>
      </StudioTooltip>
    </div>
  );
};

/**
 * Accessible Radix Dialog with Motion spring entrance & backdrop blur.
 */
export const StudioDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onOpenChange, title, subtitle, icon, maxWidthClass = 'max-w-2xl', children }) => (
  <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <AnimatePresence>
      {open && (
        <Dialog.Portal forceMount>
          <Dialog.Overlay asChild>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm"
            />
          </Dialog.Overlay>
          <Dialog.Content asChild>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                className={`pointer-events-auto w-full ${maxWidthClass} max-h-[86vh] rounded-2xl studio-panel shadow-2xl flex flex-col overflow-hidden`}
              >
                <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {icon && (
                      <div className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                        {icon}
                      </div>
                    )}
                    <div className="min-w-0">
                      <Dialog.Title className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {title}
                      </Dialog.Title>
                      {subtitle && (
                        <Dialog.Description className="text-xs text-[var(--text-secondary)] truncate">
                          {subtitle}
                        </Dialog.Description>
                      )}
                    </div>
                  </div>
                  <Dialog.Close asChild>
                    <button
                      aria-label="Close dialog"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
                    >
                      <X size={16} weight="bold" />
                    </button>
                  </Dialog.Close>
                </div>
                <div className="flex-1 overflow-y-auto p-5">{children}</div>
              </motion.div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      )}
    </AnimatePresence>
  </Dialog.Root>
);
