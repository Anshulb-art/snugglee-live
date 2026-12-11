import { BrandLogo } from "../components/BrandLogo";
import { safeRNChild } from "../components/SafeRNChild";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import {
  Bell,
  ChevronDown,
  Headphones,
  Plus,
  Search,
  Users,
} from "lucide-react-native";
import { HomeHeroCarousel, HomeBanner } from "../components/HomeHeroCarousel";
import {
  HomeQuickActions,
  QuickActionKey,
} from "../components/HomeQuickActions";
import { HomeRankingStrip } from "../components/HomeRankingStrip";
import { HomeGamesSection } from "../components/HomeGamesSection";
import { GamingLounge } from "../gaming/GamingLounge";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RoomPhoto } from "../components/RoomPhoto";
import { DiscoverRoom, listLiveRooms } from "../services/discovery";
import { supabase } from "../services/supabase";
import { clean } from "../theme/clean";
const categories = ["All rooms", "Global", "Music", "Friends", "Game rooms"];
export function HomeScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [homeSection, setHomeSection] = useState<"Rooms" | "Games">("Rooms");
  const [active, setActive] = useState("All rooms");
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [leaders, setLeaders] = useState<any[]>([]);
  const [liveRooms, setLiveRooms] = useState<DiscoverRoom[]>([]);
  const [roomsError, setRoomsError] = useState("");
  const [roomsLoading, setRoomsLoading] = useState(true);
  const list = useMemo(() => {
    const key = active.toLowerCase();
    if (key === "all rooms" || key === "global") return liveRooms;
    return liveRooms.filter((r) =>
      r.category.toLowerCase().includes(key === "game rooms" ? "game" : key),
    );
  }, [liveRooms, active]);
  const loadRooms = useCallback(async () => {
    try {
      setRoomsError("");
      setRoomsLoading(true);
      setLiveRooms(await listLiveRooms(30));
    } catch (e: any) {
      setRoomsError(e?.message ?? "Could not load live rooms.");
    } finally {
      setRoomsLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void loadRooms();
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
            backgroundColor: "#F7F6F2",
            borderTopColor: "#E4E1DA",
            borderTopWidth: 1,
            paddingTop: 5,
            height: 64 + Math.max(insets.bottom, 8),
            paddingBottom: Math.max(insets.bottom, 8),
            elevation: 18,
          },
      tabBarActiveTintColor: gaming ? "#8BDAC3" : clean.purple,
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
          <BrandLogo height={44} decorative />
          <View style={s.brandCopy}>
            <Text
              style={[s.brand, gaming && { color: "#F1F3EE" }]}
              numberOfLines={1}
            >
              Snugglee
            </Text>
            <Text
              style={[s.tagline, gaming && { color: "#A6BABF" }]}
              numberOfLines={1}
            >
              A place to belong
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
      </View>

      {homeSection === "Games" ? (
        <GamingLounge navigation={navigation} embedded />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.page}
        >
          <View style={s.welcome}>
            <Text style={s.welcomeTitle}>Make yourself at home.</Text>
            <Text style={s.welcomeText}>Find a familiar voice, or meet someone new.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Create room"
              onPress={() => navigation.navigate("CreateRoom")} style={s.createRoom}>
              <Plus size={17} color={clean.purple} />
              <Text style={s.createRoomText}>Start your room</Text>
            </Pressable>
          </View>
          <View style={s.sectionHead}>
            <View style={{ flex: 1 }}>
              <Text style={s.sectionTitle}>Find your people</Text>
              <Text style={s.sectionSub}>
                Join a room. Listening is welcome too.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show rooms worldwide"
              onPress={() => setActive("Global")}
              style={s.countryPicker}
            >
              <Text style={s.countryPickerText}>Worldwide</Text>
              <ChevronDown size={15} color={clean.text2} />
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.categories}
          >
            {safeRNChild(
              categories.map((c) => (
                <Pressable
                  key={c}
                  accessibilityRole="button"
                  accessibilityLabel={`${c} room filter`}
                  accessibilityState={{ selected: active === c }}
                  onPress={() => setActive(c)}
                  style={[s.category, active === c && s.categoryOn]}
                >
                  <Text
                    style={[s.categoryText, active === c && s.categoryTextOn]}
                  >
                    {c}
                  </Text>
                </Pressable>
              )),
            )}
          </ScrollView>

          <View style={s.list}>
            {safeRNChild(
              roomsError ? (
                <View style={s.emptyRooms}>
                  <Text style={s.emptyRoomsTitle}>Live rooms unavailable</Text>
                  <Text style={s.emptyRoomsText}>{roomsError}</Text>
                  <Pressable onPress={() => void loadRooms()} style={s.retry}>
                    <Text style={s.retryText}>Try again</Text>
                  </Pressable>
                </View>
              ) : roomsLoading && list.length === 0 ? (
                <View style={s.emptyRooms} accessibilityLiveRegion="polite"><Text style={s.emptyRoomsTitle}>Finding live rooms…</Text></View>
              ) : list.length === 0 ? (
                <View style={s.emptyRooms}>
                  <Text style={s.emptyRoomsTitle}>
                    It’s quiet here right now
                  </Text>
                  <Text style={s.emptyRoomsText}>
                    Try another filter, or start a room for your people.
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Show all live rooms" onPress={() => setActive("Global")} style={s.retry}>
                    <Text style={s.retryText}>See all rooms</Text>
                  </Pressable>
                </View>
              ) : (
                list.map((room) => (
                  <Pressable
                    key={room.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Join ${room.name}, ${room.listenerCount} ${room.listenerCount === 1 ? 'person' : 'people'} in room`}
                    onPress={() =>
                      navigation.navigate("Room", { roomId: room.id })
                    }
                    style={s.roomRow}
                  >
                    <RoomPhoto uri={room.coverUrl} category={room.category} size={68} />
                    <View style={s.roomInfo}>
                      <View style={s.titleRow}>
                        <Text style={s.roomTitle} numberOfLines={2}>
                          {room.name}
                        </Text>
                      </View>
                      <View style={s.hostRow}>
                        <Text style={s.hostName} numberOfLines={1}>
                          With {room.creator?.display_name ||
                            `Room ${room.publicId}`}
                        </Text>
                        <Users size={15} color={clean.text3} />
                        <Text style={s.listenerCount}>
                          {room.listenerCount}
                        </Text>
                      </View>
                      <View style={s.metaRow}>
                        <View style={s.categoryPill}>
                          <Text style={s.categoryPillText} numberOfLines={1}>
                            {room.category}
                          </Text>
                        </View>
                        {safeRNChild(
                          room.activeSpeakers > 0 ? (
                            <View style={s.hotPill}>
                              <Headphones size={12} color="#557665" />
                              <Text style={s.hotText}>
                                {room.activeSpeakers} on mic
                              </Text>
                            </View>
                          ) : null,
                        )}
                      </View>
                    </View>
                  </Pressable>
                ))
              ),
            )}
          </View>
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
  root: { flex: 1, backgroundColor: '#F7F6F2' },
  header: { paddingHorizontal: 18, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F7F6F2' },
  brandGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 12 },
  brandCopy: { flex: 1, minWidth: 0 },
  brand: { fontSize: 22, fontWeight: '700', letterSpacing: -0.6, color: clean.text },
  tagline: { fontSize: 11, color: clean.text2, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 6 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4E1DA', alignItems: 'center', justifyContent: 'center' },
  homeTabs: { flexDirection: 'row', paddingHorizontal: 18, gap: 24, borderBottomWidth: 1, borderBottomColor: '#E4E1DA' },
  homeTab: { minWidth: 64, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  homeTabOn: { borderBottomColor: clean.purple },
  homeTabText: { fontSize: 15, fontWeight: '500', color: clean.text2 },
  homeTabTextOn: { color: clean.text, fontWeight: '700' },
  page: { paddingBottom: 10 },
  welcome: { paddingHorizontal: 20, paddingTop: 26, paddingBottom: 20 },
  welcomeTitle: { fontSize: 27, lineHeight: 34, fontWeight: '600', letterSpacing: -0.7, color: clean.text },
  welcomeText: { color: clean.text2, fontSize: 13, lineHeight: 20, marginTop: 7, maxWidth: 340 },
  createRoom: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 15, borderRadius: 22, backgroundColor: '#ECE7F7', marginTop: 16 },
  createRoomText: { color: clean.purple, fontSize: 13, fontWeight: '600' },
  sectionHead: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 20, lineHeight: 27, fontWeight: '700', color: clean.text, letterSpacing: -0.4 },
  sectionSub: { fontSize: 12, color: clean.text2, lineHeight: 18, marginTop: 4 },
  countryPicker: { minHeight: 44, borderRadius: 22, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 3 },
  countryPickerText: { fontSize: 11, color: clean.text2, fontWeight: '500' },
  categories: { paddingHorizontal: 18, paddingVertical: 10, gap: 8 },
  category: { minHeight: 44, borderRadius: 22, paddingHorizontal: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E4E1DA' },
  categoryOn: { backgroundColor: '#EDE8F7', borderColor: '#D6CBEA' },
  categoryText: { color: clean.text2, fontSize: 12, fontWeight: '500' },
  categoryTextOn: { color: '#4E378A', fontWeight: '700' },
  list: { paddingHorizontal: 18 },
  roomRow: { minHeight: 108, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E4DE', borderRadius: 18, marginTop: 10, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' },
  roomInfo: { flex: 1, minWidth: 0, justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  roomTitle: { flex: 1, color: clean.text, fontSize: 16, fontWeight: '600', lineHeight: 22 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  hostName: { flex: 1, color: clean.text2, fontSize: 12 },
  listenerCount: { color: clean.text2, fontSize: 12, minWidth: 16 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 },
  categoryPill: { maxWidth: 130, minHeight: 23, paddingHorizontal: 8, borderRadius: 6, backgroundColor: '#F2F0EC', alignItems: 'center', justifyContent: 'center' },
  categoryPillText: { color: clean.text2, fontSize: 10, fontWeight: '500' },
  hotPill: { minHeight: 23, flexDirection: 'row', alignItems: 'center', gap: 4 },
  hotText: { fontSize: 10, fontWeight: '500', color: '#557665' },
  emptyRooms: { minHeight: 148, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E4DE', alignItems: 'center', justifyContent: 'center', padding: 20, marginTop: 8 },
  emptyRoomsTitle: { color: clean.text, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  emptyRoomsText: { color: clean.text2, fontSize: 12, textAlign: 'center', lineHeight: 19, marginTop: 7 },
  retry: { minHeight: 44, borderRadius: 22, backgroundColor: '#ECE7F7', paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  retryText: { color: '#4E378A', fontSize: 12, fontWeight: '600' },
});
