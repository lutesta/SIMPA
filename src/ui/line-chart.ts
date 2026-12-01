import type { KinematicsState } from "../simulations/kinematics-1d/model";

type StateKey = "x" | "v" | "a";

export interface LineChartOptions {
  key: StateKey;
  symbol: string;
  unit: string;
  color: string;
}

export function integerAxisBounds(values: number[]): { min: number; max: number } {
  const finiteValues = values.filter(Number.isFinite);
  if (finiteValues.length === 0) return { min: -1, max: 1 };

  const dataMin = Math.min(...finiteValues, 0);
  const dataMax = Math.max(...finiteValues, 0);
  const range = dataMax - dataMin;
  const margin = range === 0 ? Math.max(Math.abs(dataMax) * 0.2, 1) : range * 0.12;
  let min = Math.floor(dataMin < 0 ? dataMin - margin : dataMin);
  let max = Math.ceil(dataMax > 0 ? dataMax + margin : dataMax);

  if (min === max) {
    min -= 1;
    max += 1;
  }
  return { min, max };
}

export class LineChart {
  private readonly context: CanvasRenderingContext2D;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: LineChartOptions,
  ) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.context = context;
  }

  render(samples: KinematicsState[], current: KinematicsState, duration: number): void {
    const { width, height } = this.resize();
    const ctx = this.context;
    const padding = { top: 22, right: 16, bottom: 28, left: 46 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const values = samples.map((sample) => sample[this.options.key]);
    const { min: minValue, max: maxValue } = integerAxisBounds(values);

    const x = (time: number) => padding.left + (time / duration) * plotWidth;
    const y = (value: number) =>
      padding.top + ((maxValue - value) / (maxValue - minValue)) * plotHeight;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "#e7e2d7";
    ctx.lineWidth = 1;
    ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.fillStyle = "#6f706d";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let gridLine = 0; gridLine <= 4; gridLine += 1) {
      const value = maxValue - (gridLine / 4) * (maxValue - minValue);
      const lineY = y(value);
      ctx.beginPath();
      ctx.moveTo(padding.left, lineY);
      ctx.lineTo(width - padding.right, lineY);
      ctx.stroke();
      ctx.fillText(this.compact(value), padding.left - 7, lineY);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let gridLine = 0; gridLine <= 4; gridLine += 1) {
      const time = (gridLine / 4) * duration;
      const lineX = x(time);
      ctx.beginPath();
      ctx.moveTo(lineX, padding.top);
      ctx.lineTo(lineX, height - padding.bottom);
      ctx.stroke();
      ctx.fillText(this.compact(time), lineX, height - padding.bottom + 7);
    }

    ctx.strokeStyle = this.options.color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    samples.forEach((sample, index) => {
      const pointX = x(sample.t);
      const pointY = y(sample[this.options.key]);
      if (index === 0) ctx.moveTo(pointX, pointY);
      else ctx.lineTo(pointX, pointY);
    });
    ctx.stroke();

    const cursorX = x(current.t);
    const cursorY = y(current[this.options.key]);
    ctx.strokeStyle = "rgba(31, 43, 46, 0.42)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cursorX, padding.top);
    ctx.lineTo(cursorX, height - padding.bottom);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = this.options.color;
    ctx.beginPath();
    ctx.arc(cursorX, cursorY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#413d3a";
    ctx.font = "600 12px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`${this.options.symbol} (${this.options.unit})`, padding.left, 4);
    ctx.textAlign = "right";
    ctx.fillText("t (s)", width - padding.right, 4);
  }

  private resize(): { width: number; height: number } {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(280, Math.round(rect.width));
    const height = Math.max(160, Math.round(rect.height));
    const internalWidth = Math.round(width * ratio);
    const internalHeight = Math.round(height * ratio);
    if (this.canvas.width !== internalWidth || this.canvas.height !== internalHeight) {
      this.canvas.width = internalWidth;
      this.canvas.height = internalHeight;
    }
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { width, height };
  }

  private compact(value: number): string {
    const magnitude = Math.abs(value);
    const text = magnitude >= 100
      ? value.toFixed(0)
      : magnitude >= 10
        ? value.toFixed(1)
        : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    return text === "-0" ? "0" : text.replace("-", "−");
  }
}
