import React,{useId} from 'react';
import Svg,{Circle,Defs,G,LinearGradient,Path,Stop,Text as SvgText} from 'react-native-svg';
const tones=[['#B8FFE2','#248B75'],['#C9F2FF','#2260B2'],['#E6D0FF','#7435B6'],['#FFE0F1','#A53078'],['#FFE8B5','#BF5A21'],['#FFF5C2','#A8781B'],['#EDE1FF','#6239AF'],['#FFF6DA','#98701A']];
/** Original layered enamel and metal collection. Geometry remains legible at 30px. */
export function JewelCrest({tier=1,size=84,label,prestige=false}:{tier?:number;size?:number;label?:string;prestige?:boolean}){
 const level=Math.max(1,Math.min(8,tier));const [light,deep]=tones[level-1];const id='jewel'+useId().replace(/[^a-zA-Z0-9]/g,'');const metal=`url(#${id}metal)`,enamel=`url(#${id}enamel)`;
 return <Svg width={size} height={size} viewBox="0 0 144 144" accessibilityLabel={label??`Tier ${level}`}>
 <Defs><LinearGradient id={id+'metal'} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFF9D9"/><Stop offset=".18" stopColor="#E8BC62"/><Stop offset=".37" stopColor="#8A521D"/><Stop offset=".48" stopColor="#FFF5C2"/><Stop offset=".63" stopColor="#D8A548"/><Stop offset=".8" stopColor="#86531F"/><Stop offset="1" stopColor="#FFE8A2"/></LinearGradient><LinearGradient id={id+'enamel'} x1="0" y1="0" x2=".8" y2="1"><Stop offset="0" stopColor={light}/><Stop offset=".22" stopColor={deep}/><Stop offset=".6" stopColor={deep}/><Stop offset="1" stopColor="#191026"/></LinearGradient><LinearGradient id={id+'gem'} x1="0" y1="0" x2="1" y2="1"><Stop stopColor="#FFFFFF" offset="0"/><Stop stopColor={light} offset=".45"/><Stop stopColor={deep} offset="1"/></LinearGradient></Defs>
 <Circle cx="72" cy="75" r="54" fill={deep} opacity=".12"/>
 {[false,true].map(flip=><G key={String(flip)} transform={flip?'translate(144 0) scale(-1 1)':undefined}>
  <Path d={level>=5?'M47 94 C17 89 4 61 3 27 L23 42 L17 25 L41 45 L53 77 Z':'M48 96 C26 95 10 72 9 48 L26 56 L22 40 L46 56 L54 79 Z'} fill={metal} stroke="#603B19" strokeWidth="1.5"/>
  {[0,1,2,3].map(n=><Path key={n} d={`M${14+n*5} ${48+n*10} Q${23+n*3} ${69+n*8} 47 ${80+n*4} L${39+n} ${71+n*4} Z`} fill={n%2?light:'#FFF4C1'} opacity={.8-n*.12}/>)}
  {level>=3?<Path d="M43 106 Q18 106 10 88 Q32 100 44 96 L50 99 Z M39 110 L26 111 L35 116 L48 112" fill={metal} stroke="#FFEBA5" strokeWidth=".5"/>:null}
 </G>)}
 <Path d={prestige?'M72 21 L109 40 L103 92 Q95 116 72 132 Q49 116 41 92 L35 40 Z':'M72 24 L108 40 L110 85 L94 111 L72 130 L50 111 L34 85 L36 40 Z'} fill="#120D20" stroke="#2E192F" strokeWidth="5"/>
 <Path d="M72 24 L108 40 L106 84 L91 108 L72 126 L53 108 L38 84 L36 40 Z" fill={metal}/>
 <Path d="M72 31 L101 45 L99 83 L85 105 L72 118 L59 105 L45 83 L43 45 Z" fill={enamel} stroke="#FFF0BC" strokeWidth="1.1"/>
 <Path d="M72 37 L96 48 L72 70 L48 48 Z" fill={light} opacity=".28"/><Path d="M48 50 L72 71 L58 103 L49 81 Z" fill="#FFFFFF" opacity=".10"/><Path d="M96 50 L72 71 L86 103 L95 81 Z" fill="#030816" opacity=".25"/>
 <Path d="M52 44 L48 24 L62 33 L72 14 L82 33 L96 24 L92 44 Z" fill={metal} stroke="#FFF3C4" strokeWidth="1"/>
 <Path d="M58 38 L56 34 L64 38 L72 25 L80 38 L88 34 L86 38" fill={deep}/>
 <Path d="M72 24 L78 33 L72 41 L66 33 Z" fill={`url(#${id}gem)`} stroke="#FFF" strokeWidth=".7"/>
 {[48,72,96].map((x,i)=><Circle key={x} cx={x} cy={i===1?14:24} r="2.4" fill="#FFF0B6"/>)}
 {size>=45?<><Path d="M41 82 Q72 91 103 82 L102 103 Q72 114 42 103 Z" fill={metal} stroke="#613C1B" strokeWidth="1"/><Path d="M45 86 Q72 94 99 86 L97 100 Q72 108 47 100 Z" fill="#24152C"/></>:null}
 <SvgText x="72" y={size>=45?'79':'88'} fontSize={size>=45?'26':'40'} fontWeight="900" textAnchor="middle" fill="#FFF7DA" stroke={deep} strokeWidth=".45">{label??['I','II','III','IV','V','VI','VII','VIII'][level-1]}</SvgText>
 {size>=45?<SvgText x="72" y="101" textAnchor="middle" fontSize="9" letterSpacing="1.4" fontWeight="800" fill="#FFF0C4">{prestige?'PRESTIGE':'SNUGGLEE'}</SvgText>:null}
 <Path d="M72 110 L78 117 L72 124 L66 117 Z" fill={`url(#${id}gem)`} stroke="#FFF2B9" strokeWidth=".8"/>
 {level>=6?<G fill="#FFF8E8"><Path d="M119 28 L121 35 L128 37 L121 39 L119 46 L117 39 L110 37 L117 35 Z"/><Circle cx="22" cy="112" r="1.7"/></G>:null}
 </Svg>;
}
