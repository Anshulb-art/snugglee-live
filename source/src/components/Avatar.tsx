import React, { memo, useContext, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown, ShieldCheck } from 'lucide-react-native';
import { VerificationBadge } from './VerificationBadge';
import { PhotoLightbox } from './PhotoLightbox';
import { AvatarDecorationContext } from './AvatarDecorationContext';

// Pick a stable monogram colour when no usable profile photo is available.
const portraitTints: [string, string][] = [
  ["#94584F","#492936"], ["#517B78","#193940"], ["#655BA2","#302D5C"],
  ["#697A99","#2B374F"], ["#A05A7C","#512A4F"], ["#80694E","#3E3026"],
];
function monogramTint(name: string) {
  let index = 0;
  for (const letter of name.trim().normalize().toLowerCase()) index = (index*31 + letter.codePointAt(0)!) >>> 0;
  return portraitTints[index % portraitTints.length];
}

type Props = {
  name: string;
  uri?: string | null;
  /** Portrait diameter. Decorative frames supply their own fitted opening. */
  size?: number;
  speaking?: boolean;
  vip?: number;
  verified?: boolean;
  zoomable?: boolean;
  onPhotoError?: () => void;
  role?: 'owner' | 'super_admin' | 'admin' | 'moderator' | 'official' | 'user';
};

export const Avatar = memo(function Avatar({ name, uri, size = 48, speaking = false, vip = 0, verified = false, role = 'user', zoomable = false, onPhotoError }: Props) {
  const decoratedSize = useContext(AvatarDecorationContext);
  const portrait = decoratedSize ?? Math.max(16, size);
  const inset = decoratedSize ? 0 : Math.max(3, Math.min(6, Math.round(size * .065)));
  const diameter = portrait + inset * 2;
  const marker = Math.round(Math.max(14, Math.min(24, portrait * .25)));
  const [openPhoto, setOpenPhoto] = useState<string | null>(null);
  const photoIdentity = `${name}:${uri ?? ''}`;
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const photo = Boolean(uri && failedUri !== uri);
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase() || 'S';
  const gold = role === 'owner' || vip >= 8;
  const protectedRole = role === 'super_admin';
  const metal: [string, string, string] = gold
    ? ['#F0DFB5', '#A58449', '#DAC295']
    : protectedRole ? ['#C8E8DD', '#558C7F', '#A4CEC1']
    : ['#BECAD0', '#5C707A', '#92A6AE'];
  const content = <View style={[s.outer, { width: diameter, height: diameter }]}>
    {speaking ? <View pointerEvents="none" style={{position:'absolute',width:diameter+6,height:diameter+6,borderRadius:(diameter+6)/2,borderWidth:1.5,borderColor:'#8CCAB7'}}/> : null}
    {!decoratedSize ? <LinearGradient colors={metal} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: diameter / 2, opacity: gold || protectedRole ? 1 : .72 }]} /> : null}
    <View style={[s.portrait, { width: portrait, height: portrait, borderRadius: portrait / 2 }]}>
      {photo ? <Image source={{ uri: uri! }} key={photoIdentity} onError={() => { setFailedUri(uri!); setOpenPhoto(null); onPhotoError?.(); }} fadeDuration={0} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <>
        <LinearGradient colors={monogramTint(name)} start={{x: .2,y: 0}} end={{x: .85,y: 1}} style={StyleSheet.absoluteFill} />
        <Text allowFontScaling={false} style={[s.initials, { fontSize: portrait * .36 }]}>{initials}</Text>
      </>}
    </View>
    {role === 'owner' || protectedRole ? <View accessible accessibilityLabel={role === 'owner' ? 'Platform owner' : 'Super admin'} style={[s.marker, { left: -1, top: -1, width: marker, height: marker, borderRadius: marker / 2, backgroundColor: gold ? '#30291C' : '#203A33' }]}>
      {role === 'owner' ? <Crown size={marker * .56} color="#E2C995" /> : <ShieldCheck size={marker * .56} color="#A9D7C8" />}
    </View> : null}
    {verified ? <View style={{ position: 'absolute', right: -1, bottom: -1, zIndex: 5 }}><VerificationBadge size={marker} /></View> : null}
  </View>;
  return zoomable && photo ? <>
    <Pressable accessibilityRole="button" accessibilityLabel={`View ${name} profile photo`} onPress={() => setOpenPhoto(photoIdentity)}>{content}</Pressable>
    <PhotoLightbox uri={openPhoto === photoIdentity ? uri ?? null : null} title={`${name} · Profile photo`} protectCapture identityKey={photoIdentity} onClose={() => setOpenPhoto(null)} />
  </> : content;
});

const s = StyleSheet.create({
  outer: { alignItems: 'center', justifyContent: 'center', flexShrink: 0, borderRadius: 999 },
  portrait: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#26353E', borderWidth: 1, borderColor: 'rgba(255,255,255,.18)' },
  initials: { color: '#F0EEE9', fontWeight: '700', letterSpacing: .2 },
  marker: { position: 'absolute', borderWidth: 1.5, borderColor: '#172026', alignItems: 'center', justifyContent: 'center', zIndex: 5 },
});
