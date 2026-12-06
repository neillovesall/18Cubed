export type PidMechanismId = 'flywheel' | 'turret' | 'slides' | 'heading';

export interface PidGains {
  kP: number;
  kI: number;
  kD: number;
  /** Feedforward: velocity kF for flywheel, static friction kS for turret, gravity kG for slides */
  kF: number;
  setpoint: number;
}

export interface PidSamplePoint {
  timeS: number;
  setpoint: number;
  actual: number;
  output: number; // -1..1 motor power
}

export interface PidResponseMetrics {
  points: PidSamplePoint[];
  riseTimeMs: number | null;
  overshootPct: number;
  settlingTimeMs: number | null;
  steadyStateError: number;
  unit: string;
}

export interface PidMechanismSpec {
  id: PidMechanismId;
  label: string;
  unit: string;
  ffLabel: string;
  ffHint: string;
  minSetpoint: number;
  maxSetpoint: number;
  defaultGains: PidGains;
  maxRange: { kP: number; kI: number; kD: number; kF: number };
}

export const PID_MECHANISM_SPECS: Record<PidMechanismId, PidMechanismSpec> = {
  flywheel: {
    id: 'flywheel',
    label: 'Flywheel Velocity (PIDF)',
    unit: 'RPM',
    ffLabel: 'kF (Vel FF)',
    ffHint: 'Baseline motor power per RPM (1 / 6000 RPM ≈ 0.000175). Eliminates steady-state droop.',
    minSetpoint: 1500,
    maxSetpoint: 5500,
    defaultGains: { kP: 0.00045, kI: 0.00005, kD: 0.00001, kF: 0.000172, setpoint: 3900 },
    maxRange: { kP: 0.002, kI: 0.0005, kD: 0.0002, kF: 0.0003 },
  },
  turret: {
    id: 'turret',
    label: 'Turret Angle (PID + kS)',
    unit: 'deg',
    ffLabel: 'kS (Static FF)',
    ffHint: 'Static friction feedforward to overcome gear backlash deadband near 0° error.',
    minSetpoint: -140,
    maxSetpoint: 140,
    defaultGains: { kP: 0.022, kI: 0.002, kD: 0.0022, kF: 0.04, setpoint: 90 },
    maxRange: { kP: 0.08, kI: 0.02, kD: 0.012, kF: 0.20 },
  },
  slides: {
    id: 'slides',
    label: 'Linear Slides Elevator (PID + kG)',
    unit: 'in',
    ffLabel: 'kG (Gravity FF)',
    ffHint: 'Constant upward motor power counteracting Viper slide + carriage gravity (~0.12).',
    minSetpoint: 5,
    maxSetpoint: 34,
    defaultGains: { kP: 0.11, kI: 0.005, kD: 0.009, kF: 0.12, setpoint: 22 },
    maxRange: { kP: 0.35, kI: 0.08, kD: 0.05, kF: 0.35 },
  },
  heading: {
    id: 'heading',
    label: 'Chassis Heading Turn (PID)',
    unit: 'deg',
    ffLabel: 'kS (Turn FF)',
    ffHint: 'Minimum turn power to break Mecanum carpet scrub friction.',
    minSetpoint: -180,
    maxSetpoint: 180,
    defaultGains: { kP: 0.018, kI: 0.001, kD: 0.0024, kF: 0.05, setpoint: 90 },
    maxRange: { kP: 0.06, kI: 0.015, kD: 0.015, kF: 0.25 },
  },
};

/**
 * Simulates a deterministic closed-loop step response at 100Hz (10ms FTC Lynx MANUAL loop)
 * with realistic motor voltage saturation, inertia, viscous damping, friction/gravity loads,
 * and anti-windup clamping so students see real overshoot, oscillation, and steady-state error.
 */
export function simulatePidStepResponse(
  mech: PidMechanismId,
  gains: PidGains,
  durationS = 2.0,
  loopMs = 10
): PidResponseMetrics {
  const dt = Math.max(0.002, loopMs / 1000);
  const steps = Math.floor(durationS / dt);
  const points: PidSamplePoint[] = [];

  let state = 0; // RPM (flywheel), deg (turret/heading), inches (slides)
  let vel = 0;
  let integral = 0;
  let lastError = gains.setpoint;

  // Apply realistic FTC step start at t = 0.08s so initial baseline is visible
  const stepStartS = 0.08;

  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const sp = t >= stepStartS ? gains.setpoint : 0;
    const error = sp - state;

    if (t >= stepStartS) {
      integral = Math.max(-5000, Math.min(5000, integral + error * dt));
    }
    const deriv = t >= stepStartS ? (error - lastError) / dt : 0;
    lastError = error;

    let ff = 0;
    if (mech === 'flywheel') {
      ff = gains.kF * sp;
    } else if (mech === 'slides') {
      ff = t >= stepStartS ? gains.kF : 0;
    } else {
      ff = Math.abs(error) > 0.35 ? Math.sign(error) * gains.kF : 0;
    }

    const rawOut = gains.kP * error + gains.kI * integral + gains.kD * deriv + ff;
    const output = Math.max(-1, Math.min(1, rawOut));

    points.push({
      timeS: Math.round(t * 1000) / 1000,
      setpoint: sp,
      actual: Math.round(state * 100) / 100,
      output: Math.round(output * 1000) / 1000,
    });

    // Electromechanical plant update (4 substeps for numerical stability)
    const subDt = dt / 4;
    for (let s = 0; s < 4; s++) {
      if (mech === 'flywheel') {
        // 1st-order inertial rotor: 6000 RPM motor + dual 96mm Gecko inertia + aerodynamic drag
        const motorTorqueRpmPerS = Math.max(0, output) * 8400;
        const backEmfDrag = state * 1.42;
        const ballDisturbance = t > 1.25 && t < 1.31 ? -4200 : 0; // simulate firing a Pollen at t=1.25s!
        const accel = motorTorqueRpmPerS - backEmfDrag + ballDisturbance;
        state = Math.max(0, state + accel * subDt);
      } else if (mech === 'turret') {
        // 2nd-order rotary inertia (deg/s^2) with static gear friction
        const driveAccel = output * 1850;
        const staticFric = Math.abs(vel) < 2 && Math.abs(output) < 0.03 ? 0 : Math.sign(vel) * 55;
        const damping = vel * 5.2;
        const accel = driveAccel - damping - staticFric;
        vel += accel * subDt;
        state = Math.max(-160, Math.min(160, state + vel * subDt));
      } else if (mech === 'slides') {
        // 2nd-order vertical Viper elevator with constant gravity load (-0.12 equivalent power)
        const netPower = output - 0.12;
        const accel = netPower * 165 - vel * 5.8;
        vel += accel * subDt;
        state = Math.max(0, Math.min(38, state + vel * subDt));
        if (state <= 0 && vel < 0) vel = 0;
      } else {
        // Chassis rotational dynamics (Mecanum scrub damping)
        const accel = output * 1150 - vel * 4.6;
        vel += accel * subDt;
        state += vel * subDt;
      }
    }
  }

  // Compute classic control-theory metrics
  const target = gains.setpoint;
  const absTarget = Math.max(1e-4, Math.abs(target));
  const dir = Math.sign(target) || 1;

  let t10: number | null = null;
  let t90: number | null = null;
  let peakVal = 0;

  for (const pt of points) {
    if (pt.timeS < stepStartS) continue;
    const progress = (pt.actual * dir) / absTarget;
    if (t10 === null && progress >= 0.1) t10 = pt.timeS;
    if (t90 === null && progress >= 0.9) t90 = pt.timeS;
    if (pt.actual * dir > peakVal) peakVal = pt.actual * dir;
  }

  const riseTimeMs = t10 !== null && t90 !== null ? Math.round((t90 - t10) * 1000) : null;
  const overshootPct =
    peakVal > absTarget ? Math.round(((peakVal - absTarget) / absTarget) * 1000) / 10 : 0;

  // Settling time: last time error leaves ±2% band (before flywheel firing disturbance at 1.25s)
  const settleHorizon = mech === 'flywheel' ? 1.22 : durationS;
  let lastOutsideS: number | null = null;
  for (const pt of points) {
    if (pt.timeS < stepStartS || pt.timeS > settleHorizon) continue;
    if (Math.abs(pt.actual - target) > absTarget * 0.025) {
      lastOutsideS = pt.timeS;
    }
  }
  const settlingTimeMs =
    lastOutsideS !== null && lastOutsideS < settleHorizon - 0.05
      ? Math.round((lastOutsideS - stepStartS) * 1000)
      : null;

  const evalIdx =
    mech === 'flywheel'
      ? Math.max(0, points.findIndex((p) => p.timeS >= 1.2) - 1)
      : points.length - 1;
  const steadyStateError =
    Math.round((target - (points[evalIdx]?.actual ?? 0)) * 100) / 100;

  return {
    points,
    riseTimeMs,
    overshootPct,
    settlingTimeMs,
    steadyStateError,
    unit: PID_MECHANISM_SPECS[mech].unit,
  };
}

/**
 * Generates clean, copy-ready FTC Java PIDF constants block.
 */
export function generatePidJavaSnippet(mech: PidMechanismId, gains: PidGains): string {
  if (mech === 'flywheel') {
    const fSdk = (gains.kF * 32767 * 60 / 28).toFixed(2);
    const pSdk = (gains.kP * 25000).toFixed(2);
    const iSdk = (gains.kI * 25000).toFixed(3);
    const dSdk = (gains.kD * 25000).toFixed(2);
    return `// FTC SDK DcMotorEx Velocity PIDF (28 CPR Flywheel @ ${gains.setpoint} RPM)
flywheel.setMode(DcMotor.RunMode.RUN_USING_ENCODER);
flywheel.setVelocityPIDFCoefficients(${pSdk}, ${iSdk}, ${dSdk}, ${fSdk});
flywheel.setVelocity(${Math.round((gains.setpoint / 60) * 28)}.0); // ticks/sec`;
  }
  const ffVar = mech === 'slides' ? 'kG' : 'kS';
  return `// FTC ${PID_MECHANISM_SPECS[mech].label} Constants
public static double kP = ${gains.kP};
public static double kI = ${gains.kI};
public static double kD = ${gains.kD};
public static double ${ffVar} = ${gains.kF};
public static double TARGET = ${gains.setpoint}; // ${PID_MECHANISM_SPECS[mech].unit}`;
}
