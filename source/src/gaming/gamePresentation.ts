import type { GameKey } from './catalog';

export type GamePresentation = {
  background: string;
  surface: string;
  raised: string;
  accent: string;
  trim: string;
  light: string;
  dark: string;
  muted: string;
  text: string;
};

const material = (background: string, surface: string, accent: string, light: string, dark: string, trim = '#D3AF68'): GamePresentation => ({
  background, surface, raised: dark, accent, trim, light, dark,
  muted: '#B9B3AA', text: '#FBF3E3',
});

// Display materials follow the original covers. No prices, odds or rules belong here.
const presentations: Record<GameKey, GamePresentation> = {
  pool: material('#081F1B', '#12382D', '#72C4A0', '#EAD8A9', '#102B24'),
  carrom: material('#211710', '#3C2A1B', '#E5B866', '#F0D4A1', '#302018'),
  chess: material('#211410', '#39261D', '#D8B570', '#F3E2BF', '#35251D'),
  jackaroo: material('#1A1712', '#33291D', '#D9AE62', '#D7B779', '#34251B'),
  ludo: material('#101C34', '#192A46', '#E5BE62', '#F8E9C7', '#263B52'),
  snakes: material('#152B21', '#244231', '#B9D66D', '#E9DEAF', '#284533'),
  draw: material('#172637', '#253A4D', '#EDBF6D', '#F8E9C9', '#1D2D3E'),
  spy: material('#131A2D', '#222D45', '#DCAC69', '#EDD9B5', '#192239'),
  dominoes: material('#28141A', '#41232A', '#D6AD66', '#F7E8CA', '#32212B'),
  checkers: material('#25120F', '#40241B', '#D8B372', '#E8CA9B', '#41251E'),
  mancala: material('#23180E', '#3E2A18', '#D9AE65', '#E5BD7A', '#3C281A'),
  memory: material('#241733', '#3C2850', '#D6ACF2', '#E7CDF2', '#382144'),
  seabattle: material('#091F32', '#133A52', '#69BADD', '#C4E1E8', '#0C2A40'),
  crazy8: material('#102922', '#214738', '#E3BC6F', '#F7E8CD', '#17372D'),
  hearts: material('#30121C', '#4A2230', '#ED8E9D', '#FBE4D4', '#3A1B28'),
  spades: material('#121C30', '#25334B', '#B7C7E2', '#F4E8CD', '#1C2940'),
  dice: material('#141E36', '#263553', '#E7BD6A', '#FFF0D3', '#1A2944'),
  fruit: material('#321020', '#501A32', '#F19EB1', '#FFDEAC', '#481329'),
  greedy: material('#27170B', '#472B14', '#F0C76A', '#FFE5A2', '#3D2515'),
  roulette: material('#20112E', '#39204B', '#D9AEF1', '#F4DC9E', '#311A42'),
  mines: material('#102C2C', '#214444', '#8ED2C2', '#D3E7DC', '#193B3D'),
  connect4: material('#101C36', '#203859', '#E9BC55', '#FFD778', '#17335E'),
  reversi: material('#102D24', '#244D3C', '#A7DAB8', '#FFF1D4', '#173A2D'),
  dots: material('#142435', '#243C51', '#82D4E7', '#CEE7E5', '#1A3046'),
  tictactoe: material('#241C16', '#403027', '#83D2C4', '#EFDAB4', '#30261F'),
};

export function gamePresentation(key: GameKey): GamePresentation {
  return presentations[key] ?? presentations.pool;
}

export function gamePlayerColors(key: GameKey): readonly string[] {
  if (key === 'ludo') return ['#C82A3C', '#245BC5', '#DAA02D', '#16864D'];
  if (key === 'connect4') return ['#E7534D', '#F2C44D'];
  if (key === 'reversi') return ['#29323B', '#F7E8CC'];
  if (key === 'chess') return ['#F7E8CC', '#29323B'];
  if (key === 'tictactoe') return ['#ED917E', '#7CCFC0'];
  if (key === 'dots') return ['#72CCE5', '#EC9B86'];
  if (key === 'checkers') return ['#F0D9A6', '#783126'];
  return ['#6DA1DA', '#E9B65F', '#B8A0DF', '#6BC0A0'];
}
