import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Compass,
  GameController,
  Camera,
  Trophy,
  Heart,
  ArrowUp,
  ArrowRight,
  ArrowSquareOut,
} from '@phosphor-icons/react';
import { StudioDialog } from '../ui/UiPrimitives';
import { useUiStore, type GuideTopicId } from '../../store/useUiStore';
import { useSimStore } from '../../store/useSimStore';
import { OPEN_SOURCE_CREDITS } from '../../data/ftcRules';

const TOPICS: { id: GuideTopicId; label: string; icon: React.ReactNode }[] = [
  { id: 'drive_modes', label: 'Field vs Robot Centric', icon: <Compass size={15} weight="duotone" /> },
  { id: 'controls', label: 'Controls', icon: <GameController size={15} weight="duotone" /> },
  { id: 'limelight', label: 'Limelight 3A', icon: <Camera size={15} weight="duotone" /> },
  { id: 'biobuzz_rules', label: 'BIOBUZZ Rules', icon: <Trophy size={15} weight="duotone" /> },
  { id: 'credits', label: 'Open-Source Credits', icon: <Heart size={15} weight="duotone" /> },
];

/** Interactive animated visualization contrasting Field-Centric vs Robot-Centric when pressing W */
const DriveModeVisualizer: React.FC = () => {
  const [demoMode, setDemoMode] = useState<'field' | 'robot'>('field');
  const fieldCentric = useSimStore((s) => s.fieldCentric);
  const toggleFieldCentric = useSimStore((s) => s.toggleFieldCentric);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex rounded-lg p-1 bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
          <button
            onClick={() => setDemoMode('field')}
            className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              demoMode === 'field'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Field-Centric (Recommended)
          </button>
          <button
            onClick={() => setDemoMode('robot')}
            className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              demoMode === 'robot'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Robot-Centric
          </button>
        </div>

        <button onClick={toggleFieldCentric} className="studio-btn text-xs">
          Current Sim Mode:{' '}
          <span className="font-semibold text-[var(--accent)]">
            {fieldCentric ? 'Field-Centric' : 'Robot-Centric'}
          </span>{' '}
          (Click or press <kbd className="kbd-badge">F</kbd>)
        </button>
      </div>

      {/* Animated Interactive Arena Diagram */}
      <div className="relative h-56 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] overflow-hidden flex items-center justify-center">
        {/* Field grid lines */}
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--border-strong) 1px, transparent 1px), linear-gradient(to bottom, var(--border-strong) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        <div className="absolute top-2.5 left-3 text-[11px] font-mono text-[var(--text-muted)]">
          REAR WALL (UP / PRESSING W)
        </div>
        <div className="absolute bottom-2.5 left-3 text-[11px] font-mono text-[var(--text-muted)]">
          AUDIENCE SIDE (DRIVER VIEW)
        </div>

        {/* Animated Robot Chassis rotated 90° clockwise (intake facing RIGHT) */}
        <motion.div
          key={demoMode}
          initial={{ x: -30, y: 20 }}
          animate={
            demoMode === 'field'
              ? { x: -30, y: [26, -34, 26] }
              : { x: [-48, 48, -48], y: 12 }
          }
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
          className="relative w-16 h-16 rounded-xl bg-[var(--surface)] border-2 border-[var(--accent)] shadow-lg flex items-center justify-center"
        >
          {/* Intake Nose on RIGHT side (robot rotated 90° CW) */}
          <div className="absolute -right-2 top-2 bottom-2 w-2.5 rounded-r bg-emerald-500" />
          <span className="text-[10px] font-mono font-bold text-[var(--text-primary)]">BOT</span>
          {/* Direction of motion arrow when pressing W */}
          <div
            className={`absolute flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent)] text-white shadow whitespace-nowrap ${
              demoMode === 'field' ? '-top-8 left-1/2 -translate-x-1/2' : 'left-20 top-1/2 -translate-y-1/2'
            }`}
          >
            {demoMode === 'field' ? <ArrowUp size={12} weight="bold" /> : <ArrowRight size={12} weight="bold" />}
            Pressing W
          </div>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="studio-card p-3.5 space-y-1">
          <div className="font-semibold text-[var(--text-primary)]">Field-Centric (IMU Heading)</div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Pressing <kbd className="kbd-badge">W</kbd> ALWAYS drives away from the driver station toward the rear wall, even if the robot spun 90° or 180°. Uses the Control Hub IMU yaw angle.
          </p>
        </div>
        <div className="studio-card p-3.5 space-y-1">
          <div className="font-semibold text-[var(--text-primary)]">Robot-Centric (Local Frame)</div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Pressing <kbd className="kbd-badge">W</kbd> ALWAYS drives straight out of the robot&apos;s front green intake roller, regardless of where the robot is pointing on the field.
          </p>
        </div>
      </div>
    </div>
  );
};

export const AnimatedGuidesModal: React.FC = () => {
  const activeTopic = useUiStore((s) => s.activeGuideTopic);
  const openGuide = useUiStore((s) => s.openGuide);
  const closeGuide = useUiStore((s) => s.closeGuide);

  const current = activeTopic ?? 'drive_modes';

  return (
    <StudioDialog
      open={activeTopic !== null}
      onOpenChange={(open) => {
        if (!open) closeGuide();
      }}
      title="Interactive Field & Robotics Guide"
      subtitle="Clear visual references for drive kinematics, Limelight 3A, BIOBUZZ rules, and open-source credits"
      icon={<Compass size={18} weight="duotone" />}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Topic Pills */}
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
          {TOPICS.map((t) => {
            const active = current === t.id;
            return (
              <button
                key={t.id}
                onClick={() => openGuide(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* 1. Field vs Robot Centric */}
        {current === 'drive_modes' && <DriveModeVisualizer />}

        {/* 2. Controls Sheet */}
        {current === 'controls' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="studio-card p-4 space-y-2.5">
              <div className="font-semibold text-[var(--text-primary)]">Keyboard Controls</div>
              <div className="space-y-2 text-[var(--text-secondary)]">
                {[
                  ['W / A / S / D', 'Drive & Mecanum/Swerve Strafe'],
                  ['Q / E', 'Rotate Chassis Left / Right'],
                  ['J / L', 'Aim Rotating Turret Left / Right'],
                  ['I / K', 'Raise / Lower Linear Slides'],
                  ['Shift', 'Toggle Active Intake Roller ON/OFF'],
                  ['Space', 'Spin Up Flywheel & Shoot'],
                  ['F', 'Toggle Field-Centric / Robot-Centric'],
                  ['R', 'Reset BIOBUZZ Field & Robot'],
                  ['Ctrl + K', 'Open Command Palette'],
                ].map(([k, desc]) => (
                  <div key={k} className="flex items-center justify-between gap-2">
                    <span>{desc}</span>
                    <kbd className="kbd-badge shrink-0">{k}</kbd>
                  </div>
                ))}
              </div>
            </div>

            <div className="studio-card p-4 space-y-2.5">
              <div className="font-semibold text-[var(--text-primary)]">
                USB / Bluetooth Controllers (HTML5 Gamepad API)
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Plug in up to two real PS4, PS5, Xbox, or Logitech F310 controllers. They bind directly to <code className="text-[var(--accent)]">gamepad1</code> and <code className="text-[var(--accent)]">gamepad2</code> in both manual play and Java OpModes.
              </p>
              <div className="space-y-2 text-[var(--text-secondary)] pt-1">
                {[
                  ['GP1 Left Stick', 'Drive Forward / Strafe'],
                  ['GP1 Right Stick X', 'Rotate Chassis'],
                  ['GP1 Left Bumper', 'Active Intake'],
                  ['GP1 Right Trigger / A', 'Spin Flywheel & Shoot'],
                  ['GP2 Right Stick X', 'Aim Turret'],
                  ['GP2 Left Stick Y', 'Linear Slides Elevator'],
                ].map(([k, desc]) => (
                  <div key={k} className="flex items-center justify-between gap-2">
                    <span>{desc}</span>
                    <kbd className="kbd-badge shrink-0">{k}</kbd>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3. Limelight 3A Calibration */}
        {current === 'limelight' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="studio-card p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Official Optical FOV</div>
                <div className="text-base font-bold font-mono text-[var(--text-primary)] mt-0.5">
                  54.5° H × 42.0° V
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                  OV5647 sensor @ 90 FPS (tx: ±27.25°, ty: ±21.0°)
                </div>
              </div>
              <div className="studio-card p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Sign Conventions</div>
                <div className="text-base font-bold font-mono text-emerald-500 mt-0.5">
                  +tx Right · +ty Up
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Matches real Limelight NetworkTables &amp; FTC SDK
                </div>
              </div>
              <div className="studio-card p-3">
                <div className="text-[11px] text-[var(--text-muted)]">BIOBUZZ AprilTags</div>
                <div className="text-base font-bold font-mono text-[var(--accent)] mt-0.5">
                  IDs 30–45 (36h11)
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                  3.25&quot; 4-tag clusters mounted under HIVE cells
                </div>
              </div>
            </div>
            <div className="studio-card p-4 space-y-2 text-[var(--text-secondary)] leading-relaxed">
              <div className="font-semibold text-[var(--text-primary)]">Why Pitch Calibration Matters</div>
              <p>
                BIOBUZZ&apos;s AprilTag clusters sit high on the HIVE cells (~42&quot;–50&quot; off the carpet). If your Limelight 3A is mounted level (0° pitch), elevated tags fall outside the 42° vertical FOV when driving close. Tilt the camera up (+12° to +22°) using the calibration sliders right inside the Limelight PiP HUD or by rotating the Limelight part in CAD.
              </p>
              <p>
                MegaTag BotPose only reports a lock when at least one fiducial tag is inside the calibrated FOV frustum.
              </p>
            </div>
          </div>
        )}

        {/* 4. BIOBUZZ 2026-2027 Official Rules */}
        {current === 'biobuzz_rules' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                ['HIVE TIP', '+20 pts', '8 Pollen or 3 Nectar + 3 Pollen'],
                ['FLOWER Bottom Nectar', '+5 pts', 'Unlocks at 1:00 left in TeleOp'],
                ['Owned FLOWER Piece', '+2 pts', 'Top-most Nectar owns the Flower'],
                ['GARDEN Piece', '+1 pt', 'Corner tape zone at match end'],
              ].map(([t, pts, sub]) => (
                <div key={t} className="studio-card p-3">
                  <div className="text-[11px] text-[var(--text-muted)]">{t}</div>
                  <div className="text-lg font-bold font-mono text-[var(--accent)]">{pts}</div>
                  <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">{sub}</div>
                </div>
              ))}
            </div>
            <div className="studio-card p-4 space-y-1.5 text-[var(--text-secondary)]">
              <div className="font-semibold text-[var(--text-primary)]">Official CAD Field &amp; Game Piece Specs</div>
              <ul className="list-disc pl-4 space-y-1">
                <li><strong>Match Timing:</strong> 0:30 Autonomous + 0:08 Transition + 2:00 TeleOp (Flowers unlock at 1:00 left).</li>
                <li><strong>Dual Alliance HIVEs:</strong> Pivoting bi-stable trays at ±12.75&quot; X, 43.95&quot; height, snapping ±30° (mouth height 53.4&quot;–65.5&quot;).</li>
                <li><strong>40 POLLEN (am-5851):</strong> 2.8&quot; (71.1 mm) yellow perforated Gopher balls, 24.9 g each.</li>
                <li><strong>16 NECTAR (am-5852):</strong> 3.6&quot; (91.4 mm) red/blue perforated Gopher balls, 41.3 g each.</li>
                <li><strong>Ranking Points:</strong> Swarm RP (16 Leave+Park pts), Pollinator 1 (4 Tips), Pollinator 2 (7 Tips).</li>
              </ul>
            </div>
          </div>
        )}

        {/* 5. Open-Source Credits & Licenses */}
        {current === 'credits' && (
          <div className="space-y-2.5 text-xs">
            <p className="text-[var(--text-secondary)]">
              18Cubed builds directly on open-source CAD kernels, physics engines, Java parsers, UI libraries, and community FTC field assets. Every upstream dependency and asset is credited below:
            </p>
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {OPEN_SOURCE_CREDITS.map((c) => (
                <div
                  key={c.name}
                  className="studio-card p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--text-primary)]">{c.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-mono text-[10px] font-semibold">
                        {c.license}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">{c.category}</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{c.usage}</p>
                    {c.notice && (
                      <p className="text-[10px] font-mono text-[var(--warning)] mt-1">{c.notice}</p>
                    )}
                  </div>
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="studio-btn !p-1.5 shrink-0"
                    title={`Open ${c.name}`}
                  >
                    <ArrowSquareOut size={14} />
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </StudioDialog>
  );
};
