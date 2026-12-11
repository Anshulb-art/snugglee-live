import { memo } from 'react';
import { Image } from 'react-native';

const crests = [
  require('../../assets/nobility/crests/knight.png'),
  require('../../assets/nobility/crests/baron.png'),
  require('../../assets/nobility/crests/viscount.png'),
  require('../../assets/nobility/crests/count.png'),
  require('../../assets/nobility/crests/marquis.png'),
] as const;
const frames = [
  require('../../assets/nobility/frames/knight.png'),
  require('../../assets/nobility/frames/baron.png'),
  require('../../assets/nobility/frames/viscount.png'),
  require('../../assets/nobility/frames/count.png'),
  require('../../assets/nobility/frames/marquis.png'),
] as const;
type Props = { tier: number; size: number };

export const NobilityCrest = memo(function NobilityCrest({ tier, size }: Props) {
  const source = crests[tier - 1];
  return source ? <Image source={source} accessible={false} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} /> : null;
});

export const NobilityFrame = memo(function NobilityFrame({ tier, size }: Props) {
  const source = frames[tier - 1];
  return source ? <Image source={source} accessible={false} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} /> : null;
});
