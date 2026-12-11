import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import {
  Home,
  MessageCircle,
  Search,
  UserRound,
  Radio,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HomeScreen } from "../screens/HomeScreen";
import { ExploreScreen } from "../screens/ExploreScreen";
import { MessagesScreen } from "../screens/MessagesScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { LiveScreen } from "../screens/LiveScreen";
import { clean } from "../theme/clean";
import { profilePalette } from "../components/ProfilePresentation";
import { useUnreadSummary } from "../hooks/useUnreadSummary";
export type MainTabParamList = {
  Home: undefined;
  Explore: undefined;
  Live: undefined;
  Messages: undefined;
  Profile: undefined;
};
const Tab = createBottomTabNavigator<MainTabParamList>();
export function MainTabs() {
  const insets = useSafeAreaInsets();
  const unread = useUnreadSummary();
  const bottom = Math.max(insets.bottom, 8);
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarLabelPosition: "below-icon",
        tabBarIconStyle: { width: 40, height: 40 },
        tabBarItemStyle: { paddingVertical: 2 },
        tabBarStyle: [
          styles.bar,
          route.name === "Profile" && { backgroundColor: profilePalette.bg, borderTopColor: profilePalette.border },
          { height: 64 + bottom, paddingBottom: bottom },
        ],
        tabBarActiveTintColor: route.name === "Profile" ? profilePalette.teal : clean.purple,
        tabBarInactiveTintColor: "#9B9DA5",
        tabBarLabelStyle: styles.label,
        tabBarIcon: ({ color, size, focused }) => {
          const props = {
            color,
            size: size ?? 21,
            strokeWidth: focused ? 2.5 : 2,
          };
          if (route.name === "Home") return <Home {...props} />;
          if (route.name === "Explore") return <Search {...props} />;
          if (route.name === "Live")
            return (
              <View style={styles.liveButton}>
                <Radio color={color} size={22} strokeWidth={2.2} />
              </View>
            );
          if (route.name === "Messages")
            return (
              <View>
                <MessageCircle {...props} />
                {unread.messageUnread > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {unread.messageUnread > 99 ? "99+" : unread.messageUnread}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          return (
            <View>
              <UserRound {...props} />
              {unread.bagUnread > 0 ? <View style={styles.dot} /> : null}
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Explore" component={ExploreScreen} />
      <Tab.Screen name="Live" component={LiveScreen} />
      <Tab.Screen name="Messages" component={MessagesScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}
const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    right: -12,
    top: -9,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 4,
    backgroundColor: "#EF4444",
    borderWidth: 2,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#fff", fontSize: 8, fontWeight: "900" },
  dot: {
    position: "absolute",
    right: -7,
    top: -5,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#EF4444",
    borderWidth: 2,
    borderColor: "#fff",
  },
  bar: {
    backgroundColor: "#FFFFFF",
    borderTopColor: "#ECEBF1",
    borderTopWidth: 1,
    paddingTop: 5,
    elevation: 18,
    shadowColor: "#000",
    shadowOpacity: 0.09,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -6 },
  },
  label: { fontSize: 10, lineHeight: 13, marginTop: 0, fontWeight: "600" },
  liveButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 0,
    borderWidth: 0,
  },
});
