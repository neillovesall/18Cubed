import React, { useEffect, useRef } from 'react';
import { simRuntimeBus } from '../../store/useSimStore';

interface ChartSpec {
  title: string;
  unit: string;
  color: string;
  secondaryColor?: string;
  min: number;
  max: number;
  getValue: (s: (typeof simRuntimeBus.telemetryHistory)[number]) => number;
  getSecondary?: (s: (typeof simRuntimeBus.telemetryHistory)[number]) => number;
}

const CHARTS: ChartSpec[] = [
  {
    title: 'Flywheel RPM',
    unit: 'RPM',
    color: '#f59e0b',
    secondaryColor: '#64748b',
    min: 0,
    max: 5000,
    getValue: (s) => s.flywheelRpm,
    getSecondary: (s) => s.flywheelTargetRpm,
  },
  {
    title: 'Turret PID / LL tx Err',
    unit: 'deg',
    color: '#38bdf8',
    min: -32,
    max: 32,
    getValue: (s) => s.turretErrorDeg,
  },
  {
    title: 'Loop Time',
    unit: 'ms',
    color: '#a855f7',
    min: 0,
    max: 25,
    getValue: (s) => s.loopTimeMs,
  },
  {
    title: 'Battery Bus',
    unit: 'V',
    color: '#22c55e',
    min: 10.5,
    max: 14.0,
    getValue: (s) => s.batteryVoltageV,
  },
];

/**
 * FTC Dashboard-style live oscilloscope charts rendered onto an HTML5 Canvas
 * at ~25 FPS directly from the mutable ring buffer (zero React re-renders).
 */
export const TelemetryCharts: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      if (now - lastDraw < 40) return;
      lastDraw = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(100, Math.floor(rect.width * dpr));
      const targetH = Math.max(80, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;

      ctx.fillStyle = '#0a0d13';
      ctx.fillRect(0, 0, w, h);

      const cols = 2;
      const rows = 2;
      const cellW = w / cols;
      const cellH = h / rows;
      const hist = simRuntimeBus.telemetryHistory;

      CHARTS.forEach((chart, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x0 = col * cellW + 4;
        const y0 = row * cellH + 4;
        const cw = cellW - 8;
        const ch = cellH - 8;

        // Cell frame
        ctx.fillStyle = '#0f131b';
        ctx.fillRect(x0, y0, cw, ch);
        ctx.strokeStyle = '#1e2736';
        ctx.lineWidth = 1;
        ctx.strokeRect(x0, y0, cw, ch);

        // Midline
        ctx.strokeStyle = '#18202e';
        ctx.beginPath();
        ctx.moveTo(x0, y0 + ch * 0.55);
        ctx.lineTo(x0 + cw, y0 + ch * 0.55);
        ctx.stroke();

        // Title & latest value
        const latest = hist.length > 0 ? chart.getValue(hist[hist.length - 1]) : 0;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(chart.title, x0 + 6, y0 + 13);
        ctx.fillStyle = chart.color;
        const valText = `${latest.toFixed(1)} ${chart.unit}`;
        const tw = ctx.measureText(valText).width;
        ctx.fillText(valText, x0 + cw - tw - 6, y0 + 13);

        if (hist.length < 2) return;

        const plotTop = y0 + 18;
        const plotH = Math.max(10, ch - 22);
        const mapY = (v: number) => {
          const norm = Math.max(0, Math.min(1, (v - chart.min) / (chart.max - chart.min)));
          return plotTop + plotH * (1 - norm);
        };

        // Optional target setpoint line
        if (chart.getSecondary && chart.secondaryColor) {
          ctx.strokeStyle = chart.secondaryColor;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          for (let i = 0; i < hist.length; i++) {
            const px = x0 + 2 + (i / (hist.length - 1)) * (cw - 4);
            const py = mapY(chart.getSecondary(hist[i]));
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Primary signal trace
        ctx.strokeStyle = chart.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < hist.length; i++) {
          const px = x0 + 2 + (i / (hist.length - 1)) * (cw - 4);
          const py = mapY(chart.getValue(hist[i]));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });

      ctx.restore();
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block" />;
};
