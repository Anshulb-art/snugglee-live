import React, { memo, useId } from "react";
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";

export type Tier = 10 | 20 | 30 | 40 | 50;
export type Plane = "left" | "right" | "body" | "jewel" | "flash" | "trail";

// Original 200 x 200 enamel drawings. A separate SVG surface for each moving
// piece lets the native compositor move the wings without redrawing the paths.
const ramps = {
  gold: ["#FFFEDF","#FFDF80","#EF8A2C","#FFF6A9","#C4571C"],
  petal: ["#FFFDFF","#FFD3EF","#FE578E","#CA1258","#790D68"],
  rose: ["#FFF4C7","#FF8A97","#FF375F","#D90C46","#821753"],
  plum: ["#FFD1FA","#BC64F4","#752EDD","#472599"],
  ice: ["#F9FFFF","#B1FBFF","#36DED9","#157FE1","#3632AD"],
  sea: ["#D8FEFF","#47DAFF","#417EFA","#4632B2","#200758"],
  snow: ["#FFFFFF","#FFFBE6","#A8DBFF","#7C87FF","#5E32B0"],
  flame: ["#FFFFBA","#FFCE42","#FF7821","#F1232E","#9F0953"],
  wine: ["#FFBF55","#FB390F","#D01434","#810C52"],
  silk: ["#F8FFFF","#FFEDCC","#FFB42D","#F07427","#AF2D3C"],
} as const;
type Ramp = keyof typeof ramps;
type Color = (key: Ramp) => string;

function Shine({x,y,r=8,color="#FFFFEA"}:{x:number;y:number;r?:number;color?:string}) {
  return <G transform={`translate(${x} ${y}) scale(${r / 10})`}>
    <Path d="M0 -12Q1 -1 10 0Q1 1 0 12Q-1 1 -10 0Q-1 -1 0 -12" fill={color}/>
  </G>;
}

function Heart({paint, mini}: {paint: Color; mini:boolean}) {
  return <>
    <Path d="M100 178C83 161 17 117 17 72C17 23 72 8 100 44C129 8 183 23 183 72C183 117 117 161 100 178Z"
      fill={paint("gold")} stroke="#802450" strokeWidth="4"/>
    <Path d="M100 166C74 146 26 105 26 72C26 30 74 18 100 57C126 18 174 30 174 72C174 106 124 148 100 166Z"
      fill={paint("rose")} stroke="#FFF8C6" strokeWidth="3"/>
    <Path d="M35 64C51 26 84 42 100 63C74 54 60 74 43 84Q31 87 35 64Z" fill="#FFEBE3" opacity=".8"/>
    <Path d="M106 62C126 27 161 41 164 65Q144 47 106 62" fill="#FFF2DF"/>
    {!mini && <>
      <Path d="M61 113Q95 159 154 103Q128 140 100 158Z" fill="#FF8D89"/>
      <Path d="M44 60Q55 42 73 49" stroke="white" strokeWidth="6" strokeLinecap="round" fill="none"/>
      <Circle cx="37" cy="74" r="4" fill="white"/>
    </>}
  </>;
}

function Bow({paint,mini}:{paint:Color;mini:boolean}) {
  return <>
    <Path d="M39 102Q50 148 9 166L35 165L45 184Q68 169 68 129L99 162L98 140L124 137Q89 131 71 102Z"
      fill={paint("petal")} stroke="#97104B" strokeWidth="3"/>
    <Path d="M32 113Q95 120 175 68L170 96Q106 146 48 137Z" fill={paint("gold")} stroke="#943344" strokeWidth="2"/>
    <Path d="M43 115Q119 110 175 66" fill="none" stroke="#FFFDC3" strokeWidth="4"/>
    <G transform="rotate(-16 51 115)">
      <Path d="M53 109C14 79 7 93 9 114Q9 149 53 123C97 151 105 134 100 108Q98 88 83 92Z"
        fill={paint("petal")} stroke="#8D1156" strokeWidth="4"/>
      <Path d="M48 113Q17 94 18 112Q19 130 48 117M60 115Q93 91 93 111Q91 123 60 119" fill="#A70A52"/>
      <Path d="M16 103Q19 91 48 108M63 108Q90 86 94 101" stroke="#FFE4D1" strokeWidth="4" fill="none"/>
      <Circle cx="54" cy="116" r="15" fill={paint("gold")} stroke="#942243" strokeWidth="2"/>
      <Circle cx="54" cy="116" r="9" fill="#FF3374"/>
      {!mini && <Shine x={51} y={112} r={7}/>}
    </G>
    <Shine x={158} y={50} r={12}/>
  </>;
}

function Ruby({paint,mini}:{paint:Color;mini:boolean}) {
  return <>
    <Path d="M100 13L114 42L133 30L128 60H72L67 30L86 42Z" fill={paint("gold")} stroke="#9D4C19" strokeWidth="3"/>
    <Path d="M100 40L141 76L132 123L100 170L68 123L59 76Z" fill={paint("gold")} stroke="#AF431B" strokeWidth="4"/>
    <Path d="M100 52L132 80L124 119L100 154L76 119L68 80Z" fill={paint("rose")} stroke="#FFF9D1" strokeWidth="3"/>
    <Path d="M68 80L100 52L86 87L100 154L76 118Z" fill="#FF7977"/>
    <Path d="M132 80L100 52L114 87L100 154L124 118Z" fill="#A9083A"/>
    <Path d="M68 80L100 52L86 87Z" fill="#FFF7E4"/>
    <Path d="M100 52L114 87L132 80Z" fill="#FFAD86"/>
    <Path d="M86 87L100 73L114 87L100 131Z" fill="#EF073C"/>
    <Path d="M86 87L99 105L114 87L100 73Z" fill="#FF5861"/>
    <Path d="M100 167L109 177L100 191L91 177Z" fill={paint("gold")}/>
    {!mini && <><Shine x={73} y={76} r={11}/><Shine x={100} y={16} r={10}/></>}
  </>;
}

function Wing({paint,mini}:{paint:Color;mini:boolean}) {
  return <>
    <Path d="M82 75C48 74 29 49 9 36Q5 62 26 84L12 78Q16 101 39 115L26 114Q44 143 84 141L68 127Z"
      fill={paint("gold")} stroke="#A94A15" strokeWidth="4" strokeLinejoin="round"/>
    <Path d="M12 41Q19 74 63 86Q32 61 12 41M19 85Q30 105 61 113L64 102ZM36 118Q52 137 77 136L70 128Z" fill="#FFFFE8"/>
    <Path d="M21 66Q32 80 67 88L64 99Q31 89 21 66M28 103L63 116L70 126Q45 122 28 103" fill="#D5611D"/>
    {!mini && <>
      <Path d="M59 137Q50 153 38 151Q55 165 82 143L74 136Z" fill={paint("gold")} stroke="#ED8A20" strokeWidth="2"/>
      <Path d="M41 78Q51 84 66 86M40 104L61 111" stroke="#FFF7A0" strokeWidth="3"/>
      <Shine x={19} y={50} r={8}/>
    </>}
  </>;
}

function Crystal({paint,mini}:{paint:Color;mini:boolean}) {
  return <>
    <Path d="M100 28L133 73L100 119L67 73Z" fill={paint("sea")} stroke="#E4FFFF" strokeWidth="4"/>
    <Path d="M100 28L67 73L89 68Z" fill="#FFFFFF"/>
    <Path d="M100 28L111 68L133 73Z" fill="#85FFFA"/>
    <Path d="M100 28L89 68L100 85L111 68Z" fill="#6EF8FF"/>
    <Path d="M89 68L100 119L68 73Z" fill="#1AB6F9"/>
    <Path d="M111 68L100 119L132 73Z" fill="#5E2BDE"/>
    <Path d="M89 68L100 85L111 68L100 119Z" fill="#CCFFFB"/>
    {!mini && <><Shine x={100} y={28} r={11}/><Shine x={74} y={62} r={10}/>
      <Path d="M54 43L61 54L54 64L47 54ZM146 43L153 54L146 64L139 54Z" fill="#BCF9FF"/></>}
  </>;
}

function Pool({paint}:{paint:Color}) {
  return <>
    <Path d="M100 166C55 175 24 158 10 127Q39 124 65 135Q52 107 53 86Q87 98 100 129Q116 101 147 86Q148 111 135 135Q161 123 190 127Q168 176 100 166Z" fill={paint("sea")} stroke="#A1EFFF" strokeWidth="3"/>
    <Path d="M100 112L127 146L100 187L73 146Z" fill={paint("plum")} stroke="#F0F6FF" strokeWidth="3"/>
    <Path d="M100 127L113 147L100 177L87 147Z" fill="#4DEBFF"/>
    <Path d="M100 122L113 147L100 151L87 147Z" fill="white"/>
  </>;
}

function Petal({paint,mini}:{paint:Color;mini:boolean}) {
  return <>
    <Path d="M95 146Q25 148 13 77Q37 85 61 99Q47 75 58 51Q93 84 95 146Z" fill={paint("ice")} stroke="#D3FFFF" strokeWidth="4"/>
    <Path d="M54 61L72 114L94 141L82 95Z" fill="#40B2FF"/>
    <Path d="M13 77L95 146L61 99Z" fill="#7BFFF5"/>
    <Path d="M16 81L58 121L94 146Q42 139 16 81Z" fill="#247CE7"/>
    <Path d="M30 71Q19 64 29 48Q40 64 30 71" fill="#8AFFF7"/>
    {!mini && <><Path d="M17 81Q49 87 77 126M59 55L83 116" fill="none" stroke="white" strokeWidth="3"/>
      <Shine x={44} y={96} r={9}/></>}
  </>;
}

// The two swallows have swept primary feathers, forked tails and contrasting
// breast colours. Their inner edges leave a heart of open sky around the star.
function Swallow({paint,mini,right}:{paint:Color;mini:boolean;right:boolean}) {
  const back = paint(right ? "plum" : "sea");
  const chest = paint(right ? "petal" : "ice");
  return <>
    <Path d="M92 154C70 143 21 117 20 80C17 46 50 23 73 35Q87 41 92 56L100 63L82 64Q72 72 64 63C37 101 62 125 92 154Z"
      fill={back} stroke="#FFE5AC" strokeWidth="3"/>
    <Path d="M43 89C38 53 73 31 90 55Q75 51 66 64C43 102 73 126 100 154C83 151 47 127 43 89Z" fill={paint("snow")}/>
    <Path d="M66 61Q80 49 90 55L99 63L84 64Q77 73 66 61Z" fill="#FFFCE0"/>
    <Path d="M90 55L100 63L85 62Z" fill="#FFAD2C"/>
    <Circle cx="79" cy="52" r={mini?5:3.5} fill="#160E50"/>
    <Circle cx="78" cy="50.5" r="1.5" fill="#FFFFFF"/>
    <Path d="M55 115C24 95 5 63 18 19Q28 50 47 56Q41 67 56 90L72 122Z" fill={back} stroke="#FFE4AC" strokeWidth="3" strokeLinejoin="round"/>
    <Path d="M18 20Q27 59 45 67Q35 76 56 98Q9 61 18 20Z" fill={chest}/>
    <Path d="M16 50Q17 100 66 117Q15 119 6 72Q23 88 39 90Q22 79 16 50Z" fill={paint("snow")} stroke="#C1CAFF" strokeWidth="2"/>
    <Path d="M23 90Q41 109 68 108Q44 100 26 74L46 92L68 120Z" fill={back}/>
    <Path d="M54 110C61 143 101 130 127 166Q107 152 85 149Q96 173 119 184Q74 179 56 141Q18 136 12 111Q35 125 54 110Z"
      fill={chest} stroke="#FFE8BE" strokeWidth="2"/>
    <Path d="M28 119Q59 127 75 140Q90 164 112 181Q80 165 67 144Z" fill="#F1FBFF"/>
    {!mini && <>
      <Path d="M56 39Q62 25 79 19L72 34L88 26L84 43Z" fill={paint("gold")}/>
      <Path d="M29 70Q42 88 53 91M43 103Q58 110 67 108" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round"/>
      <Shine x={32} y={65} r={8}/>
    </>}
  </>;
}

function Star({paint}:{paint:Color}) {
  return <>
    <Path d="M100 72L109 93L128 100L109 108L100 131L91 108L72 100L91 93Z" fill={paint("gold")} stroke="#FFFAD2" strokeWidth="2"/>
    <Path d="M100 72V100L91 93ZM128 100H100L109 93ZM100 131V100L109 108ZM72 100H100L91 108Z" fill="#FFFDED"/>
    <Path d="M100 90L107 100L100 110L93 100Z" fill="#FF7856"/>
    <Shine x={100} y={29} r={11}/>
  </>;
}

function Plume({paint,mini}:{paint:Color;mini:boolean}) {
  return <>
    <Path d="M94 118C66 118 18 114 9 59L26 78Q11 55 18 32L34 56Q24 35 40 9Q42 39 63 49Q56 28 72 19Q64 44 82 62Q97 79 94 118Z"
      fill={paint("wine")} stroke="#EE792F" strokeWidth="3" strokeLinejoin="round"/>
    <Path d="M40 11Q43 48 78 59Q57 54 43 41C47 60 78 64 88 96C69 74 25 64 40 11Z" fill={paint("silk")}/>
    <Path d="M18 33C30 71 69 66 85 106C52 89 27 96 18 33Z" fill={paint("flame")}/>
    <Path d="M18 33Q31 67 70 82Q29 73 18 33ZM10 58Q18 84 78 108C45 105 13 92 10 58Z" fill="#FFF392"/>
    <Path d="M9 99C36 121 69 91 89 116Q65 139 28 125L47 121Q15 122 9 99Z" fill={paint("flame")} stroke="#FFBE3F" strokeWidth="2"/>
    <Path d="M80 99Q68 83 48 93Q58 83 73 87Q61 75 60 63L91 89L96 117Z" fill={paint("gold")}/>
    {!mini && <>
      <Path d="M39 18Q44 39 57 43M21 45Q28 66 46 72M20 107Q30 114 49 111" stroke="#FFFEE1" strokeWidth="3" strokeLinecap="round" fill="none"/>
      <Path d="M15 90L40 104Q12 103 15 90M35 134Q61 123 75 128Q42 149 35 134" fill="#FF5D4C"/>
      <Shine x={44} y={39} r={10}/>
    </>}
  </>;
}

function Tail({paint}:{paint:Color}) {
  return <>
    <Path d="M93 99C83 143 37 119 26 165Q38 149 67 148L51 168L86 146Q74 174 106 192Q95 162 122 143Q126 161 159 168L141 146Q160 149 176 163Q171 136 138 126L110 103Z"
      fill={paint("flame")} stroke="#FFAE3D" strokeWidth="3"/>
    <Path d="M106 104Q119 131 103 153Q92 164 106 192Q71 161 93 131ZM43 148Q69 130 88 126L62 145Z" fill="#FB1452"/>
    <Path d="M103 104Q112 129 98 144Q87 160 102 183M111 123Q143 150 157 148" stroke="#FFED83" strokeWidth="4" fill="none"/>
  </>;
}

function Phoenix({paint,mini}:{paint:Color;mini:boolean}) {
  return <>
    <Path d="M101 134Q59 107 84 78Q105 58 76 49L90 41Q79 28 88 17L103 30Q109 13 131 12L119 29Q137 21 146 28Q119 44 124 59L110 91L124 114Z"
      fill={paint("flame")} stroke="#FFDD77" strokeWidth="3" strokeLinejoin="round"/>
    <Path d="M102 57L75 48L90 40L107 42L125 30L113 47L130 43L114 59Q92 89 119 106L91 93Z" fill={paint("gold")}/>
    <Path d="M86 46L74 56Q69 40 94 40L89 46Z" fill="#FFFFBE"/>
    <Path d="M90 38L108 43L97 47Z" fill="#520D3C"/>
    <Path d="M96 62Q89 92 102 93L119 70Q119 91 135 94Q132 132 100 146Q68 124 65 93Q91 95 96 62Z"
      fill={paint("gold")} stroke="#BD451B" strokeWidth="2"/>
    <Path d="M100 84L121 105L100 136L79 105Z" fill="#8C0738" stroke="#FFFCB0" strokeWidth="3"/>
    <Path d="M100 90L114 105L100 129L86 105Z" fill="#FF1253"/>
    <Path d="M100 90V111L86 105Z" fill="#FFD4B3"/>
    <Path d="M114 105L100 111V90Z" fill="#FF8875"/>
    {!mini && <><Shine x={87} y={103} r={10}/><Shine x={118} y={26} r={6}/>
      <Path d="M82 116Q88 126 100 133L118 115L100 145Z" fill="#FFF29A"/></>}
  </>;
}

export const GifterArt = memo(function GifterArt({tier, plane, size}: {tier:Tier; plane:Plane; size:number}) {
  const id = "sg" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const mini = size < 50;
  if (plane === "trail") {
    const hue = ({10:"#FFADC9",20:"#FFE492",30:"#91FFFF",40:"#FAD7FF",50:"#FFB025"})[tier];
    return <Svg width={size} height={size} viewBox="0 0 200 200" accessible={false}>
      <G fill={hue}>
        {tier === 10 && <Path d="M37 46C26 38 32 32 37 37C44 32 47 39 37 46ZM159 151C144 140 151 131 159 137C167 131 174 141 159 151Z"/>}
        {tier === 20 && <Path d="M40 143Q21 144 16 127Q29 130 40 143M152 54Q165 36 182 35Q176 49 152 54"/>}
        {tier === 30 && <Path d="M26 104Q18 99 26 87Q34 99 26 104M163 56Q153 52 163 37Q173 52 163 56M57 44Q51 40 57 30Q63 40 57 44"/>}
        {tier === 40 && <Path d="M36 135L63 150L43 143L40 148L38 141L30 141L37 139ZM159 46L132 31L153 38L156 33L158 40L166 40L159 42Z"/>}
        {tier === 50 && <Path d="M24 104Q10 99 22 75Q19 89 26 87L30 81Q35 101 24 104M158 56Q151 48 160 31Q157 42 167 41Q169 52 158 56M144 158Q140 147 153 132Q148 139 153 148Z"/>}
      </G>
      <Shine x={51} y={53} r={5}/><Shine x={141} y={34} r={4}/>
      <Shine x={182} y={118} r={5}/><Shine x={39} y={156} r={4}/>
      <Circle cx={30} cy={63} r={2.2} fill={hue}/><Circle cx={157} cy={163} r={2} fill={hue}/>
    </Svg>;
  }
  if (plane === "flash") return <Svg width={size} height={size} viewBox="0 0 200 200" accessible={false}>
    <Shine x={tier === 10 ? 73 : 52} y={51} r={mini ? 16 : 12}/>
    <Shine x={156} y={128} r={mini ? 13 : 10} color="#FFEE9B"/>
    {!mini && <><Shine x={137} y={28} r={7}/><Shine x={57} y={159} r={6}/></>}
  </Svg>;
  const right = plane === "right";
  const pair = plane === "left" || right;
  // Only install paints actually used by this layer.
  const inks: Record<Tier, Ramp[]> = {
    10: plane === "body" ? ["gold","rose"] : ["gold","petal"],
    20: pair ? ["gold"] : ["gold","rose"],
    30: pair ? ["ice"] : plane === "body" ? ["sea","plum"] : ["sea"],
    40: pair ? ["snow", right ? "plum" : "sea", right ? "petal" : "ice", ...(!mini ? ["gold" as const] : [])] : ["gold"],
    50: pair ? ["silk","wine","flame","gold"] : plane === "body" ? ["gold","flame"] : ["flame"],
  };
  const props = { paint: (color: Ramp) => "url(#"+id+color+")", mini };
  return <Svg width={size} height={size} viewBox="0 0 200 200" accessible={false}>
    <Defs>
      {inks[tier].map(k => <LinearGradient key={k} id={id+k} x1="25%" x2="53%" y1="0%" y2="100%">
        {ramps[k].map((c,i) => <Stop key={i} stopColor={c} offset={i / (ramps[k].length-1)}/>)}
      </LinearGradient>)}
    </Defs>
    <G transform={right ? "translate(200 0) scale(-1 1)" : undefined}>
      {tier === 10 && (plane === "body" ? <Heart {...props}/> : <Bow {...props}/>)}
      {tier === 20 && (pair ? <Wing {...props}/> : <Ruby {...props}/>)}
      {tier === 30 && (pair ? <Petal {...props}/> : plane === "body" ? <Pool {...props}/> : <Crystal {...props}/>)}
      {tier === 40 && (pair ? <Swallow {...props} right={right}/> : <Star {...props}/>)}
      {tier === 50 && (pair ? <Plume {...props}/> : plane === "body" ? <Phoenix {...props}/> : <Tail {...props}/>)}
    </G>
  </Svg>;
});

// Soft stage illumination for a deliberate tap. The room remains visible.
export function GifterLight({tier}: {tier:Tier}) {
  const id = "gl" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const hue = ({10:"#FF619F",20:"#FFB629",30:"#44E6FF",40:"#AB90FF",50:"#FF641A"})[tier];
  return <Svg width={256} height={198} viewBox="0 0 256 198">
    <Defs>
      <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%" r="50%">
        <Stop offset="0" stopColor="#FFF9D1" stopOpacity=".84"/>
        <Stop offset=".42" stopColor={hue} stopOpacity=".56"/>
        <Stop offset="1" stopColor={hue} stopOpacity="0"/>
      </RadialGradient>
    </Defs>
    <Circle cx={128} cy={99} r={98} fill={"url(#"+id+")"}/>
    <Path d="M37 118C17 77 192 43 219 80Q175 49 52 95Q30 105 37 118" fill="#FFF2AE" opacity=".8"/>
    <Path d="M213 91C247 115 131 166 53 141C146 162 245 106 213 91" fill="#FFE9B4" opacity=".94"/>
    {[[36,110,5],[221,83,4],[174,28,2],[60,66,2],[76,133,4],[220,130,2],[58,149,2],[188,159,3],[89,26,3],[46,84,3]].map(([x,y,r])=>
      <Shine key={x} x={x} y={y} r={r}/>)}
  </Svg>;
}
