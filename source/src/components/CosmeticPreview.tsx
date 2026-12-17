import type { EntranceStyle } from '../room/entranceStyle';
import { LinearGradient } from 'expo-linear-gradient';
import { DoorOpen,Mic2,Sparkles } from 'lucide-react-native';
import { useState } from "react";
import { Image,Pressable,StyleSheet,Text,View } from "react-native";
import { MOTORCYCLE_ART } from './MotorcycleEntrance';
import { ENTRANCE_ASSETS,SequenceEntranceVariant } from './AnimatedEntranceSequence';
import { Avatar } from './Avatar';
import { AnimatedSeatFrame,resolveFrameVariant } from './AvatarFrame';
import { resolveEntrance } from './entranceCatalog';
import { RoomEntranceReplay } from '../room/RoomEntranceReplay';
import { RoomMessageBubble } from './RoomMessageBubble';
import { SovereignCrest,sovereign } from './SovereignArtwork';
import { hasArrivalFilm, entranceDurationMs, atlasFrameAspectRatio, entranceContentRect, entranceContentAspectRatio, atlasCropLayout } from './entrancePlayback';

export type CosmeticVisual = { sku: string; name: string; type: string };
export function CosmeticPreview({ item, name = 'You', uri, mode='ride', frameSku, thumbnail = false, artworkOnly = false }: {
  mode?: EntranceStyle; frameSku?: string; item: CosmeticVisual; name?: string; uri?: string | null; thumbnail?: boolean; artworkOnly?: boolean;
}) {
  if (item.type === 'frame') return <AnimatedSeatFrame motionEnabled={!thumbnail} variant={resolveFrameVariant(item.sku, item.name)} size={thumbnail ? 72 : 118}>
    {artworkOnly ? null : <Avatar name={name} uri={uri} size={thumbnail ? 44 : 106}/>}
  </AnimatedSeatFrame>;
  if (item.type === 'chat_bubble') return thumbnail ? <SovereignCrest size={54}/> :
    <View style={s.bubble}><RoomMessageBubble sku={item.sku} text="Make yourself at home ✨"/></View>;
  if (item.type === 'entrance') {
    const variant = resolveEntrance(item.sku, item.name);
    if (thumbnail) return variant ? editionPoster(item, variant, true) : <DoorOpen size={30} color={sovereign.gold}/>;
    return variant ? <EntrancePreview key={item.sku+mode} mode={mode} frameSku={frameSku} uri={uri} variant={variant} item={item} name={name}/> : <Text style={s.caption}>Animation unavailable</Text>;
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
  if(hasArrivalFilm(variant)) {
    // One cropped hero frame from the actual shot. No timers in scrolling lists.
    const {films} = require('./arrivalFilmAssets') as typeof import('./arrivalFilmAssets');
    const width=168, height=width/1.75;
    return <View style={{width,height,overflow:'hidden',borderRadius:12}}>
      <Image source={films[variant][9]} accessibilityLabel={name} fadeDuration={0} resizeMode="stretch"
        style={{width:width*3,height:height*4,position:'absolute',top:0,left:0}}/>
    </View>;
  }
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
// Consistent stills with the lighting colour of the room effect. No tile
// creates an animation, starts a clock or mounts a second subject.
function editionPoster(item: CosmeticVisual, variant: SequenceEntranceVariant, tile = false) {
  const tint = item.sku === 'entrance_dragon_crown' ? '#145352'
    : item.sku === 'entrance_phoenix_pursuit' ? '#864319'
    : item.sku === 'entrance_eclipse_run' ? '#47308F'
    : item.sku === 'level_50_signature_entrance' || variant === 'blossom_love' ? '#6A3456'
    : /blazing|dragon|infernal|phoenix|rosso|trike|red_/.test(variant) ? '#632824'
    : /gold|gilded|kings|limo|celestial/.test(variant) ? '#604125'
    : /galaxy|star|shadow|midnight/.test(variant) ? '#3A2960'
    : '#164163';
  return <LinearGradient
    accessible accessibilityLabel={item.name}
    colors={['#10141D',tint,'#0C1118']} locations={[0,.59,1]}
    style={{width:'100%',height:150,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>
    <EntranceThumbnail variant={variant} name={item.name}/>
    {tile && <Text style={{position:'absolute',top:10,left:10,color:'#F8F3ED',fontSize:11,fontWeight:'600'}}>
      {entranceDurationMs(variant)/1000}s
    </Text>}
  </LinearGradient>;
}
function EntrancePreview({ variant, item, name, mode, uri, frameSku }: {
  mode: EntranceStyle; uri?: string|null; frameSku?:string;
  variant: SequenceEntranceVariant;
  item: CosmeticVisual;
  name: string;
}) {
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  if (!done && !error) {
    return <RoomEntranceReplay uri={uri} mode={mode} frameSku={frameSku} name={name} variant={variant} sku={item.sku} entranceName={item.name}
      onError={setError} onComplete={() => setDone(true)}/>;
  }
  return <View style={{ alignItems: 'center', gap: 8 }}>
    {error ? <Text style={s.caption}>{error}</Text> : editionPoster(item, variant)}
    <Pressable accessibilityRole="button" onPress={() => { setError(''); setDone(false); }}
      style={{ minHeight: 48, padding: 14 }}>
      <Text style={{ color: sovereign.gold, fontSize: 14 }}>{error ? 'Retry preview' : 'Replay entrance'}</Text>
    </Pressable>
  </View>;
}
const s = StyleSheet.create({
  bubble: { width: '100%', minHeight: 150, padding: 18, justifyContent: 'center', alignItems: 'center' },
  caption: { color: '#F4E6FC', fontSize: 14, lineHeight: 21, marginTop: 12 },
  mic: { width: 120, height: 144, borderRadius: 40, borderWidth: 1, borderColor: '#AD905B',
    backgroundColor: '#2E203C', alignItems: 'center', justifyContent: 'center' },
  micSmall: { width: 52, height: 56, borderRadius: 16 },
  theme: { width: '100%', minHeight: 180, borderRadius: 24, alignItems: 'center', justifyContent: 'center', padding: 18 },
});
