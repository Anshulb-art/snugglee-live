import { LiveRoomProvider } from "./src/room/LiveRoomProvider";
import { RoomLinkListener } from "./src/components/RoomDeepLinks";
import { AutomaticUpdates } from "./src/components/AutomaticUpdates";
import "react-native-gesture-handler";
import { NavigationContainer, DefaultTheme, DarkTheme } from "@react-navigation/native";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { AppearanceProvider, useAppTheme } from "./src/theme/appearance";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppErrorBoundary } from "./src/components/AppErrorBoundary";
import { PhotoViewerProvider } from "./src/components/PhotoLightbox";
import { PoolCueProvider } from "./src/gaming/CueShop";
function AccountContent() {
  const { dark, colors } = useAppTheme();
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.line,
      notification: colors.accent,
    },
  };
  const { session } = useAuth();
  return (
    <PhotoViewerProvider identityKey={session?.user.id ?? "signed-out"}>
      <StatusBar style={dark ? "light" : "dark"} />
      <RoomLinkListener />
      <LiveRoomProvider>
        <PoolCueProvider>
          <NavigationContainer theme={theme}>
            <RootNavigator />
          </NavigationContainer>
        </PoolCueProvider>
      </LiveRoomProvider>
    </PhotoViewerProvider>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <AutomaticUpdates />
      <AppErrorBoundary>
        <AppearanceProvider>
          <AuthProvider>
            <AccountContent />
          </AuthProvider>
        </AppearanceProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}
