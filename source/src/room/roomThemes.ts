// The design of the controls and the background image are independent.
export const roomLooks = [
  { key: 'radio', name: 'Peach FM', scene: 'peachfm' },
  { key: 'moon', name: 'Jade Pavilion', scene: 'pavilion' },
  { key: 'drift', name: 'Slipstream', scene: 'slipstream' },
] as const;
export type RoomLookKey = (typeof roomLooks)[number]['key'];
export const roomLook = (key: unknown) => roomLooks.find(look => look.key === key);
export type LiveThemeKey = (typeof roomLooks)[number]['scene']|'lantern'|'skyloft'|'library'|'coast'|'arcade'|'phoenix'|'midnight'|'aurora'|'velvet'|'royal'|'ocean'|'forest'|'nebula'|'sakura'|'cyber'|'ember'|'moon'|'ice'|'sunset'|'jade'|'rose'|'desert'|'neon'|'starlight'|'lavender'|'obsidian';

type ThemeChoice = {key:LiveThemeKey;name:string;subtitle:string;swatches:[string,string,string]};
// Only these keys are accepted by set_live_room_theme and the legacy room screen.
export const LIVE_THEMES: ThemeChoice[] = [
  {key:'phoenix',name:'Golden Phoenix',subtitle:'Midnight · firelight',swatches:['#060E22','#352437','#FFC56A']},
  {key:'library',name:'Honey Library',subtitle:'Amber · illustrated',swatches:['#411E16','#8A4017','#FFD77D']},
  {key:'coast',name:'Blue Hour',subtitle:'Sea breeze · sunset',swatches:['#052135','#0B5362','#B7F9E8']},
  {key:'arcade',name:'Mixtape',subtitle:'City pop · neon',swatches:['#11042B','#582980','#FF8DC9']},
  {key:'midnight',name:'Snugglee Night',subtitle:'Deep indigo · signature',swatches:['#07111F','#182B4D','#8F63E8']},
  {key:'sakura',name:'Sakura Night',subtitle:'Rose · moonlit blossom',swatches:['#1A0C18','#6B274D','#F2A6C5']},
  {key:'royal',name:'Royal',subtitle:'Black · warm gold',swatches:['#090A0E','#282119','#B88636']},
  {key:'sunset',name:'Sunset Rooftop',subtitle:'Coral · violet dusk',swatches:['#20101A','#8B355B','#FF9A72']},
  {key:'ice',name:'Crystal Ice',subtitle:'Navy · frozen glow',swatches:['#03111A','#165268','#98F1F7']},
  {key:'velvet',name:'Velvet',subtitle:'Plum · rose ambience',swatches:['#1B0D25','#5D244F','#E079A9']},
  {key:'neon',name:'Neon City',subtitle:'Navy · magenta cyan',swatches:['#030714','#16225A','#F24AC6']},
  {key:'aurora',name:'Aurora',subtitle:'Teal · violet glow',swatches:['#06222B','#15536C','#8E5DCE']},
  {key:'jade',name:'Jade Palace',subtitle:'Emerald · soft gold',swatches:['#061813','#14513F','#D5C27A']},
  {key:'forest',name:'Enchanted',subtitle:'Forest · emerald',swatches:['#071B17','#124236','#6ABF83']},
  {key:'moon',name:'Moon Palace',subtitle:'Midnight · silver blue',swatches:['#080B15','#29344F','#B6C7E7']},
  {key:'rose',name:'Rose Lounge',subtitle:'Burgundy · champagne',swatches:['#19090D','#66263C','#EFB5A5']},
  {key:'cyber',name:'Cyber Pulse',subtitle:'Black · electric cyan',swatches:['#03090D','#083B45','#28E7D5']},
  {key:'starlight',name:'Starlight',subtitle:'Black · silver stars',swatches:['#03040A','#151A2A','#D7E2FF']},
  {key:'desert',name:'Desert Night',subtitle:'Indigo · warm sand',swatches:['#0B0C1A','#3D315A','#D9A65D']},
  {key:'ocean',name:'Ocean',subtitle:'Deep blue · aqua',swatches:['#04192B','#075A78','#3DCAD1']},
  {key:'ember',name:'Ember Lounge',subtitle:'Charcoal · amber heat',swatches:['#110B08','#4B2516','#F08A38']},
  {key:'lavender',name:'Lavender Dream',subtitle:'Lilac · soft blue',swatches:['#151126','#5B4F8A','#B8B1FF']},
  {key:'obsidian',name:'Obsidian Gold',subtitle:'Black · restrained gold',swatches:['#030303','#17130E','#CFA65D']},
  {key:'nebula',name:'Nebula',subtitle:'Cosmic violet · starlight',swatches:['#09081D','#37246C','#B76CFF']},
];

// Include the signature artwork and the two earlier photo-based presets.
export const ROOM_THEME_CHOICES: ThemeChoice[] = [
  {key:'peachfm',name:'Peach FM',subtitle:'Sunlit record studio',swatches:['#492C20','#F77D40','#FFE2B8']},
  {key:'pavilion',name:'Jade Pavilion',subtitle:'Moonrise on the lake',swatches:['#042634','#125A60','#F4D597']},
  {key:'slipstream',name:'Slipstream',subtitle:'Night run by the bay',swatches:['#0B1935','#2B56D4','#C4FC4B']},
  {key:'lantern',name:'Lantern Room',subtitle:'Rooftop · paper lights',swatches:['#251633','#9C5267','#FFD289']},
  {key:'skyloft',name:'Sky Loft',subtitle:'Twilight · candlelight',swatches:['#1A0D26','#61304D','#FFD18B']},
  ...LIVE_THEMES,
];

export const roomThemePalette:Record<LiveThemeKey,{colors:[string,string,string];glow1:string;glow2:string;line:string;accent:string}> = {
  peachfm:{colors:['#391E19','#70402D','#452116'],glow1:'#FFB06D',glow2:'#7FD7B0',line:'#FFDFC0',accent:'#FFB886'},
  pavilion:{colors:['#052331','#11484F','#082937'],glow1:'#F7D385',glow2:'#7FF9C9',line:'#FFE7B3',accent:'#F4D597'},
  slipstream:{colors:['#080F2B','#122A61','#101831'],glow1:'#6596FF',glow2:'#CCFF4C',line:'#C6E8FF',accent:'#C4FC4B'},
  lantern:{colors:['#19152C','#493051','#341E2A'],glow1:'#FFB85E',glow2:'#E695B1',line:'#FACC9E',accent:'#FFE0AA'},
  skyloft:{colors:['#140D24','#4D284F','#230E1C'],glow1:'#FFC571',glow2:'#E78797',line:'#FACC9E',accent:'#FFE0AA'},
  library:{colors:['#391816','#662D13','#512212'],glow1:'#FFC763',glow2:'#FD9B51',line:'#FBC185',accent:'#FFF0CF'},
  coast:{colors:['#051B2A','#0A3647','#0B1C32'],glow1:'#56DACD',glow2:'#F69C84',line:'#88EFD8',accent:'#CCFCEE'},
  arcade:{colors:['#140627','#191544','#231632'],glow1:'#FF70B6',glow2:'#8265EA',line:'#FF9FDB',accent:'#FFCEEF'},
  phoenix:{colors:['#08152F','#111830','#1E122C'],glow1:'#FFC16B',glow2:'#E49847',line:'#F9C079',accent:'#FFE0A6'},
  midnight:{colors:['#07111F','#15294A','#2F2147'],glow1:'#566BFF',glow2:'#A961E8',line:'#7CC7FF',accent:'#D19AFF'},
  aurora:{colors:['#061A25','#0F4558','#362757'],glow1:'#20D5D0',glow2:'#9E6CFF',line:'#6DE8E0',accent:'#BC8AFF'},
  velvet:{colors:['#16091E','#47203E','#5B213D'],glow1:'#E561A8',glow2:'#9D63E9',line:'#F5A5CF',accent:'#D596FF'},
  royal:{colors:['#07080B','#191817','#302619'],glow1:'#A56E26',glow2:'#E5B965',line:'#F0C97A',accent:'#FFD98E'},
  ocean:{colors:['#031824','#06445C','#07364F'],glow1:'#1EB9E5',glow2:'#4CE1CA',line:'#78E7F3',accent:'#57D6C7'},
  forest:{colors:['#051713','#12382F','#153028'],glow1:'#58C48C',glow2:'#9BBE69',line:'#8FD7B4',accent:'#B9DA82'},
  nebula:{colors:['#080719','#201649','#492568'],glow1:'#865BFF',glow2:'#E06DFF',line:'#B6A0FF',accent:'#F5A4FF'},
  sakura:{colors:['#150A14','#47203B','#67233F'],glow1:'#F18AB6',glow2:'#D1669C',line:'#FFD0E4',accent:'#FFB1D2'},
  cyber:{colors:['#02080C','#062C36','#0C3740'],glow1:'#25F0DD',glow2:'#4E7BFF',line:'#63FFF0',accent:'#9FFFF7'},
  ember:{colors:['#0D0907','#3C1B11','#4A2516'],glow1:'#FF883E',glow2:'#FFC052',line:'#FFB06D',accent:'#FFD18E'},
  moon:{colors:['#060913','#1B263D','#2E3852'],glow1:'#9EB8E8',glow2:'#6E7FAE',line:'#D4E2FF',accent:'#C3D3F5'},
  ice:{colors:['#021019','#0B3F51','#115163'],glow1:'#7EEBFF',glow2:'#7CBAFF',line:'#B7F7FF',accent:'#D9FCFF'},
  sunset:{colors:['#180D16','#5D2546','#62304C'],glow1:'#FF8D70',glow2:'#9C67FF',line:'#FFC3AF',accent:'#D69AFF'},
  jade:{colors:['#04120F','#123D31','#294B39'],glow1:'#4AD4A0',glow2:'#D8BE73',line:'#95E5C5',accent:'#F0D99B'},
  rose:{colors:['#15080B','#4B1C31','#562238'],glow1:'#E4779C',glow2:'#EFB09E',line:'#FFC8C2',accent:'#FFAFCA'},
  desert:{colors:['#090A17','#2A2446','#463B55'],glow1:'#D89F59',glow2:'#8D75E4',line:'#E8C58E',accent:'#AA98FF'},
  neon:{colors:['#020610','#0A1640','#241442'],glow1:'#19E6EF',glow2:'#F14AD1',line:'#78FBFF',accent:'#FF88E3'},
  starlight:{colors:['#020309','#0C1020','#151B2D'],glow1:'#B7C9FF',glow2:'#7D8FBE',line:'#E7EEFF',accent:'#CAD6FF'},
  lavender:{colors:['#100D20','#38305F','#514675'],glow1:'#B9A7FF',glow2:'#75B9FF',line:'#D5CCFF',accent:'#A6D1FF'},
  obsidian:{colors:['#020202','#0C0B09','#1C1710'],glow1:'#BC8A3D',glow2:'#E0C17B',line:'#F2D59A',accent:'#D3A85A'},
};


// All clients get a local image for instant previews, offline use and the
// legacy host upload. Only the larger PNG originals need a downloadable pack.
function scene(source: number, fullName?: string) {
  return { source, pack: fullName ? 'scene/' + fullName : null };
}
const sceneAssets = {
  peachfm: scene(require('../../assets/room-scenes/peachfm.jpg')),
  pavilion: scene(require('../../assets/room-scenes/pavilion.jpg')),
  slipstream: scene(require('../../assets/room-scenes/slipstream.jpg')),
  lantern: scene(require('../../assets/room-scenes/lantern.jpg')),
  skyloft: scene(require('../../assets/room-scenes/skyloft.jpg')),
  library: scene(require('../../assets/room-previews/library.png'), 'library'),
  coast: scene(require('../../assets/room-previews/coast.png'), 'coast'),
  arcade: scene(require('../../assets/room-previews/arcade.png'), 'arcade'),
  phoenix: scene(require('../../assets/room-previews/phoenix-palace.png'), 'phoenix-palace'),
  night: scene(require('../../assets/room-previews/night-lounge.png'), 'night-lounge'),
  midnight: scene(require('../../assets/room-previews/midnight-salon.png'), 'midnight-salon'),
  velvet: scene(require('../../assets/room-previews/velvet-salon.png'), 'velvet-salon'),
  gilded: scene(require('../../assets/room-previews/gilded-hall.png'), 'gilded-hall'),
  garden: scene(require('../../assets/room-previews/moon-garden.png'), 'moon-garden'),
  ocean: scene(require('../../assets/room-previews/ocean-loft.png'), 'ocean-loft'),
  gold: scene(require('../../assets/room-previews/golden-lounge.png'), 'golden-lounge'),
};
const sceneFamilies: Record<LiveThemeKey, keyof typeof sceneAssets> = {
  peachfm: 'peachfm', pavilion: 'pavilion', slipstream: 'slipstream',
  lantern: 'lantern', skyloft: 'skyloft',
  library:'library',coast:'coast',arcade:'arcade',phoenix:'phoenix', midnight: 'midnight', aurora: 'night', velvet: 'velvet', royal: 'gilded',
  ocean: 'ocean', forest: 'garden', nebula: 'night', sakura: 'garden',
  cyber: 'night', ember: 'gold', moon: 'garden', ice: 'ocean',
  sunset: 'ocean', jade: 'gold', rose: 'velvet', desert: 'ocean',
  neon: 'night', starlight: 'night', lavender: 'garden', obsidian: 'gilded',
};
export function isJpegPreset(key: string) {
  return key === 'lantern' || key === 'skyloft' || roomLooks.some(look => look.scene === key);
}
export function isLiveThemeKey(key: unknown): key is LiveThemeKey {
  return typeof key === 'string' && ROOM_THEME_CHOICES.some(theme => theme.key === key);
}
/** Versioned, app-owned scene upload names preserve the mood through the existing background field. */
export function getBuiltinThemeFromUrl(url?: string | null): LiveThemeKey | null {
  if (!url) return null;
  const path = url.split(/[?#]/)[0];
  const jpeg = path.match(/\/room-backgrounds\/[a-zA-Z0-9-]+\/[a-zA-Z0-9-]+\/builtin-v1-(skyloft|lantern|peachfm|pavilion|slipstream)-[a-f0-9-]{36}\.jpg$/i);
  if (jpeg) return jpeg[1].toLowerCase() as LiveThemeKey;
  const match = path.match(/\/builtin-v1-([a-z]+)-[a-zA-Z0-9-]+\.png$/);
  return match && !isJpegPreset(match[1]) && isLiveThemeKey(match[1]) ? match[1] : null;
}
export function getRoomThemeKey(themeKey?: string, backgroundUrl?: string | null): LiveThemeKey {
  return getBuiltinThemeFromUrl(backgroundUrl) ?? (isLiveThemeKey(themeKey) ? themeKey : 'midnight');
}
export function getRoomSceneSource(key: LiveThemeKey): number {
  return sceneAssets[sceneFamilies[key]].source;
}
export function getRoomScenePack(key: LiveThemeKey): string | null {
  return sceneAssets[sceneFamilies[key]].pack;
}


// Each collection also controls the host portrait, joining accents and mic placeholders.
export const roomCollections = {"Storybook":["library","rose","velvet","desert"],"Nature":["coast","forest","ocean","sunset"],"Music":["peachfm","arcade","cyber","neon","ember"],"Palace":["pavilion","phoenix","royal","jade","obsidian"],"Dreams":["lantern","skyloft","sakura","moon","ice","lavender"],"Minimal":["slipstream","midnight","aurora","nebula","starlight"]} as const satisfies Record<string, readonly LiveThemeKey[]>;
export type RoomStyle=keyof typeof roomCollections;
export const roomStyles = Object.keys(roomCollections) as RoomStyle[];
export function getRoomStyle(key?:string, url?:string|null): RoomStyle {
  const resolved=getRoomThemeKey(key,url);
  return roomStyles.find(style=>(roomCollections[style] as readonly LiveThemeKey[]).includes(resolved)) ?? 'Minimal';
}

export function isRoomPhoto(
  raw: string,
  roomId: string,
  hostId?: string,
  base = process.env.EXPO_PUBLIC_SUPABASE_URL,
) {
  if (!base || !hostId || !roomId) return false;
  try {
    const site = new URL(base),
      photo = new URL(raw);
    if (photo.origin !== site.origin || photo.protocol !== "https:" || photo.username || photo.password)
      return false;
    const prefix =
      site.pathname.replace(/\/$/, "") +
      "/storage/v1/object/public/room-backgrounds/" +
      hostId +
      "/" +
      roomId +
      "/";
    return (
      photo.pathname.startsWith(prefix) &&
      /^[A-Za-z0-9._-]+\.(png|jpe?g|webp)$/i.test(photo.pathname.slice(prefix.length))
    );
  } catch {
    return false;
  }
}
