import { parse as parseJavaCst } from 'java-parser';
import type { JavaCompileReport, JavaDiagnostic } from '../../types/java';
import type { HardwareMapEntry } from '../../types/electronics';

/**
 * Valid FTC SDK & Pedro Pathing methods per Java class type (used for real static
 * compile-time method verification with typo suggestions!).
 */
const FTC_TYPE_METHODS: Record<string, string[]> = {
  DcMotor: [
    'setPower', 'getPower', 'setMode', 'getMode', 'setZeroPowerBehavior', 'getZeroPowerBehavior',
    'setTargetPosition', 'getTargetPosition', 'getCurrentPosition', 'isBusy', 'setDirection', 'getDirection',
    'setPowerFloat', 'getPowerFloat', 'close',
  ],
  DcMotorEx: [
    'setPower', 'getPower', 'setMode', 'getMode', 'setZeroPowerBehavior', 'getZeroPowerBehavior',
    'setTargetPosition', 'getTargetPosition', 'getCurrentPosition', 'isBusy', 'setDirection', 'getDirection',
    'setVelocity', 'getVelocity', 'setVelocityPIDFCoefficients', 'setPositionPIDFCoefficients',
    'setPIDFCoefficients', 'getPIDFCoefficients', 'getCurrent', 'getCurrentAlert', 'setCurrentAlert',
    'isOverCurrent', 'setTargetPositionTolerance', 'getTargetPositionTolerance', 'setMotorEnable', 'setMotorDisable',
    'isMotorEnabled', 'close',
  ],
  Servo: [
    'setPosition', 'getPosition', 'setDirection', 'getDirection', 'scaleRange', 'close',
  ],
  CRServo: [
    'setPower', 'getPower', 'setDirection', 'getDirection', 'close',
  ],
  IMU: [
    'initialize', 'resetYaw', 'getRobotYawPitchRollAngles', 'getRobotOrientation',
    'getRobotOrientationAsQuaternion', 'getRobotAngularVelocity', 'close',
  ],
  Limelight3A: [
    'start', 'stop', 'pause', 'pipelineSwitch', 'getLatestResult', 'getStatus',
    'updateRobotOrientation', 'updatePythonInputs', 'setPollRateHz', 'isConnected', 'isRunning', 'close',
  ],
  LLResult: [
    'isValid', 'getTx', 'getTy', 'getTa', 'getTxNC', 'getTyNC', 'getFiducialId',
    'getFiducialResults', 'getDetectorResults', 'getColorResults', 'getClassifierResults',
    'getBotpose', 'getBotpose_MT2', 'getBotposeAvgArea', 'getPipelineIndex', 'getPipelineType',
    'getTargetingLatency', 'getCaptureLatency', 'getStaleness',
    'getNeuralTx', 'getNeuralTy', 'getNeuralTa', 'getNeuralClass',
  ],
  GoBildaPinpointDriver: [
    'update', 'resetPosAndIMU', 'recalibrateIMU', 'setOffsets', 'setEncoderResolution',
    'setEncoderDirections', 'setPosition', 'getPosition', 'getPosX', 'getPosY', 'getHeading',
    'getVelX', 'getVelY', 'getHeadingVelocity', 'getDeviceStatus', 'getLoopTime', 'close',
  ],
  SparkFunOTOS: [
    'begin', 'calibrateImu', 'resetTracking', 'getPosition', 'setPosition', 'getVelocity',
    'getAcceleration', 'setLinearUnit', 'setAngularUnit', 'setOffset', 'setLinearScalar',
    'setAngularScalar', 'getVersionInfo', 'close',
  ],
  Follower: [
    'setStartingPose', 'setPose', 'getPose', 'followPath', 'holdPoint', 'update',
    'isBusy', 'breakFollowing', 'setMaxPower', 'getVelocity', 'getTotalHeading',
    'startTeleopDrive', 'setTeleOpMovementVectors', 'pathBuilder', 'drawOnDash',
  ],
  Pose: ['getX', 'getY', 'getHeading', 'setX', 'setY', 'setHeading', 'copy', 'add', 'minus'],
  ElapsedTime: ['reset', 'seconds', 'milliseconds', 'nanoseconds', 'time', 'startTime', 'toString'],
  PIDController: ['calculate', 'setPID', 'setP', 'setI', 'setD', 'reset', 'setTolerance', 'atSetPoint'],
  LynxModule: ['setBulkCachingMode', 'getBulkCachingMode', 'clearBulkCache', 'getInputVoltage', 'getCurrent'],
  Telemetry: ['addData', 'addLine', 'update', 'clear', 'clearAll', 'setAutoClear', 'setMsTransmissionInterval', 'speak'],
};

const HARDWARE_TYPE_COMPAT: Record<string, HardwareMapEntry['deviceType'][]> = {
  DcMotor: ['motor'],
  DcMotorEx: ['motor'],
  DcMotorSimple: ['motor'],
  Servo: ['servo'],
  CRServo: ['crservo', 'servo'],
  IMU: ['imu'],
  BNO055IMU: ['imu'],
  Limelight3A: ['camera'],
  GoBildaPinpointDriver: ['odometry'],
  SparkFunOTOS: ['odometry'],
  LynxModule: ['hub'],
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function suggestMethod(typo: string, validMethods: string[]): string | null {
  let best: string | null = null;
  let bestDist = Infinity;
  for (const m of validMethods) {
    const d = levenshtein(typo.toLowerCase(), m.toLowerCase());
    if (d < bestDist && d <= Math.max(2, Math.floor(m.length * 0.4))) {
      bestDist = d;
      best = m;
    }
  }
  return best;
}

/** Strips single-line and block comments while preserving line breaks so line numbers stay exact */
function stripJavaCommentsPreserveLines(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
}

function formatParserErrorMessage(rawMsg: string): string {
  const lines = rawMsg
    .replace(/^Error:\s*/i, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  // Chevrotain puts the actual "Expecting --> X <-- but found --> Y <--!" on line 2!
  const expectingLine = lines.find((l) => /expecting|redundant|unexpected|mismatched|not all input/i.test(l));
  if (expectingLine) {
    return expectingLine
      .replace(/-->\s*/g, '')
      .replace(/\s*<--/g, '')
      .slice(0, 220);
  }
  return (lines[0] ?? 'Java syntax error').replace(/^Sad sad panda,\s*/i, '').slice(0, 220);
}

/**
 * Real Java 17/21 Compiler & FTC Semantic Validator powered by `java-parser` (Chevrotain CST).
 *
 * Performs:
 * 1. Full Java 17/21 Concrete Syntax Tree (CST) lexing & parsing with exact line/column diagnostics.
 * 2. FTC OpMode structure verification (extends LinearOpMode / OpMode, runOpMode or init+loop).
 * 3. Static Java type-compatibility checks on variable initializers & duplicate local declarations.
 * 4. FTC SDK + Pedro Pathing method resolution on typed handles with "Did you mean?" hints.
 * 5. Live HardwareMap cross-validation (device existence AND type compatibility) against the CAD robot.
 * 6. Common FTC runtime pitfall warnings (missing telemetry.update(), unguarded while(true) loop).
 */
export function analyzeFtcJavaSource(
  source: string,
  robotHardwareEntries?: HardwareMapEntry[]
): JavaCompileReport {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const diagnostics: JavaDiagnostic[] = [];
  const referencedDevices: string[] = [];

  if (!source.trim()) {
    return {
      valid: false,
      className: null,
      opModeType: 'Unknown',
      diagnostics: [
        {
          severity: 'error',
          message: 'Source file is empty. Define a class extending LinearOpMode or OpMode.',
          line: 1,
          column: 1,
          source: 'ftc-semantic',
        },
      ],
      referencedDevices: [],
      parseTimeMs: 0,
    };
  }

  // 1. Full Java 17/21 Grammar Parse via Chevrotain `java-parser`
  let parsedOk = false;
  try {
    parseJavaCst(source);
    parsedOk = true;
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const lineMatch = rawMsg.match(/line:\s*(\d+)/i) ?? rawMsg.match(/at line (\d+)/i);
    const colMatch = rawMsg.match(/column:\s*(\d+)/i) ?? rawMsg.match(/col(?:umn)? (\d+)/i);
    const line = lineMatch ? Math.max(1, parseInt(lineMatch[1], 10)) : 1;
    const column = colMatch ? Math.max(1, parseInt(colMatch[1], 10)) : 1;

    diagnostics.push({
      severity: 'error',
      message: formatParserErrorMessage(rawMsg),
      line,
      column,
      endLine: line,
      endColumn: column + 8,
      source: 'java-parser',
    });
  }

  const cleanSource = stripJavaCommentsPreserveLines(source);
  const lines = cleanSource.split('\n');
  const findLineOf = (regex: RegExp): { line: number; col: number } => {
    for (let i = 0; i < lines.length; i++) {
      const m = regex.exec(lines[i]);
      if (m) return { line: i + 1, col: m.index + 1 };
    }
    return { line: 1, col: 1 };
  };

  // 2. FTC Structural & OpMode Semantic Checks
  const classMatch = cleanSource.match(/(?:public\s+)?class\s+(\w+)\s+extends\s+(LinearOpMode|OpMode)\b/);
  const className = classMatch?.[1] ?? null;
  const opModeType = (classMatch?.[2] as 'LinearOpMode' | 'OpMode') ?? 'Unknown';

  if (!classMatch) {
    const anyClass = findLineOf(/\bclass\s+\w+/);
    diagnostics.push({
      severity: 'error',
      message: 'FTC OpMode class must extend LinearOpMode or OpMode.',
      line: anyClass.line,
      column: anyClass.col,
      source: 'ftc-semantic',
    });
  } else {
    if (!/@(?:TeleOp|Autonomous)\b/.test(cleanSource)) {
      const pos = findLineOf(/\bclass\s+\w+/);
      diagnostics.push({
        severity: 'warning',
        message: 'Missing @TeleOp or @Autonomous annotation (required for FTC Driver Station menu).',
        line: pos.line,
        column: pos.col,
        source: 'ftc-semantic',
      });
    }

    if (opModeType === 'LinearOpMode' && !/\bvoid\s+runOpMode\s*\(\s*\)/.test(cleanSource)) {
      const pos = findLineOf(/\bclass\s+\w+/);
      diagnostics.push({
        severity: 'error',
        message: 'LinearOpMode subclass must override `public void runOpMode()`.',
        line: pos.line,
        column: pos.col,
        source: 'ftc-semantic',
      });
    }

    if (opModeType === 'OpMode') {
      if (!/\bvoid\s+init\s*\(\s*\)/.test(cleanSource)) {
        const pos = findLineOf(/\bclass\s+\w+/);
        diagnostics.push({
          severity: 'error',
          message: 'Iterative OpMode subclass must override `public void init()`.',
          line: pos.line,
          column: pos.col,
          source: 'ftc-semantic',
        });
      }
      if (!/\bvoid\s+loop\s*\(\s*\)/.test(cleanSource)) {
        const pos = findLineOf(/\bclass\s+\w+/);
        diagnostics.push({
          severity: 'error',
          message: 'Iterative OpMode subclass must override `public void loop()`.',
          line: pos.line,
          column: pos.col,
          source: 'ftc-semantic',
        });
      }
    }
  }

  // 3. Static Java Type Checking, Symbol Table & FTC SDK Method Verification
  const varTypes = new Map<string, string>([['telemetry', 'Telemetry']]);
  const declaredAtLine = new Map<string, number>();

  const knownTypeNames = [
    'double', 'float', 'int', 'long', 'short', 'byte', 'boolean', 'char', 'String',
    ...Object.keys(FTC_TYPE_METHODS),
  ];
  const varDeclRe = new RegExp(
    `(?:(?:public|private|protected|static|final)\\s+)*\\b(${knownTypeNames.join('|')})\\s+([A-Za-z_]\\w*)\\s*(?:=\\s*([^;]+))?;`,
    'g'
  );

  // Track brace depth to avoid flagging separate-branch local vars as duplicates
  let braceDepth = 0;
  const scopeStack: Set<string>[] = [new Set()];

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    const lineNum = i + 1;

    // Strip string/char literal contents before counting braces so "{}" inside strings never corrupt scope tracking
    const braceScanLine = lineText
      .replace(/"(?:\\.|[^"\\])*"/g, (m) => ' '.repeat(m.length))
      .replace(/'(?:\\.|[^'\\])*'/g, (m) => ' '.repeat(m.length));

    // Update lexical scope stack on braces
    for (const ch of braceScanLine) {
      if (ch === '{') {
        braceDepth++;
        scopeStack.push(new Set());
      } else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
        if (scopeStack.length > 1) scopeStack.pop();
      }
    }

    let dm: RegExpExecArray | null;
    varDeclRe.lastIndex = 0;
    while ((dm = varDeclRe.exec(lineText)) !== null) {
      const typeName = dm[1];
      const varName = dm[2];
      const rhs = dm[3]?.trim();
      const col = dm.index + 1;

      const curScope = scopeStack[scopeStack.length - 1];
      if (curScope.has(varName)) {
        diagnostics.push({
          severity: 'error',
          message: `Variable '${varName}' is already defined in this scope (first declared on line ${declaredAtLine.get(varName) ?? '?'}).`,
          line: lineNum,
          column: col,
          endLine: lineNum,
          endColumn: col + dm[0].length,
          source: 'ftc-semantic',
        });
      } else {
        curScope.add(varName);
        declaredAtLine.set(varName, lineNum);
      }

      varTypes.set(varName, typeName);

      // Primitive & String literal initializer type checks
      if (rhs && parsedOk) {
        const isStringLiteral = /^"(?:\\.|[^"\\])*"$/.test(rhs);
        const isBoolLiteral = /^(?:true|false)$/.test(rhs);
        const isNumericLiteral = /^-?\d+(?:\.\d+)?[fFdDlL]?$/.test(rhs);
        const isFloatLiteral = /^-?\d+\.\d+[fFdD]?$/.test(rhs);

        if (['int', 'long', 'short', 'byte'].includes(typeName)) {
          if (isStringLiteral || isBoolLiteral) {
            diagnostics.push({
              severity: 'error',
              message: `Incompatible types: cannot assign ${isStringLiteral ? 'String' : 'boolean'} literal to '${typeName} ${varName}'.`,
              line: lineNum,
              column: col,
              endLine: lineNum,
              endColumn: col + dm[0].length,
              source: 'ftc-semantic',
            });
          } else if (isFloatLiteral) {
            diagnostics.push({
              severity: 'error',
              message: `Incompatible types: possible lossy conversion from double to '${typeName} ${varName}' (cast with (${typeName})).`,
              line: lineNum,
              column: col,
              endLine: lineNum,
              endColumn: col + dm[0].length,
              source: 'ftc-semantic',
            });
          }
        } else if (['double', 'float'].includes(typeName)) {
          if (isStringLiteral || isBoolLiteral) {
            diagnostics.push({
              severity: 'error',
              message: `Incompatible types: cannot assign ${isStringLiteral ? 'String' : 'boolean'} to '${typeName} ${varName}'.`,
              line: lineNum,
              column: col,
              endLine: lineNum,
              endColumn: col + dm[0].length,
              source: 'ftc-semantic',
            });
          }
        } else if (typeName === 'boolean') {
          if (isStringLiteral || isNumericLiteral) {
            diagnostics.push({
              severity: 'error',
              message: `Incompatible types: cannot assign ${isStringLiteral ? 'String' : 'number'} to 'boolean ${varName}'.`,
              line: lineNum,
              column: col,
              endLine: lineNum,
              endColumn: col + dm[0].length,
              source: 'ftc-semantic',
            });
          }
        } else if (typeName === 'String') {
          if (isNumericLiteral || isBoolLiteral) {
            diagnostics.push({
              severity: 'error',
              message: `Incompatible types: cannot assign ${isBoolLiteral ? 'boolean' : 'number'} to 'String ${varName}' (use String.valueOf(...)).`,
              line: lineNum,
              column: col,
              endLine: lineNum,
              endColumn: col + dm[0].length,
              source: 'ftc-semantic',
            });
          }
        }
      }
    }

    // Method call resolution on known typed FTC variables
    if (parsedOk) {
      const callRe = /\b([A-Za-z_]\w*)\.([A-Za-z_]\w*)\s*\(/g;
      let cm: RegExpExecArray | null;
      while ((cm = callRe.exec(lineText)) !== null) {
        const objName = cm[1];
        const methodName = cm[2];
        const objType = varTypes.get(objName);
        if (!objType) continue;
        const allowed = FTC_TYPE_METHODS[objType];
        if (!allowed) continue;
        if (!allowed.includes(methodName)) {
          const hint = suggestMethod(methodName, allowed);
          diagnostics.push({
            severity: 'error',
            message: hint
              ? `Cannot resolve method '${methodName}()' on ${objType} '${objName}'. Did you mean '${hint}()'?`
              : `Cannot resolve method '${methodName}()' on FTC type ${objType} '${objName}'.`,
            line: lineNum,
            column: cm.index + objName.length + 2,
            endLine: lineNum,
            endColumn: cm.index + cm[0].length,
            source: 'ftc-semantic',
          });
        }
      }
    }
  }

  // 4. Cross-validate hardwareMap.get(Type.class, "deviceName") against live CAD robot HardwareMap!
  const hwRegex = /hardwareMap\.get\s*\(\s*([\w.]+)\.class\s*,\s*"([^"]+)"\s*\)/g;
  const entryByName = robotHardwareEntries
    ? new Map(robotHardwareEntries.map((e) => [e.deviceName, e]))
    : null;

  for (let i = 0; i < lines.length; i++) {
    let match: RegExpExecArray | null;
    hwRegex.lastIndex = 0;
    while ((match = hwRegex.exec(lines[i])) !== null) {
      const requestedType = match[1].split('.').pop() ?? match[1];
      const devName = match[2];
      if (!referencedDevices.includes(devName)) {
        referencedDevices.push(devName);
      }
      if (entryByName) {
        const hwEntry = entryByName.get(devName);
        if (!hwEntry) {
          diagnostics.push({
            severity: 'warning',
            message: `Device "${devName}" is not currently wired on your CAD robot (check Build tab / Hardware Map).`,
            line: i + 1,
            column: match.index + 1,
            endLine: i + 1,
            endColumn: match.index + match[0].length + 1,
            source: 'hardwareMap',
          });
        } else {
          const expectedKinds = HARDWARE_TYPE_COMPAT[requestedType];
          if (expectedKinds && !expectedKinds.includes(hwEntry.deviceType)) {
            diagnostics.push({
              severity: 'warning',
              message: `Hardware type mismatch: "${devName}" is wired as '${hwEntry.deviceType}', not ${requestedType}.`,
              line: i + 1,
              column: match.index + 1,
              endLine: i + 1,
              endColumn: match.index + match[0].length + 1,
              source: 'hardwareMap',
            });
          }
        }
      }
    }
  }

  // 5. Common FTC runtime checks
  if (
    /telemetry\.addData\s*\(/.test(cleanSource) &&
    !/telemetry\.update\s*\(\s*\)/.test(cleanSource) &&
    opModeType === 'LinearOpMode'
  ) {
    const pos = findLineOf(/telemetry\.addData\s*\(/);
    diagnostics.push({
      severity: 'warning',
      message: 'telemetry.addData() called without telemetry.update() — Driver Station display will not refresh.',
      line: pos.line,
      column: pos.col,
      source: 'ftc-semantic',
    });
  }

  if (/while\s*\(\s*true\s*\)/.test(cleanSource)) {
    const pos = findLineOf(/while\s*\(\s*true\s*\)/);
    diagnostics.push({
      severity: 'warning',
      message: 'Avoid `while (true)` in FTC OpModes — use `while (opModeIsActive())` so STOP works cleanly.',
      line: pos.line,
      column: pos.col,
      source: 'ftc-semantic',
    });
  }

  const hasErrors = diagnostics.some((d) => d.severity === 'error');
  const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  return {
    valid: !hasErrors,
    className,
    opModeType,
    diagnostics,
    referencedDevices,
    parseTimeMs: Math.round(elapsed * 10) / 10,
  };
}
