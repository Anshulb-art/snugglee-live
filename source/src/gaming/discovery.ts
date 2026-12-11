import { games, type GameKey } from "./catalog";

export const gameCategories = [
  "All",
  "Board",
  "Cards",
  "Party",
  "Arcade",
] as const;
export type GameCategory = (typeof gameCategories)[number];
const groups: Record<Exclude<GameCategory, "All">, readonly GameKey[]> = {
  Board: [
    "pool",
    "chess",
    "carrom",
    "jackaroo",
    "ludo",
    "checkers",
    "mancala",
    "seabattle",
    "snakes",
    "connect4",
    "reversi",
    "dots",
    "tictactoe",
  ],
  Cards: ["dominoes", "crazy8", "hearts", "spades"],
  Party: ["draw", "spy", "memory", "dice"],
  Arcade: ["fruit", "greedy", "roulette", "mines"],
};
export const homeGames: readonly GameKey[] = [
  "pool",
  "carrom",
  "jackaroo",
  "chess",
  "draw",
  "spy",
  "fruit",
];
const aliases: Partial<Record<GameKey, string>> = {
  pool: "billiards eight ball 8 ball pool",
  draw: "drawing draw guess",
  spy: "who is the spy find spy",
  greedy: "greedy wheel fruit party",
  tictactoe: "tic tac toe noughts crosses",
  crazy8: "crazy eight eights",
};
const normalise = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function discoverGames(query: string, category: GameCategory = "All") {
  const words = normalise(query).split(" ").filter(Boolean);
  return games.filter(
    (game) =>
      (category === "All" || groups[category].includes(game.key)) &&
      words.every((word) =>
        normalise(
          `${game.title} ${game.tag} ${aliases[game.key] || ""}`,
        ).includes(word),
      ),
  );
}
export function validRecentGames(value: unknown): GameKey[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter((key): key is GameKey =>
        games.some((game) => game.key === key),
      ),
    ),
  ].slice(0, 6);
}
