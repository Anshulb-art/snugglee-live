import React,{ memo,useEffect,useRef,useState } from 'react';
import { AccessibilityInfo,Animated,Image,StyleSheet,View } from "react-native";
import { AvatarDecorationContext } from './AvatarDecorationContext';
import { SOVEREIGN_FRAME } from './SovereignArtwork';
import { NobilityFrame } from './NobilityArt';
import { nobilityRank } from './nobilityRanks';
import { PremiumFrameArt } from './PremiumFrameArt';
import { milestoneFrameLayout, MilestoneFrameLayout } from './milestoneFrameLayout';
type NobilityFrameVariant = `nobility${1 | 2 | 3 | 4 | 5}`;
export type FrameVariant = NobilityFrameVariant | 'aurora' | 'amethyst' | 'royal' | 'sovereign' | 'velvet' | 'crystal' | 'petal' | 'tier1' | 'tier2' | 'tier3' | 'tier4' | 'tier5' | 'tier6' | 'tier7' | 'level20' | 'level40' | 'level60' | 'level80' | 'level100';
const framePalettes: Record<Exclude<FrameVariant, NobilityFrameVariant>, [
    string,
    string,
    string
]> = { amethyst: ['#DBC4FF', '#8252B2', '#F4E7FF'], tier1:['#ADEBDA','#4BA592','#DCFFF5'],tier2:['#ADD7FF','#5087CA','#E4F4FF'],tier3:['#D2B7FF','#9064D6','#F2E3FF'],tier4:['#FFB3D9','#C557A2','#FFEBF5'],tier5:['#FFCB9B','#D18545','#FFF1D0'],tier6:['#FFE7AC','#C9A94D','#FFFADE'],tier7:['#CEB7FF','#9A6AE3','#FFF2C8'],level20:['#EAF7FF','#6AA8D8','#FFFFFF'],level40:['#E6B9FF','#8A45CC','#FFF0FF'],level60:['#8DFFE1','#087F6B','#E9FFF9'],level80:['#FFD08A','#9D4DCD','#FFF2C7'],level100:['#FFF3A6','#24D9FF','#FFFFFF'], crystal: ['#A9FFFF','#48A7C7','#DCF7FF'], petal: ['#FFC4D9','#C486EB','#FFE1EF'], aurora: ['#BFE5DC', '#588F89', '#D9E9E7'], royal: ['#F1D18B', '#B9872F', '#FFF1BE'], sovereign: ['#FFE39C', '#E7A937', '#FFF8D4'], velvet: ['#F08DBD', '#A864E8', '#F7D0E3'] };
export function resolveFrameVariant(sku: string, name = ''): FrameVariant {
 const membership = /^membership_(vip|aristocracy)_([1-8])_frame$/.exec(sku);
 if (membership?.[1] === 'aristocracy' && nobilityRank(Number(membership[2]))) return `nobility${membership[2]}` as NobilityFrameVariant;
 if (membership) return membership[2] === '8' ? 'sovereign' : `tier${membership[2]}` as FrameVariant;
 const key = `${sku} ${name}`.toLowerCase();
 const milestone=/level[_ -]?(20|40|60|80|100)/.exec(key); if(milestone)return `level${milestone[1]}` as FrameVariant;
 if (key.includes('amethyst')) return 'amethyst';
 if (key.includes('crystal_petal')) return 'petal';
 if (key.includes('crystal_frost')) return 'crystal';
 if (key.includes('sovereign') || key.includes('crown')) return 'sovereign';
 if (key.includes('royal')) return 'royal';
 if (key.includes('velvet')) return 'velvet';
 return 'aurora';
}
/** Portraits remain still. Speaking is the only repeating frame motion. */
export const AnimatedSeatFrame = memo(function AnimatedSeatFrame({ children, size = 68, variant = 'aurora', speaking = false }: {
    children: React.ReactNode;
    size?: number;
    variant?: FrameVariant;
    speaking?: boolean;
}) {
    const [reducedMotion, setReducedMotion] = useState(true);
    useEffect(() => {
        let alive = true;
        AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setReducedMotion(value); }).catch(() => {});
        const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
        return () => { alive = false; listener.remove(); };
    }, []);
    const pulse = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        pulse.stopAnimation();
        pulse.setValue(0);
        if (!speaking || reducedMotion) return;
        const loop = Animated.loop(Animated.sequence([
            Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true, isInteraction: false }),
            Animated.timing(pulse, { toValue: 0, duration: 800, useNativeDriver: true, isInteraction: false }),
        ]));
        loop.start();
        return () => { loop.stop(); pulse.stopAnimation(); };
    }, [speaking, reducedMotion, pulse]);
    const nobilityTier = variant.startsWith('nobility') ? Number(variant.slice(8)) : 0;
    const rank = nobilityRank(nobilityTier);
    const palette: [string, string, string] = rank ? [rank.accent, rank.dark, rank.highlight]
        : framePalettes[variant as Exclude<FrameVariant, NobilityFrameVariant>] ?? framePalettes.aurora;
    const diameter = Math.max(36, (Number.isFinite(size) ? size : 68) + 24);
    const milestone = variant.startsWith('level') ? milestoneFrameLayout(variant, diameter) : null;
    const sovereign = variant === 'sovereign';
    // Frame artwork and portrait share one sizing contract; no double metal rings.
    const opening = milestone?.portrait.diameter ?? diameter * (sovereign ? .645 : rank ? .738 : .755);
    const portraitLeft = milestone?.portrait.left ?? (diameter - opening) / 2;
    const portraitTop = milestone?.portrait.top ?? (diameter - opening) / 2;
    return <View style={{ width: diameter, height: diameter, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0, alignSelf: 'center', overflow: 'visible' }}>
      {speaking ? <Animated.View pointerEvents="none" style={{ position: 'absolute', width: diameter - 5, height: diameter - 5, borderRadius: diameter / 2, borderWidth: 1.5, borderColor: palette[0], opacity: reducedMotion ? .7 : pulse.interpolate({inputRange:[0,1],outputRange:[.35,.75]}), transform: [{scale: reducedMotion ? 1 : pulse.interpolate({inputRange:[0,1],outputRange:[1,1.04]})}] }} /> : null}
      <AvatarDecorationContext.Provider value={opening}><View style={{position:'absolute',left:portraitLeft,top:portraitTop,width:opening,height:opening,aspectRatio:1,alignItems:'center',justifyContent:'center',flexShrink:0,zIndex:2}}>{children}</View></AvatarDecorationContext.Provider>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, {zIndex:3}]}>
        {milestone ? <MilestoneFrame layout={milestone}/> : rank ? <NobilityFrame tier={nobilityTier} size={diameter}/> : sovereign ? <Image source={SOVEREIGN_FRAME} accessible={false} resizeMode="contain" fadeDuration={0} style={{width:diameter,height:diameter,transform:[{translateY:-diameter*.023}]}}/> : <PremiumFrameArt size={diameter} colors={palette} tier={variant.startsWith('tier') ? Number(variant.slice(4)) : 5} crowned={['royal','tier6','tier7'].includes(variant)} petal={variant==='petal'||variant==='velvet'}/>}
      </View>
    </View>;
});
function MilestoneFrame({layout}:{layout:MilestoneFrameLayout}){
  // Both bitmap axes use the same scale. The viewport selects the authored cell.
  return <View pointerEvents="none" style={{position:'absolute',...layout.frame,overflow:'hidden'}}><Image accessible={false} source={require('../../assets/badges/snugglee-milestone-frames-v1.png')} fadeDuration={0} resizeMode="stretch" style={{position:'absolute',...layout.sheet}}/></View>;
}
