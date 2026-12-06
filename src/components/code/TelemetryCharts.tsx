import React, { useEffect, useRef } from 'react';
import { simRuntimeBus } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';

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
    title: 'Limelight tx Error',
    unit: 'deg',
    color: '#3b82f6',
    min: -28,
    max: 28,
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

export const TelemetryCharts: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useUiStore((s) => s.theme);

  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;
    const isLight = theme === 'light';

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

      ctx.fillStyle = isLight ? '#eef1f6' : '#0e1015';
      ctx.fillRect(0, 0, w, h);

      const cols = 2;
      const rows = 2;
      const cellW = w / cols;
      const cellH = h / rows;
      const hist = simRuntimeBus.telemetryHistory;

      CHARTS.forEach((chart, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x0 = col * cellW + 5;
        const y0 = row * cellH + 5;
        const cw = cellW - 10;
        const ch = cellH - 10;

        ctx.fillStyle = isLight ? '#ffffff' : '#14171f';
        ctx.fillRect(x0, y0, cw, ch);
        ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x0, y0, cw, ch);

        ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.05)';
        ctx.beginPath();
        ctx.moveTo(x0, y0 + ch * 0.55);
        ctx.lineTo(x0 + cw, y0 + ch * 0.55);
        ctx.stroke();

        const latest = hist.length > 0 ? chart.getValue(hist[hist.length - 1]) : 0;
        ctx.font = '600 10px JetBrains Mono, monospace';
        ctx.fillStyle = isLight ? '#475569' : '#a8b2c5';
        ctx.fillText(chart.title, x0 + 7, y0 + 14);
        ctx.fillStyle = chart.color;
        const valText = `${latest.toFixed(1)} ${chart.unit}`;
        const tw = ctx.measureText(valText).width;
        ctx.fillText(valText, x0 + cw - tw - 7, y0 + 14);

        if (hist.length < 2) return;

        const plotTop = y0 + 20;
        const plotH = Math.max(10, ch - 26);
        const mapY = (v: number) => {
          const norm = Math.max(0, Math.min(1, (v - chart.min) / (chart.max - chart.min)));
          return plotTop + plotH * (1 - norm);
        };

        if (chart.getSecondary && chart.secondaryColor) {
          ctx.strokeStyle = chart.secondaryColor;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          for (let i = 0; i < hist.length; i++) {
            const px = x0 + 3 + (i / (hist.length - 1)) * (cw - 6);
            const py = mapY(chart.getSecondary(hist[i]));
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.strokeStyle = chart.color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < hist.length; i++) {
          const px = x0 + 3 + (i / (hist.length - 1)) * (cw - 6);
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
  }, [theme]);

  return <canvas ref={canvasRef} className="w-full h-full block" />;
};
