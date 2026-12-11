import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet,Text,View } from 'react-native';
import { SovereignCrest,sovereign } from './SovereignArtwork';

/** Same wrapping, readable bubble in the shop, membership preview and live messages. */
export function RoomMessageBubble({ text, sku, mine = false, onMention }: { text: string; sku?: string; mine?: boolean; onMention?:(username:string)=>void }) {
  const royal = sku === 'bubble_royal_glass';
  return <View style={[s.wrap, royal && s.royalWrap]}>
    {royal ? <LinearGradient colors={['#4B2F5E', '#291C38', '#362540']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, s.surface]}/> : null}
    <View style={[s.body, !royal && (mine ? s.mine : s.normal)]}>
      <Text selectable style={s.text}>{text.split(/(@[a-zA-Z0-9_.]+)/g).map((part,i)=>part.startsWith('@')?<Text key={i} style={{color:'#B9DDFE',fontWeight:'700'}} onPress={onMention?()=>onMention(part.slice(1)):undefined}>{part}</Text>:part)}</Text>
    </View>
    {royal ? <View pointerEvents="none" accessible={false} style={s.crest}><SovereignCrest size={29}/></View> : null}
  </View>;
}
const s = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 17 },
  royalWrap: { borderWidth: 1, borderColor: sovereign.border, marginTop: 6 },
  surface: { borderRadius: 16 },
  body: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 16 },
  normal: { backgroundColor: 'rgba(20,16,34,.82)' },
  mine: { backgroundColor: '#443460' },
  text: { color: '#FFF5F8', fontSize: 14, lineHeight: 21, flexShrink: 1 },
  crest: { position: 'absolute', top: -17, right: 9 },
});
