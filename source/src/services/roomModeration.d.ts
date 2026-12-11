export type ModerationIdentity = {
  id: string;
  platformRole?: string;
  roomRole?: string;
};
export function moderationRank(
  user: ModerationIdentity,
  creatorId: string,
): number;
export function memberPermissions(
  actor: ModerationIdentity,
  target: ModerationIdentity,
  creatorId: string,
): { moderate: boolean; blockRoom: boolean; manageAdmin: boolean; personalBlock: boolean };
export const MODERATION_TIMERS: { label: string; minutes: number }[];
