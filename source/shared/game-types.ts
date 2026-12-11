// Transport-only types shared by native boards and the authoritative rules engine.
export type Point = [number, number];
export type Stroke = { points: Point[]; colour: string; width: number };
export type Disc = {
  id: number;
  x: number;
  y: number;
  owner: number;
  pocketed: boolean;
};
export type PoolTable = {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  ballRadius: number;
  pocketRadius: number;
  pockets: Point[];
};
export type PoolState = {
  version: 1;
  table: PoolTable;
  groups: number[]; // -1 open, 0 solids, 1 stripes
  ballInHand: boolean;
  breakShot: boolean;
  calledPocket: number | null;
  firstContact: number | null;
  potted: number[];
  foul: string | null;
  frameStepMs: number;
  durationMs: number;
};
export type ExtraMove = {
  cueX?: number;
  cueY?: number;
  pocket?: number;
  round?: number;
  action?: string;
  text?: string;
  points?: Point[];
  colour?: string;
  width?: number;
  side?: number;
  angle?: number;
  power?: number;
  position?: number;
  choice?: number;
  held?: number[];
  path?: number[];
};
export type ExtraState = {
  pool?: PoolState;
  phase: string;
  round: number;
  scores: number[];
  counters: number[];
  dice: number[];
  held: number[];
  chain: number[][];
  ends: number[];
  positions: number[];
  pieces: Disc[];
  frames: number[][];
  shot: number;
  queen: number;
  cover: number;
  strokes: Stroke[];
  guesses: { player: number; text: string }[];
  deadline: number;
  revealed: number[];
  owners: number[];
  active: number;
  history: string[];
  choices: number[];
  last: number;
  trick: { player: number; card: number }[];
  secret: { word: string; spy: number; layout: number[][]; votes: number[] };
};
export type ExtraView = Omit<ExtraState, "secret"> & {
  word?: string;
  role?: string;
  myFleet?: number[];
  myVote?: number;
  spy?: number;
  voteResults?: number[];
  mask?: string;
};
