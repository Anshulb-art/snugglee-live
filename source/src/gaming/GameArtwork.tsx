import React, { memo, useState } from "react";
import { Image, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from "react-native-svg";
import type { GameKey } from "./catalog";

// Static bindings let Metro bundle the original artwork for offline play.
// Pool has its own original PNG; the other 24 covers are JPEGs.
const covers: Record<GameKey, ImageSourcePropType> = {
  pool: require("../../assets/games/pool-cover-v1.png"),
  carrom: require("../../assets/games/covers/carrom.jpg"),
  chess: require("../../assets/games/covers/chess.jpg"),
  jackaroo: require("../../assets/games/covers/jackaroo.jpg"),
  draw: require("../../assets/games/covers/draw.jpg"),
  spy: require("../../assets/games/covers/spy.jpg"),
  ludo: require("../../assets/games/covers/ludo.jpg"),
  snakes: require("../../assets/games/covers/snakes.jpg"),
  dominoes: require("../../assets/games/covers/dominoes.jpg"),
  checkers: require("../../assets/games/covers/checkers.jpg"),
  mancala: require("../../assets/games/covers/mancala.jpg"),
  memory: require("../../assets/games/covers/memory.jpg"),
  seabattle: require("../../assets/games/covers/seabattle.jpg"),
  crazy8: require("../../assets/games/covers/crazy8.jpg"),
  hearts: require("../../assets/games/covers/hearts.jpg"),
  spades: require("../../assets/games/covers/spades.jpg"),
  dice: require("../../assets/games/covers/dice.jpg"),
  fruit: require("../../assets/games/covers/fruit.jpg"),
  greedy: require("../../assets/games/covers/greedy.jpg"),
  roulette: require("../../assets/games/covers/roulette.jpg"),
  mines: require("../../assets/games/covers/mines.jpg"),
  connect4: require("../../assets/games/covers/connect4.jpg"),
  reversi: require("../../assets/games/covers/reversi.jpg"),
  dots: require("../../assets/games/covers/dots.jpg"),
  tictactoe: require("../../assets/games/covers/tictactoe.jpg"),
};

const ink = "#E8EEE6", dark = "#10262A", coral = "#E39C83", gold = "#DEBF7C", mint = "#91C7AE";
const colours = [coral, gold, mint, "#98B2CC"];
const backgrounds: Record<GameKey, string> = {
  pool: "#16443D", carrom: "#3F3830", chess: "#293A3D", jackaroo: "#30423B",
  draw: "#38434B", spy: "#303A48", ludo: "#354840", snakes: "#3B4441",
  dominoes: "#334245", checkers: "#423E37", mancala: "#4B4031", memory: "#38434A",
  seabattle: "#283E50", crazy8: "#39483E", hearts: "#4B373D", spades: "#323C49",
  dice: "#3D4240", fruit: "#3D4838", greedy: "#493D35", roulette: "#2B443F",
  mines: "#39454A", connect4: "#2C424B", reversi: "#34443C", dots: "#38414A", tictactoe: "#3D4149",
};
const checker = (count: number, size: number, x: number, y: number) => Array.from({ length: count * count }, (_, i) =>
  <Rect key={i} x={x + (i % count) * size} y={y + Math.floor(i / count) * size} width={size} height={size} fill={(i % count + Math.floor(i / count)) % 2 ? "#5F756C" : "#CBD2BC"} />,
);
const pips = (cx: number, cy: number, r = 4, fill = dark) => <Circle cx={cx} cy={cy} r={r} fill={fill} />;
function card(x: number, y: number, rotation: number, kind: "heart" | "spade" | "eight") {
  return <G transform={`translate(${x} ${y}) rotate(${rotation})`}>
    <Rect x={-34} y={-46} width={68} height={92} rx={9} fill={ink} stroke="#BFC8BA" strokeWidth={2} />
    {kind === "heart" ? <Path d="M0 22C-34 2-25-26-9-17L0-8L9-17C25-26 34 2 0 22Z" fill={coral} /> : kind === "spade" ? <Path d="M0-25C-10-11-29 0-21 13C-16 20-7 19-2 12L-8 28H8L2 12C7 19 16 20 21 13C29 0 10-11 0-25Z" fill={dark} /> : <G fill="none" stroke={dark} strokeWidth={6}><Ellipse cx={0} cy={-11} rx={12} ry={13}/><Ellipse cx={0} cy={14} rx={15} ry={15}/></G>}
    <Circle cx={-23} cy={-33} r={3} fill={kind === "heart" ? coral : dark}/><Circle cx={23} cy={33} r={3} fill={kind === "heart" ? coral : dark}/>
  </G>;
}
function motif(game: GameKey): React.ReactNode {
  switch (game) {
    case "pool": return <>
      <Rect x={44} y={43} width={232} height={138} rx={19} fill="#805E44"/><Rect x={53} y={52} width={214} height={120} rx={12} fill="#246457" stroke="#173E38" strokeWidth={3}/>
      {[[58,57],[160,54],[262,57],[58,167],[160,170],[262,167]].map(([x,y],i)=><Circle key={i} cx={x} cy={y} r={7} fill="#101F20"/>)}
      <Line x1={78} y1={161} x2={201} y2={56} stroke={gold} strokeWidth={4} strokeLinecap="round"/>
      <Circle cx={173} cy={124} r={29} fill="#101A1D"/><Circle cx={173} cy={124} r={13} fill={ink}/>
      <G fill="none" stroke={dark} strokeWidth={2.5}><Ellipse cx={173} cy={120} rx={4} ry={4}/><Ellipse cx={173} cy={127} rx={5} ry={4}/></G>
      <Circle cx={113} cy={111} r={11} fill={ink}/><Circle cx={226} cy={100} r={12} fill={coral}/>
    </>;
    case "carrom": return <>
      <Rect x={76} y={27} width={168} height={168} rx={9} fill="#BA9064" stroke="#836548" strokeWidth={8}/><Rect x={90} y={41} width={140} height={140} rx={6} fill="#E3CB9F" stroke="#A47E51" strokeWidth={2}/>
      {[[90,41],[230,41],[90,181],[230,181]].map(([x,y],i)=><Circle key={i} cx={x} cy={y} r={10} fill={dark}/>)}
      <Rect x={105} y={56} width={110} height={110} rx={9} fill="none" stroke="#AE8356" strokeWidth={2}/>
      {[[149,111],[160,92],[171,111],[160,130],[138,92],[182,130]].map(([x,y],i)=><Circle key={i} cx={x} cy={y} r={9} fill={i%2 ? dark:ink} stroke="#A7835B" strokeWidth={1}/>)}
      <Circle cx={160} cy={111} r={8} fill={coral}/><Circle cx={188} cy={154} r={10} fill={gold} stroke="#8B633F" strokeWidth={2}/>
    </>;
    case "chess": return <>
      <G transform="translate(160 117) rotate(-9) translate(-160 -117)">{checker(8,18,88,45)}<Rect x={85} y={42} width={150} height={150} rx={3} fill="none" stroke={gold} strokeWidth={5}/>
      <G transform="translate(142 70)" fill={dark} stroke={ink} strokeWidth={1.5}><Path d="M0 75L4 54L25 37L9 42L-1 33L11 12L22 6L25-1L34 9L42 13C57 31 46 60 42 75ZM4 75H42L50 87H-5Z"/><Circle cx={28} cy={21} r={2} fill={ink}/></G></G>
    </>;
    case "checkers": case "reversi": return <>
      {checker(6,24,88,39)}
      {[0,1,2,3,4,5,6].map((i)=><G key={i}><Ellipse cx={111+(i%3)*48} cy={62+Math.floor(i/3)*48} rx={17} ry={16} fill={i%2?dark:coral} stroke={i%2?"#839A91":"#F1C4A2"} strokeWidth={2}/>{game==="checkers"&&<Circle cx={111+(i%3)*48} cy={62+Math.floor(i/3)*48} r={10} fill="none" stroke={i%2?"#839A91":"#F1C4A2"} strokeWidth={1.5}/>}</G>)}
      <Rect x={84} y={35} width={152} height={152} rx={4} fill="none" stroke={gold} strokeWidth={6}/>
    </>;
    case "ludo": return <>
      <Rect x={77} y={28} width={166} height={166} rx={14} fill="#C7CEBC"/>
      {[[88,39],[174,39],[88,125],[174,125]].map(([x,y],i)=><G key={i}><Rect x={x} y={y} width={58} height={58} rx={9} fill={colours[i]}/>{[[17,17],[41,17],[17,41],[41,41]].map(([a,b],j)=><Circle key={j} cx={x+a} cy={y+b} r={7} fill={dark} opacity={.65}/>)}</G>)}
      <Path d="M152 35H168V103H236V119H168V187H152V119H84V103H152Z" fill={ink}/>
      <Path d="M146 97H174V125H146Z" fill={gold}/>
    </>;
    case "jackaroo": return <>
      <Path d={Array.from({length:96},(_,i)=>{ const a=i*Math.PI/48-Math.PI/2, r=78+7*Math.cos(a*4);return `${i?"L":"M"}${160+Math.cos(a)*r},${111+Math.sin(a)*r}`;}).join(" ")+"Z"} fill="#BDA477" stroke="#8B764E" strokeWidth={4}/>
      {Array.from({length:48},(_,i)=>{const a=i*Math.PI/24-Math.PI/2,r=59+18*Math.cos(a*4);return <Circle key={i} cx={160+Math.cos(a)*r} cy={111+Math.sin(a)*r} r={3.4} fill={dark}/>;})}
      {[[121,72],[199,72],[199,150],[121,150]].map(([x,y],i)=><G key={i}>{[[-5,-5],[5,-5],[-5,5],[5,5]].map(([a,b],j)=><Circle key={j} cx={x+a} cy={y+b} r={4.7} fill={colours[i]} stroke={dark} strokeWidth={.8}/>)}</G>)}
      <G transform="translate(160 111) rotate(-15)"><Rect x={-17} y={-23} width={34} height={46} rx={4} fill={ink}/><Path d="M0-13C-4-6-14 0-9 7C-6 10-2 9 0 6L-4 15H4L0 6C2 9 6 10 9 7C14 0 4-6 0-13Z" fill={dark}/></G>
    </>;
    case "snakes": return <>
      {checker(5,29,88,39)}
      <Path d="M110 62C205 28 98 139 193 160C234 169 221 104 204 100" fill="none" stroke={mint} strokeWidth={13} strokeLinecap="round"/><Circle cx={204} cy={99} r={9} fill={mint}/><Circle cx={207} cy={96} r={2} fill={dark}/>
      <G stroke={gold} strokeWidth={5} strokeLinecap="round"><Path d="M109 172L197 57M122 181L210 66"/>{[0,1,2,3,4].map(i=><Line key={i} x1={119+i*17} y1={158-i*22} x2={131+i*17} y2={168-i*22}/>)}</G>
    </>;
    case "dominoes": return <>
      {[[-36,-7,-17],[35,3,16]].map(([x,y,r],i)=><G key={i} transform={`translate(${160+x} ${111+y}) rotate(${r})`}><Rect x={-28} y={-62} width={56} height={124} rx={10} fill={ink}/><Line x1={-22} x2={22} y1={0} y2={0} stroke="#71867A" strokeWidth={2}/>{[[-13,-45],[13,-19],[-13,19],[13,45],[-13,45],[13,19]].slice(0,i?6:4).map(([a,b],j)=><Circle key={j} cx={a} cy={b} r={5} fill={dark}/>)}</G>)}
    </>;
    case "draw": return <>
      <Rect x={84} y={34} width={150} height={153} rx={11} fill={ink} transform="rotate(-6 160 110)"/>
      <Path d="M111 144C124 94 139 150 159 112S186 104 201 77M108 162H171" fill="none" stroke={mint} strokeWidth={7} strokeLinecap="round"/>
      <G transform="rotate(35 200 119)"><Rect x={193} y={51} width={15} height={116} rx={3} fill={gold}/><Path d="M193 167L200.5 187L208 167Z" fill="#D4B38E"/><Path d="M197 178L200.5 187L204 178Z" fill={dark}/><Rect x={193} y={52} width={15} height={14} rx={2} fill={coral}/></G>
    </>;
    case "spy": return <>
      <Rect x={98} y={38} width={124} height={148} rx={16} fill="#455465" stroke="#718795" strokeWidth={2}/>
      <Path d="M109 99L133 59H189L210 99Z" fill={dark}/><Path d="M98 105H223" stroke={ink} strokeWidth={8} strokeLinecap="round"/>
      <G fill="none" stroke={gold} strokeWidth={5}><Circle cx={139} cy={133} r={16}/><Circle cx={184} cy={133} r={16}/><Path d="M155 131C162 127 168 127 168 131M122 127L112 122M201 127L211 122"/></G>
    </>;
    case "mancala": return <>
      <Rect x={44} y={55} width={232} height={112} rx={42} fill="#B08B5B" stroke="#80643D" strokeWidth={4}/>
      <Ellipse cx={68} cy={111} rx={13} ry={34} fill="#765D3D"/><Ellipse cx={252} cy={111} rx={13} ry={34} fill="#765D3D"/>
      {Array.from({length:12},(_,i)=><G key={i}><Circle cx={100+(i%6)*24} cy={87+Math.floor(i/6)*48} r={10} fill="#765D3D"/>{pips(98+(i%6)*24,85+Math.floor(i/6)*48,3,colours[i%4])}{pips(103+(i%6)*24,90+Math.floor(i/6)*48,2.5,ink)}</G>)}
    </>;
    case "memory": return <>
      {Array.from({length:6},(_,i)=><G key={i} transform={`translate(${101+(i%3)*59} ${68+Math.floor(i/3)*83})`}><Rect x={-24} y={-34} width={48} height={68} rx={8} fill={i===1||i===5?ink:"#617E80"} stroke="#96AAA0" strokeWidth={2}/>{i===1||i===5?<Path d="M0-17L5-5L17 0L5 5L0 17L-5 5L-17 0L-5-5Z" fill={coral}/>:<Rect x={-14} y={-23} width={28} height={46} rx={5} fill="none" stroke={gold} strokeWidth={2}/>}</G>)}
    </>;
    case "seabattle": return <>
      <Rect x={79} y={30} width={162} height={162} rx={8} fill="#33566B" stroke="#809AA7" strokeWidth={2}/>
      {Array.from({length:5},(_,i)=><G key={i} stroke="#8199A5" opacity={.5}><Line x1={106+i*27} x2={106+i*27} y1={30} y2={192}/><Line y1={57+i*27} y2={57+i*27} x1={79} x2={241}/></G>)}
      <Path d="M98 68H188L174 89H112ZM124 49H164V68H124ZM143 39V49" fill={ink} stroke={ink} strokeWidth={3}/>
      <Path d="M152 138H219L206 158H164ZM176 121H198V138H176Z" fill={mint}/><G stroke={coral} strokeWidth={4}><Path d="M103 118L116 131M116 118L103 131M184 98L197 111M197 98L184 111"/></G>
    </>;
    case "crazy8": case "hearts": case "spades": return <>
      {card(118,111,-19,game==="hearts"?"heart":"spade")}{card(167,109,0,game==="crazy8"?"eight":"heart")}{card(211,117,18,game==="hearts"?"heart":"spade")}
    </>;
    case "dice": return <>
      {[[126,93,-15],[198,133,16]].map(([x,y,r],i)=><G key={i} transform={`translate(${x} ${y}) rotate(${r})`}><Rect x={-40} y={-40} width={80} height={80} rx={16} fill={i?gold:ink}/>{[[-19,-19],[19,-19],[0,0],[-19,19],[19,19]].slice(0,i?3:5).map(([a,b],j)=><Circle key={j} cx={a} cy={b} r={6} fill={dark}/>)}</G>)}
    </>;
    case "fruit": return <>
      <Circle cx={129} cy={134} r={35} fill={coral}/><Circle cx={197} cy={142} r={35} fill="#B86E73"/><Path d="M129 99C142 80 159 63 173 51C180 85 188 94 197 107" fill="none" stroke={mint} strokeWidth={7} strokeLinecap="round"/><Path d="M173 51C201 33 218 51 222 65C201 76 184 69 173 51Z" fill={mint}/><Path d="M110 118C113 111 117 109 122 107M179 126L183 122" stroke="#F5CFAD" strokeWidth={5} strokeLinecap="round"/>
    </>;
    case "greedy": case "roulette": return <>
      <Circle cx={160} cy={111} r={79} fill={gold}/><Circle cx={160} cy={111} r={72} fill={dark}/>
      {Array.from({length:12},(_,i)=><Path key={i} d="M160 111L160 43A68 68 0 0 1 194 52Z" transform={`rotate(${i*30} 160 111)`} fill={i%2?"#4C8270":coral} stroke={dark} strokeWidth={2}/>)}
      <Circle cx={160} cy={111} r={30} fill={dark} stroke={gold} strokeWidth={3}/><Circle cx={160} cy={111} r={8} fill={gold}/><Path d="M149 24L160 49L171 24Z" fill={ink}/>{game==="roulette"&&<Circle cx={198} cy={66} r={6} fill={ink}/>}
    </>;
    case "mines": return <>
      {Array.from({length:16},(_,i)=><Rect key={i} x={89+(i%4)*36} y={40+Math.floor(i/4)*36} width={30} height={30} rx={4} fill={i===6?"#D8D6BC":"#658284"} stroke="#91A7A5" strokeWidth={1.5}/>)}
      <Path d="M178 51V105M177 52L204 62L178 75M165 106H190" fill={coral} stroke={coral} strokeWidth={4} strokeLinecap="round"/>
      <Circle cx={140} cy={128} r={9} fill={dark}/><G stroke={dark} strokeWidth={3}><Path d="M140 113V143M125 128H155M129 117L151 139M151 117L129 139"/></G>
    </>;
    case "connect4": return <>
      <Rect x={66} y={35} width={188} height={148} rx={14} fill="#5B8291" stroke="#8FA9AF" strokeWidth={3}/>
      {Array.from({length:30},(_,i)=><Circle key={i} cx={88+(i%6)*29} cy={57+Math.floor(i/6)*26} r={10} fill={i>17?(i%3?coral:gold):dark}/>)}
      <Path d="M81 183V193M239 183V193" stroke={gold} strokeWidth={8} strokeLinecap="round"/>
    </>;
    case "dots": return <>
      <Rect x={119} y={72} width={41} height={41} fill={mint} opacity={.6}/><Rect x={160} y={113} width={41} height={41} fill={coral} opacity={.6}/>
      <Path d="M78 72H160V113H119V72M160 113H242V154H160ZM201 31V72H242M78 154V195H119" fill="none" stroke={gold} strokeWidth={5} strokeLinecap="round"/>
      {Array.from({length:25},(_,i)=><Circle key={i} cx={78+(i%5)*41} cy={31+Math.floor(i/5)*41} r={4.5} fill={ink}/>)}
    </>;
    case "tictactoe": return <>
      <G stroke="#89A39A" strokeWidth={4} strokeLinecap="round"><Path d="M133 39V183M187 39V183M86 85H234M86 137H234"/></G>
      <G fill="none" stroke={mint} strokeWidth={8}><Circle cx={107} cy={60} r={14}/><Circle cx={160} cy={111} r={14}/><Circle cx={213} cy={163} r={14}/></G>
      <G stroke={coral} strokeWidth={8} strokeLinecap="round"><Path d="M199 47L226 74M226 47L199 74M94 98L121 125M121 98L94 125"/></G>
    </>;
  }
}

function GameCover({ game, height }: { game: GameKey; height: number }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return <View style={{ width: "100%", height, backgroundColor: backgrounds[game], overflow: "hidden" }} accessible={false}>
    {(!loaded || failed) && <Svg width="100%" height="100%" viewBox="0 0 320 220" preserveAspectRatio="xMidYMid meet" accessible={false}>
      <Ellipse cx={160} cy={187} rx={98} ry={10} fill="#08191C" opacity={.15}/>
      {motif(game)}
    </Svg>}
    {!failed && <Image
      source={covers[game]}
      resizeMode="cover"
      resizeMethod="resize"
      fadeDuration={120}
      style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
      accessible={false}
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
    />}
  </View>;
}

// Each card owns its image state. A failed cover keeps a recognisable local
// board illustration without affecting other cards or reserving a new layout.
export const GameArtwork = memo(function GameArtwork({ game, height = 132 }: { game: GameKey; height?: number }) {
  return <GameCover key={game} game={game} height={height} />;
});
