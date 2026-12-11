import type { GameState, Move } from "./game-rules.ts";
import type { Disc, PoolTable } from "../../../shared/game-types.ts";
import { need, finish } from "./game-common.ts";

// Snugglee eight-ball house rules v1. One authoritative fixed-step simulation
// produces both final positions and a bounded visual replay for every client.
export const POOL_TABLE: PoolTable = {
  width: 1000, height: 1800, left: 90, right: 910, top: 100, bottom: 1700,
  ballRadius: 22, pocketRadius: 46,
  pockets: [[90, 100], [910, 100], [90, 900], [910, 900], [90, 1700], [910, 1700]],
};
const STEP = 1 / 120;
const SAMPLE_EVERY = 4;
const MAX_TICKS = 1200;
const groupOf = (id: number) => id >= 1 && id <= 7 ? 0 : id >= 9 && id <= 15 ? 1 : -1;
const rounded = (n: number) => Math.round(n * 100) / 100;

export function poolInitial(s: GameState) {
  const x = s.extra!;
  x.pool = {
    version: 1, table: structuredClone(POOL_TABLE), groups: [-1, -1],
    ballInHand: false, breakShot: true, calledPocket: null,
    firstContact: null, potted: [], foul: null,
    frameStepMs: STEP * SAMPLE_EVERY * 1000, durationMs: 0,
  };
  x.phase = "shoot";
  x.pieces = [{ id: 0, x: 500, y: 1370, owner: -1, pocketed: false }];
  // Eight in the centre; a solid and stripe occupy the two rear corners.
  const rack = [1, 9, 2, 3, 8, 10, 11, 4, 12, 5, 6, 13, 7, 14, 15];
  let i = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const id = rack[i++];
      x.pieces.push({ id, x: 500 + (col - row / 2) * 44.5,
        y: 555 - row * Math.sqrt(3) * 22.25, owner: groupOf(id), pocketed: false });
    }
  }
  x.pieces.sort((a, b) => a.id - b.id);
  x.history = ["Opening break · drag on the cloth to aim"];
}

export type PoolShot = {
  pieces: Disc[];
  frames: number[][];
  firstContact: number | null;
  potted: { id: number; pocket: number; tick: number }[];
  railAfterContact: boolean;
  objectRails: number[];
  ticks: number;
};
export function simulatePoolShot(pieces: Disc[], angle: number, power: number): PoolShot {
  const t = POOL_TABLE, radius = t.ballRadius;
  const bodies = pieces.map((d) => ({ ...d, vx: 0, vy: 0 }));
  const cue = bodies.find((b) => b.id === 0)!;
  const radians = angle * Math.PI / 180, speed = 160 + power * 1680;
  cue.vx = Math.cos(radians) * speed;
  cue.vy = Math.sin(radians) * speed;
  const shot: PoolShot = {
    pieces: [], frames: [], firstContact: null, potted: [],
    railAfterContact: false, objectRails: [], ticks: 0,
  };
  const railIds = new Set<number>();
  const snapshot = () => shot.frames.push(bodies.flatMap((d) =>
    d.pocketed ? [-1, -1] : [rounded(d.x), rounded(d.y)]));
  snapshot();
  for (let tick = 1; tick <= MAX_TICKS; tick++) {
    shot.ticks = tick;
    for (const b of bodies) {
      if (b.pocketed) continue;
      b.x += b.vx * STEP;
      b.y += b.vy * STEP;
      const pocket = t.pockets.findIndex(([px, py]) => Math.hypot(b.x - px, b.y - py) < t.pocketRadius);
      if (pocket >= 0) {
        b.pocketed = true; b.vx = b.vy = 0;
        shot.potted.push({ id: b.id, pocket, tick });
        continue;
      }
      let rail = false;
      if (b.x < t.left + radius) { b.x = t.left + radius; if (b.vx < 0) { b.vx *= -0.82; rail = true; } }
      if (b.x > t.right - radius) { b.x = t.right - radius; if (b.vx > 0) { b.vx *= -0.82; rail = true; } }
      if (b.y < t.top + radius) { b.y = t.top + radius; if (b.vy < 0) { b.vy *= -0.82; rail = true; } }
      if (b.y > t.bottom - radius) { b.y = t.bottom - radius; if (b.vy > 0) { b.vy *= -0.82; rail = true; } }
      if (rail && shot.firstContact !== null) {
        shot.railAfterContact = true;
        if (b.id !== 0) railIds.add(b.id);
      }
    }
    // Two positional passes keep the tight break rack from retaining overlaps.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.pocketed || b.pocketed) continue;
        const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
        if (distance >= radius * 2) continue;
        const nx = distance > 0.0001 ? dx / distance : 1;
        const ny = distance > 0.0001 ? dy / distance : 0;
        const correction = (radius * 2 - distance + 0.001) / 2;
        a.x -= correction * nx; a.y -= correction * ny;
        b.x += correction * nx; b.y += correction * ny;
        const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (relative >= 0) continue;
        if (shot.firstContact === null && (a.id === 0 || b.id === 0))
          shot.firstContact = a.id === 0 ? b.id : a.id;
        const impulse = -(1 + 0.96) * relative / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
      }
    }
    for (const b of bodies) {
      if (b.pocketed) continue;
      const speed = Math.hypot(b.vx, b.vy);
      // Constant rolling resistance makes shots come to rest, not crawl forever.
      const next = Math.max(0, speed - 240 * STEP);
      b.vx = speed > 0 ? b.vx * next / speed : 0;
      b.vy = speed > 0 ? b.vy * next / speed : 0;
    }
    if (tick % SAMPLE_EVERY === 0) snapshot();
    if (bodies.every((b) => b.pocketed || (b.vx === 0 && b.vy === 0))) break;
  }
  if (shot.ticks % SAMPLE_EVERY !== 0) snapshot();
  shot.pieces = bodies.map(({ id, x, y, owner, pocketed }) =>
    ({ id, x: rounded(x), y: rounded(y), owner, pocketed }));
  shot.objectRails = [...railIds];
  return shot;
}

export function validCuePosition(pieces: Disc[], x: number, y: number) {
  const t = POOL_TABLE, r = t.ballRadius;
  return Number.isFinite(x) && Number.isFinite(y) &&
    x >= t.left + r && x <= t.right - r && y >= t.top + r && y <= t.bottom - r &&
    t.pockets.every(([px, py]) => Math.hypot(x - px, y - py) > t.pocketRadius + 2) &&
    pieces.every((d) => d.id === 0 || d.pocketed || Math.hypot(d.x - x, d.y - y) >= r * 2 + 1);
}
function spotBall(pieces: Disc[], id: number, preferredY: number) {
  const ball = pieces.find((d) => d.id === id)!;
  const t = POOL_TABLE, r = t.ballRadius;
  for (let i = 0; i < 900; i++) {
    const angle = i * 2.399963229728653, radius = Math.sqrt(i) * 16;
    const x = 500 + Math.cos(angle) * radius, y = preferredY + Math.sin(angle) * radius;
    if (x < t.left + r || x > t.right - r || y < t.top + r || y > t.bottom - r) continue;
    if (!t.pockets.every(([px, py]) => Math.hypot(x - px, y - py) > t.pocketRadius + 2)) continue;
    if (pieces.every((d) => d.id === id || d.pocketed || Math.hypot(d.x - x, d.y - y) >= 2 * r + 1)) {
      ball.x = rounded(x); ball.y = rounded(y); ball.pocketed = false;
      return;
    }
  }
  throw new Error("Could not safely respot the ball");
}

// Separate adjudication permits explicit regression tests of rare combinations
// (such as an eight-ball and cue ball falling during the same shot).
export function resolvePoolShot(s: GameState, player: number, shot: PoolShot, calledPocket?: number) {
  const x = s.extra!, pool = x.pool!;
  const opening = pool.breakShot, group = pool.groups[player];
  const remainingBefore = x.pieces.filter((d) => !d.pocketed && groupOf(d.id) === group && group >= 0).length;
  const onEight = group >= 0 && remainingBefore === 0;
  const first = shot.firstContact;
  let foul: string | null = null;
  if (shot.potted.some((d) => d.id === 0)) foul = "Cue ball pocketed";
  else if (first === null) foul = "No object ball contacted";
  else if (onEight ? first !== 8 : group >= 0 ? groupOf(first) !== group : first === 8)
    foul = "Wrong ball contacted first";
  else if (!shot.railAfterContact && !shot.potted.some((d) => d.id !== 0))
    foul = "No cushion or pocket after contact";
  else if (opening && !shot.potted.some((d) => d.id !== 0) && shot.objectRails.length < 4)
    foul = "Break needs four object balls to cushions or a pocket";

  x.pieces = shot.pieces;
  x.frames = shot.frames;
  x.shot++;
  pool.firstContact = first;
  pool.potted = shot.potted.map((d) => d.id);
  pool.calledPocket = calledPocket ?? null;
  pool.durationMs = shot.ticks * STEP * 1000;
  pool.breakShot = false;
  pool.foul = foul;
  const eight = shot.potted.find((d) => d.id === 8);
  if (eight && !opening) {
    const won = onEight && !foul && eight.pocket === calledPocket;
    finish(s, [won ? player : 1 - player], won
      ? "Eight ball pocketed in the called pocket"
      : foul ? `Eight-ball foul · ${foul.toLowerCase()}`
      : !onEight ? "Eight ball pocketed before clearing the group" : "Eight ball missed its called pocket");
    pool.foul = won ? null : s.result;
    x.phase = "finished";
  } else {
    if (eight) spotBall(x.pieces, 8, 480);
    if (!foul && !opening && group === -1) {
      const assigned = shot.potted.find((d) => groupOf(d.id) >= 0);
      if (assigned) {
        pool.groups[player] = groupOf(assigned.id);
        pool.groups[1 - player] = 1 - pool.groups[player];
      }
    }
    const ownPotted = shot.potted.some((d) => pool.groups[player] < 0
      ? groupOf(d.id) >= 0 : groupOf(d.id) === pool.groups[player]);
    if (foul || !ownPotted) s.turn = 1 - player;
    pool.ballInHand = !!foul;
    x.phase = foul ? "place" : "shoot";
    if (foul) spotBall(x.pieces, 0, 1370);
  }
  x.scores = pool.groups.map((g) => g < 0 ? 0 : x.pieces.filter((d) => groupOf(d.id) === g && d.pocketed).length);
  const message = s.result || (foul ? `Foul · ${foul}. Ball in hand.`
    : eight && opening ? "Eight on the break · respotted"
    : shot.potted.some((d) => d.id !== 0) ? `${shot.potted.filter((d) => d.id !== 0).length} ball${shot.potted.filter((d) => d.id !== 0).length > 1 ? "s" : ""} pocketed · ${s.turn === player ? "shoot again" : "next player"}`
    : "Next player");
  x.history = [message, ...x.history].slice(0, 5);
}

export function poolApply(s: GameState, player: number, m: Move) {
  need(s.turn === player, "It is not your turn");
  const x = s.extra!, pool = x.pool!;
  need(pool?.version === 1, "Pool table version is unavailable");
  if (m.action === "place") {
    need(pool.ballInHand, "The cue ball can only be moved after a foul");
    need(validCuePosition(x.pieces, m.cueX!, m.cueY!), "Place the cue ball on clear cloth away from a pocket");
    const cue = x.pieces.find((d) => d.id === 0)!;
    cue.x = rounded(m.cueX!); cue.y = rounded(m.cueY!); cue.pocketed = false;
    pool.ballInHand = false; x.phase = "shoot";
    x.history = ["Cue ball placed · aim and shoot", ...x.history].slice(0, 5);
    return;
  }
  need(m.action === "shoot", "Choose a pool shot");
  need(!pool.ballInHand, "Place the cue ball before shooting");
  need(Number.isFinite(m.angle) && m.angle! >= -180 && m.angle! <= 180 &&
    Number.isFinite(m.power) && m.power! >= 0.02 && m.power! <= 1,
    "Choose an angle and power between 2% and 100%");
  need(m.pocket === undefined || (Number.isInteger(m.pocket) && m.pocket >= 0 && m.pocket < 6), "Choose a valid pocket");
  const group = pool.groups[player];
  if (group >= 0 && x.pieces.filter((d) => groupOf(d.id) === group).every((d) => d.pocketed))
    need(Number.isInteger(m.pocket), "Call a pocket before shooting the eight ball");
  const shot = simulatePoolShot(x.pieces, m.angle!, m.power!);
  resolvePoolShot(s, player, shot, m.pocket);
}

