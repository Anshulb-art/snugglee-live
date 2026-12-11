export type NobilityRank = Readonly<{ name: string; accent: string; dark: string; highlight: string }>;
export function nobilityRank(tier: number): NobilityRank | null;
