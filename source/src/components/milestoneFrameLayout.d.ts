export type MilestoneFrameLayout = {
  scale: number;
  frame: { left: number; top: number; width: number; height: number };
  sheet: { left: number; top: number; width: number; height: number };
  portrait: { left: number; top: number; diameter: number };
};
export const MILESTONE_FRAME_SHEET: Readonly<{ width: 2172; height: 724 }>;
export const MILESTONE_FRAME_CELLS: ReadonlyArray<Readonly<{ variant: string; x: number; y: number; width: number; height: number; centerX: number; centerY: number; opening: number }>>;
export function milestoneFrameLayout(variant: string, diameter: number): MilestoneFrameLayout | null;
