import React, { useState } from "react";
import { Check, ChevronRight, LockKeyhole, X } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, Text, View, Modal, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PerkArt } from "./PerkArt";
import { MembershipKind, membershipTitle, ROMAN } from "./TierEmblem";
import { Benefit, Tier } from "./benefitCatalog";

type Props = {
  kind: MembershipKind;
  tiers: Tier[];
  benefits: Benefit[];
  selected: number;
  current: number;
  tone: string;
  onSelect: (n: number) => void;
  open: (item: Benefit) => void;
  partial: boolean;
};

const white = "#FFF9EC";
const muted = "#C4C1D3";
const win = "#90F4D6";

export function MembershipBenefits({kind, tiers, selected, current, onSelect, tone, benefits, open, partial}: Props) {
  const {width, fontScale} = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const cols = fontScale > 1.58 || width < 310 ? 2 : width < 374 || fontScale > 1.14 ? 3 : 4;
  const [comparison, setComparison] = useState(false);
  const title = (n: number) => membershipTitle(kind,n,tiers.find(t => t.tier === n)?.name);
  const vip = kind === "vip";
  const included = benefits.filter(b => b.first <= selected);
  const later = benefits.filter(b => b.first > selected);
  function group(items: Benefit[], future: boolean) {
    if (!items.length) return null;
    return <View style={s.wrap}>
      {items.map(item => {
        const { type, state, first, title: label, count } = item;
        const fresh = !future && first === selected;
        const lock = state === "Locked";
        const active = state === "Equipped" || state === "Owned";
        const action = future ? title(first) : lock ? title(item.shown) : state === "Claim" ? "Available" : state;
        const tint = future ? muted : active ? win : lock ? muted : tone;
        return (
          <View key={type} style={{width: cols === 4 ? "25%" : cols === 3 ? "33.33%" : "50%", padding: 3}}>
            <Pressable
              testID={"benefit-" + type}
              accessibilityRole="button"
              accessibilityLabel={label + ". " + (future ? "From " + title(first) : title(item.shown)) + ". " + state}
              accessibilityHint="See the reward, duration and availability"
              onPress={() => open(item)}
              style={({pressed})=>[s.tile, { borderColor: fresh ? tone + "8C" : "#B9B0E322", opacity: pressed ? .74 : 1 }]}>
              <LinearGradient
                colors={future ? ["#FFFFFF08","#FFFFFF02"] : [fresh ? tone+"22" : vip ? "#729DFF15":"#E78DC517","#FFFFFF03"]}
                style={StyleSheet.absoluteFill} />
              <View style={[s.art, {opacity: future ? .66 : 1}]}>
                <PerkArt type={type} size={cols === 4 ? 50 : 54}/>
              </View>
              <Text style={[s.label,{color:future?muted:white}]}>{label}</Text>
              <View style={s.stamp}>
                {lock && <LockKeyhole color={tint} size={10}/>}
                {active && !future && <Check color={tint} size={11}/>}
                <Text style={[s.condition, { color:tint }]}>{action}</Text>
              </View>
              {count > 1 && <Text style={[s.amount,{color:tone}]}>×{count}</Text>}
            </Pressable>
          </View>
        );
      })}
    </View>;
  }
  return <>
    <View style={s.row}>
      <View style={s.grow}>
        <Text style={s.heading}>Tier perks <Text style={[s.counter,{color:tone}]}>{included.length}{!partial ? "\u00A0/\u00A0"+benefits.length : ""}</Text></Text>
      </View>
      <Pressable testID="compare-perks" accessibilityRole="button" onPress={()=>setComparison(true)} style={s.link}>
        <Text style={[s.linkText,{color:tone}]}>Compare</Text><ChevronRight size={14} color={tone}/>
      </Pressable>
    </View>
    {group(included,false)}
    {later.length > 0 && <>
      <View style={s.row}><Text style={s.subheading}>Higher tiers</Text></View>
      {group(later,true)}
    </>}
    {partial && <Text style={s.note}>Only rewards that loaded are shown.</Text>}
    <Modal animationType="slide" transparent visible={comparison} onRequestClose={()=>setComparison(false)}>
      <View style={[s.backdrop,{paddingTop:safe.top+12}]}>
        <View style={[s.sheet,{paddingBottom:safe.bottom+12}]}>
          <View style={s.row}>
            <Text style={[s.heading,s.grow]}>{vip?"VIP":"Nobility"} tiers</Text>
            <Pressable style={s.close} accessibilityLabel="Close tier comparison" accessibilityRole="button" onPress={()=>setComparison(false)}>
              <X size={21} color={white}/>
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={s.note}>{vip?"Base coins purchased":"Eligible coins gifted"} · Tap a tier to see its perks.</Text>
            {tiers.map(t=>{
              const n = t.tier;
              const additions = benefits.filter(b=>b.first===n);
              const upgrades = benefits.filter(b=>b.first<n && b.upgrades.includes(n));
              const count = benefits.filter(b=>b.first<=n).length;
              return <Pressable key={n} accessibilityRole="button" accessibilityState={{selected:n===selected}}
                accessibilityLabel={"See " + title(n) + " perks"} onPress={()=>{setComparison(false);onSelect(n)}}
                style={[s.tierRow, n===selected && {backgroundColor:tone+"15"}]}>
                <View style={[s.number,{borderColor:n===selected?tone:"#FFFFFF28"}]}>
                  <Text style={[s.label, {color:tone}]}>{ROMAN[n-1]}</Text>
                </View>
                <View style={s.grow}>
                  <View style={s.titleRow}><Text style={s.tierName}>{title(n)}</Text>
                    {n<=current?<Check size={14} color={win}/>:<LockKeyhole size={12} color={muted}/>}
                  </View>
                  {additions.length>0 && <Text style={[s.copy,{color:tone}]}>New · {additions.map(b=>b.title).join(", ")}</Text>}
                  {upgrades.length>0 && <Text style={s.copy}>New styles · {upgrades.map(b=>b.title).join(", ")}</Text>}
                </View>
                <View style={{maxWidth:"36%"}}>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} maxFontSizeMultiplier={1.45} style={[s.tierName,{textAlign:"right"}]}>{Number(t.required_points).toLocaleString()}</Text>
                  <Text style={[s.copy,{textAlign:"right"}]}>{partial?"≥ ":""}{count} perks</Text>
                </View>
              </Pressable>
            })}
            {partial && <Text style={s.note}>Some rewards could not load. The counts may be incomplete.</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

const s=StyleSheet.create({
  row:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:6,paddingHorizontal:17,marginTop:8,minHeight:44},
  heading:{fontSize:18,fontWeight:"800",letterSpacing:-.35,color:white},
  counter:{fontSize:13,fontWeight:"600",letterSpacing:0},
  link:{minHeight:44,flexDirection:"row",alignItems:"center",gap:2,paddingLeft:8},
  linkText:{fontSize:12,fontWeight:"700"},
  subheading:{fontWeight:"700",color:muted,fontSize:15},
  wrap:{flexDirection:"row",flexWrap:"wrap",paddingHorizontal:10},
  tile:{borderRadius:16,borderWidth:1,paddingHorizontal:3,paddingTop:6,paddingBottom:10,flex:1,
    alignItems:"center",overflow:"hidden",backgroundColor:"#FFFFFF05"},
  art:{justifyContent:"center",alignItems:"center",height:58},
  label:{fontSize:11.5,lineHeight:15,fontWeight:"700",textAlign:"center",color:white,marginTop:2},
  stamp:{flexDirection:"row",alignItems:"center",gap:3,justifyContent:"center",paddingHorizontal:2,paddingTop:4},
  condition:{fontSize:10.5,lineHeight:14,fontWeight:"600",textAlign:"center",flexShrink:1},
  amount:{position:"absolute",top:4,right:4,paddingHorizontal:4,backgroundColor:"#100E23EE",borderRadius:6,fontSize:10,fontWeight:"800"},
  note:{fontSize:12,lineHeight:18,paddingHorizontal:18,color:muted,marginVertical:8},
  backdrop:{flex:1,justifyContent:"flex-end",backgroundColor:"#060515BE"},
  sheet:{backgroundColor:"#171527",borderTopRightRadius:26,borderTopLeftRadius:26,maxHeight:"96%",paddingTop:4},
  close:{width:44,height:44,justifyContent:"center",alignItems:"center"},
  titleRow:{flexDirection:"row",alignItems:"center",gap:6,flexWrap:"wrap"},
  grow:{flex:1},
  tierRow:{flexDirection:"row",borderTopWidth:1,borderTopColor:"#FFFFFF13",alignItems:"center",paddingVertical:12,paddingHorizontal:16,gap:11},
  number:{minWidth:36,minHeight:36,padding:4,borderRadius:18,borderWidth:1,alignItems:"center",justifyContent:"center"},
  tierName:{fontSize:14,color:white,fontWeight:"700"},
  copy:{fontSize:11,lineHeight:16,color:muted,marginTop:2}
});
