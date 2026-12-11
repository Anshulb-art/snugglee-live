export function createRoomEntranceGate(): {
  readonly ticket: number;
  reset(): number;
  pause(): void;
  isCurrent(candidate: number): boolean;
  tryStart(candidate: number, ready: boolean, variant: string | undefined, start: () => boolean): boolean;
};
