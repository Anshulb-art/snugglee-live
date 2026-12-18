import { BrandLogo } from './BrandLogo';
import { safeRNChild } from './SafeRNChild';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { CalendarDays, Crown, Gem, Gift, Mic2, Sparkles, WalletCards } from 'lucide-react-native';
import { clean } from '../theme/clean';
export type HomeBanner = {
    id: string;
    title: string;
    subtitle?: string | null;
    image_url?: string | null;
    action_type?: string | null;
    action_value?: string | null;
    priority?: number | null;
};
type Props = {
    banners: HomeBanner[];
    onPress: (banner: HomeBanner) => void;
};
const PAGE_GAP = 12;
const H_PADDING = 16;
// Measured while the screen is showing, so the banner still fits after a fold, a rotation or split screen.
const bannerWidth = (windowWidth: number) => Math.max(240, windowWidth - H_PADDING * 2);
const fallback: HomeBanner[] = [
    { id: 'welcome', title: 'Free Crystals every day', subtitle: 'Check in and spend time in live rooms to earn Crystals for gifts and cosmetics.', action_type: 'screen', action_value: 'CrystalCenter' },
    { id: 'vip', title: 'Stand out with Snugglee VIP', subtitle: 'Exclusive identity effects, room perks and premium profile cosmetics.', action_type: 'screen', action_value: 'VIP' },
    { id: 'host', title: 'Your room. Your community.', subtitle: 'Create a room, choose your theme and start hosting in seconds.', action_type: 'screen', action_value: 'CreateRoom' },
];
function palette(action?: string | null): readonly [
    string,
    string,
    string
] {
    if (action === 'Wallet')
        return ['#FFB444', '#FF795E', '#FF5C9B'];
    if (action === 'VIP')
        return ['#3F2B96', '#8E54E9', '#E85DFF'];
    if (action === 'Aristocracy')
        return ['#19110A', '#754B16', '#D7A643'];
    if (action === 'CrystalCenter')
        return ['#0F7ACD', '#42C9E7', '#7B76FF'];
    if (action === 'Events')
        return ['#E64A8E', '#FF766C', '#FFB45D'];
    if (action === 'CreateRoom')
        return ['#3A33A7', '#596BF3', '#49C6E5'];
    return ['#6657E8', '#9C70F7', '#FF7DB5'];
}
function HeroIcon({ action }: {
    action?: string | null;
}) {
    const props = { size: 52, color: '#fff', strokeWidth: 1.9 } as const;
    if (action === 'Wallet')
        return <WalletCards {...props}/>;
    if (action === 'VIP')
        return <Crown {...props}/>;
    if (action === 'Aristocracy')
        return <Gem {...props}/>;
    if (action === 'CrystalCenter')
        return <Gift {...props}/>;
    if (action === 'Events')
        return <CalendarDays {...props}/>;
    if (action === 'CreateRoom')
        return <Mic2 {...props}/>;
    return <Sparkles {...props}/>;
}
function BannerArt({ banner }: {
    banner: HomeBanner;
}) {
    const colors = palette(banner.action_value);
    const content = (<LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.bannerBase}>
      <View style={s.orbA}/>
      <View style={s.orbB}/>
      <View style={s.orbC}/>
      <View style={s.copy}>
        <View style={s.eyebrow}><Sparkles size={12} color="#fff"/><Text style={s.eyebrowText}>SNUGGLEE LIVE</Text></View>
        <Text style={s.title} numberOfLines={2}>{banner.title}</Text>
        <Text style={s.subtitle} numberOfLines={2}>{banner.subtitle || 'Discover something new in Snugglee today.'}</Text>
        <View style={s.cta}><Text style={s.ctaText}>Explore</Text></View>
      </View>
      <View style={s.artCircle}><HeroIcon action={banner.action_value}/><View style={s.miniPanda}><BrandLogo height={43} decorative/></View></View>
    </LinearGradient>);
    if (banner.image_url) {
        return <ImageBackground source={{ uri: banner.image_url }} resizeMode="cover" imageStyle={s.imageRadius} style={s.imageWrap}>
      <View style={s.imageShade}/>
      <View style={s.copyOverImage}>
        <View style={s.eyebrow}><Sparkles size={12} color="#fff"/><Text style={s.eyebrowText}>SNUGGLEE LIVE</Text></View>
        <Text style={s.title} numberOfLines={2}>{banner.title}</Text>
        <Text style={s.subtitle} numberOfLines={2}>{banner.subtitle || 'Discover something new in Snugglee today.'}</Text>
        <View style={s.cta}><Text style={s.ctaText}>Explore</Text></View>
      </View>
    </ImageBackground>;
    }
    return content;
}
export function HomeHeroCarousel({ banners, onPress }: Props) {
    // A previous release seeded a 7-day welcome campaign in dynamic_banners.
    const data = useMemo(() => banners.length ? banners.map(banner =>
        banner.action_value === 'CrystalCenter' && banner.title === '7 days of welcome rewards'
            ? { ...banner, title: fallback[0].title, subtitle: fallback[0].subtitle }
            : banner
    ) : fallback, [banners]);
    const ref = useRef<ScrollView>(null);
    const BANNER_W = bannerWidth(useWindowDimensions().width);
    const [index, setIndex] = useState(0);
    useEffect(() => {
        if (data.length <= 1)
            return;
        const t = setInterval(() => {
            setIndex(current => {
                const next = (current + 1) % data.length;
                ref.current?.scrollTo({ x: next * (BANNER_W + PAGE_GAP), animated: true });
                return next;
            });
        }, 4800);
        return () => clearInterval(t);
    }, [data.length, BANNER_W]);
    return <View style={s.wrap}>
    <ScrollView ref={ref} horizontal snapToInterval={BANNER_W + PAGE_GAP} decelerationRate="fast" showsHorizontalScrollIndicator={false} contentContainerStyle={s.scroller} onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / (BANNER_W + PAGE_GAP)))}>
      {safeRNChild(data.map((banner) => <Pressable key={banner.id} onPress={() => onPress(banner)} style={[s.press, { width: BANNER_W }]}><BannerArt banner={banner}/></Pressable>))}
    </ScrollView>
    <View style={s.dots}>{safeRNChild(data.map((b, i) => <View key={b.id} style={[s.dot, index === i && s.dotOn]}/>))}</View>
  </View>;
}
const s = StyleSheet.create({
    wrap: { marginTop: 8 },
    scroller: { paddingHorizontal: H_PADDING, gap: PAGE_GAP },
    press: { height: 194, borderRadius: 28, overflow: 'hidden' },
    bannerBase: { flex: 1, borderRadius: 28, overflow: 'hidden', padding: 20, justifyContent: 'center' },
    imageWrap: { flex: 1, borderRadius: 28, overflow: 'hidden' },
    imageRadius: { borderRadius: 28 },
    imageShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(7,8,16,.42)' },
    copy: { width: '68%', zIndex: 3 },
    copyOverImage: { position: 'absolute', left: 20, right: 20, bottom: 18, zIndex: 3 },
    eyebrow: { alignSelf: 'flex-start', height: 25, borderRadius: 13, paddingHorizontal: 9, backgroundColor: 'rgba(255,255,255,.17)', flexDirection: 'row', alignItems: 'center', gap: 5 },
    eyebrowText: { color: '#fff', fontSize: 8, fontWeight: '900', letterSpacing: 1.1 },
    title: { color: '#fff', fontSize: 24, fontWeight: '900', letterSpacing: -.7, lineHeight: 27, marginTop: 10, textShadowColor: 'rgba(0,0,0,.15)', textShadowRadius: 8 },
    subtitle: { color: 'rgba(255,255,255,.88)', fontSize: 10.5, lineHeight: 15, marginTop: 6, maxWidth: 260 },
    cta: { marginTop: 13, alignSelf: 'flex-start', height: 34, borderRadius: 17, paddingHorizontal: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    ctaText: { color: clean.text, fontSize: 10.5, fontWeight: '900' },
    artCircle: { position: 'absolute', right: -10, top: 24, width: 142, height: 142, borderRadius: 71, backgroundColor: 'rgba(255,255,255,.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,.25)', alignItems: 'center', justifyContent: 'center' },
    miniPanda: { position: 'absolute', right: 12, bottom: 3, width: 47, height: 47, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: .16, shadowRadius: 10, elevation: 5 },
    orbA: { position: 'absolute', width: 130, height: 130, borderRadius: 65, backgroundColor: 'rgba(255,255,255,.09)', right: 45, bottom: -45 },
    orbB: { position: 'absolute', width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(255,255,255,.08)', right: 95, top: -28 },
    orbC: { position: 'absolute', width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.12)', left: 10, bottom: 13 },
    dots: { height: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
    dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#D6D3DF' },
    dotOn: { width: 17, backgroundColor: clean.purple },
});
