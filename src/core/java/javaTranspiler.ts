export interface TranspileResult {
  success: boolean;
  jsBody: string;
  opModeType: 'LinearOpMode' | 'OpMode';
  className: string;
  error?: string;
}

/**
 * Transpiles real FTC Java OpMode source code (LinearOpMode / OpMode) into an
 * executable async JavaScript body runnable inside the sandboxed FTC Web Worker.
 * Supports:
 * - Java primitive & FTC SDK types (double, int, float, long, boolean, String, DcMotorEx, Servo, LLResult, Follower, Pose, Point, BezierCurve, ElapsedTime)
 * - Class extraction & automatic loop yield injection so while(opModeIsActive()) never blocks the thread
 * - hardwareMap.get(Type.class, "name") rewriting
 * - Both LinearOpMode (runOpMode) and iterative OpMode (init + loop)
 */
export function transpileFtcJava(source: string): TranspileResult {
  try {
    // 1. Strip package, import, and annotations
    let code = source
      .replace(/^\s*package\s+[\w.]+\s*;\s*$/gm, '')
      .replace(/^\s*import\s+[\w.*]+\s*;\s*$/gm, '')
      .replace(/@(?:TeleOp|Autonomous|Disabled|Override|Config)\s*(?:\([^)]*\))?/g, '');

    // Detect OpMode class signature
    const classMatch = code.match(
      /(?:public\s+)?class\s+(\w+)\s+extends\s+(LinearOpMode|OpMode)\s*\{/
    );
    const className = classMatch?.[1] ?? 'UserOpMode';
    const opModeType = (classMatch?.[2] as 'LinearOpMode' | 'OpMode') ?? 'LinearOpMode';

    // Extract inner body of the class if present
    if (classMatch && classMatch.index !== undefined) {
      const openIdx = code.indexOf('{', classMatch.index);
      const closeIdx = code.lastIndexOf('}');
      if (openIdx !== -1 && closeIdx > openIdx) {
        code = code.slice(openIdx + 1, closeIdx);
      }
    }

    // 2. Normalize Java numeric literals (e.g., 1.0f -> 1.0, 100L -> 100)
    code = code.replace(/\b(\d+(?:\.\d+)?)[fFdDlL]\b/g, '$1');

    // 3. Rewrite Type.class -> "Type"
    code = code.replace(/\b([A-Za-z_]\w*)\.class\b/g, '"$1"');

    // 4. Rewrite method signatures inside class
    // public void runOpMode() throws InterruptedException { -> async function runOpMode() {
    code = code.replace(
      /(?:(?:public|private|protected)\s+)?(?:static\s+)?void\s+(\w+)\s*\(([^)]*)\)\s*(?:throws\s+[\w,\s]+)?\s*\{/g,
      (_m, fnName: string, params: string) => {
        const cleanParams = stripParamTypes(params);
        return `async function ${fnName}(${cleanParams}) {`;
      }
    );

    // Typed helper methods (including package-private helpers like: double clamp(double v, double lo, double hi) {)
    const retTypes =
      'double|float|int|long|short|byte|boolean|String|Pose|Point|LLResult|Pose2D|Pose3D|Path|PathChain|List|ArrayList';
    code = code.replace(
      new RegExp(
        `(^|[;{\\n])([ \\t]*)(?:(?:public|private|protected|static|final)\\s+)*(?:${retTypes})(?:<[^>]+>)?(?:\\s*\\[\\s*\\])?\\s+(\\w+)\\s*\\(([^)]*)\\)\\s*(?:throws\\s+[\\w,\\s]+)?\\{`,
        'gm'
      ),
      (_m, lead: string, indent: string, fnName: string, params: string) => {
        const cleanParams = stripParamTypes(params);
        return `${lead}${indent}function ${fnName}(${cleanParams}) {`;
      }
    );

    // 4b. Rewrite Java enhanced for-each loops: for (LynxModule hub : allHubs) -> for (const hub of allHubs)
    code = code.replace(
      /for\s*\(\s*(?:final\s+)?[A-Za-z_]\w*(?:<[^>]+>)?(?:\[\])?\s+([A-Za-z_]\w*)\s*:\s*([^)]+)\)/g,
      'for (const $1 of $2)'
    );

    // 5. Rewrite Java typed variable & field declarations (including generics like List<LynxModule>) -> let
    const javaTypes = [
      'double',
      'float',
      'int',
      'long',
      'short',
      'byte',
      'boolean',
      'char',
      'String',
      'var',
      'List',
      'ArrayList',
      'Map',
      'HashMap',
      'Set',
      'DcMotor',
      'DcMotorEx',
      'Servo',
      'CRServo',
      'IMU',
      'BNO055IMU',
      'LynxModule',
      'ElapsedTime',
      'Limelight3A',
      'LLResult',
      'Pose3D',
      'GoBildaPinpointDriver',
      'Pose2D',
      'Follower',
      'Pose',
      'Point',
      'BezierCurve',
      'BezierLine',
      'Path',
      'PathChain',
      'PathBuilder',
      'PIDController',
      'VoltageSensor',
    ].join('|');

    const declRegex = new RegExp(
      `(^|[;{\\n])([ \\t]*)(?:(?:public|private|protected|static|final)\\s+)*(?:${javaTypes})(?:<[^>]+>)?(?:\\s*\\[\\s*\\])?\\s+([A-Za-z_]\\w*)(?=\\s*[=;,])`,
      'gm'
    );
    code = code.replace(declRegex, '$1$2let $3');

    // Also handle typed for-loop initializers: for (int i = 0; ...)
    code = code.replace(
      /for\s*\(\s*(?:int|double|float|long)\s+([A-Za-z_]\w*)/g,
      'for (let $1'
    );

    // 5b. Rewrite Java primitive casts: (int) expr -> Math.trunc(expr), (double) expr -> Number(expr)
    code = code
      .replace(/\(\s*(?:int|long|short|byte)\s*\)\s*(\([^)]*\)|[A-Za-z0-9_$.]+)/g, 'Math.trunc($1)')
      .replace(/\(\s*(?:double|float)\s*\)\s*(\([^)]*\)|[A-Za-z0-9_$.]+)/g, 'Number($1)');

    // 5c. Rewrite Java standard library helpers not present on JS Math / String
    code = code
      .replace(/\bMath\.toRadians\s*\(/g, '__ftc.toRadians(')
      .replace(/\bMath\.toDegrees\s*\(/g, '__ftc.toDegrees(')
      .replace(/\bString\.format\s*\(/g, '__ftc.format(');

    // 6. Rewrite blocking LinearOpMode calls into awaitable runtime calls
    code = code
      .replace(/\bwaitForStart\s*\(\s*\)/g, 'await __ftc.waitForStart()')
      .replace(/\bsleep\s*\(([^)]+)\)/g, 'await __ftc.sleep($1)')
      .replace(/\bidle\s*\(\s*\)/g, 'await __ftc.idle()');

    // 7. Inject cooperative yield inside while loops (handling nested parens like while(opModeIsActive()))
    code = injectWhileLoopYields(code);

    // 8. Wrap execution entry point
    const runnerTail =
      opModeType === 'LinearOpMode'
        ? `
if (typeof runOpMode === 'function') {
  await runOpMode();
}`
        : `
if (typeof init === 'function') {
  await init();
}
await __ftc.waitForStart();
if (typeof start === 'function') {
  await start();
}
while (opModeIsActive()) {
  if (typeof loop === 'function') {
    await loop();
  }
  await __ftc.sleep(16);
}`;

    const jsBody = `${code}\n${runnerTail}`;

    // Validate JS syntax cleanly using Function constructor (does not execute code)
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    new Function(
      '__ftc',
      'hardwareMap',
      'telemetry',
      'gamepad1',
      'gamepad2',
      'opModeIsActive',
      'DcMotor',
      'DcMotorEx',
      'LynxModule',
      'ElapsedTime',
      'Follower',
      'Pose',
      'Point',
      'BezierCurve',
      'BezierLine',
      'PIDController',
      `return (async () => { ${jsBody} });`
    );

    return {
      success: true,
      jsBody,
      opModeType,
      className,
    };
  } catch (err) {
    return {
      success: false,
      jsBody: '',
      opModeType: 'LinearOpMode',
      className: 'Unknown',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function stripParamTypes(params: string): string {
  const trimmed = params.trim();
  if (!trimmed) return '';
  return trimmed
    .split(',')
    .map((p) => {
      const parts = p.trim().split(/\s+/);
      return parts[parts.length - 1] ?? '';
    })
    .filter(Boolean)
    .join(', ');
}

function injectWhileLoopYields(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    if (
      src.startsWith('while', i) &&
      (i === 0 || !/[A-Za-z0-9_$]/.test(src[i - 1])) &&
      !/[A-Za-z0-9_$]/.test(src[i + 5] ?? '')
    ) {
      let j = i + 5;
      while (j < src.length && /\s/.test(src[j])) j++;
      if (src[j] === '(') {
        let depth = 0;
        let k = j;
        while (k < src.length) {
          if (src[k] === '(') depth++;
          else if (src[k] === ')') {
            depth--;
            if (depth === 0) break;
          }
          k++;
        }
        if (depth === 0) {
          let brace = k + 1;
          while (brace < src.length && /\s/.test(src[brace])) brace++;
          if (src[brace] === '{') {
            out += src.slice(i, brace + 1) + ' await __ftc.yieldTick();';
            i = brace + 1;
            continue;
          }
        }
      }
    }
    out += src[i];
    i++;
  }
  return out;
}
