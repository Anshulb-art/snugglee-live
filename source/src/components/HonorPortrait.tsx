import React, {memo} from "react";
import { View } from "react-native";
import { Avatar } from "./Avatar";
import { AvatarDecorationContext } from "./AvatarDecorationContext";
import { useFrameClock } from "./AvatarFrame";
import { VerificationBadge } from "./VerificationBadge";
import { useFrameLayers } from "./SignatureFrame";
import { honorLayout, honorMotion, type HonorKey } from "./honorMotion";

type Person = { name: string; uri?: string | null };
const artwork = {
  sol:    [require("../../assets/honors/sol.png"), require("../../assets/frames/victory_laurel-light.png")],
  boreal: [require("../../assets/honors/boreal.png"), require("../../assets/frames/frost_regalia-light.png")],
  dawn:   [require("../../assets/honors/dawn.png"), require("../../assets/frames/sakura_blush-light.png")],
  twin:   [require("../../assets/honors/twin.png"), require("../../assets/frames/sakura_blush-light.png")],
} as const;

// Presentation only. Rank comes from the current results, never from a saved item.
function Mount({ art, size, still, people, verified }: {
  art: HonorKey; size: number; still: boolean; people: Person[]; verified?: boolean;
}) {
  const {height, duration, faces} = honorLayout[art];
  const [ring, light] = artwork[art];
  const phase = useFrameClock(still ? 0 : duration);
  const overlay = useFrameLayers(size, phase, light, art, honorMotion, ring, height*size);
  return (
    <View pointerEvents="none" style={{width: size, height: height*size, flexShrink: 0}}>
      {faces.map(([x, y, d], index) => {
        const diameter = d*size;
        return (
          <View key={index} style={{position:"absolute", left:(x-d/2)*size, top:(y-d/2)*size}}>
            <AvatarDecorationContext.Provider value={diameter}>
              <Avatar {...people[index]} size={diameter} />
            </AvatarDecorationContext.Provider>
          </View>
        );
      })}
      {overlay}
      {verified && (
        <View style={{position:"absolute", right:size*.12, bottom:size*.1}}>
          <VerificationBadge size={Math.min(23, Math.max(14, size*.153))} />
        </View>
      )}
    </View>
  );
}

const places = {1:"sol", 2:"boreal", 3:"dawn"} as const;
export const HonorPortrait = memo(function HonorPortrait({
  rank, size, name, uri, still = false, verified,
}: Person & { rank: 1|2|3; size: number; still?: boolean; verified?: boolean }) {
  return <Mount art={places[rank]} size={size} still={still} people={[{name,uri}]} verified={verified}/>;
});

export const DuoPortrait = memo(function DuoPortrait({
  left, right, size, motionEnabled = true,
}: { left: Person; right: Person; size: number; motionEnabled?: boolean }) {
  return <Mount art="twin" size={size} still={!motionEnabled} people={[left,right]} />;
});
