import type { KinematicsState } from "../simulations/kinematics-1d/model";

export class MotionTrack {
  private readonly context: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.context = context;
  }

  render(samples: KinematicsState[], current: KinematicsState): void {
    const { width, height } = this.resize();
    const ctx = this.context;
    const positions = samples.map((sample) => sample.x);
    let min = Math.min(...positions, 0);
    let max = Math.max(...positions, 0);
    const range = max - min || 2;
    min -= range * 0.1;
    max += range * 0.1;
    const left = 48;
    const right = width - 48;
    const axisY = Math.round(height * 0.58);
    const toPixel = (position: number) => left + ((position - min) / (max - min)) * (right - left);

    ctx.clearRect(0, 0, width, height);

    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#fff4f4");
    gradient.addColorStop(1, "#f3f7f7");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "#79817f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, axisY);
    ctx.lineTo(right + 8, axisY);
    ctx.stroke();
    ctx.fillStyle = "#79817f";
    ctx.beginPath();
    ctx.moveTo(right + 8, axisY);
    ctx.lineTo(right, axisY - 5);
    ctx.lineTo(right, axisY + 5);
    ctx.closePath();
    ctx.fill();

    ctx.font = "12px Inter, system-ui, sans-serif";
    ctx.fillStyle = "#686d6b";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let index = 0; index <= 6; index += 1) {
      const position = min + (index / 6) * (max - min);
      const pixel = toPixel(position);
      ctx.beginPath();
      ctx.moveTo(pixel, axisY - 5);
      ctx.lineTo(pixel, axisY + 5);
      ctx.stroke();
      ctx.fillText(`${this.compact(position)} m`, pixel, axisY + 12);
    }

    const startX = toPixel(samples[0]?.x ?? current.x);
    ctx.strokeStyle = "rgba(181, 31, 31, 0.30)";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(startX, axisY);
    ctx.lineTo(toPixel(current.x), axisY);
    ctx.stroke();

    const mobileX = toPixel(current.x);
    ctx.shadowColor = "rgba(181, 31, 31, 0.24)";
    ctx.shadowBlur = 15;
    ctx.fillStyle = "#ff0000";
    ctx.beginPath();
    ctx.arc(mobileX, axisY, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();

    const arrowLength = Math.max(-54, Math.min(54, current.v * 7));
    if (Math.abs(arrowLength) > 3) {
      const arrowY = axisY - 36;
      ctx.strokeStyle = "#007480";
      ctx.fillStyle = "#007480";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mobileX, arrowY);
      ctx.lineTo(mobileX + arrowLength, arrowY);
      ctx.stroke();
      const direction = Math.sign(arrowLength);
      ctx.beginPath();
      ctx.moveTo(mobileX + arrowLength, arrowY);
      ctx.lineTo(mobileX + arrowLength - direction * 8, arrowY - 5);
      ctx.lineTo(mobileX + arrowLength - direction * 8, arrowY + 5);
      ctx.closePath();
      ctx.fill();
      ctx.font = "600 12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("v", mobileX + arrowLength / 2, arrowY - 5);
    }

    ctx.fillStyle = "#413d3a";
    ctx.font = "700 13px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(`x = ${this.compact(current.x)} m`, mobileX, axisY - 56);
  }

  private resize(): { width: number; height: number } {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(480, Math.round(rect.width));
    const height = Math.max(190, Math.round(rect.height));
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
    const digits = Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2;
    const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
    return rounded.toFixed(digits).replace(/\.0+$|(?<=\.[0-9])0+$/, "").replace("-", "−");
  }
}
