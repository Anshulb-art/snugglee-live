import { NobilityCrest } from './NobilityArt';
import { nobilityRank } from './nobilityRanks';
import { JewelCrest } from './JewelCrest';
import { StyleSheet,Text,View } from "react-native";
import { SovereignCrest,sovereign } from "./SovereignArtwork";
export type MembershipKind = "vip" | "aristocracy";
export const TIER_COLORS = [
  "#9CE7DF",
  "#9DCBFF",
  "#C4AEFF",
  "#FBAED8",
  "#FFBF7F",
  "#FFE19A",
  "#CFBBFF",
  "#FFF0BE",
];
export function membershipTone(kind: MembershipKind, tier: number): string {
  return (kind === 'aristocracy' ? nobilityRank(tier)?.accent : null) ?? TIER_COLORS[Math.min(8, Math.max(1, tier)) - 1] ?? TIER_COLORS[0];
}
export function membershipTitle(kind: MembershipKind, tier: number, name?: string | null): string {
  const roman = ROMAN[Math.min(8, Math.max(1, tier)) - 1];
  if (kind === 'aristocracy') return nobilityRank(tier)?.name ?? (name || ARISTOCRACY_EXTENDED[tier] || 'Aristocracy ' + roman);
  return name || 'VIP ' + roman;
}
const ARISTOCRACY_EXTENDED: Record<number, string> = { 6: 'Duke', 7: 'Prince', 8: 'Sovereign' };
export const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
export function TierEmblem({
  kind,
  tier,
  size = 84,
}: {
  kind: MembershipKind;
  tier: number;
  size?: number;
}) {
  const level = Math.max(1, Math.min(8, Math.floor(tier) || 1));
  if (kind === 'aristocracy' && nobilityRank(level)) return <NobilityCrest tier={level} size={size} />;
  if (level === 8) return <View accessible accessibilityLabel={`${kind === 'vip' ? 'VIP' : 'Aristocracy'} tier 8`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <SovereignCrest size={size}/>
    {size >= 48 ? <View style={{ position: 'absolute', bottom: size * .035, borderRadius: 20, borderWidth: 1, borderColor: sovereign.gold, backgroundColor: sovereign.ink, paddingHorizontal: size * .11, paddingVertical: 2 }}>
      <Text style={{ color: sovereign.ivory, fontSize: Math.max(11, size * .115), fontWeight: '800', letterSpacing: 1 }}>VIII</Text>
    </View> : null}
  </View>;
  return <JewelCrest tier={level} size={size} prestige={kind==='aristocracy'}/>;
}
export function MembershipBadge({
  kind,
  tier,
  name,
  appearance = "dark",
}: {
  kind: MembershipKind;
  tier: number;
  name?: string;
  appearance?: "dark" | "light";
}) {
  if (tier < 1) return null;
  const color = appearance === "light" ? "#62416E" : membershipTone(kind, tier);
  return (
    <View
      style={[
        s.badge,
        { borderColor: color + "60", backgroundColor: color + "18" },
      ]}
    >
      <TierEmblem kind={kind} tier={tier} size={30} />
      <Text numberOfLines={1} style={[s.label, { color }]}>
        {membershipTitle(kind, tier, name)}
      </Text>
    </View>
  );
}
const s = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 20,
    paddingRight: 10,
    paddingLeft: 2,
    minHeight: 32,
  },
  label: { fontSize: 12, fontWeight: "800", flexShrink: 1 },
});
