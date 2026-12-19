import React, { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowLeft, ChevronRight, Check, LockKeyhole, X } from "lucide-react-native";
import { ActivityIndicator, Modal, PanResponder, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import { setEquippedStyle } from "../services/customization";
import { isRetiredEntrance } from "../components/entranceCatalog";
import { TierEmblem, MembershipKind, membershipTitle, ROMAN } from "../components/TierEmblem";
import { MembershipBenefits } from "../components/MembershipBenefits";
import { DecorationPicker, MembershipDecorations } from "../components/MembershipDecorations";
import { CosmeticPreview } from "../components/CosmeticPreview";
import { Owned, Tier, Reward, Benefit, activeUntil, benefitCatalog } from "../components/benefitCatalog";

type Navigation = {
  goBack: () => void;
  navigate: (screen: any, params?: any) => void;
  replace?: (screen: any) => void;
};
type Screen = { kind: MembershipKind; navigation: Navigation };
const gold = "#FFDE96";
const white = "#FFFAF1";
const dim = "#C4C1D5";

function TierLight({vip}: {vip: boolean}) {
  const color = vip ? "#82BDFF" : "#FFB765";
  return <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <Svg width="100%" height="100%" viewBox="0 0 360 170" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <RadialGradient id="tierlight" cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={color} stopOpacity=".6"/>
          <Stop offset="1" stopColor={color} stopOpacity="0"/>
        </RadialGradient>
      </Defs>
      <Circle cx="281" cy="68" r="115" fill="url(#tierlight)" />
      {[62,68,88].map(r=><Circle key={r} cx="281" cy="68" r={r} stroke={gold} strokeOpacity=".22" fill="none" strokeWidth=".8"/>)}
      {[0,5,13,28].map(y=><Path key={y} d={"M-12 "+(126+y)+" Q165 "+(184+y)+" 376 "+(55+y)}
        stroke={color} strokeOpacity=".22" strokeWidth=".8" fill="none"/>)}
      {[[213,24],[330,105],[192,83],[344,37],[239,117],[254,13]].map(([x,y])=>
        <Path key={x} d={"M"+x+" "+y+" l1 4 4 1 -4 1 -1 4 -1 -4 -4 -1 4 -1Z"} fill={gold} opacity=".82"/>)}
    </Svg>
  </View>;
}

export function MembershipScreen(props: Screen) {
  const {profile} = useAuth();
  return <Track key={props.kind + ":" + (profile?.id || "")} {...props}/>;
}

function Track({kind,navigation}: Screen) {
  const {profile, vip, aristocracy} = useAuth();
  const safe = useSafeAreaInsets();
  const {width,fontScale} = useWindowDimensions();
  const isVIP = kind === "vip";
  const tint = isVIP ? "#A6DAFF" : gold;
  const status = isVIP ? vip : aristocracy;
  const [now,setNow] = useState(Date.now);
  const elevated = profile?.role === "owner" || profile?.role === "super_admin";
  const unlimited = elevated || profile?.role === "official" || profile?.role === "admin" || profile?.unlimited_system_spend;
  const expired = isVIP && !!status?.expires_at && !activeUntil(status.expires_at,now);
  const current = elevated ? 8 : expired ? 0 : Math.max(0, Math.min(8,Number(status?.tier)||0));
  const styleTier = unlimited ? 8 : current;
  const points = Math.max(0, Number(status?.lifetime_points)||0);
  const [chosen,setChosen] = useState<number|null>(null);
  const [tiers,setTiers] = useState<Tier[]>([]);
  const [rewards,setRewards] = useState<Reward[]>([]);
  const [owned,setOwned] = useState<Owned[]>([]);
  const [refresh,setRefresh] = useState(0);
  const [fetching,setFetching] = useState(true);
  const [failed,setFailed] = useState(false);
  const [inventoryFailed,setInventoryFailed] = useState(false);
  const [catalogFailed,setCatalogFailed] = useState(false);
  const [preview,setPreview] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const request = useRef(0), locked = useRef(false), active = useRef(false);
  const content = useRef<ScrollView>(null), rail = useRef<ScrollView>(null);
  const selected = chosen ?? (tiers.some(t => t.tier === current) ? current : tiers[0]?.tier ?? 1);
  const tier = tiers.find(t=>t.tier === selected);
  const title = (n: number) => membershipTitle(kind,n,tiers.find(t=>t.tier===n)?.name);
  const eligible = current >= selected;
  const needed = Number(tier?.required_points || 0);
  const railStep = Math.max(46, Math.floor((Math.min(width,620)-16)/8),Math.min(80,Math.round(44*fontScale)));
  const select = (n:number) => {
    if (!tiers.some(t=>t.tier===n)) return;
    setChosen(n);
    content.current?.scrollTo({y:0,animated:false});
  };
  const drag = PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dx)>16 && Math.abs(g.dx)>2*Math.abs(g.dy),
    onPanResponderRelease:(_,g)=>{if(Math.abs(g.dx)>40)select(selected+(g.dx<0?1:-1))},
  });
  useEffect(()=>{
    if(tiers.length)rail.current?.scrollTo({x:Math.max(0,(selected-.5)*railStep-Math.min(width,620)/2+8),animated:false});
  },[selected,width,railStep,tiers.length]);
  useEffect(()=>{
    const next=[...owned.map(o=>o.expires_at),status?.expires_at].map(t=>Date.parse(t||"")).filter(t=>t>now);
    const delay = Math.min(60000,...next.map(t=>Math.max(50,t-Date.now()+10)));
    const timer=setTimeout(()=>setNow(Date.now()),delay);
    return ()=>clearTimeout(timer);
  },[now,status?.expires_at,owned]);

  const load=useCallback(async()=>{
    const ticket=++request.current;
    setFetching(true);
    try {
      const [ts,rs,os] = await Promise.all([
        supabase.from(kind==="vip"?"vip_tiers":"aristocracy_tiers").select("tier,name,required_points").order("tier"),
        supabase.from("membership_cosmetics").select("tier,cosmetic_id,cosmetics(id,sku,name,type,description,duration_days,active)").eq("kind",kind).order("tier"),
        supabase.from("user_cosmetics").select("cosmetic_id,equipped,expires_at").eq("user_id",profile?.id||""),
      ]);
      if(request.current!==ticket)return;
      if(ts.error || !ts.data?.length) throw Error();
      const ranks = (ts.data as Tier[]).filter(t=>t.tier>=1 && t.tier<=8);
      setTiers(ranks);
      setChosen(n=>n && ranks.some(t=>t.tier===n) ? n : null);
      setFailed(!ranks.length);
      setCatalogFailed(!!rs.error);
      setInventoryFailed(!!os.error);
      setOwned(os.error ? [] : os.data||[]);
      setRewards(rs.error ? [] : (rs.data||[]).map((r:any)=>({...r,cosmetics:Array.isArray(r.cosmetics)?r.cosmetics[0]:r.cosmetics}))
        .filter((r:Reward)=>r.cosmetics?.active && !(r.cosmetics.type==="entrance" && isRetiredEntrance(r.cosmetics.sku,r.cosmetics.name))));
      setNow(Date.now());
      return !os.error && !rs.error;
    } catch {
      if(request.current===ticket) {setFailed(true);setOwned([]);setRewards([]);setPreview(null)}
      return false;
    } finally {
      if(request.current===ticket)setFetching(false);
    }
  },[kind,profile?.id]);
  useFocusEffect(useCallback(()=>{
    active.current=true;
    void load();
    return ()=>{active.current=false;request.current++};
  },[load]));
  const reward = rewards.find(r=>r.cosmetic_id===preview);
  const own = (id:string) => owned.find(o=>o.cosmetic_id===id && activeUntil(o.expires_at,now));
  const item = reward && own(reward.cosmetic_id);
  const choices = reward ? rewards.filter(r=>r.cosmetics.type===reward.cosmetics.type && r.tier<=Math.max(selected,reward.tier)).sort((a,b)=>b.tier-a.tier) : [];
  function show(id:string|null){setNotice("");setPreview(id)}
  async function act() {
    if(!reward || !profile?.id || locked.current || fetching || inventoryFailed || catalogFailed || (!item && styleTier<reward.tier))return;
    locked.current=true;setBusy(true);setNotice("");
    try {
      if(item)await setEquippedStyle("cosmetic",reward.cosmetic_id,item.equipped?"unequip":"equip");
      else {
        const {error}=await supabase.rpc("claim_membership_cosmetic",{p_kind:kind,p_item:reward.cosmetic_id});
        if(error)throw error;
      }
      if(active.current && await load() && active.current)setNotice(item?(item.equipped?"Removed.":"Equipped."):"Claimed. You can equip it now.");
    } catch {
      if(active.current)setNotice("Could not save this reward. Check your connection and try again.");
    } finally {
      locked.current=false;
      if(active.current)setBusy(false);
    }
  }
  const jump = (route:string) => navigation.replace ? navigation.replace(route) : navigation.navigate(route);
  const heroSize = width<350 || fontScale>1.3 ? 87 : width<410 ? 114 : 129;
  const next=tiers.find(t=>t.tier>current);
  const goal = eligible && next && !(isVIP && status?.expires_at) ? Number(next.required_points) : eligible ? 0 : needed;
  const earnedFraction = goal ? Math.min(1,points/Math.max(1,goal)) : 1;
  const previewOnly = reward && !item && reward.tier>styleTier;
  function grid(picker:DecorationPicker){
    const benefits=benefitCatalog(selected,rewards,picker.catalog,owned,picker.owned,styleTier,current,now,inventoryFailed);
    const open=(b:Benefit)=>{
      if(b.decoration)picker.open(b.decoration);
      else if(b.choices.length)show(b.choices[0].cosmetic_id);
    };
    return <>
      {picker.error ? <Pressable accessibilityRole="button" onPress={picker.retry} style={s.retry}><Text style={s.error}>{picker.error}</Text></Pressable> : null}
      {(catalogFailed||inventoryFailed) && <Pressable accessibilityRole="button" onPress={()=>void load()} style={s.retry}><Text style={s.error}>{catalogFailed?"Styles unavailable.":"Ownership unavailable."} Tap to retry.</Text></Pressable>}
      {benefits.length ? <MembershipBenefits kind={kind} tiers={tiers} selected={selected} current={current} benefits={benefits}
        open={open} onSelect={select} tone={tint} partial={!!picker.error || picker.loading || catalogFailed}/> :
        picker.loading || fetching ? <ActivityIndicator color={gold} style={{padding:18}}/> : <Text style={s.info}>No perks available right now.</Text>}
    </>;
  }
  return <View style={[s.page,{backgroundColor:isVIP?"#0B1125":"#170F1F",paddingTop:safe.top,paddingBottom:safe.bottom,
    paddingLeft:safe.left,paddingRight:safe.right}]}>
    <View style={s.column}>
      <View style={s.nav}>
        <Pressable onPress={()=>navigation.goBack()} style={s.tool} accessibilityLabel="Go back" accessibilityRole="button"><ArrowLeft color={white} size={22}/></Pressable>
        <View style={s.switcher}>
          {(["VIP","Aristocracy"] as const).map(route=>{
            const picked=(route==="VIP")===isVIP;
            return <Pressable key={route} accessibilityRole="tab" accessibilityState={{selected:picked}}
              onPress={()=>{if(!picked)jump(route)}} style={[s.tab,picked && {backgroundColor:tint}]}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} maxFontSizeMultiplier={1.45} style={[s.navText,{color:picked?"#151422":dim}]}>{route==="VIP"?"VIP":"Nobility"}</Text>
            </Pressable>
          })}
        </View>
        <Pressable onPress={()=>navigation.navigate("Progression")} style={s.tool} accessibilityRole="button">
          <Text style={[s.navText,{color:dim,fontSize:12}]}>Rules</Text>
        </Pressable>
      </View>
      {failed ? <Pressable onPress={()=>void load()} accessibilityRole="button" style={s.empty}><Text style={s.error}>Could not load tiers. Tap to retry.</Text></Pressable>
        : fetching && !tiers.length ? <ActivityIndicator style={s.empty} color={tint}/> : <>
        <ScrollView horizontal ref={rail} style={s.strip} contentContainerStyle={s.rail} showsHorizontalScrollIndicator={false}>
          {tiers.map(t=>{
            const picked=selected===t.tier;
            return <Pressable key={t.tier} testID={"rank-"+t.tier} accessibilityRole="tab" accessibilityLabel={title(t.tier)+(t.tier===current?", your tier":"")}
              accessibilityState={{selected:picked}} onPress={()=>select(t.tier)} style={[s.rank,{width:railStep}]}>
              <View style={[s.coin,picked && {backgroundColor:tint+"19",borderColor:tint+"70"}]}>
                <TierEmblem size={Math.min(railStep-4,56)} tier={t.tier} kind={kind}/>
                <Text style={[s.roman,{color:picked?tint:dim}]}>{ROMAN[t.tier-1]}</Text>
              </View>
            </Pressable>
          })}
        </ScrollView>
        <ScrollView ref={content} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={fetching && !!tiers.length} onRefresh={()=>{setRefresh(x=>x+1);void load()}} tintColor={tint}/>}>
          {tier && <LinearGradient {...drag.panHandlers} start={{x:0,y:0}} end={{x:1,y:.7}}
            colors={isVIP?["#1C3052","#182444","#364478"]:["#432036","#37182E","#75324A"]} style={[s.hero,{borderColor:tint+"61"}]}>
            <TierLight vip={isVIP}/>
            <View style={s.heroBody}>
              <View style={s.copy}>
                <View style={s.status}>
                  {eligible?<Check size={13} color={tint}/>:<LockKeyhole size={12} color={tint}/>}
                  <Text style={[s.overline,{color:tint}]}>{elevated?"All tiers unlocked":current===selected?"Your tier":eligible?"Unlocked":"Locked"}</Text>
                </View>
                <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} maxFontSizeMultiplier={1.45} style={[s.name,{fontSize:width<360?24:29}]}>{title(selected)}</Text>
                <Text style={s.threshold}>{needed.toLocaleString()} {isVIP?"base coins purchased":"coins gifted"}</Text>
              </View>
              <TierEmblem kind={kind} tier={selected} size={heroSize}/>
            </View>
            {!elevated && <View style={s.progress}>
              <View style={s.track}><View style={{width:`${earnedFraction*100}%`,height:4,backgroundColor:tint}}/></View>
              <Text style={s.trackText}>{!eligible ? points.toLocaleString()+" / "+needed.toLocaleString()+" points" : isVIP && status?.expires_at ?
                "VIP until "+new Date(status.expires_at).toLocaleDateString() : next ?
                Math.max(0,Number(next.required_points)-points).toLocaleString()+" points to "+title(next.tier) : "Highest tier reached"}</Text>
            </View>}
          </LinearGradient>}
          <MembershipDecorations kind={kind} current={current} owner={elevated} selected={selected} refreshToken={refresh}>{grid}</MembershipDecorations>
          <View style={s.footer}>
            <Text style={s.info}>{isVIP?"Eligible base coins count toward VIP. Bonus coins are excluded. Subscription rewards end by the VIP expiry date.":"Eligible coins spent on gifts count toward Nobility. Free hearts and system gifts are excluded."}</Text>
            <Pressable style={[s.cta,{backgroundColor:tint}]} accessibilityRole="button" onPress={()=>navigation.navigate(elevated?"Cosmetics":isVIP?"Recharge":"Main")}>
              <Text style={s.ctaText}>{elevated?"Open My Bag":isVIP?"View VIP & coins":"Find a room"}</Text><ChevronRight size={17} color="#10152A"/>
            </Pressable>
            {!elevated && <Pressable style={s.tool} accessibilityRole="button" onPress={()=>navigation.navigate("Cosmetics")}><Text style={s.navText}>My Bag</Text></Pressable>}
          </View>
        </ScrollView>
      </>}
    </View>
    <Modal visible={!!reward} animationType="slide" transparent onRequestClose={()=>{if(!busy)show(null)}}>
      <View style={[s.shade,{paddingTop:safe.top+12}]}>
        {reward && <View style={[s.sheet,{paddingBottom:Math.max(safe.bottom,14)}]}>
          <View style={s.nav}>
            <Text style={[s.sheetTitle,s.copy]}>{reward.cosmetics.name}</Text>
            <Pressable disabled={busy} onPress={()=>show(null)} accessibilityLabel="Close preview" accessibilityRole="button" style={s.tool}><X color={white} size={21}/></Pressable>
          </View>
          <ScrollView contentContainerStyle={{paddingHorizontal:6,gap:12}}>
            <Text style={[s.overline,{color:tint}]}>{title(reward.tier)} · {item ? item.expires_at?"Until "+new Date(item.expires_at).toLocaleDateString():"Permanent" :
              reward.cosmetics.duration_days ? reward.cosmetics.duration_days+" days"+(isVIP?" · Up to VIP expiry":"") : isVIP?"Subject to VIP expiry":"Permanent"}</Text>
            {choices.length>1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>
              {choices.map(r=><Pressable key={r.cosmetic_id} disabled={busy} onPress={()=>show(r.cosmetic_id)} accessibilityRole="tab" accessibilityState={{selected:r.cosmetic_id===preview}}
                style={[s.variant,r.cosmetic_id===preview && {borderColor:tint,backgroundColor:tint+"16"}]}>
                <Text style={[s.trackText,{color:r.cosmetic_id===preview?tint:dim}]}>{ROMAN[r.tier-1]} · {r.cosmetics.name}</Text>
              </Pressable>)}
            </ScrollView>}
            <View style={s.stage}>
              <CosmeticPreview key={reward.cosmetic_id} item={reward.cosmetics} name={profile?.display_name || "You"} uri={profile?.avatar_url}/>
            </View>
            {!!reward.cosmetics.description && <Text style={s.info}>{reward.cosmetics.description}</Text>}
            {inventoryFailed && <Text style={s.error}>Ownership unavailable. Refresh before claiming.</Text>}
            {!!notice && <Text accessibilityLiveRegion="polite" style={s.info}>{notice}</Text>}
            <Pressable accessibilityRole="button" disabled={busy || fetching || !!previewOnly || inventoryFailed}
              style={[s.cta,{backgroundColor:tint,opacity:previewOnly||inventoryFailed ? .65:1}]} onPress={()=>void act()}>
              {busy?<ActivityIndicator color="#10152A"/>:<Text style={s.ctaText}>{previewOnly?"Unlocks at "+title(reward.tier):item?item.equipped?"Unequip":"Equip":"Claim reward"}</Text>}
            </Pressable>
          </ScrollView>
        </View>}
      </View>
    </Modal>
  </View>;
}
const s = StyleSheet.create({
  page:{flex:1},
  column:{flex:1,width:"100%",maxWidth:620,alignSelf:"center"},
  nav:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:6,paddingHorizontal:9,minHeight:52},
  tool:{alignItems:"center",justifyContent:"center",minWidth:44,minHeight:44},
  switcher:{flexDirection:"row",backgroundColor:"#FFFFFF0E",padding:2,borderRadius:24,flexShrink:1},
  tab:{flexShrink:1,minHeight:44,minWidth:74,paddingHorizontal:14,borderRadius:22,justifyContent:"center",alignItems:"center"},
  navText:{fontSize:14,color:white,fontWeight:"700"},
  strip:{flexGrow:0,flexShrink:0},
  rail:{paddingHorizontal:8,paddingTop:6,paddingBottom:11},
  rank:{paddingHorizontal:1},
  coin:{borderRadius:13,borderWidth:1,borderColor:"transparent",alignItems:"center",paddingVertical:4,flex:1},
  roman:{fontSize:11,fontWeight:"800",textAlign:"center",paddingTop:2},
  scroll:{paddingBottom:24},
  hero:{marginHorizontal:13,borderRadius:21,borderWidth:1,overflow:"hidden"},
  heroBody:{flexDirection:"row",alignItems:"center",gap:4,paddingLeft:17,paddingRight:9,paddingVertical:9,minHeight:126},
  copy:{flex:1},
  status:{flexDirection:"row",alignItems:"center",gap:5},
  overline:{fontSize:11,fontWeight:"800",letterSpacing:.5,flexShrink:1},
  name:{fontWeight:"800",letterSpacing:-.8,color:white,marginTop:5},
  threshold:{fontWeight:"500",fontSize:12,lineHeight:17,color:"#F4EFFF",marginTop:5},
  progress:{backgroundColor:"#0909194D",gap:6,paddingHorizontal:17,paddingVertical:10},
  track:{backgroundColor:"#FFFFFF20",borderRadius:6,overflow:"hidden"},
  trackText:{color:white,fontSize:11,lineHeight:16,fontWeight:"600"},
  retry:{paddingHorizontal:18,minHeight:48,justifyContent:"center"},
  error:{fontSize:13,lineHeight:18,color:"#FFC7BC"},
  empty:{flex:1,alignItems:"center",justifyContent:"center",padding:20},
  footer:{padding:17,gap:12},
  info:{color:dim,fontSize:12,lineHeight:18},
  cta:{flexDirection:"row",alignItems:"center",justifyContent:"center",minHeight:48,paddingHorizontal:14,paddingVertical:10,borderRadius:18,gap:4},
  ctaText:{color:"#10152A",fontSize:15,fontWeight:"800",flexShrink:1,textAlign:"center"},
  shade:{backgroundColor:"#050412C9",flex:1,justifyContent:"flex-end"},
  sheet:{maxHeight:"96%",borderTopLeftRadius:24,borderTopRightRadius:24,backgroundColor:"#19172C",padding:12,borderColor:"#FFFFFF21",borderWidth:1},
  sheetTitle:{color:white,fontWeight:"800",fontSize:19},
  variant:{borderRadius:14,minHeight:44,paddingHorizontal:12,justifyContent:"center",borderColor:"#FFFFFF26",borderWidth:1},
  stage:{backgroundColor:"#0C0D20",borderRadius:18,overflow:"hidden",alignItems:"center",justifyContent:"center",minHeight:222},
});
