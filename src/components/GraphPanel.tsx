import { useEffect, useRef } from "react";
import { plainMath } from "../core/plain";
import type { PlotSpec } from "../core/types";

interface GraphPanelProps {
  plot: PlotSpec;
  theme: "light" | "dark";
}

function niceStep(range: number, target: number): number {
  const rough = range / Math.max(1, target);
  const power = Math.pow(10, Math.floor(Math.log10(rough || 1)));
  const scaled = rough / power;
  const step = scaled < 1.5 ? 1 : scaled < 3 ? 2 : scaled < 7 ? 5 : 10;
  return step * power;
}

function formatTick(value: number): string {
  if (Math.abs(value) < 1e-10) return "0";
  if (Math.abs(value) >= 10000 || (Math.abs(value) < 0.001 && value !== 0)) {
    return value.toExponential(1);
  }
  return Number(value.toPrecision(4)).toString();
}

/** Lightweight canvas plot: no chart library and no runtime dependency. */
export function GraphPanel({ plot, theme }: GraphPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(220, rect.width);
      const height = Math.max(220, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const styles = getComputedStyle(document.documentElement);
      const ink = styles.getPropertyValue("--ink").trim() || (theme === "dark" ? "#f6f0df" : "#141414");
      const paper = styles.getPropertyValue("--surface").trim() || (theme === "dark" ? "#1a1a1c" : "#fffdf5");
      const muted = styles.getPropertyValue("--muted").trim() || "#666";
      const accent = styles.getPropertyValue("--blue").trim() || "#4d9bff";

      const samples = plot.samples ?? [];
      const xs = samples.map((point) => point.x);
      const ys = samples.map((point) => point.y);
      const xMin = plot.xMin ?? (xs.length ? Math.min(...xs) : -6);
      const xMax = plot.xMax ?? (xs.length ? Math.max(...xs) : 6);
      let yMin = plot.yMin ?? (ys.length ? Math.min(...ys) : -6);
      let yMax = plot.yMax ?? (ys.length ? Math.max(...ys) : 6);
      if (!Number.isFinite(yMin) || !Number.isFinite(yMax) || yMax - yMin < 1e-9) {
        yMin = -5;
        yMax = 5;
      }
      const yPad = (yMax - yMin) * 0.12;
      yMin -= yPad;
      yMax += yPad;

      const pad = { top: 14, right: 16, bottom: 30, left: 42 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;
      const sx = (x: number) => pad.left + ((x - xMin) / (xMax - xMin)) * plotW;
      const sy = (y: number) => pad.top + ((yMax - y) / (yMax - yMin)) * plotH;

      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, width, height);

      // Grid + tick labels.
      const xStep = niceStep(xMax - xMin, 6);
      const yStep = niceStep(yMax - yMin, 5);
      ctx.lineWidth = 1;
      ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (let x = Math.ceil(xMin / xStep) * xStep; x <= xMax + 1e-9; x += xStep) {
        const px = sx(x);
        ctx.strokeStyle = `${muted}55`;
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(px, pad.top);
        ctx.lineTo(px, pad.top + plotH);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = muted;
        ctx.fillText(formatTick(x), px, pad.top + plotH + 8);
      }
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax + 1e-9; y += yStep) {
        const py = sy(y);
        ctx.strokeStyle = `${muted}55`;
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(pad.left, py);
        ctx.lineTo(pad.left + plotW, py);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = muted;
        ctx.fillText(formatTick(y), pad.left - 7, py);
      }

      // Axes.
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      if (xMin <= 0 && xMax >= 0) {
        const px = sx(0);
        ctx.beginPath();
        ctx.moveTo(px, pad.top);
        ctx.lineTo(px, pad.top + plotH);
        ctx.stroke();
      }
      if (yMin <= 0 && yMax >= 0) {
        const py = sy(0);
        ctx.beginPath();
        ctx.moveTo(pad.left, py);
        ctx.lineTo(pad.left + plotW, py);
        ctx.stroke();
      }

      // Curve, broken at visible discontinuities.
      if (samples.length > 1) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        let previous: { x: number; y: number } | undefined;
        for (const point of samples) {
          const px = sx(point.x);
          const py = sy(point.y);
          if (py < pad.top - 40 || py > pad.top + plotH + 40) {
            previous = undefined;
            continue;
          }
          const jumped =
            previous !== undefined &&
            (Math.abs(point.y - previous.y) > (yMax - yMin) * 1.4 ||
              Math.abs(px - sx(previous.x)) > plotW * 0.5);
          if (!previous || jumped) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
          previous = point;
        }
        ctx.stroke();
      }

      // Marked points.
      for (const point of plot.points ?? []) {
        if (!Number.isFinite(point.x)) continue;
        const px = sx(point.x);
        const py = sy(point.y ?? 0);
        if (px < pad.left - 10 || px > width - pad.right + 10) continue;
        ctx.beginPath();
        ctx.fillStyle = accent;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (point.label) {
          ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = ink;
          ctx.textAlign = px > width * 0.65 ? "right" : "left";
          ctx.textBaseline = "bottom";
          ctx.fillText(point.label, px + (px > width * 0.65 ? -10 : 10), py - 8);
        }
      }

      // Border.
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, width - 2, height - 2);
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    window.addEventListener("resize", draw);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", draw);
    };
  }, [plot, theme]);

  return (
    <div className="graph-panel" ref={containerRef}>
      <canvas ref={canvasRef} role="img" aria-label={`Graph of ${plainMath(plot.display ?? plot.expression)}`} />
      <div className="graph-caption">
        <span>y = {plainMath(plot.display ?? plot.expression)}</span>
        <span>auto-scaled</span>
      </div>
    </div>
  );
}
