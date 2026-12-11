import { headers, json, readBody, requestUser, serviceClient } from "../_shared/http.ts";
import { canRebase, projectMatch, transition } from "../_shared/game-match.ts";
import { GAME_KEYS, initialState } from "../_shared/game-rules.ts";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    const { user, client } = await requestUser(req), body = await readBody(req, 4096);
    if (!body || typeof body.action !== "string") return json({ error: "Invalid game request" }, 400);
    const service = serviceClient();
    if (body.action === "matchmake") {
      if (!["join", "status", "cancel"].includes(body.operation)) throw new Error("Choose a matchmaking action");
      if (body.operation !== "status" && !uuid.test(body.requestId || "")) throw new Error("A request ID is required");
      if (body.ticketId != null && !uuid.test(body.ticketId)) throw new Error("Invalid search ticket");
      if (body.operation === "join" && !GAME_KEYS.includes(body.game)) throw new Error("Choose an available game");
      const { data, error } = await service.rpc("game_matchmake", {
        p_user: user.id, p_operation: body.operation, p_request: body.requestId || null,
        p_ticket: body.ticketId || null, p_game: body.game || null,
        p_currency: body.currency || null, p_price: body.price ?? null,
        p_initial: body.operation === "join" ? initialState(body.game) : null,
      });
      if (error) throw new Error(error.message);
      return json({ ...data, match: projectMatch(data.match, user.id), serverTime: new Date().toISOString() });
    }
    const global = body.roomId == null;
    if (global ? !uuid.test(body.matchId || "") : !uuid.test(body.roomId || "")) return json({ error: "Invalid game request" }, 400);
    if (body.action !== "get" && !uuid.test(body.requestId || "")) return json({ error: "A request ID is required" }, 400);
    const loadArgs = global
      ? { p_match: body.matchId, p_user: user.id, p_request: body.requestId || null }
      : { p_room: body.roomId, p_user: user.id, p_request: body.requestId || null };
    const { data: loaded, error: loadError } = await service.rpc(global ? "game_global_load" : "game_hub_load", loadArgs);
    if (loadError) throw new Error(loadError.message.includes("does not exist") ? "Game server update required" : loadError.message);
    let match = loaded.match;
    if (body.action === "chat") {
      if (!global || typeof body.text !== "string") throw new Error("Enter a table message");
      const { data: messages, error } = await service.rpc("game_global_chat", {
        p_match: body.matchId, p_user: user.id, p_request: body.requestId, p_body: body.text,
      });
      if (error) throw new Error(error.message);
      return json({ match: projectMatch(match, user.id), messages, settings: loaded.settings, canHost: false, serverTime: new Date().toISOString() });
    }
    if (global && !["get", "move", "resign", "timeout"].includes(body.action)) throw new Error("Global tables start automatically; use Resign to leave");
    if (body.action !== "get" && !loaded.repeated) {
      const { data: profile, error } = await client.from("profiles").select("display_name").eq("id", user.id).single();
      if (error || !profile) throw new Error("Account unavailable");
      for (let attempt = 0; attempt < 3; attempt++) {
        const next = transition(match, { id: user.id, name: profile.display_name }, loaded.canHost, body.roomId || match.id, body, loaded.settings);
        const args = global ? {
          p_match: body.matchId, p_user: user.id, p_request: body.requestId,
          p_version: match?.version || null, p_action: body.action, p_next: next,
        } : {
          p_room: body.roomId, p_user: user.id, p_request: body.requestId,
          p_previous: match?.id || null, p_version: match?.version || null,
          p_action: body.action, p_next: next,
        };
        const { data, error: saveError } = await service.rpc(global ? "game_global_commit" : "game_hub_commit", args);
        if (!saveError) { match = data; break; }
        if (attempt === 2 || !saveError.message.includes("Game updated") || !canRebase(match, body)) throw new Error(saveError.message);
        const { data: refreshed, error: refreshError } = await service.rpc(global ? "game_global_load" : "game_hub_load", loadArgs);
        if (refreshError) throw new Error(refreshError.message);
        match = refreshed.match;
        if (refreshed.repeated) break;
        if (!match || !canRebase(match, body)) throw new Error("Round changed. Refresh the table.");
      }
    }
    let messages;
    if (global) {
      const { data, error } = await service.rpc("game_global_chat", { p_match: body.matchId, p_user: user.id });
      if (error) throw new Error(error.message);
      messages = data;
    }
    return json({ serverTime: new Date().toISOString(), match: projectMatch(match, user.id), settings: loaded.settings, canHost: loaded.canHost, ...(global ? { messages } : {}) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Game request failed" }, 400);
  }
});

