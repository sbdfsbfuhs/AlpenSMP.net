export type MascotAction = "wave" | "jump" | "think";
export interface Mascot {
  play(name: MascotAction): void;
  stop(): void;
  rotate(rad: number): void;
  setLean(rad: number): void;
  setAway(away: boolean): void;
  dispose(): void;
}
export function createMascot(options: {
  host: HTMLElement;
  waveEvery?: number;
  trackPointer?: boolean;
  base?: boolean;
}): Mascot;
