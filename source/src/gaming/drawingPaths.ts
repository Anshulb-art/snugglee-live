import type { Point } from "../../shared/game-types";

/** Bounded, evenly spaced samples keep both ends of a gesture in the server's 64-point budget. */
export function resampleStroke(points: Point[], limit = 64): Point[] {
  if (points.length <= limit) return points.map(([x, y]) => [x, y]);
  const distances = [0];
  for (let i = 1; i < points.length; i++)
    distances.push(distances[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = distances[distances.length - 1];
  if (!total) return [points[0], points[points.length - 1]];
  let cursor = 1;
  return Array.from({ length: limit }, (_, i): Point => {
    const distance = total * i / (limit - 1);
    while (cursor < points.length - 1 && distances[cursor] < distance) cursor++;
    const a = points[cursor - 1], b = points[cursor], span = distances[cursor] - distances[cursor - 1], t = span ? (distance - distances[cursor - 1]) / span : 0;
    return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t)];
  });
}
