import {
  applyMove,
  GAME_KEYS,
  initialState,
  publicState,
  seatsFor,
} from "./game-rules.ts";
import type {
  Currency,
  GameKey,
  GameState,
  Move,
  Player,
} from "./game-rules.ts";
export type Match = {
  id: string;
  room_id: string;
  host_id: string;
  game_key: GameKey;
  currency: Currency;
  price: number;
  status: "lobby" | "running" | "finished" | "cancelled";
  players: Player[];
  state: GameState;
  version: number;
  updated_at: string;
};
export type Settings = {
  paid_enabled: boolean;
  coin_entry: number;
  crystal_entry: number;
};
export type Command = {
  action: string;
  matchId?: string;
  version?: number;
  game?: GameKey;
  currency?: Currency;
  price?: number;
  move?: Move;
};
export function canRebase(g: Match, cmd: Command) {
  return (
    cmd.action === "move" &&
    cmd.matchId === g.id &&
    g.status === "running" &&
    cmd.move?.round === g.state.extra?.round &&
    ((g.game_key === "draw" &&
      ["stroke", "guess"].includes(cmd.move?.action || "")) ||
      (g.game_key === "spy" && cmd.move?.action === "vote") ||
      (g.game_key === "seabattle" && g.state.extra?.phase === "setup") ||
      g.game_key === "roulette")
  );
}
export function transition(
  match: Match | null,
  user: Player,
  canHost: boolean,
  room: string,
  cmd: Command,
  settings: Settings,
  now = Date.now(),
): Match {
  const need = (ok: unknown, message: string) => {
    if (!ok) throw new Error(message);
  };
  if (cmd.action === "create") {
    need(canHost, "The room host opens tables");
    need(
      !match || ["finished", "cancelled"].includes(match.status),
      "Finish the active table first",
    );
    need(GAME_KEYS.includes(cmd.game!), "Choose an available game");
    need(
      ["free", "coins", "crystals"].includes(cmd.currency!),
      "Choose an entry mode",
    );
    const price =
      cmd.currency === "coins"
        ? settings.coin_entry
        : cmd.currency === "crystals"
          ? settings.crystal_entry
          : 0;
    need(
      cmd.currency === "free" || settings.paid_enabled,
      "Paid entry is not enabled; choose Free",
    );
    need(cmd.price === price, "Entry price changed; review it again");
    return {
      id: crypto.randomUUID(),
      room_id: room,
      host_id: user.id,
      game_key: cmd.game!,
      currency: cmd.currency!,
      price,
      status: "lobby",
      players: [user],
      state: initialState(cmd.game!, undefined, now),
      version: 1,
      updated_at: new Date(now).toISOString(),
    };
  }
  need(match, "No active table");
  const g = structuredClone(match!);
  need(
    cmd.matchId === g.id && (cmd.version === g.version || canRebase(g, cmd)),
    "Game updated. Refresh and try again.",
  );
  need(["lobby", "running"].includes(g.status), "This match is finished");
  const index = g.players.findIndex((p) => p.id === user.id),
    host = g.host_id === user.id;
  switch (cmd.action) {
    case "join":
      need(g.status === "lobby", "Wait for the next table");
      need(
        cmd.currency === g.currency && cmd.price === g.price,
        "Review the entry price before joining",
      );
      need(index < 0, "You already joined");
      need(g.players.length < seatsFor(g.game_key), "The table is full");
      g.players.push(user);
      break;
    case "leave":
      need(
        index >= 0 && g.status === "lobby",
        "Use Resign to leave a running match",
      );
      if (host) {
        g.status = "cancelled";
        g.state.result = "Lobby closed by its host";
      } else g.players.splice(index, 1);
      break;
    case "start":
      need(
        host && g.status === "lobby",
        "Only the table host starts the match",
      );
      need(g.players.length === seatsFor(g.game_key), "Fill all seats first");
      g.state = initialState(g.game_key, undefined, now);
      g.status = "running";
      break;
    case "move":
      need(
        g.status === "running" && index >= 0,
        "Join the table before playing",
      );
      need(cmd.move && typeof cmd.move === "object", "Choose a move");
      need(
        now < new Date(g.updated_at).getTime() + 600000,
        "This turn timed out; close the abandoned table",
      );
      g.state = applyMove(
        g.game_key,
        g.state,
        index,
        cmd.move!,
        undefined,
        now,
      );
      if (g.state.result) g.status = "finished";
      break;
    case "resign":
      need(g.status === "running" && index >= 0, "Join a running match first");
      g.status = "finished";
      g.state.winners = g.players.flatMap((_, i) =>
        (
          ["jackaroo", "spades"].includes(g.game_key)
            ? i % 2 !== index % 2
            : i !== index
        )
          ? [i]
          : [],
      );
      g.state.result = `${user.name} resigned`;
      break;
    case "cancel":
      need(host || canHost, "Host access required");
      g.status = "cancelled";
      g.state.result = "Table cancelled — entries refunded";
      g.state.winners = [];
      break;
    case "timeout":
      need(
        now >= new Date(g.updated_at).getTime() + 600000,
        "The turn has not timed out",
      );
      g.status = "cancelled";
      g.state.result = "Abandoned table closed — entries refunded";
      g.state.winners = [];
      break;
    default:
      throw new Error("Unknown game action");
  }
  return g;
}
export function projectMatch(g: Match | null, userId: string) {
  if (!g) return null;
  const player = g.players.findIndex((p) => p.id === userId);
  return {
    ...g,
    state: publicState(g.game_key, g.state, player, g.status === "running"),
    turnDeadline: new Date(
      new Date(g.updated_at).getTime() + 600000,
    ).toISOString(),
  };
}

