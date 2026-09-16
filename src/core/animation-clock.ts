export class AnimationClock {
  private elapsed = 0;
  private previousTimestamp: number | null = null;
  private running = false;

  get time(): number {
    return this.elapsed;
  }

  get isRunning(): boolean {
    return this.running;
  }

  play(): void {
    this.running = true;
    this.previousTimestamp = null;
  }

  pause(): void {
    this.running = false;
    this.previousTimestamp = null;
  }

  reset(): void {
    this.elapsed = 0;
    this.previousTimestamp = null;
  }

  seek(time: number): void {
    this.elapsed = Math.max(0, time);
    this.previousTimestamp = null;
  }

  tick(timestamp: number, timeScale: number, duration: number): boolean {
    if (!this.running) return false;

    if (this.previousTimestamp === null) {
      this.previousTimestamp = timestamp;
      return false;
    }

    const deltaSeconds = Math.min((timestamp - this.previousTimestamp) / 1000, 0.1);
    this.previousTimestamp = timestamp;
    this.elapsed = Math.min(duration, this.elapsed + deltaSeconds * timeScale);

    if (this.elapsed >= duration) this.pause();
    return true;
  }
}
