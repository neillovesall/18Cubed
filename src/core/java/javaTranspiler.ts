import { analyzeFtcJavaSource } from './javaCompilerCheck';
import { transpileFtcJavaCore, type TranspileResult } from './javaTranspileCore';

export type { TranspileResult };

/**
 * Validates (via real `java-parser` Chevrotain Java CST grammar + FTC type checker!)
 * and transpiles FTC Java OpMode source code into an executable async JS body.
 */
export function transpileFtcJava(source: string): TranspileResult {
  const report = analyzeFtcJavaSource(source);
  const firstErr = report.diagnostics.find(
    (d) => d.severity === 'error' && (d.source === 'java-parser' || d.source === 'ftc-semantic')
  );
  if (firstErr) {
    return {
      success: false,
      jsBody: '',
      opModeType: report.opModeType === 'OpMode' ? 'OpMode' : 'LinearOpMode',
      className: report.className ?? 'Unknown',
      error: `Line ${firstErr.line}:${firstErr.column} — ${firstErr.message}`,
    };
  }
  return transpileFtcJavaCore(source);
}
