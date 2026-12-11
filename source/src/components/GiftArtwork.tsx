import { memo } from 'react';
import { Image } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

export const GIFT_KINDS = [
  "rose",
  "heart",
  "crown",
  "car",
  "galaxy",
  "castle",
  "coffee",
  "teddy",
  "butterfly",
  "fireworks",
  "diamond",
  "rocket",
  "ring",
  "wings",
  "phoenix",
  "yacht",
] as const;
export type GiftArtKind = (typeof GIFT_KINDS)[number];
export function resolveGiftArt(key?: string | null): GiftArtKind | "unknown" {
  return GIFT_KINDS.includes(key as GiftArtKind)
    ? (key as GiftArtKind)
    : "unknown";
}
export const GIFT_COLORS: Record<GiftArtKind | "unknown", string> = {
  rose: "#FF548A",
  heart: "#FF75BD",
  crown: "#FFD16B",
  car: "#66D9FF",
  galaxy: "#B698FF",
  castle: "#F0C089",
  coffee: "#E7B388",
  teddy: "#E7AA7A",
  butterfly: "#B58CFF",
  fireworks: "#FFAF62",
  diamond: "#7DE6FF",
  rocket: "#FF8675",
  ring: "#FFC5E5",
  wings: "#BBE8FF",
  phoenix: "#FFAF57",
  yacht: "#79DBE8",
  unknown: "#B8AACA",
};

const ART: Record<GiftArtKind, number> = {
  rose: require('../../assets/gifts/gemstone/rose.png'),
  heart: require('../../assets/gifts/gemstone/heart.png'),
  crown: require('../../assets/gifts/gemstone/crown.png'),
  car: require('../../assets/gifts/gemstone/car.png'),
  galaxy: require('../../assets/gifts/gemstone/galaxy.png'),
  castle: require('../../assets/gifts/gemstone/castle.png'),
  coffee: require('../../assets/gifts/gemstone/coffee.png'),
  teddy: require('../../assets/gifts/gemstone/teddy.png'),
  butterfly: require('../../assets/gifts/gemstone/butterfly.png'),
  fireworks: require('../../assets/gifts/gemstone/fireworks.png'),
  diamond: require('../../assets/gifts/gemstone/diamond.png'),
  rocket: require('../../assets/gifts/gemstone/rocket.png'),
  ring: require('../../assets/gifts/gemstone/ring.png'),
  wings: require('../../assets/gifts/gemstone/wings.png'),
  phoenix: require('../../assets/gifts/gemstone/phoenix.png'),
  yacht: require('../../assets/gifts/gemstone/yacht.png'),
};

/** One transparent image for the catalog, profile collections, and room playback. */
export const GiftArtwork = memo(function GiftArtwork({ kind, size = 82 }: {
  kind: GiftArtKind | 'unknown';
  size?: number;
}) {
  if (kind !== 'unknown') return <Image
    source={ART[kind]} accessible={false} resizeMode="contain" fadeDuration={0}
    style={{ width: size, height: size }}
  />;
  // A newly added catalog key can still render until its artwork ships.
  return <Svg width={size} height={size} viewBox="0 0 100 100" accessible={false}>
    <Rect x={23} y={41} width={54} height={39} rx={7} fill="#302443" stroke="#CAA8EC" strokeWidth={2}/>
    <Rect x={18} y={32} width={64} height={16} rx={4} fill="#513B6A" stroke="#CAA8EC" strokeWidth={2}/>
    <Path d="M50 79V32C23 35 24 14 39 20C46 23 50 32 50 32C50 32 54 23 61 20C76 14 77 35 50 32" stroke="#E5C9AA" strokeWidth={3} fill="none"/>
  </Svg>;
});
