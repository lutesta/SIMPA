// Outils de dessin partagés par les onglets des outils mathématiques : repère orthonormé,
// courbes, vecteurs, points déplaçables. Couleurs reprises du polycopié (config/preamble.tex).

import { CANVAS_MATH_FONT, formatSignificant, niceTicks, resizeCanvas } from "../oscillators/plot";

export { CANVAS_MATH_FONT };

export const POLY = {
  blue: "#245B78",
  orange: "#C66A1B",
  green: "#39735A",
  red: "#A63D40",
  rouge: "#7D2638",
  purple: "#6A4C93",
  yellow: "#D99E24",
  ink: "#413d3a",
  muted: "#6f6b68",
  grid: "#ebe8e1",
  axis: "#8d8984",
} as const;

export interface WorldBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface ViewportOptions {
  /** Même échelle sur les deux axes (cercle rond, angles droits visibles). */
  equalScale?: boolean;
  padding?: { top: number; right: number; bottom: number; left: number };
  minWidth?: number;
  minHeight?: number;
}

/** Canevas muni d’un repère : conversions monde ↔ pixels et primitives de dessin. */
export class Viewport {
  readonly ctx: CanvasRenderingContext2D;
  width = 0;
  height = 0;
  private bounds: WorldBounds = { xMin: -1, xMax: 1, yMin: -1, yMax: 1 };
  private scaleX = 1;
  private scaleY = 1;
  private originX = 0;
  private originY = 0;

  constructor(readonly canvas: HTMLCanvasElement, private readonly options: ViewportOptions = {}) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.ctx = context;
  }

  /** Redimensionne le canevas, fixe la fenêtre visible et efface le fond. */
  begin(requested: WorldBounds): WorldBounds {
    const size = resizeCanvas(this.canvas, this.ctx, this.options.minWidth ?? 240, this.options.minHeight ?? 180);
    this.width = size.width;
    this.height = size.height;
    const padding = this.options.padding ?? { top: 12, right: 12, bottom: 12, left: 12 };
    const plotWidth = Math.max(1, this.width - padding.left - padding.right);
    const plotHeight = Math.max(1, this.height - padding.top - padding.bottom);
    let bounds = { ...requested };
    if (this.options.equalScale) {
      // On élargit la fenêtre dans une direction pour garder des unités carrées.
      const spanX = requested.xMax - requested.xMin;
      const spanY = requested.yMax - requested.yMin;
      const scale = Math.min(plotWidth / spanX, plotHeight / spanY);
      const extraX = (plotWidth / scale - spanX) / 2;
      const extraY = (plotHeight / scale - spanY) / 2;
      bounds = { xMin: requested.xMin - extraX, xMax: requested.xMax + extraX, yMin: requested.yMin - extraY, yMax: requested.yMax + extraY };
    }
    this.bounds = bounds;
    this.scaleX = plotWidth / (bounds.xMax - bounds.xMin);
    this.scaleY = plotHeight / (bounds.yMax - bounds.yMin);
    this.originX = padding.left - bounds.xMin * this.scaleX;
    this.originY = padding.top + bounds.yMax * this.scaleY;
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.fillStyle = "#ffffff";
    this.ctx.fillRect(0, 0, this.width, this.height);
    return bounds;
  }

  get visible(): WorldBounds {
    return this.bounds;
  }

  /** Nombre de pixels par unité (axe horizontal). */
  get unit(): number {
    return this.scaleX;
  }

  px(x: number): number {
    return this.originX + x * this.scaleX;
  }

  py(y: number): number {
    return this.originY - y * this.scaleY;
  }

  toWorld(pixelX: number, pixelY: number): { x: number; y: number } {
    return { x: (pixelX - this.originX) / this.scaleX, y: (this.originY - pixelY) / this.scaleY };
  }

  /** Grille, axes fléchés passant par l’origine et graduations. */
  drawAxes(options: { xLabel?: string; yLabel?: string; ticks?: boolean; xTicks?: Array<{ value: number; label: string }> } = {}): void {
    const { ctx } = this;
    const { xMin, xMax, yMin, yMax } = this.bounds;
    const xTicks = options.xTicks ?? niceTicks(xMin, xMax, Math.max(3, Math.floor(this.width / 70))).map((value) => ({ value, label: formatSignificant(value, 3) }));
    const yTicks = niceTicks(yMin, yMax, Math.max(3, Math.floor(this.height / 55)));
    ctx.lineWidth = 1;
    ctx.strokeStyle = POLY.grid;
    for (const tick of xTicks) this.line(tick.value, yMin, tick.value, yMax);
    for (const value of yTicks) this.line(xMin, value, xMax, value);

    const axisY = Math.min(Math.max(0, yMin), yMax);
    const axisX = Math.min(Math.max(0, xMin), xMax);
    ctx.strokeStyle = POLY.axis;
    ctx.lineWidth = 1.3;
    this.line(xMin, axisY, xMax, axisY);
    this.line(axisX, yMin, axisX, yMax);
    this.arrowHead(this.px(xMax), this.py(axisY), 0, POLY.axis, 8);
    this.arrowHead(this.px(axisX), this.py(yMax), -Math.PI / 2, POLY.axis, 8);

    if (options.ticks !== false) {
      ctx.font = `11px ${CANVAS_MATH_FONT}`;
      ctx.fillStyle = POLY.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (const tick of xTicks) {
        if (Math.abs(tick.value - axisX) < 1e-9 || this.px(tick.value) > this.width - 24) continue;
        ctx.fillText(tick.label, this.px(tick.value), this.py(axisY) + 5);
      }
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (const value of yTicks) {
        if (Math.abs(value - axisY) < 1e-9 || this.py(value) < 18) continue;
        ctx.fillText(formatSignificant(value, 3), this.px(axisX) - 6, this.py(value));
      }
    }
    ctx.font = `italic 13px ${CANVAS_MATH_FONT}`;
    ctx.fillStyle = POLY.ink;
    if (options.xLabel) {
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText(options.xLabel, this.width - 6, this.py(axisY) - 6);
    }
    if (options.yLabel) {
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(options.yLabel, this.px(axisX) + 8, 4);
    }
  }

  line(x1: number, y1: number, x2: number, y2: number): void {
    this.ctx.beginPath();
    this.ctx.moveTo(this.px(x1), this.py(y1));
    this.ctx.lineTo(this.px(x2), this.py(y2));
    this.ctx.stroke();
  }

  segment(x1: number, y1: number, x2: number, y2: number, color: string, width = 2, dash: number[] = []): void {
    this.ctx.save();
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.setLineDash(dash);
    this.ctx.lineCap = "round";
    this.line(x1, y1, x2, y2);
    this.ctx.restore();
  }

  /**
   * Courbe y = f(x) échantillonnée en pixels. Le tracé s’interrompt hors du domaine (NaN)
   * et aux sauts verticaux (asymptotes de tan x, 1/x).
   */
  curve(f: (x: number) => number, color: string, width = 2.4, dash: number[] = [], range?: [number, number]): void {
    const { ctx } = this;
    const [from, to] = range ?? [this.bounds.xMin, this.bounds.xMax];
    const span = this.bounds.yMax - this.bounds.yMin;
    const steps = Math.max(2, Math.ceil(((to - from) * this.scaleX) / 1.5));
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.setLineDash(dash);
    ctx.beginPath();
    let drawing = false;
    let previous = Number.NaN;
    for (let index = 0; index <= steps; index += 1) {
      const x = from + ((to - from) * index) / steps;
      const y = f(x);
      if (!Number.isFinite(y)) {
        drawing = false;
        continue;
      }
      // Saut d’un bord à l’autre de la fenêtre avec changement de signe : asymptote, on lève le crayon.
      const jump = drawing && Math.abs(y - previous) > span && Math.sign(y) !== Math.sign(previous);
      const pixelY = this.py(this.clampY(y));
      if (drawing && !jump) ctx.lineTo(this.px(x), pixelY);
      else ctx.moveTo(this.px(x), pixelY);
      drawing = true;
      previous = y;
    }
    ctx.stroke();
    ctx.restore();
  }

  /** Remplit l’aire entre la courbe et l’axe des abscisses, sur [a, b]. */
  fillUnder(f: (x: number) => number, a: number, b: number, positive: string, negative: string): void {
    const { ctx } = this;
    const steps = Math.max(2, Math.ceil(Math.abs(b - a) * this.scaleX));
    for (const [sign, color] of [[1, positive], [-1, negative]] as const) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(this.px(a), this.py(0));
      for (let index = 0; index <= steps; index += 1) {
        const x = a + ((b - a) * index) / steps;
        const y = f(x);
        const clipped = Number.isFinite(y) ? (sign > 0 ? Math.max(0, y) : Math.min(0, y)) : 0;
        ctx.lineTo(this.px(x), this.py(this.clampY(clipped)));
      }
      ctx.lineTo(this.px(b), this.py(0));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /** Vecteur fléché de (x1, y1) à (x2, y2). */
  vector(x1: number, y1: number, x2: number, y2: number, color: string, width = 3): void {
    const startX = this.px(x1);
    const startY = this.py(y1);
    const endX = this.px(x2);
    const endY = this.py(y2);
    const length = Math.hypot(endX - startX, endY - startY);
    if (length < 1) return;
    const angle = Math.atan2(endY - startY, endX - startX);
    const head = Math.min(13, length * 0.45);
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX - Math.cos(angle) * head * 0.8, endY - Math.sin(angle) * head * 0.8);
    ctx.stroke();
    ctx.restore();
    this.arrowHead(endX, endY, angle, color, head);
  }

  arrowHead(x: number, y: number, angle: number, color: string, size: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - size * Math.cos(angle - 0.38), y - size * Math.sin(angle - 0.38));
    ctx.lineTo(x - size * Math.cos(angle + 0.38), y - size * Math.sin(angle + 0.38));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  point(x: number, y: number, color: string, radius = 5.5, ring = true): void {
    if (!Number.isFinite(y)) return;
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.px(x), this.py(y), radius, 0, Math.PI * 2);
    ctx.fill();
    if (ring) ctx.stroke();
    ctx.restore();
  }

  /** Poignée déplaçable : disque plein entouré d’un halo. */
  handle(x: number, y: number, color: string): void {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = `${color}2e`;
    ctx.beginPath();
    ctx.arc(this.px(x), this.py(y), 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    this.point(x, y, color, 6.5);
  }

  /** Texte en police des formules, avec un liseré blanc pour rester lisible sur les tracés. */
  label(text: string, x: number, y: number, color: string, options: { align?: CanvasTextAlign; baseline?: CanvasTextBaseline; dx?: number; dy?: number; size?: number; italic?: boolean; bold?: boolean } = {}): void {
    const { ctx } = this;
    ctx.save();
    ctx.font = `${options.italic === false ? "" : "italic "}${options.bold ? "700 " : ""}${options.size ?? 14}px ${CANVAS_MATH_FONT}`;
    ctx.textAlign = options.align ?? "left";
    ctx.textBaseline = options.baseline ?? "middle";
    const pixelX = this.px(x) + (options.dx ?? 0);
    const pixelY = this.py(y) + (options.dy ?? 0);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineJoin = "round";
    ctx.strokeText(text, pixelX, pixelY);
    ctx.fillStyle = color;
    ctx.fillText(text, pixelX, pixelY);
    ctx.restore();
  }

  /**
   * Légende dans le graphe, sur un cartouche blanc. Elle se place dans le coin qui masque
   * le moins les courbes `avoid` (en haut à gauche à égalité). Un texte trop long pour la
   * largeur du canevas est coupé avec « … ».
   */
  legend(rows: LegendRow[], avoid: Array<(x: number) => number> = []): void {
    const { ctx } = this;
    const swatch = 26;
    const padding = 10;
    const rowHeight = 22;
    const margin = 26;
    const maxText = this.width - 2 * margin - swatch - 3 * padding;
    ctx.save();
    ctx.font = `14px ${CANVAS_MATH_FONT}`;
    const fit = (text: string) => {
      if (ctx.measureText(text).width <= maxText) return text;
      let cut = text;
      while (cut.length > 4 && ctx.measureText(`${cut}…`).width > maxText) cut = cut.slice(0, -1);
      return `${cut.trimEnd()}…`;
    };
    const texts = rows.map((row) => fit(row.text));
    const boxWidth = Math.max(...texts.map((text) => ctx.measureText(text).width)) + swatch + 3 * padding;
    const boxHeight = rows.length * rowHeight + padding;
    const corners = [
      { left: margin, top: margin },
      { left: this.width - margin - boxWidth, top: margin },
      { left: margin, top: this.height - margin - boxHeight },
      { left: this.width - margin - boxWidth, top: this.height - margin - boxHeight },
    ];
    // Nombre de points des courbes qui tomberaient sous le cartouche (un point tous les 3 px).
    const hidden = (corner: { left: number; top: number }) => {
      let count = 0;
      for (let pixel = corner.left; pixel <= corner.left + boxWidth; pixel += 3) {
        const x = this.toWorld(pixel, 0).x;
        for (const f of avoid) {
          const y = this.py(f(x));
          if (Number.isFinite(y) && y >= corner.top - 4 && y <= corner.top + boxHeight + 4) count += 1;
        }
      }
      return count;
    };
    let best = corners[0] ?? { left: margin, top: margin };
    let bestCount = hidden(best);
    for (const corner of corners.slice(1)) {
      const count = hidden(corner);
      if (count < bestCount) {
        best = corner;
        bestCount = count;
      }
    }
    const { left, top } = best;
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.strokeStyle = "rgba(65, 61, 58, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(left, top, boxWidth, boxHeight, 6);
    ctx.fill();
    ctx.stroke();
    rows.forEach((row, index) => {
      const y = top + padding / 2 + rowHeight * (index + 0.5);
      const x = left + padding;
      if (row.kind === "zone") {
        ctx.fillStyle = row.color;
        ctx.fillRect(x, y - 6, swatch, 12);
      } else {
        ctx.strokeStyle = row.color;
        ctx.lineWidth = 3.4;
        ctx.setLineDash(row.kind === "dashed" ? [7, 4] : []);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + swatch, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = row.kind === "zone" ? POLY.ink : row.color;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(texts[index] ?? "", x + swatch + padding, y);
    });
    ctx.restore();
  }

  private clampY(y: number): number {
    const span = this.bounds.yMax - this.bounds.yMin;
    return Math.max(this.bounds.yMin - 2 * span, Math.min(this.bounds.yMax + 2 * span, y));
  }
}

export interface LegendRow {
  /** Trait plein, trait en tirets ou pastille de surface. */
  kind: "line" | "dashed" | "zone";
  color: string;
  text: string;
}

export interface DragTarget<Id extends string> {
  id: Id;
  /** Position de la poignée, en pixels. */
  x: number;
  y: number;
}

/**
 * Rend des poignées déplaçables à la souris et au doigt. `targets` donne les poignées
 * actuelles (en pixels) ; `onDrag` reçoit la position du pointeur en coordonnées du monde.
 */
export function enableDragging<Id extends string>(
  viewport: Viewport,
  targets: () => Array<DragTarget<Id>>,
  onDrag: (id: Id, world: { x: number; y: number }) => void,
  options: { fallback?: Id; radius?: number } = {},
): void {
  const { canvas } = viewport;
  let active: Id | null = null;
  const radius = options.radius ?? 22;
  const position = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const nearest = (point: { x: number; y: number }): Id | null => {
    let best: Id | null = null;
    let bestDistance = radius;
    for (const target of targets()) {
      const distance = Math.hypot(target.x - point.x, target.y - point.y);
      if (distance <= bestDistance) {
        best = target.id;
        bestDistance = distance;
      }
    }
    return best ?? options.fallback ?? null;
  };
  canvas.addEventListener("pointerdown", (event) => {
    const point = position(event);
    active = nearest(point);
    if (!active) return;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
    onDrag(active, viewport.toWorld(point.x, point.y));
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", (event) => {
    const point = position(event);
    if (active) {
      onDrag(active, viewport.toWorld(point.x, point.y));
      return;
    }
    canvas.classList.toggle("is-grabbable", nearest(point) !== null);
  });
  const release = () => {
    active = null;
    canvas.classList.remove("is-dragging");
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
}
