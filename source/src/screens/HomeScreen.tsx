import { BrandLogo } from "../components/BrandLogo";
import { HomeRooms } from "../components/HomeRooms";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Bell, Plus, Search } from "../components/VoiceIcons";
import { HomeHeroCarousel, HomeBanner } from "../components/HomeHeroCarousel";
import {
  HomeQuickActions,
  QuickActionKey,
} from "../components/HomeQuickActions";
import { HomeRankingStrip } from "../components/HomeRankingStrip";
import { HomeGamesSection } from "../components/HomeGamesSection";
import { GamingLounge } from "../gaming/GamingLounge";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DiscoverRoom, listLiveRooms } from "../services/discovery";
import { supabase } from "../services/supabase";
import { clean } from "../theme/clean";
export function HomeScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [homeSection, setHomeSection] = useState<"Rooms" | "Games">("Rooms");
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [leaders, setLeaders] = useState<any[]>([]);
  const [liveRooms, setLiveRooms] = useState<DiscoverRoom[]>([]);
  const [roomsFailed, setRoomsFailed] = useState(false);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const loadRooms = useCallback(async (refresh = false) => {
    const id = ++request.current;
    setRoomsFailed(false);
    setRoomsLoading(true);
    setRefreshing(refresh);
    try {
      const next = await listLiveRooms(30);
      if (request.current === id) setLiveRooms(next);
    } catch {
      if (request.current === id) {
        setLiveRooms([]);
        setRoomsFailed(true);
      }
    } finally {
      if (request.current === id) {
        setRoomsLoading(false);
        setRefreshing(false);
      }
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void loadRooms();
      return () => { request.current += 1; };
    }, [loadRooms]),
  );
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data: bannerRows } = await supabase
        .from("dynamic_banners")
        .select("id,title,subtitle,image_url,action_type,action_value,priority")
        .eq("active", true)
        .order("priority", { ascending: false })
        .limit(8);
      if (mounted && bannerRows) setBanners(bannerRows as HomeBanner[]);
      const { data: l } = await supabase
        .from("level_progress")
        .select("user_id,gifter_points")
        .order("gifter_points", { ascending: false })
        .limit(3);
      const ids = (l || []).map((x: any) => x.user_id);
      if (!ids.length) {
        if (mounted) setLeaders([]);
        return;
      }
      const { data: p } = await supabase
        .from("profiles")
        .select("id,display_name,avatar_url,verified")
        .in("id", ids);
      const map = new Map((p || []).map((x: any) => [x.id, x]));
      if (mounted)
        setLeaders(
          (l || []).map((x: any) => ({
            user_id: x.user_id,
            points: x.gifter_points,
            profile: map.get(x.user_id),
          })),
        );
    })();
    return () => {
      mounted = false;
    };
  }, []);
  function openScreen(key: string | undefined | null) {
    switch (key) {
      case "Wallet":
        navigation.navigate("Recharge");
        break;
      case "VIP":
        navigation.navigate("VIP");
        break;
      case "Aristocracy":
        navigation.navigate("Aristocracy");
        break;
      case "CrystalCenter":
        navigation.navigate("CrystalCenter");
        break;
      case "Cosmetics":
        navigation.navigate("Cosmetics");
        break;
      case "Moments":
        navigation.navigate("Moments");
        break;
      case "Events":
        navigation.navigate("Events");
        break;
      case "Rankings":
        navigation.navigate("Rankings");
        break;
      case "CreateRoom":
        navigation.navigate("CreateRoom");
        break;
      case "Games":
        setHomeSection("Games");
        break;
      default:
        navigation.navigate("Events");
    }
  }
  const gaming = homeSection === "Games";
  useEffect(() => {
    navigation.setOptions?.({
      tabBarStyle: gaming
        ? {
            backgroundColor: "#10191F",
            borderTopColor: "#26373F",
            height: 64 + Math.max(insets.bottom, 8),
            paddingBottom: Math.max(insets.bottom, 8),
          }
        : {
            backgroundColor: "#FFFFFF",
            borderTopColor: "#ECEBF1",
            borderTopWidth: 1,
            paddingTop: 5,
            height: 64 + Math.max(insets.bottom, 8),
            paddingBottom: Math.max(insets.bottom, 8),
            elevation: 18,
          },
      tabBarActiveTintColor: gaming ? "#8BDAC3" : "#6543DE",
      tabBarInactiveTintColor: gaming ? "#A6BABF" : "#6A6679",
    });
  }, [gaming, navigation, insets.bottom]);
  const openQuick = (key: QuickActionKey) => openScreen(key);
  return (
    <View style={[s.root, gaming && { backgroundColor: "#10191F" }]}>
      <StatusBar style={gaming ? "light" : "dark"} />
      <View
        style={[
          s.header,
          { paddingTop: insets.top + 6 },
          gaming && { backgroundColor: "#10191F", paddingBottom: 8 },
        ]}
      >
        <View style={s.brandGroup}>
          <BrandLogo height={40} decorative />
          <View style={s.brandCopy}>
            <Text
              style={[s.brand, gaming && { color: "#F1F3EE" }]}
              numberOfLines={1}
            >
              Snugglee
            </Text>
          </View>
        </View>
        <View style={s.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => navigation.navigate("Notifications")}
            style={[
              s.icon,
              gaming && { backgroundColor: "#1C2C34", borderColor: "#2D4048" },
            ]}
          >
            <Bell size={19} color={gaming ? "#DEE8E6" : clean.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Explore people and rooms"
            onPress={() => navigation.navigate("Explore")}
            style={[
              s.icon,
              gaming && { backgroundColor: "#1C2C34", borderColor: "#2D4048" },
            ]}
          >
            <Search size={19} color={gaming ? "#DEE8E6" : clean.text} />
          </Pressable>
        </View>
      </View>
      <View style={[s.homeTabs, gaming && { borderBottomColor: "#26373F" }]}>
        {(["Rooms", "Games"] as const).map((tab) => (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityLabel={`${tab} on Home`}
            accessibilityState={{ selected: homeSection === tab }}
            onPress={() => setHomeSection(tab)}
            style={[
              s.homeTab,
              homeSection === tab && s.homeTabOn,
              gaming && homeSection === tab && { borderBottomColor: "#8BDAC3" },
            ]}
          >
            <Text
              style={[
                s.homeTabText,
                homeSection === tab && s.homeTabTextOn,
                gaming && {
                  color: homeSection === tab ? "#F0F5EE" : "#91A8B2",
                },
              ]}
            >
              {tab}
            </Text>
          </Pressable>
        ))}
        {!gaming && (
          <Pressable accessibilityRole="button" accessibilityLabel="Create room"
            onPress={() => navigation.navigate("CreateRoom")} style={s.createRoom}>
            <Plus size={16} color="#5531C4" strokeWidth={2.5} />
            <Text style={s.createRoomText}>Start room</Text>
          </Pressable>
        )}
      </View>

      {homeSection === "Games" ? (
        <GamingLounge navigation={navigation} embedded />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadRooms(true)}
            tintColor="#6543DE" colors={["#6543DE"]} />}
        >
          <HomeRooms rooms={liveRooms} loading={roomsLoading} failed={roomsFailed}
            onJoin={roomId => navigation.navigate("Room", { roomId })}
            onStart={() => navigation.navigate("CreateRoom")} onRetry={() => void loadRooms()} />
          <HomeGamesSection onBrowse={() => setHomeSection("Games")}
            onGame={(game) => navigation.navigate("Games", { game })} />
          <HomeQuickActions onPress={openQuick} />
          <HomeRankingStrip rows={leaders} onPress={() => navigation.navigate("Rankings")} />
          {banners.length > 0 ? <HomeHeroCarousel banners={banners} onPress={(banner) => openScreen(banner.action_value)} /> : null}
          <View style={{ height: 96 }} />
        </ScrollView>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F7F6FC" },
  header: { paddingHorizontal: 18, paddingBottom: 8, flexDirection: "row", alignItems: "center" },
  brandGroup: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 7, marginRight: 10 },
  brandCopy: { flex: 1, minWidth: 0 },
  brand: { fontSize: 24, fontWeight: "800", letterSpacing: -0.85, color: "#201938" },
  headerActions: { flexDirection: "row", gap: 8 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E9E5F3",
    alignItems: "center", justifyContent: "center" },
  homeTabs: { flexDirection: "row", alignItems: "center", paddingHorizontal: 18, gap: 18, flexWrap: "wrap", rowGap: 0 },
  homeTab: { minHeight: 46, justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  homeTabOn: { borderBottomColor: "#6543DE" },
  homeTabText: { fontSize: 19, fontWeight: "600", letterSpacing: -0.45, color: "#6A637B" },
  homeTabTextOn: { color: "#201938", fontWeight: "800" },
  createRoom: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, minHeight: 44,
    marginLeft: "auto", paddingHorizontal: 10, borderRadius: 22, backgroundColor: "#EBE5FF" },
  createRoomText: { color: "#5531C4", fontSize: 13, fontWeight: "700" },
});
