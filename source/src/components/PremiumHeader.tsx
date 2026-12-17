import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../theme/tokens';
import { safeRNChild } from './SafeRNChild';
export function PremiumHeader({ title, subtitle, onBack, right }: {
    title: string;
    subtitle?: string;
    onBack: () => void;
    right?: React.ReactNode;
}) {
  const { tokens: colors } = useAppTheme();
  const styles = useThemeStyles(buildStyles);

    const insets = useSafeAreaInsets();
    return <View style={[styles.wrap, { paddingTop: insets.top + 8 }]}>
    <Pressable onPress={onBack} style={styles.back}><ArrowLeft size={20} color={colors.text}/></Pressable>
    <View style={styles.copy}><Text style={styles.title}>{title}</Text>{safeRNChild(subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null)}</View>
    <View style={styles.right}>{safeRNChild(right)}</View>
  </View>;
}
const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({ wrap: { minHeight: 82, paddingHorizontal: spacing.md, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.bg }, back: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderSoft }, copy: { flex: 1 }, title: { color: colors.text, fontSize: 22, fontWeight: '900', letterSpacing: -.35 }, subtitle: { color: colors.text3, fontSize: 10.5, marginTop: 3 }, right: { minWidth: 42, alignItems: 'flex-end' } });
