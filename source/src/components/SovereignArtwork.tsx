import React from 'react';
import { Image,StyleSheet,View } from 'react-native';

// Shared original art. Catalog SKUs, prices and ownership remain server controlled.
export const SOVEREIGN_CREST = require('../../assets/collections/sovereign/crest-v1.png');
export const SOVEREIGN_FRAME = require('../../assets/collections/sovereign/frame-v1.png');
export const sovereign = {
  gold: '#F2D39B', ivory: '#FFF4DD', amethyst: '#BD96ED',
  ink: '#20142F', glass: '#342142', border: '#A38356',
};

export function SovereignCrest({ size = 96, onLoad, onError }: {
  size?: number; onLoad?: () => void; onError?: () => void;
}) {
  return <Image source={SOVEREIGN_CREST} style={{ width: size, height: size }}
    resizeMode="contain" fadeDuration={0} onLoad={onLoad} onError={onError}
    accessible={false}/>;
}

export function SovereignPortrait({ children, size }: { children: React.ReactNode; size: number }) {
  // The generated opening is centered at y=52.3%; offset the art, never the portrait.
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: size * .64, height: size * .64, borderRadius: size,
      overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: sovereign.ink }}>
      {children}
    </View>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}><Image accessible={false} source={SOVEREIGN_FRAME} fadeDuration={0}
      resizeMode="contain" style={[StyleSheet.absoluteFill, { width: size, height: size,
        transform: [{ translateY: -size * .023 }] }]}/></View>
  </View>;
}
