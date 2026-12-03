import type { Monaco } from '@monaco-editor/react';

let registered = false;

/**
 * Registers FTC SDK, FTCLib, Pedro Pathing 3.0, and Limelight 3A Java IntelliSense
 * completions inside Monaco Editor.
 */
export function registerFtcMonacoCompletions(monaco: Monaco): void {
  if (registered) return;
  registered = true;

  monaco.languages.registerCompletionItemProvider('java', {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };

      const suggestions = [
        {
          label: 'DcMotorEx',
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: 'DcMotorEx ${1:motor} = hardwareMap.get(DcMotorEx.class, "${2:frontLeft}");',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'FTC Extended DC Motor with velocity PIDF, encoder ticks, and current sensing.',
          range,
        },
        {
          label: 'Limelight3A',
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: 'Limelight3A ${1:limelight} = hardwareMap.get(Limelight3A.class, "limelight");',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Limelight 3A FTC USB Vision Camera (AprilTag MegaTag 3D & Neural Detector).',
          range,
        },
        {
          label: 'LLResult',
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: 'LLResult ${1:res} = limelight.getLatestResult();\nif (${1:res} != null && ${1:res}.isValid()) {\n    double tx = ${1:res}.getTx();\n}',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Latest Limelight 3A pipeline frame with tx, ty, ta, fiducialId, and BotPose.',
          range,
        },
        {
          label: 'GoBildaPinpointDriver',
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: 'GoBildaPinpointDriver ${1:pinpoint} = hardwareMap.get(GoBildaPinpointDriver.class, "pinpoint");',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'goBILDA Pinpoint I2C Odometry Computer (1500Hz Pose2D).',
          range,
        },
        {
          label: 'Follower (Pedro Pathing)',
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: 'Follower follower = new Follower(hardwareMap);\nfollower.setStartingPose(new Pose(${1:24.0}, ${2:28.0}, 0.0));',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Pedro Pathing 3.0 holonomic Bezier trajectory follower.',
          range,
        },
        {
          label: 'BezierCurve (Pedro Pathing)',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'new BezierCurve(\n    new Point(${1:24.0}, ${2:28.0}),\n    new Point(${3:48.0}, ${4:60.0}),\n    new Point(${5:72.0}, ${6:96.0})\n)',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Pedro Pathing cubic/quadratic Bezier spline segment.',
          range,
        },
        {
          label: 'LynxModule.BulkCachingMode',
          kind: monaco.languages.CompletionItemKind.Enum,
          insertText: 'LynxModule.BulkCachingMode.${1|MANUAL,AUTO,OFF|}',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Controls REV Control/Expansion Hub bulk read caching to reduce loop times.',
          range,
        },
        {
          label: 'setVelocityPIDFCoefficients',
          kind: monaco.languages.CompletionItemKind.Method,
          insertText: 'setVelocityPIDFCoefficients(${1:12.0}, ${2:0.0}, ${3:1.2}, ${4:13.5});',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Sets motor internal velocity PIDF gains (P, I, D, F) for RUN_USING_ENCODER.',
          range,
        },
        {
          label: 'PIDController (FTCLib)',
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: 'PIDController ${1:pid} = new PIDController(${2:0.03}, ${3:0.0}, ${4:0.004});',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'FTCLib closed-loop PID controller.',
          range,
        },
        {
          label: 'telemetry.addData',
          kind: monaco.languages.CompletionItemKind.Method,
          insertText: 'telemetry.addData("${1:Key}", ${2:value});',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Pushes a live key-value metric to the Driver Station telemetry HUD.',
          range,
        },
      ];

      return { suggestions };
    },
  });
}
