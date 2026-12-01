// Tracé de courbes sur canevas pour l’oscillateur : plusieurs séries, axes « ronds », repères verticaux.
// `src/ui/line-chart.ts` arrondit les axes à l’entier et ne trace qu’une série, ce qui écraserait
// des amplitudes de quelques centimètres ; ce traceur reste propre à la simulation.

export const CANVAS_MATH_FONT = '"SIMPA Formules", "DejaVu Sans", Arial, sans-serif';

export interface PlotSeries {
  xs: ArrayLike<number>;
  ys: ArrayLike<number>;
  color: string;
  width?: number;
  dash?: number[];
}

export interface PlotMarker {
  x: number;
  label: string;
  color: string;
}

export interface PlotPoint {
  x: number;
  y: number;
  color: string;
}

export interface PlotRegion {
  from: number;
  to: number;
  color: string;
  label: string;
  labelColor: string;
}

export interface PlotOptions {
  xLabel: string;
  yLabel: string;
  xRange: [number, number];
  /** Bornes imposées ; sinon calculées à partir des séries (zéro toujours inclus). */
  yRange?: [number, number];
  /** Graduations imposées (par exemple 0, −π/2, −π pour le déphasage). */
  yTicks?: Array<{ value: number; label: string }>;
  series: PlotSeries[];
  markers?: PlotMarker[];
  /** Bandes verticales étiquetées (régime transitoire, régime permanent). */
  regions?: PlotRegion[];
  cursorX?: number | null;
  points?: PlotPoint[];
  /** Texte affiché en haut à droite de la zone de tracé. */
  note?: string;
}

/** Signe moins typographique, jamais de « −0 ». */
export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return value > 0 ? "∞" : "−∞";
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return (0).toFixed(digits).replace(/\.?0+$/, "") || "0";
  return rounded.toFixed(digits).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "").replace("-", "−");
}

/** Format à chiffres significatifs, pour des grandeurs d’ordres de grandeur variés. */
export function formatSignificant(value: number, significant = 3): string {
  if (!Number.isFinite(value)) return value > 0 ? "∞" : "−∞";
  // Les résidus d’arrondi (1e−16…) s’affichent comme zéro.
  if (Math.abs(value) < 1e-10) return "0";
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  if (magnitude >= 5 || magnitude <= -4) {
    const mantissa = Number((value / 10 ** magnitude).toFixed(significant - 1));
    if (mantissa === 0) return "0";
    return `${formatNumber(mantissa, significant - 1)}·10${superscript(magnitude)}`;
  }
  return formatNumber(value, Math.max(0, significant - 1 - magnitude));
}

function superscript(exponent: number): string {
  const digits = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  const text = String(Math.abs(exponent)).split("").map((digit) => digits[Number(digit)]).join("");
  return exponent < 0 ? `⁻${text}` : text;
}

export function niceTicks(min: number, max: number, target = 5): number[] {
  const span = max - min;
  if (!(span > 0)) return [min];
  const raw = span / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => span / candidate <= target + 0.5) ?? 10 * power;
  const ticks: number[] = [];
  for (let value = Math.ceil(min / step - 1e-9) * step; value <= max + step * 1e-9; value += step) {
    ticks.push(Math.abs(value) < step * 1e-9 ? 0 : value);
  }
  return ticks;
}

export class Plot {
  private readonly context: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.context = context;
  }

  render(options: PlotOptions): void {
    const { width, height } = resizeCanvas(this.canvas, this.context, 260, 150);
    const ctx = this.context;
    const padding = { top: options.markers?.length ? 38 : 24, right: 14, bottom: 30, left: 52 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const [xMin, xMax] = options.xRange;
    const [yMin, yMax] = options.yRange ?? this.autoRange(options.series);

    const px = (value: number) => padding.left + ((value - xMin) / (xMax - xMin)) * plotWidth;
    const py = (value: number) => padding.top + ((yMax - value) / (yMax - yMin)) * plotHeight;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    // Grille et graduations.
    ctx.lineWidth = 1;
    ctx.font = `11px ${CANVAS_MATH_FONT}`;
    ctx.fillStyle = "#6f706d";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const yTicks = options.yTicks ?? niceTicks(yMin, yMax, 4).map((value) => ({ value, label: formatSignificant(value, 2) }));
    for (const tick of yTicks) {
      const y = py(tick.value);
      ctx.strokeStyle = tick.value === 0 ? "#9a9896" : "#ebe8e1";
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();
      ctx.fillText(tick.label, padding.left - 6, y);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const value of niceTicks(xMin, xMax, Math.max(3, Math.floor(plotWidth / 70)))) {
      const x = px(value);
      ctx.strokeStyle = "#ebe8e1";
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, height - padding.bottom);
      ctx.stroke();
      ctx.fillText(formatSignificant(value, 3), x, height - padding.bottom + 6);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(padding.left, padding.top - 1, plotWidth, plotHeight + 2);
    ctx.clip();

    for (const region of options.regions ?? []) {
      const left = px(Math.max(xMin, region.from));
      const right = px(Math.min(xMax, region.to));
      if (right <= left) continue;
      ctx.fillStyle = region.color;
      ctx.fillRect(left, padding.top, right - left, plotHeight);
      ctx.font = `600 11px ${CANVAS_MATH_FONT}`;
      const labelWidth = ctx.measureText(region.label).width;
      if (labelWidth + 8 < right - left) {
        ctx.fillStyle = region.labelColor;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(region.label, (left + right) / 2, padding.top + 4);
      }
    }

    for (const marker of options.markers ?? []) {
      const x = px(marker.x);
      ctx.strokeStyle = marker.color;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, height - padding.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.lineJoin = "round";
    for (const series of options.series) {
      ctx.strokeStyle = series.color;
      ctx.lineWidth = series.width ?? 2;
      ctx.setLineDash(series.dash ?? []);
      ctx.beginPath();
      let drawing = false;
      for (let index = 0; index < series.xs.length; index += 1) {
        const value = series.ys[index];
        if (!Number.isFinite(value)) {
          drawing = false;
          continue;
        }
        // On borne les ordonnées pour que le tracé reste correct hors de la fenêtre.
        const y = py(Math.max(yMin - (yMax - yMin), Math.min(yMax + (yMax - yMin), value)));
        const x = px(series.xs[index]);
        if (drawing) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        drawing = true;
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    if (options.cursorX !== undefined && options.cursorX !== null) {
      const x = px(options.cursorX);
      ctx.strokeStyle = "rgba(31, 43, 46, 0.42)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, height - padding.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const point of options.points ?? []) {
      if (!Number.isFinite(point.y)) continue;
      ctx.fillStyle = point.color;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(point.x), py(point.y), 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Étiquettes des repères, au-dessus de la zone de tracé.
    ctx.font = `11px ${CANVAS_MATH_FONT}`;
    ctx.textBaseline = "bottom";
    let previousRight = -Infinity;
    for (const marker of [...(options.markers ?? [])].sort((a, b) => a.x - b.x)) {
      const x = px(marker.x);
      if (x < padding.left || x > width - padding.right) continue;
      const labelWidth = ctx.measureText(marker.label).width;
      const left = Math.max(x - labelWidth / 2, previousRight + 4);
      ctx.fillStyle = marker.color;
      ctx.textAlign = "left";
      ctx.fillText(marker.label, left, padding.top - 2);
      previousRight = left + labelWidth;
    }

    ctx.fillStyle = "#413d3a";
    ctx.font = `600 12px ${CANVAS_MATH_FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(options.yLabel, 6, 4);
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(options.xLabel, width - padding.right, height - 1);
    if (options.note) {
      ctx.font = `11px ${CANVAS_MATH_FONT}`;
      ctx.fillStyle = "#b51f1f";
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText(options.note, width - padding.right - 4, padding.top + 4);
    }
  }

  private autoRange(series: PlotSeries[]): [number, number] {
    let min = 0;
    let max = 0;
    for (const item of series) {
      for (let index = 0; index < item.ys.length; index += 1) {
        const value = item.ys[index];
        if (!Number.isFinite(value)) continue;
        if (value < min) min = value;
        if (value > max) max = value;
      }
    }
    if (max - min < 1e-12) {
      const half = Math.max(Math.abs(max), 1e-3);
      return [min - half, max + half];
    }
    const margin = (max - min) * 0.08;
    return [min < 0 ? min - margin : min, max > 0 ? max + margin : max];
  }
}

export function resizeCanvas(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  minWidth: number,
  minHeight: number,
): { width: number; height: number } {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(minWidth, Math.round(rect.width));
  const height = Math.max(minHeight, Math.round(rect.height));
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { width, height };
}
