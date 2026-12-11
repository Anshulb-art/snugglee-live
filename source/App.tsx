import { BrandLogo } from './src/components/BrandLogo';
import React, { useState } from 'react';
import { NativeModules, Platform, ScrollView, StatusBar, StyleSheet, Text, TurboModuleRegistry, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { loadNativeApplication } from './src/bootstrap/nativeCompatibility';
const sourceVersion = require('./package.json').version;

// AppContent imports navigation, crypto, media and billing. Keep it behind the
// native check so an old APK can render recovery instructions before those imports throw.
export default function App() {
  const [startup] = useState(() => loadNativeApplication({
    platform: Platform.OS,
    getExpoModule: name => requireOptionalNativeModule(name),
    getNativeModule: name => NativeModules[name] ?? TurboModuleRegistry.get(name),
    loadApp: () => require('./AppContent').default,
  }));
  if (startup.status === 'ready') { const Content = startup.App; return <Content/>; }
  const rebuild = startup.status === 'rebuild';
  return <View style={styles.safe}><StatusBar barStyle="dark-content" backgroundColor="#F7F5FC"/><ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
    <BrandLogo height={112} style={{ marginBottom: 20 }} />
    <Text accessibilityRole="header" style={styles.title}>{rebuild ? 'Update your installed app' : 'Snugglee could not start'}</Text>
    <Text style={styles.body}>{rebuild ? 'The app installed on this phone is missing components required by this update.' : 'Please close and reopen Snugglee. If this continues, contact support with the app version below.'}</Text>
    {rebuild ? <Text style={styles.body}>Install the latest Snugglee release from your usual download source, then open the app again.</Text> : null}
    {__DEV__ ? <Text selectable style={styles.detail}>{startup.status === 'rebuild' ? startup.missing.join(', ') : startup.detail}</Text> : null}
    <Text style={styles.note}>Snugglee {sourceVersion}</Text>
  </ScrollView></View>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F5FC' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: (Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0) + 24, paddingBottom: 64 },
  brand: { color: '#7254E8', fontWeight: '800', fontSize: 20, marginBottom: 20 },
  title: { color: '#1C1829', fontSize: 28, fontWeight: '800', marginBottom: 14 },
  body: { color: '#4B455C', fontSize: 17, lineHeight: 25, marginBottom: 20 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 20, marginBottom: 16 },
  step: { color: '#1C1829', fontSize: 16, lineHeight: 24, marginBottom: 12 },
  note: { color: '#665F74', fontSize: 14, lineHeight: 21, marginTop: 16 },
  button: { backgroundColor: '#7254E8', borderRadius: 14, padding: 15, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  detail: { color: '#4B455C', fontSize: 13, lineHeight: 21, marginTop: 18 },
});
