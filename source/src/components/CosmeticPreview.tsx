import { LinearGradient } from 'expo-linear-gradient';
import { DoorOpen,Mic2,Sparkles } from 'lucide-react-native';
import { useState } from "react";
import { Image,Pressable,StyleSheet,Text,View } from "react-native";
import { MOTORCYCLE_ART } from './MotorcycleEntrance';
import { ENTRANCE_ASSETS,SequenceEntranceVariant } from './AnimatedEntranceSequence';
import { Avatar } from './Avatar';
import { AnimatedSeatFrame,resolveFrameVariant } from './AvatarFrame';
import { resolveEntrance } from './entranceCatalog';
import { EntranceEffectPreview } from './PremiumMotion';
import { RoomMessageBubble } from './RoomMessageBubble';
import { SovereignCrest,sovereign } from './SovereignArtwork';
import { atlasFrameAspectRatio, entranceContentRect, entranceContentAspectRatio, atlasCropLayout } from './entrancePlayback';

export type CosmeticVisual = { sku: string; name: string; type: string };
export function CosmeticPreview({ item, name = 'You', uri, thumbnail = false, artworkOnly = false }: {
  item: CosmeticVisual; name?: string; uri?: string | null; thumbnail?: boolean; artworkOnly?: boolean;
}) {
  if (item.type === 'frame') return <AnimatedSeatFrame variant={resolveFrameVariant(item.sku, item.name)} size={thumbnail ? 72 : 118}>
    {artworkOnly ? null : <Avatar name={name} uri={uri} size={thumbnail ? 44 : 106}/>}
  </AnimatedSeatFrame>;
  if (item.type === 'chat_bubble') return thumbnail ? <SovereignCrest size={54}/> :
    <View style={s.bubble}><RoomMessageBubble sku={item.sku} text="Make yourself at home ✨"/></View>;
  if (item.type === 'entrance') {
    const variant = resolveEntrance(item.sku, item.name);
    if (thumbnail) return variant ? <EntranceThumbnail variant={variant} name={item.name}/> : <DoorOpen size={30} color={sovereign.gold}/>;
    return variant ? <EntrancePreview variant={variant}/> : <Text style={s.caption}>Animation unavailable</Text>;
  }
  if (item.type === 'mic_skin') return <View style={[s.mic, thumbnail && s.micSmall]}>
    {!thumbnail ? <SovereignCrest size={66}/> : null}<Mic2 size={thumbnail ? 27 : 36} color={sovereign.gold}/>
  </View>;
  if (thumbnail) return <Sparkles size={30} color={sovereign.amethyst}/>;
  return <LinearGradient colors={['#594073', '#352246', '#23192F']} style={s.theme}>
    {!artworkOnly ? <Avatar name={name} uri={uri} size={68}/> : null}<Text style={s.caption}>{item.name}</Text>
  </LinearGradient>;
}
/** Collection rows show a still from the actual effect, without starting a player per item. */
function EntranceThumbnail({variant,name}:{variant:SequenceEntranceVariant;name:string}) {
  const asset=ENTRANCE_ASSETS[variant], size=112;
  if(asset.format==='motorcycle') return <Image source={MOTORCYCLE_ART[asset.variant]} fadeDuration={0} resizeMode="contain" style={{width:size,height:96}} accessibilityLabel={name}/>;
  if(asset.format==='sovereign') return <SovereignCrest size={82}/>;
  if(asset.format==='cinematic') return <Image source={asset.poster} fadeDuration={0} resizeMode="contain" style={{width:size,height:size}} accessibilityLabel={name}/>;
  if(asset.format==='atlas') {
    const frame=Math.min(asset.frameCount-1,Math.floor(asset.frameCount/2));
    const source = Image.resolveAssetSource?.(asset.source);
    const crop = entranceContentRect(variant);
    const ratio = entranceContentAspectRatio(source ? atlasFrameAspectRatio(source.width,source.height,asset.columns,asset.rows) : 1, crop);
    const width = Math.min(size,size*ratio), height = width/ratio;
    return <View accessible accessibilityLabel={name} style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{width,height,overflow:'hidden'}}><Image accessible={false} source={asset.source} fadeDuration={0} resizeMode="stretch" style={{position:'absolute',...atlasCropLayout(width,height,asset.columns,asset.rows,frame,crop)}}/></View></View>;
  }
  if(asset.format==='frames') return <Image source={asset.frames[Math.floor(asset.frames.length/2)]} fadeDuration={0} resizeMode="contain" style={{width:size,height:size}} accessibilityLabel={name}/>;
  return <DoorOpen size={30} color={sovereign.gold}/>;
}
function EntrancePreview({ variant }: { variant: NonNullable<ReturnType<typeof resolveEntrance>> }) {
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  return error ? <View style={{ alignItems: 'center', gap: 12 }}><Text style={s.caption}>{error}</Text>
    <Pressable accessibilityRole="button" onPress={() => { setError(''); setAttempt(n => n + 1); }} style={{ minHeight: 48, padding: 14 }}>
      <Text style={{ color: sovereign.gold, fontSize: 14 }}>Retry preview</Text>
    </Pressable></View> : <EntranceEffectPreview key={`${variant}-${attempt}`} variant={variant} compact onError={setError}/>;
}
const s = StyleSheet.create({
  bubble: { width: '100%', minHeight: 150, padding: 18, justifyContent: 'center', alignItems: 'center' },
  caption: { color: '#F4E6FC', fontSize: 14, lineHeight: 21, marginTop: 12 },
  mic: { width: 120, height: 144, borderRadius: 40, borderWidth: 1, borderColor: '#AD905B',
    backgroundColor: '#2E203C', alignItems: 'center', justifyContent: 'center' },
  micSmall: { width: 52, height: 56, borderRadius: 16 },
  theme: { width: '100%', minHeight: 180, borderRadius: 24, alignItems: 'center', justifyContent: 'center', padding: 18 },
});
