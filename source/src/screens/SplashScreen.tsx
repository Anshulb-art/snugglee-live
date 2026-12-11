import { BrandLogo } from '../components/BrandLogo';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { colors } from '../theme/tokens';

type Props = { navigation: Pick<NativeStackScreenProps<RootStackParamList>['navigation'], 'replace'> };

export function SplashScreen({ navigation }: Props) {
  useEffect(() => {
    const t = setTimeout(() => navigation.replace('Login'), 1200);
    return () => clearTimeout(t);
  }, [navigation]);

  return (
    <LinearGradient colors={['#100B22', '#0B0A13', '#1B0B25']} style={styles.root}>
      <View style={styles.glowA} />
      <View style={styles.glowB} />
      <View style={styles.logoShell}>
        <BrandLogo height={200} />
      </View>
      <Text style={styles.tagline}>Talk. Play. Belong.</Text>
      <Text style={styles.caption}>LIVE VOICE • GAMES • COMMUNITY</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glowA: { position: 'absolute', width: 300, height: 300, borderRadius: 160, backgroundColor: 'rgba(139,92,246,.14)', top: 110, left: -120 },
  glowB: { position: 'absolute', width: 260, height: 260, borderRadius: 150, backgroundColor: 'rgba(255,93,162,.10)', bottom: 90, right: -120 },
  logoShell: { alignItems: 'center', justifyContent: 'center' },
  tagline: { marginTop: 22, color: colors.text, fontSize: 20, fontWeight: '900', letterSpacing: .2 },
  caption: { marginTop: 9, color: colors.text3, fontSize: 9.5, letterSpacing: 1.8, fontWeight: '800' },
});
