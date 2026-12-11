import { isIP } from "node:net";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fieldLimits: Record<string, number> = {
  platform: 10, manufacturer: 80, brand: 80, model_name: 120, model_id: 120,
  os_name: 40, os_version: 80, app_version: 40, app_build: 40, application_id: 160,
  device_type: 16,
};
type Device = Record<string, string | boolean | null>;
export type RecordLoginArgs = {
  p_user: string; p_session: string; p_gateway_ip: string | null;
  p_request_user_agent: string | null; p_client_user_agent: string | null; p_device: Device;
};
type Dependencies = {
  verifyToken: (token: string) => Promise<{ id: string; is_anonymous?: boolean } | null>;
  record: (args: RecordLoginArgs) => Promise<{ data: unknown; error: { code?: string } | null }>;
};
export class RequestError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

function text(value: unknown, limit: number, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || value.length > limit || /[\u0000-\u001f\u007f]/.test(value))
    throw new RequestError(400, `INVALID_${field.toUpperCase()}`);
  return value.trim() || null;
}
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export async function boundedBody(req: Request): Promise<unknown> {
  const limit = 4096;
  if (Number(req.headers.get("content-length") || 0) > limit)
    throw new RequestError(413, "PAYLOAD_TOO_LARGE");
  if (!req.body) throw new RequestError(400, "INVALID_PAYLOAD");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) { await reader.cancel(); throw new RequestError(413, "PAYLOAD_TOO_LARGE"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new RequestError(400, "INVALID_PAYLOAD"); }
}
export function validatePayload(payload: unknown): { device: Device; clientUserAgent: string | null } {
  if (!object(payload) || Object.keys(payload).some(key => !["device", "client_user_agent"].includes(key)) ||
      !object(payload.device)) throw new RequestError(400, "INVALID_PAYLOAD");
  const device: Device = {};
  for (const key of Object.keys(payload.device))
    if (!(key in fieldLimits) && key !== "is_physical") throw new RequestError(400, "INVALID_DEVICE");
  for (const [key, limit] of Object.entries(fieldLimits)) device[key] = text(payload.device[key], limit, key);
  if (!["ios", "android", "web"].includes(String(device.platform)))
    throw new RequestError(400, "INVALID_PLATFORM");
  if (device.device_type !== null && !["phone", "tablet", "desktop", "tv", "unknown"].includes(String(device.device_type)))
    throw new RequestError(400, "INVALID_DEVICE_TYPE");
  const physical = payload.device.is_physical;
  if (physical !== undefined && physical !== null && typeof physical !== "boolean")
    throw new RequestError(400, "INVALID_IS_PHYSICAL");
  device.is_physical = physical === undefined ? null : physical as boolean | null;
  return { device, clientUserAgent: text(payload.client_user_agent, 512, "client_user_agent") };
}

function publicAddress(value: string): boolean {
  const kind = isIP(value);
  if (kind === 4) {
    const [a, b] = value.split(".").map(Number);
    return a !== 0 && a !== 10 && a !== 127 && a < 224 && !(a === 169 && b === 254) &&
      !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && b === 168) && !(a === 100 && b >= 64 && b <= 127);
  }
  if (kind === 6) {
    const address = value.toLowerCase();
    if (address.startsWith("::ffff:")) return publicAddress(address.slice(7));
    return address !== "::" && address !== "::1" && !/^(fc|fd|fe[89ab]|ff)/.test(address);
  }
  return false;
}
export function gatewayAddress(req: Request): string | null {
  // Hosted Supabase is behind its trusted gateway/Cloudflare. That gateway appends
  // the connecting address to XFF. A caller can forge earlier entries, so never use
  // split(',')[0], body IP, X-Real-IP, or arbitrary client CF headers. Self-hosted
  // deployments must configure a trusted proxy before enabling this fallback.
  const chain = req.headers.get("x-forwarded-for");
  if (!chain || chain.length > 1024) return null;
  const address = chain.split(",").at(-1)?.trim() || "";
  return publicAddress(address) ? address : null;
}

export function authenticatedSession(token: string, userId: string): string {
  // This decoder is called ONLY after Auth.getUser has verified the JWT. Decoding
  // alone is never authentication. SQL also checks the live auth.sessions row.
  try {
    const payload = token.split(".")[1];
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (claims.sub !== userId || claims.role !== "authenticated" || !uuid.test(claims.session_id) || claims.is_anonymous === true)
      throw new Error("Invalid claims");
    return claims.session_id;
  } catch { throw new RequestError(401, "INVALID_SESSION"); }
}
export function createRecorderHandler(dependencies: Dependencies) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return response({ ok: true });
    if (req.method !== "POST") return response({ error: "METHOD_NOT_ALLOWED" }, 405);
    try {
      const header = req.headers.get("authorization");
      if (!header?.startsWith("Bearer ") || header.length > 16384) throw new RequestError(401, "AUTH_REQUIRED");
      const token = header.slice(7);
      const user = await dependencies.verifyToken(token);
      if (!user || user.is_anonymous === true) throw new RequestError(401, "AUTH_REQUIRED");
      const sessionId = authenticatedSession(token, user.id);
      const { device, clientUserAgent } = validatePayload(await boundedBody(req));
      const result = await dependencies.record({
        p_user: user.id, p_session: sessionId, p_device: device,
        p_gateway_ip: gatewayAddress(req),
        p_request_user_agent: text(req.headers.get("user-agent"), 512, "user_agent"),
        p_client_user_agent: clientUserAgent,
      });
      if (result.error) {
        if (result.error.code === "28000") throw new RequestError(401, "INVALID_SESSION");
        if (result.error.code === "22023") throw new RequestError(400, "INVALID_PAYLOAD");
        throw new RequestError(503, "RECORDING_UNAVAILABLE");
      }
      // Do not return IP, Auth session IDs, device details, or any credentials.
      return response({ recorded: true });
    } catch (error) {
      return error instanceof RequestError ? response({ error: error.code }, error.status) :
        response({ error: "RECORDING_UNAVAILABLE" }, 503);
    }
  };
}

