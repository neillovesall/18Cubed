import React, { useRef, useState } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { Play, Square, Upload, Terminal, Activity, AlertCircle, PackageCheck } from 'lucide-react';
import { useSimStore } from '../../store/useSimStore';
import { useJavaEmulator } from '../../core/java/useJavaEmulator';
import { registerFtcMonacoCompletions } from '../../core/java/monacoFtc';
import { defaultJvmAdapter } from '../../core/java/wasmJvmAdapter';
import { TelemetryCharts } from './TelemetryCharts';

// Bundle Monaco locally so it works reliably under COOP/COEP SharedArrayBuffer headers
loader.config({ monaco });

export const JavaIdePanel: React.FC = () => {
  const opModes = useSimStore((s) => s.opModes);
  const activeOpModeId = useSimStore((s) => s.activeOpModeId);
  const selectOpMode = useSimStore((s) => s.selectOpMode);
  const updateActiveOpModeCode = useSimStore((s) => s.updateActiveOpModeCode);
  const emulatorState = useSimStore((s) => s.emulatorState);
  const emulatorError = useSimStore((s) => s.emulatorError);
  const telemetryLines = useSimStore((s) => s.telemetryLines);
  const sharedBufferSupported = useSimStore((s) => s.sharedBufferSupported);
  const loadedJars = useSimStore((s) => s.loadedJars);
  const addLoadedJar = useSimStore((s) => s.addLoadedJar);

  const { startOpMode, stopOpMode } = useJavaEmulator();
  const [bottomTab, setBottomTab] = useState<'graphs' | 'telemetry' | 'jvm'>('graphs');
  const [jarMsg, setJarMsg] = useState<string | null>(null);
  const jarInputRef = useRef<HTMLInputElement>(null);

  const activeFile = opModes.find((f) => f.id === activeOpModeId) ?? opModes[0];
  const isRunning = emulatorState === 'RUNNING' || emulatorState === 'INIT';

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
    <section className="w-[52%] min-w-[440px] max-w-[780px] shrink-0 bg-[#0f131a] border-r border-[#242c3b] flex flex-col h-full overflow-hidden">
      {/* Top IDE Toolbar */}
      <div className="px-2.5 py-2 bg-[#0c0f15] border-b border-[#242c3b] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {opModes.map((file) => {
            const active = file.id === activeOpModeId;
            return (
              <button
                key={file.id}
                onClick={() => selectOpMode(file.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono whitespace-nowrap cursor-pointer border ${
                  active
                    ? 'bg-[#1a2230] text-amber-300 border-amber-500/50 font-semibold'
                    : 'bg-[#11151e] text-slate-400 border-[#222a38] hover:text-slate-200'
                }`}
              >
                {file.name}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isRunning ? (
            <button
              onClick={() => startOpMode(activeFile.code)}
              className="cad-btn cad-btn-primary !py-1 !px-3 text-xs"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Run OpMode</span>
            </button>
          ) : (
            <button
              onClick={stopOpMode}
              className="cad-btn !py-1 !px-3 text-xs !bg-red-600/90 !border-red-500 !text-white font-semibold"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          )}
        </div>
      </div>

      {/* Compile/Runtime Error Banner */}
      {emulatorError && (
        <div className="px-3 py-1.5 bg-[#2a1216] border-b border-red-500/50 text-xs font-mono text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span className="truncate">{emulatorError}</span>
        </div>
      )}

      {/* Monaco Java Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          defaultLanguage="java"
          theme="vs-dark"
          value={activeFile.code}
          onChange={(val) => updateActiveOpModeCode(val ?? '')}
          onMount={(_editor, m) => registerFtcMonacoCompletions(m)}
          options={{
            fontSize: 12,
            fontFamily: "'JetBrains Mono', 'Cascadia Code', monospace",
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            lineNumbersMinChars: 3,
            padding: { top: 8 },
          }}
        />
      </div>

      {/* Bottom FTC Dashboard Graphs / Driver Station Telemetry / WASM JVM */}
      <div className="h-[220px] shrink-0 border-t border-[#242c3b] bg-[#0b0e14] flex flex-col">
        <div className="px-2.5 py-1 bg-[#0e1118] border-b border-[#222a38] flex items-center justify-between text-[11px] font-mono">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setBottomTab('graphs')}
              className={`px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                bottomTab === 'graphs'
                  ? 'bg-[#1c2433] text-amber-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="w-3 h-3" /> FTC Dashboard Graphs
            </button>
            <button
              onClick={() => setBottomTab('telemetry')}
              className={`px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                bottomTab === 'telemetry'
                  ? 'bg-[#1c2433] text-amber-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3 h-3" /> Telemetry ({telemetryLines.length})
            </button>
            <button
              onClick={() => setBottomTab('jvm')}
              className={`px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                bottomTab === 'jvm'
                  ? 'bg-[#1c2433] text-sky-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <PackageCheck className="w-3 h-3" /> WASM JVM / .JAR
            </button>
          </div>
          <span className="text-[10px] text-slate-500">
            BRIDGE: {sharedBufferSupported ? 'SharedArrayBuffer' : 'Worker postMessage'}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">
          {bottomTab === 'graphs' && <TelemetryCharts />}

          {bottomTab === 'telemetry' && (
            <div className="h-full overflow-y-auto p-2.5 font-mono text-xs space-y-1">
              {telemetryLines.length === 0 ? (
                <div className="text-slate-500">
                  Press Run OpMode to stream live Driver Station telemetry from your Java Worker.
                </div>
              ) : (
                telemetryLines.map((line, i) => (
                  <div key={i} className="flex items-center justify-between border-b border-[#181f2c] pb-0.5">
                    <span className="text-slate-400">{line.key}</span>
                    <span className="text-emerald-400 font-semibold">{line.value}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {bottomTab === 'jvm' && (
            <div className="h-full overflow-y-auto p-2.5 font-mono text-[11px] space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-slate-200 font-semibold">
                    Runtime: Fast-FTC-Shim + Pluggable CheerpJ / TeaVM WASM Adapter
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Upload FTC SDK, FTCLib, or Pedro Pathing .jar libraries to index bytecode classes.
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
                  className="cad-btn !py-1 !px-2 text-[11px] shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400" /> Mount .JAR
                </button>
              </div>
              {jarMsg && <div className="text-[10px] text-amber-400">{jarMsg}</div>}
              <div className="space-y-1">
                {loadedJars.map((jar, idx) => (
                  <div
                    key={idx}
                    className="px-2 py-1 rounded bg-[#111621] border border-[#222c3e] text-slate-300 text-[10px]"
                  >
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
