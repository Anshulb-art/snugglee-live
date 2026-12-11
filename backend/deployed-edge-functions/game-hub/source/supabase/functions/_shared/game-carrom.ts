import type { GameState, Move } from "./game-rules.ts";
import type { Disc } from "../../../shared/game-types.ts";
import { need, finish } from "./game-common.ts";

export function carromInitial(s: GameState) {
  const x = s.extra!;
  x.pieces = [{ id: 0, x: 500, y: 500, owner: 2, pocketed: false }];
  for (let ring = 1; ring <= 2; ring++)
    for (let i = 0; i < ring * 6; i++) {
      const angle = (i * Math.PI * 2) / (ring * 6);
      x.pieces.push({
        id: x.pieces.length,
        x: 500 + Math.cos(angle) * ring * 36,
        y: 500 + Math.sin(angle) * ring * 36,
        owner: i % 2,
        pocketed: false,
      });
    }
}
const pockets = [
  [55, 55],
  [945, 55],
  [55, 945],
  [945, 945],
];
export function carromApply(s: GameState, p: number, m: Move) {
  need(s.turn === p, "It is not your turn");
  need(
    m.action === "shoot" &&
      Number.isFinite(m.position) &&
      m.position! >= 220 &&
      m.position! <= 780 &&
      Number.isFinite(m.angle) &&
      m.angle! >= -80 &&
      m.angle! <= 80 &&
      Number.isFinite(m.power) &&
      m.power! >= 0.05 &&
      m.power! <= 1,
    "Choose a valid striker position, angle and power",
  );
  const x = s.extra!,
    startY = p === 0 ? 805 : 195;
  need(
    x.pieces.every(
      (d) => d.pocketed || Math.hypot(d.x - m.position!, d.y - startY) > 45,
    ),
    "Move the striker clear of the discs",
  );
  const angle = (m.angle! * Math.PI) / 180,
    speed = 3 + m.power! * 26;
  type Body = Disc & { vx: number; vy: number; radius: number; mass: number };
  const bodies: Body[] = x.pieces.map((d) => ({
    ...d,
    vx: 0,
    vy: 0,
    radius: 17,
    mass: 1,
  }));
  bodies.push({
    id: 19,
    x: m.position!,
    y: startY,
    owner: 3,
    pocketed: false,
    radius: 24,
    mass: 1.6,
    vx: Math.sin(angle) * speed,
    vy: (p === 0 ? -1 : 1) * Math.cos(angle) * speed,
  });
  x.frames = [];
  const potted: number[] = [];
  const frame = () =>
    x.frames.push(
      bodies.flatMap((d) =>
        d.pocketed ? [-1, -1] : [Math.round(d.x), Math.round(d.y)],
      ),
    );
  frame();
  // Fixed-step simulation on the server. Clients replay bounded snapshots;
  // they never submit final coordinates, pocket claims or a score.
  for (let tick = 0; tick < 600; tick++) {
    for (const d of bodies) {
      if (d.pocketed) continue;
      d.x += d.vx;
      d.y += d.vy;
      d.vx *= 0.987;
      d.vy *= 0.987;
      if (pockets.some(([px, py]) => Math.hypot(d.x - px, d.y - py) < 35)) {
        d.pocketed = true;
        d.vx = d.vy = 0;
        potted.push(d.id);
        continue;
      }
      const edge = 55 + d.radius;
      if (d.x < edge) {
        d.x = edge;
        d.vx = Math.abs(d.vx) * 0.8;
      }
      if (d.x > 1000 - edge) {
        d.x = 1000 - edge;
        d.vx = -Math.abs(d.vx) * 0.8;
      }
      if (d.y < edge) {
        d.y = edge;
        d.vy = Math.abs(d.vy) * 0.8;
      }
      if (d.y > 1000 - edge) {
        d.y = 1000 - edge;
        d.vy = -Math.abs(d.vy) * 0.8;
      }
    }
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i],
          b = bodies[j];
        if (a.pocketed || b.pocketed) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          dist = Math.hypot(dx, dy),
          reach = a.radius + b.radius;
        if (dist >= reach) continue;
        const nx = dist > 0.001 ? dx / dist : 1,
          ny = dist > 0.001 ? dy / dist : 0,
          correction = (reach - dist + 0.01) / 2;
        a.x -= nx * correction;
        a.y -= ny * correction;
        b.x += nx * correction;
        b.y += ny * correction;
        const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (relative < 0) {
          const impulse = -(1.88 * relative) / (1 / a.mass + 1 / b.mass);
          a.vx -= (impulse * nx) / a.mass;
          a.vy -= (impulse * ny) / a.mass;
          b.vx += (impulse * nx) / b.mass;
          b.vy += (impulse * ny) / b.mass;
        }
      }
    if (tick % 8 === 0) frame();
    if (
      tick > 20 &&
      bodies.every((d) => d.pocketed || Math.hypot(d.vx, d.vy) < 0.035)
    )
      break;
  }
  frame();
  x.shot++;
  x.pieces = bodies
    .slice(0, 19)
    .map(({ id, x, y, owner, pocketed }) => ({ id, x, y, owner, pocketed }));
  const own = potted.filter((id) => id < 19 && x.pieces[id].owner === p),
    opponent = potted.some((id) => id < 19 && x.pieces[id].owner === 1 - p),
    foul = potted.includes(19);
  const restore = (d: Disc) => {
    d.pocketed = false;
    for (let i = 0; i < 300; i++) {
      const angle = i * 2.399963,
        radius = Math.sqrt(i) * 24;
      const px = 500 + Math.cos(angle) * radius,
        py = 500 + Math.sin(angle) * radius;
      if (
        x.pieces.every(
          (v) =>
            v.id === d.id || v.pocketed || Math.hypot(v.x - px, v.y - py) >= 35,
        )
      ) {
        d.x = px;
        d.y = py;
        return;
      }
    }
    throw Error("Could not return the disc safely");
  };
  if (x.cover >= 0) {
    if (x.cover === p && own.length && !foul && !opponent) x.queen = p;
    else restore(x.pieces[0]);
    x.cover = -1;
  }
  if (potted.includes(0)) {
    if (foul || opponent) restore(x.pieces[0]);
    else x.cover = p;
  }
  if (foul) {
    const penalty = x.pieces.find((d) => d.owner === p && d.pocketed);
    if (penalty) restore(penalty);
  }
  // A board cannot finish before the queen is covered. Return the final disc
  // so the player retains a legal cover opportunity on a subsequent shot.
  if (x.queen < 0)
    for (const player of [0, 1])
      if (x.pieces.filter((d) => d.owner === player).every((d) => d.pocketed))
        restore(x.pieces.find((d) => d.owner === player && d.pocketed)!);
  x.scores = [0, 1].map(
    (player) => x.pieces.filter((d) => d.owner === player && d.pocketed).length,
  );
  const won = x.scores.findIndex((n) => n === 9);
  if (won >= 0 && x.queen >= 0)
    finish(s, [won], "Nine discs pocketed with the queen covered");
  if (foul || opponent || (!own.length && x.cover !== p)) s.turn = 1 - p;
  x.history = [
    foul
      ? "Striker foul · one disc returned"
      : opponent
        ? "Opponent disc pocketed · turn ends"
        : x.cover === p
          ? "Queen pocketed · cover it on your next shot"
          : own.length
            ? `${own.length} disc${own.length > 1 ? "s" : ""} pocketed`
            : "No pocket · next player",
    ...x.history,
  ].slice(0, 5);
}

