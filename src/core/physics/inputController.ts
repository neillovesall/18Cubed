import type { EmulatorSensorSnapshot } from '../../types/java';
import type { RobotControlInput } from '../../types/simulation';
import { simRuntimeBus } from '../../store/useSimStore';

/**
 * Tracks keyboard (WASD + Space + Shift + Q/E + J/L + I/K) and dual HTML5 Gamepads
 * (PS4/PS5/Xbox controllers mapped to FTC gamepad1 & gamepad2).
 */
export class InputController {
  private keys = new Set<string>();
  private intakeLatched = false;
  private onQuickReset?: () => void;
  private onToggleFieldCentric?: () => void;
  private onGamepadCountChange?: (count: number) => void;
  private isDriveModeActive?: () => boolean;
  private lastGamepadCount = 0;

  attach(callbacks: {
    onQuickReset: () => void;
    onToggleFieldCentric: () => void;
    onGamepadCountChange: (count: number) => void;
    isDriveModeActive?: () => boolean;
  }): () => void {
    this.onQuickReset = callbacks.onQuickReset;
    this.onToggleFieldCentric = callbacks.onToggleFieldCentric;
    this.onGamepadCountChange = callbacks.onGamepadCountChange;
    this.isDriveModeActive = callbacks.isDriveModeActive;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      const el = target instanceof Element ? target : null;
      // Do not hijack typing inside Monaco Editor, inputs, or textareas
      if (
        el !== null &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          (el as HTMLElement).isContentEditable ||
          Boolean(el.closest('.monaco-editor')))
      ) {
        return;
      }

      // Only capture field-drive shortcuts when the user is actually in Field/Code mode with no modal open
      if (this.isDriveModeActive && !this.isDriveModeActive()) {
        return;
      }

      const code = e.code;
      if (code === 'Space') {
        e.preventDefault();
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        if (!this.keys.has(code)) {
          this.intakeLatched = !this.intakeLatched;
        }
      }
      if (code === 'KeyR' && !e.ctrlKey && !e.metaKey) {
        this.onQuickReset?.();
      }
      if (code === 'KeyF' && !e.ctrlKey && !e.metaKey) {
        this.onToggleFieldCentric?.();
      }
      this.keys.add(code);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const handleBlur = () => {
      this.keys.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }

  private deadzone(v: number, dz = 0.09): number {
    return Math.abs(v) < dz ? 0 : v;
  }

  readGamepads(): {
    gp1: EmulatorSensorSnapshot['gamepad1'];
    gp2: EmulatorSensorSnapshot['gamepad2'];
  } {
    const empty = {
      left_stick_x: 0,
      left_stick_y: 0,
      right_stick_x: 0,
      right_stick_y: 0,
      left_trigger: 0,
      right_trigger: 0,
      a: false,
      b: false,
      x: false,
      y: false,
      left_bumper: false,
      right_bumper: false,
      dpad_up: false,
      dpad_down: false,
      dpad_left: false,
      dpad_right: false,
    };

    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      return { gp1: { ...empty }, gp2: { ...empty } };
    }

    const pads = Array.from(navigator.getGamepads()).filter((g): g is Gamepad => g !== null);
    if (pads.length !== this.lastGamepadCount) {
      this.lastGamepadCount = pads.length;
      this.onGamepadCountChange?.(pads.length);
    }

    const mapPad = (g?: Gamepad) => {
      if (!g) return { ...empty };
      return {
        left_stick_x: this.deadzone(g.axes[0] ?? 0),
        left_stick_y: this.deadzone(g.axes[1] ?? 0),
        right_stick_x: this.deadzone(g.axes[2] ?? 0),
        right_stick_y: this.deadzone(g.axes[3] ?? 0),
        left_trigger: g.buttons[6]?.value ?? 0,
        right_trigger: g.buttons[7]?.value ?? 0,
        a: Boolean(g.buttons[0]?.pressed),
        b: Boolean(g.buttons[1]?.pressed),
        x: Boolean(g.buttons[2]?.pressed),
        y: Boolean(g.buttons[3]?.pressed),
        left_bumper: Boolean(g.buttons[4]?.pressed),
        right_bumper: Boolean(g.buttons[5]?.pressed),
        dpad_up: Boolean(g.buttons[12]?.pressed),
        dpad_down: Boolean(g.buttons[13]?.pressed),
        dpad_left: Boolean(g.buttons[14]?.pressed),
        dpad_right: Boolean(g.buttons[15]?.pressed),
      };
    };

    const gp1 = mapPad(pads[0]);
    const gp2 = mapPad(pads[1]);

    // Also mirror keyboard WASD/Space/Shift into virtual gamepad1 when no physical pad is moved
    // so Java TeleOp OpModes work immediately with keyboard!
    if (pads.length === 0) {
      const fwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
      const str = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
      const rot = (this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0);
      gp1.left_stick_y = -fwd;
      gp1.left_stick_x = str;
      gp1.right_stick_x = rot;
      gp1.left_bumper = this.intakeLatched;
      gp1.right_trigger = this.keys.has('Space') ? 1.0 : 0;
      gp1.a = this.keys.has('Space');
      gp2.right_stick_x = (this.keys.has('KeyL') ? 1 : 0) - (this.keys.has('KeyJ') ? 1 : 0);
    }

    return { gp1, gp2 };
  }

  sampleControlInput(fieldCentric: boolean): RobotControlInput {
    // If Java OpMode worker is actively running, blend/use Java motor commands!
    if (simRuntimeBus.workerActive && simRuntimeBus.workerCommands) {
      const cmd = simRuntimeBus.workerCommands;
      const fl = cmd.motors.frontLeft?.power ?? 0;
      const fr = cmd.motors.frontRight?.power ?? 0;
      const bl = cmd.motors.backLeft?.power ?? 0;
      const br = cmd.motors.backRight?.power ?? 0;

      // Inverse Mecanum kinematics from 4 motor powers
      const forward = Math.max(-1, Math.min(1, (fl + fr + bl + br) / 4));
      const strafe = Math.max(-1, Math.min(1, (fl - fr - bl + br) / 4));
      const turn = Math.max(-1, Math.min(1, (fl - fr + bl - br) / 4));

      const fwTps = cmd.motors.flywheel?.velocityTps ?? 0;
      const fwPower = cmd.motors.flywheel?.power ?? 0;
      const fwTargetRpm = fwTps > 0 ? (fwTps / 28) * 60 : fwPower * 4200;

      return {
        forward,
        strafe,
        turn,
        turretPower: cmd.motors.turret?.power ?? 0,
        slidesPower: cmd.motors.slides?.power ?? 0,
        intakeActive: Boolean(cmd.intakeActive || (cmd.motors.intake?.power ?? 0) > 0.1),
        indexerPower: cmd.crServos.indexer ?? 0,
        flywheelTargetRpm: Math.min(5600, fwTargetRpm),
        fireRequested: Boolean(cmd.fireShooter || fwTargetRpm > 2200),
        fieldCentric: false, // Java OpMode already outputs wheel powers in robot frame
      };
    }

    const { gp1, gp2 } = this.readGamepads();

    const kbFwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const kbStrafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const kbTurn = (this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0);
    const kbTurret = (this.keys.has('KeyL') ? 1 : 0) - (this.keys.has('KeyJ') ? 1 : 0);
    const kbSlides = (this.keys.has('KeyI') ? 1 : 0) - (this.keys.has('KeyK') ? 1 : 0);

    const spaceHeld = this.keys.has('Space');
    const shootTrigger = spaceHeld || gp1.right_trigger > 0.25 || gp2.right_trigger > 0.25;
    const intakeActive = this.intakeLatched || gp1.left_bumper || gp2.left_bumper;

    return {
      forward: Math.max(-1, Math.min(1, kbFwd || -gp1.left_stick_y)),
      strafe: Math.max(-1, Math.min(1, kbStrafe || gp1.left_stick_x)),
      turn: Math.max(-1, Math.min(1, kbTurn || gp1.right_stick_x)),
      turretPower: Math.max(-1, Math.min(1, kbTurret || gp2.right_stick_x)),
      slidesPower: Math.max(-1, Math.min(1, kbSlides || -gp2.left_stick_y)),
      intakeActive,
      indexerPower: shootTrigger ? 1.0 : intakeActive ? 0.45 : 0,
      flywheelTargetRpm: shootTrigger ? 3950 : 1200,
      fireRequested: shootTrigger,
      fieldCentric,
    };
  }
}

export const sharedInputController = new InputController();
