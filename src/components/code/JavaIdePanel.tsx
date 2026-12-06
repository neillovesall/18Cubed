import React, { useEffect, useMemo, useRef, useState } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import {
  Play,
  Stop,
  UploadSimple,
  TerminalWindow,
  Pulse,
  WarningCircle,
  CheckCircle,
  Package,
  Sliders,
  Wrench,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { useSimStore } from '../../store/useSimStore';
import { useCadStore } from '../../store/useCadStore';
import { useUiStore } from '../../store/useUiStore';
import { useJavaEmulator } from '../../core/java/useJavaEmulator';
import { registerFtcMonacoCompletions } from '../../core/java/monacoFtc';
import { analyzeFtcJavaSource } from '../../core/java/javaCompilerCheck';
import { defaultJvmAdapter } from '../../core/java/wasmJvmAdapter';
import { buildAutoHardwareMap } from '../../core/physics/hardwareSim';
import { TelemetryCharts } from './TelemetryCharts';
import { PidTunerPanel } from './PidTunerPanel';
import { StudioTooltip } from '../ui/UiPrimitives';

loader.config({ monaco });

export const JavaIdePanel: React.FC = () => {
  const opModes = useSimStore((s) => s.opModes);
  const activeOpModeId = useSimStore((s) => s.activeOpModeId);
  const selectOpMode = useSimStore((s) => s.selectOpMode);
  const updateActiveOpModeCode = useSimStore((s) => s.updateActiveOpModeCode);
  const emulatorState = useSimStore((s) => s.emulatorState);
  const emulatorError = useSimStore((s) => s.emulatorError);
  const compileReport = useSimStore((s) => s.compileReport);
  const setCompileReport = useSimStore((s) => s.setCompileReport);
  const telemetryLines = useSimStore((s) => s.telemetryLines);
  const sharedBufferSupported = useSimStore((s) => s.sharedBufferSupported);
  const loadedJars = useSimStore((s) => s.loadedJars);
  const addLoadedJar = useSimStore((s) => s.addLoadedJar);
  const hubMode = useSimStore((s) => s.hubMode);

  const parts = useCadStore((s) => s.parts);
  const theme = useUiStore((s) => s.theme);

  const { startOpMode, stopOpMode } = useJavaEmulator();
  const [bottomTab, setBottomTab] = useState<'pid' | 'graphs' | 'problems' | 'telemetry' | 'jvm'>('pid');
  const [jarMsg, setJarMsg] = useState<string | null>(null);
  const jarInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  const activeFile = opModes.find((f) => f.id === activeOpModeId) ?? opModes[0];
  const isRunning = emulatorState === 'RUNNING' || emulatorState === 'INIT';

  const hwEntries = useMemo(() => buildAutoHardwareMap(parts, hubMode).entries, [parts, hubMode]);

  // Live Java 17/21 syntax + FTC semantic + live HardwareMap compilation check (debounced 220ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const report = analyzeFtcJavaSource(activeFile.code, hwEntries);
      setCompileReport(report);

      const editor = editorRef.current;
      const model = editor?.getModel();
      if (model) {
        const markers: monaco.editor.IMarkerData[] = report.diagnostics.map((d) => ({
          severity:
            d.severity === 'error'
              ? monaco.MarkerSeverity.Error
              : d.severity === 'warning'
                ? monaco.MarkerSeverity.Warning
                : monaco.MarkerSeverity.Info,
          message: `[${d.source}] ${d.message}`,
          startLineNumber: d.line,
          startColumn: d.column,
          endLineNumber: d.endLine ?? d.line,
          endColumn: d.endColumn ?? d.column + 12,
        }));
        monaco.editor.setModelMarkers(model, '18cubed-java', markers);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [activeFile.code, hwEntries, setCompileReport]);

  const errorCount = compileReport?.diagnostics.filter((d) => d.severity === 'error').length ?? 0;
  const warnCount = compileReport?.diagnostics.filter((d) => d.severity === 'warning').length ?? 0;

  const handleVerifyCompile = () => {
    const report = analyzeFtcJavaSource(activeFile.code, hwEntries);
    setCompileReport(report);
    if (report.valid) {
      toast.success(
        `Compile check passed (${report.className ?? activeFile.name}) in ${report.parseTimeMs}ms`
      );
    } else {
      setBottomTab('problems');
      toast.error(`Found ${report.diagnostics.filter((d) => d.severity === 'error').length} Java compile error(s)`);
    }
  };

  const handleRunOpMode = () => {
    const report = analyzeFtcJavaSource(activeFile.code, hwEntries);
    setCompileReport(report);
    if (!report.valid) {
      setBottomTab('problems');
      toast.error('Fix Java compile errors before running OpMode');
      return;
    }
    startOpMode(activeFile.code);
  };

  const handleJumpToDiagnostic = (line: number, column: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    ed.revealLineInCenter(line);
    ed.setPosition({ lineNumber: line, column });
    ed.focus();
  };

  const handleJarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const res = await defaultJvmAdapter.loadJar(file.name, buf);
    addLoadedJar(`${file.name} (${res.classesLoaded} classes)`);
    setJarMsg(res.warnings[0] ?? `Mounted ${file.name}`);
    e.target.value = '';
  };

  return (
    <section className="w-[52%] min-w-[440px] max-w-[780px] shrink-0 bg-[var(--surface)] border-r border-[var(--border-subtle)] flex flex-col h-full overflow-hidden">
      {/* Top IDE Toolbar */}
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {opModes.map((file) => {
            const active = file.id === activeOpModeId;
            return (
              <button
                key={file.id}
                onClick={() => selectOpMode(file.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono whitespace-nowrap cursor-pointer border transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)] font-semibold'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                {file.name}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <StudioTooltip content="Run full Java 17/21 CST parser & FTC hardwareMap validation">
            <button onClick={handleVerifyCompile} className="studio-btn !py-1 !px-2.5 text-xs">
              {errorCount === 0 ? (
                <CheckCircle size={14} weight="fill" className="text-emerald-500" />
              ) : (
                <WarningCircle size={14} weight="fill" className="text-red-500" />
              )}
              <span>Check</span>
            </button>
          </StudioTooltip>

          {!isRunning ? (
            <button onClick={handleRunOpMode} className="studio-btn studio-btn-primary !py-1 !px-3 text-xs">
              <Play size={13} weight="fill" />
              <span>Run</span>
            </button>
          ) : (
            <button
              onClick={stopOpMode}
              className="studio-btn !py-1 !px-3 text-xs !bg-red-600 !border-red-500 !text-white font-semibold"
            >
              <Stop size={13} weight="fill" />
              <span>Stop</span>
            </button>
          )}
        </div>
      </div>

      {/* Runtime Error Banner */}
      {emulatorError && (
        <div className="px-3 py-1.5 bg-[var(--danger-soft)] border-b border-red-500/35 text-xs font-mono text-red-500 flex items-center gap-2">
          <WarningCircle size={15} weight="fill" className="shrink-0" />
          <span className="truncate">{emulatorError}</span>
        </div>
      )}

      {/* Monaco Java Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          defaultLanguage="java"
          theme={theme === 'light' ? 'vs' : 'vs-dark'}
          value={activeFile.code}
          onChange={(val) => updateActiveOpModeCode(val ?? '')}
          onMount={(editor, m) => {
            editorRef.current = editor;
            registerFtcMonacoCompletions(m);
          }}
          options={{
            fontSize: 12.5,
            fontFamily: "'JetBrains Mono', monospace",
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            lineNumbersMinChars: 3,
            padding: { top: 10 },
          }}
        />
      </div>

      {/* Bottom Dock: PID Tuner / Live Graphs / Compiler Problems / Telemetry / JVM */}
      <div className="h-[290px] shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex flex-col">
        <div className="px-2.5 py-1.5 bg-[var(--surface)] border-b border-[var(--border-subtle)] flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                ['pid', 'PID Tuner', <Sliders size={13} key="pid" />],
                ['graphs', 'Live Graphs', <Pulse size={13} key="g" />],
                [
                  'problems',
                  `Problems (${errorCount + warnCount})`,
                  <Wrench size={13} key="p" className={errorCount > 0 ? 'text-red-500' : ''} />,
                ],
                ['telemetry', `Telemetry (${telemetryLines.length})`, <TerminalWindow size={13} key="t" />],
                ['jvm', 'JVM / .JAR', <Package size={13} key="j" />],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                onClick={() => setBottomTab(id)}
                className={`px-2 py-1 rounded-md flex items-center gap-1 font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  bottomTab === id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
          </div>
          <span className="text-[10px] font-mono text-[var(--text-muted)] hidden xl:inline shrink-0 ml-2">
            {sharedBufferSupported ? 'SAB Worker' : 'Msg Worker'}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">
          {bottomTab === 'pid' && <PidTunerPanel />}
          {bottomTab === 'graphs' && <TelemetryCharts />}

          {bottomTab === 'problems' && (
            <div className="h-full overflow-y-auto p-3 space-y-1.5 font-mono text-xs">
              {!compileReport || compileReport.diagnostics.length === 0 ? (
                <div className="flex items-center gap-2 text-emerald-500 p-2">
                  <CheckCircle size={16} weight="fill" />
                  <span>
                    Zero Java syntax or FTC HardwareMap issues detected (verified via java-parser in{' '}
                    {compileReport?.parseTimeMs ?? 0}ms).
                  </span>
                </div>
              ) : (
                compileReport.diagnostics.map((d, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleJumpToDiagnostic(d.line, d.column)}
                    className="w-full text-left p-2 rounded-lg studio-card hover:border-[var(--border-strong)] flex items-start gap-2 cursor-pointer"
                  >
                    <WarningCircle
                      size={15}
                      weight="fill"
                      className={d.severity === 'error' ? 'text-red-500 shrink-0 mt-0.5' : 'text-amber-500 shrink-0 mt-0.5'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[var(--text-primary)] leading-snug">{d.message}</div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                        Ln {d.line}, Col {d.column} · {d.source}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}

          {bottomTab === 'telemetry' && (
            <div className="h-full overflow-y-auto p-3 font-mono text-xs space-y-1">
              {telemetryLines.length === 0 ? (
                <div className="text-[var(--text-muted)]">
                  Click Run to stream live FTC Driver Station telemetry from the Java Worker.
                </div>
              ) : (
                telemetryLines.map((line, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-1"
                  >
                    <span className="text-[var(--text-secondary)]">{line.key}</span>
                    <span className="text-emerald-500 font-semibold">{line.value}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {bottomTab === 'jvm' && (
            <div className="h-full overflow-y-auto p-3 font-mono text-[11px] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[var(--text-primary)] font-semibold">
                    Compiler: java-parser (Chevrotain Java 17/21 CST) + Sandboxed Worker
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    Mount compiled FTC SDK, FTCLib, or Pedro Pathing .jar archives to index class symbols (CheerpJ WASM adapter ready).
                  </div>
                </div>
                <input
                  ref={jarInputRef}
                  type="file"
                  accept=".jar"
                  onChange={handleJarUpload}
                  className="hidden"
                />
                <button
                  onClick={() => jarInputRef.current?.click()}
                  className="studio-btn !py-1 !px-2.5 text-[11px] shrink-0"
                >
                  <UploadSimple size={13} /> Mount .JAR
                </button>
              </div>
              {jarMsg && <div className="text-[10px] text-[var(--accent)]">{jarMsg}</div>}
              <div className="space-y-1">
                {loadedJars.map((jar, idx) => (
                  <div key={idx} className="studio-card px-2.5 py-1.5 text-[var(--text-secondary)] text-[10px]">
                    {jar}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
