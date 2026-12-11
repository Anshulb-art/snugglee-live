import React, { useId } from "react";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

/** Small, resolution-independent playing pieces. These are the pieces players
 * interact with, rather than cover art painted underneath the game board. */
export function JewelFruit({ kind }: { kind: number }) {
  const id = `fruit${useId().replace(/[^a-z0-9]/gi, "")}`;
  const shades = [
    ["#FF9ABB", "#D91959", "#660C32"],
    ["#FFF1A5", "#EFB638", "#99600E"],
    ["#FF9AA9", "#CF1648", "#610A26"],
    ["#DFB1FF", "#8D36C3", "#3E125F"],
    ["#FFF1A6", "#FF9A2E", "#C75011"],
    ["#FFA6AD", "#EE455C", "#A4213C"],
  ][Math.abs(kind) % 6];
  const ruby = `url(#${id})`, gold = `url(#${id}gold)`;
  const facet = (d: string, fill: string, opacity = .35) => <Path d={d} fill={fill} opacity={opacity} />;
  return <Svg width="92%" height="92%" viewBox="0 0 80 80" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Defs>
      <RadialGradient id={id} cx="29%" cy="20%" r="82%">
        <Stop offset="0" stopColor={shades[0]} /><Stop offset=".32" stopColor={shades[1]} /><Stop offset="1" stopColor={shades[2]} />
      </RadialGradient>
      <LinearGradient id={`${id}gold`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#FFF4BA" /><Stop offset=".45" stopColor="#D8A23E" /><Stop offset=".72" stopColor="#FFDF87" /><Stop offset="1" stopColor="#80511D" />
      </LinearGradient>
    </Defs>
    <Ellipse cx={40} cy={69} rx={27} ry={5} fill="#0C0518" opacity={.5} />
    {kind === 1 ? <G>
      <Path d="M39 27 19 5 30 27 25 3 40 25 43 2 49 27 64 7 56 32" fill={gold} stroke="#F5D57C" strokeWidth={1} />
      <Path d="M25 29 Q40 23 55 30 L62 48 Q66 65 48 70 L31 70 Q14 65 18 48Z" fill={ruby} stroke="#F9D57E" strokeWidth={1.2} />
      {[0,1,2,3].map(row => <G key={row}>{[0,1,2,3].map(col => <Path key={col} d={`M${19+col*11} ${32+row*10}l7-5 7 5-7 9Z`} fill={col % 2 ? "#FFDF8B" : "#AF6E1C"} opacity={.3} stroke="#FFF0AB" strokeWidth={.6} />)}</G>)}
      <Path d="M26 33Q18 56 28 62" fill="none" stroke="#FFF7CB" strokeWidth={2} opacity={.7} />
    </G> : kind === 2 ? <G>
      <Path d="M27 42Q31 20 47 9M53 44Q49 27 47 9" fill="none" stroke={gold} strokeWidth={3} />
      <Path d="M45 12Q59 3 65 14Q52 23 45 12" fill="#769442" stroke="#D8C173" strokeWidth={1} />
      <Circle cx={26} cy={53} r={17} fill={ruby} stroke="#FF849C" strokeWidth={1} />
      <Circle cx={55} cy={54} r={17} fill={ruby} stroke="#FF849C" strokeWidth={1} />
      {facet("M12 49 24 37 33 47 24 62Z", "#FFB2C8")}{facet("M39 52 52 38 64 49 54 65Z", "#FFB2C8")}
      <Ellipse cx={20} cy={45} rx={3} ry={5} fill="#FFE9EC" opacity={.7} rotation={35} origin="20,45" />
      <Ellipse cx={49} cy={46} rx={3} ry={5} fill="#FFE9EC" opacity={.6} rotation={35} origin="49,46" />
    </G> : kind === 3 ? <G>
      <Path d="M38 21Q42 13 44 8" fill="none" stroke={gold} strokeWidth={3} />
      <Path d="M40 20Q48 4 65 11Q57 26 40 20" fill="#7B963E" stroke="#D4BC6E" strokeWidth={1} />
      {[[30,29],[46,28],[22,42],[39,43],[55,41],[30,57],[47,57],[40,69]].map(([cx,cy],i)=><G key={i}>
        <Circle cx={cx} cy={cy} r={10} fill={ruby} stroke="#BB78DB" strokeWidth={1} />
        <Path d={`M${cx-7} ${cy-4}l6-4 6 5-6 7Z`} fill="#E2B0FF" opacity={.3} />
        <Circle cx={cx-3} cy={cy-4} r={2.2} fill="#F6DAFF" opacity={.8} />
      </G>)}
    </G> : kind === 4 ? <G>
      <Circle cx={38} cy={43} r={28} fill={ruby} stroke="#FFD28D" strokeWidth={1.5} />
      <Circle cx={44} cy={46} r={24} fill="#FFF2BF" stroke="#FFBF5D" strokeWidth={2} />
      {Array.from({length:8},(_,i)=><Path key={i} d="M44 44 42 25Q52 24 58 32Z" fill={ruby} stroke="#FFE7A9" strokeWidth={1} rotation={i*45} origin="44,46" />)}
      <Circle cx={44} cy={46} r={3} fill="#FFF6D7" />
      <Path d="M27 17Q31 6 46 10Q44 22 27 17" fill="#6D9849" stroke="#D8BD73" strokeWidth={1} />
    </G> : kind === 5 ? <G>
      <Path d="M7 53 53 10 74 66Q34 81 7 53" fill="#338057" stroke="#A5CC74" strokeWidth={2} />
      <Path d="M12 52 52 15 69 62Q37 73 12 52" fill="#FFF0BA" />
      <Path d="M17 51 51 20 64 59Q39 68 17 51" fill={ruby} />
      {[[30,49],[40,38],[48,51],[53,29],[56,59]].map(([cx,cy],i)=><Ellipse key={i} cx={cx} cy={cy} rx={1.6} ry={3} fill="#4A152B" rotation={-25} origin={`${cx},${cy}`} />)}
      {facet("M17 51 37 41 39 66Z", "#FFB8B8", .25)}
    </G> : <G>
      <Path d="M40 24Q24 10 13 28Q2 43 14 61Q27 78 40 66Q55 78 67 60Q77 40 65 27Q55 14 40 24Z" fill={ruby} stroke="#FF91AD" strokeWidth={1.2} />
      {facet("M12 29 28 21 33 40 16 45Z", "#FFD3DE")}{facet("M28 21 40 25 47 41 33 40Z", "#A5003C")}{facet("M47 23 64 27 58 44 47 41Z", "#FFE4E9")}{facet("M16 45 33 40 29 62 17 63Z", "#75052D")}{facet("M33 40 47 41 40 66 29 62Z", "#FF7CA5")}{facet("M47 41 58 44 65 60 40 66Z", "#790B35")}
      <Path d="M40 26Q38 15 44 7" fill="none" stroke={gold} strokeWidth={4} />
      <Path d="M40 17Q26 3 14 11Q22 25 40 17" fill={gold} stroke="#FFDA79" strokeWidth={.8} />
      <Path d="M18 29Q23 24 30 25" fill="none" stroke="#FFF0F2" strokeWidth={2.5} strokeLinecap="round" opacity={.8} />
    </G>}
  </Svg>;
}

/** In-wheel ornaments share a metallic relief style while the numeric values
 * remain separate and authoritative. */
export function WheelOrnament({ kind, fill = "#EEC972" }: { kind: number; fill?: string }) {
  return <G fill={fill} stroke="#FFEDB2" strokeWidth={.6}>
    {kind % 8 === 0 ? <Path d="M-16 9 -19-10 -9-3 0-17 9-3 19-10 16 9ZM-15 12H15V17H-15Z" /> :
      kind % 8 === 1 ? <Path d="M0 15C-25 0-19-20-8-13Q-2-11 0-5Q5-22 18-12C30 0 8 13 0 15Z" /> :
      kind % 8 === 2 ? <G>{[0,90,180,270].map(rotation=><Path key={rotation} d="M0 2C-22-6-14-22-5-16Q4-13 0 2" rotation={rotation} origin="0,0" />)}<Path d="M0 1 8 20" strokeWidth={3} /></G> :
      kind % 8 === 3 ? <Path d="M0-19 6-6 21-4 10 6 13 21 0 13-13 21-10 6-21-4-6-6Z" /> :
      kind % 8 === 4 ? <G><Ellipse cy={10} rx={15} ry={5}/><Rect x={-15} y={-2} width={30} height={12}/><Ellipse cy={-2} rx={15} ry={5}/><Rect x={-15} y={-11} width={30} height={9}/><Ellipse cy={-11} rx={15} ry={5}/><Path d="M-10-10H10M-10-1H10" fill="none" stroke="#9D6B29" /></G> :
      kind % 8 === 5 ? <G><Path d="M0-22 18 0 0 22-18 0Z" /><Path d="M0-22V22M-18 0H18M0-22-8 0 0 22 8 0Z" fill="none" stroke="#AA732B" strokeWidth={1}/></G> :
      kind % 8 === 6 ? <G><Path d="M0 17Q-26 10-25-5Q-7-7 0 17M0 17Q26 10 25-5Q7-7 0 17"/><Path d="M0 17Q-17-3 0-21Q17-3 0 17"/><Path d="M-13 18Q0 23 13 18" fill="none"/></G> :
      <G><Path d="M-1 20V-20M-7-8Q-23-15-22-21Q-7-23-1-9M1-4Q17-16 22-11Q19 1 1 1M-2 9Q-22 1-22 9Q-17 18-2 14" fill="none" strokeWidth={3}/></G>}
  </G>;
}

export function GemCard({ kind, faceUp, matched }: { kind: number; faceUp: boolean; matched: boolean }) {
  const id = `gem${useId().replace(/[^a-z0-9]/gi, "")}`;
  const colors = ["#39D8D0", "#ED6692", "#7BB8FC", "#AC7AEE", "#92D381", "#F2B75F", "#EC8D68", "#89C8D6", "#C3A3E9", "#E4D082", "#A6D6BC", "#EC9DC4"];
  return <Svg width="92%" height="92%" viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={faceUp ? "#FFF9ED" : "#9F68D1"}/><Stop offset=".45" stopColor={faceUp ? "#E8D7BF" : "#442067"}/><Stop offset="1" stopColor={faceUp ? "#B79D76" : "#211133"}/></LinearGradient></Defs>
    <Rect x={6} y={10} width={88} height={86} rx={18} fill="#7D552E"/>
    <Rect x={6} y={5} width={88} height={86} rx={18} fill={`url(#${id})`} stroke={matched ? "#B9E6CA" : "#E8C88B"} strokeWidth={2}/>
    <Rect x={12} y={11} width={76} height={74} rx={13} fill="none" stroke={faceUp ? "#FFF7DD" : "#D4AD71"} strokeWidth={.7} opacity={.6}/>
    {faceUp ? <G>
      <G rotation={kind % 3 * 15} origin="50,47">
        <Path d="M50 18 75 30 79 58 50 77 22 58 25 30Z" fill={colors[kind % colors.length]} stroke="#B08142" strokeWidth={3}/>
        <Path d="M50 18 44 36 25 30 37 50 22 58 50 77 62 54 79 58 64 35 75 30 50 18" fill="none" stroke="#FFFFFF" strokeOpacity={.6} strokeWidth={1.2}/>
        <Path d="M44 36 64 35 62 54 37 50Z" fill="#FFFFFF" opacity={.3}/>
        <Path d="M50 18 25 30 44 36Z" fill="#FFFFFF" opacity={.5}/><Path d="M62 54 79 58 50 77Z" fill="#102F40" opacity={.35}/>
      </G>
      {Array.from({length:kind % 4 + 1},(_,i)=><Circle key={i} cx={44 - kind % 4 * 3 + i*6} cy={82} r={1.7} fill="#70512F"/>)}
    </G> : <G stroke="#F0D69C" fill="#AE8350" strokeWidth={1.1}>
      <Path d="M50 27 69 47 50 67 31 47Z"/><Path d="M50 31 64 47 50 62 36 47Z" fill="none"/>
      <Path d="M50 18 53 23 50 27 47 23ZM50 67 53 72 50 77 47 72ZM21 47 26 44 31 47 26 50ZM69 47 74 44 79 47 74 50Z"/>
    </G>}
  </Svg>;
}

export function MineTile({ value }: { value: number }) {
  const id = `mine${useId().replace(/[^a-z0-9]/gi, "")}`;
  return <Svg width="100%" height="100%" viewBox="0 0 60 60" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={value < 0 ? "#205769" : "#F9EFDA"}/><Stop offset="1" stopColor={value < 0 ? "#102D3D" : "#AA916F"}/></LinearGradient></Defs>
    <Rect x={4} y={7} width={52} height={49} rx={7} fill={value < 0 ? "#071D2C" : "#5F503D"}/>
    <Rect x={4} y={3} width={52} height={49} rx={7} fill={`url(#${id})`} stroke={value < 0 ? "#4C9BA5" : "#EDD9AF"} strokeWidth={1.3}/>
    <Rect x={8} y={7} width={44} height={41} rx={4} fill="none" stroke={value < 0 ? "#79B6B9" : "#FFF5DB"} strokeOpacity={.35} strokeWidth={.8}/>
    {value < 0 ? <G stroke="#9AB9AA" opacity={.6}><Path d="M30 15 34 25 45 29 34 33 30 43 26 33 15 29 26 25Z" fill="#A1C2AD"/><Circle cx={30} cy={29} r={3} fill="#102C3A" /></G> : value === 9 ? <G>
      <Path d="M30 10V17M30 40V47M11 28H18M42 28H49M17 15 22 20M39 37 44 42M44 15 39 20M21 37 16 42" stroke="#9A6A32" strokeWidth={4}/>
      <Circle cx={30} cy={29} r={13} fill="#1F2830" stroke="#A77D42" strokeWidth={2}/><Ellipse cx={26} cy={24} rx={4} ry={3} fill="#B6C0C0" opacity={.6}/><Circle cx={30} cy={29} r={4} fill="#B88845"/>
    </G> : value > 0 ? <SvgText x={30} y={37} textAnchor="middle" fontSize={26} fontWeight="800" fill={value === 3 ? "#99352F" : value === 2 ? "#2F6348" : "#1B5261"}>{value}</SvgText> : null}
  </Svg>;
}
