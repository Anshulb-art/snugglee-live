import {
  authenticatedSession, boundedBody, corsHeaders, gatewayAddress,
  RequestError, validatePayload, type RecordLoginArgs,
} from '../record-login/handler.ts';

type Result<T = unknown> = { data: T | null; error: { code?: string } | null };
type Dependencies = {
  verifyToken: (token: string) => Promise<{ id: string; is_anonymous?: boolean } | null>;
  record: (args: RecordLoginArgs) => Promise<Result>;
  prepare: (user: string, session: string) => Promise<Result<{ session_ids: string[] }>>;
  signOut: (token: string) => Promise<{ error: unknown | null }>;
  complete: (user: string, session: string, sessions: string[]) => Promise<Result>;
};
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

export function createLogoutHandler(dependencies: Dependencies) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return response({ ok: true });
    if (req.method !== 'POST') return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
    try {
      const header = req.headers.get('authorization');
      if (!header?.startsWith('Bearer ') || header.length > 16384)
        throw new RequestError(401, 'AUTH_REQUIRED');
      const token = header.slice(7);
      const user = await dependencies.verifyToken(token);
      if (!user || user.is_anonymous === true) throw new RequestError(401, 'AUTH_REQUIRED');
      const session = authenticatedSession(token, user.id);
      const { device, clientUserAgent } = validatePayload(await boundedBody(req));
      const requestUserAgent = req.headers.get('user-agent');
      if (requestUserAgent && (requestUserAgent.length > 512 || /[\u0000-\u001f\u007f]/.test(requestUserAgent)))
        throw new RequestError(400, 'INVALID_USER_AGENT');
      const login = await dependencies.record({
        p_user: user.id, p_session: session, p_device: device,
        p_gateway_ip: gatewayAddress(req), p_request_user_agent: requestUserAgent,
        p_client_user_agent: clientUserAgent,
      });
      if (login.error) throw new RequestError(login.error.code === '28000' ? 401 : 503, 'RECORDING_UNAVAILABLE');
      const prepared = await dependencies.prepare(user.id, session);
      if (prepared.error || !prepared.data)
        throw new RequestError(prepared.error?.code === '28000' ? 401 : 503, 'RECORDING_UNAVAILABLE');
      const revoked = await dependencies.signOut(token);
      if (revoked.error) throw new RequestError(503, 'SIGN_OUT_UNAVAILABLE');
      // Record only confirmed Auth sign-outs. Failure here must not pretend that
      // the completed sign-out failed or expose session IDs to the mobile client.
      let historyRecorded = false;
      try {
        const completed = await dependencies.complete(user.id, session, prepared.data.session_ids);
        historyRecorded = !completed.error;
      } catch { /* Authentication has already completed the sign-out. */ }
      return response({ signed_out: true, history_recorded: historyRecorded });
    } catch (error) {
      return error instanceof RequestError ? response({ error: error.code }, error.status)
        : response({ error: 'SIGN_OUT_UNAVAILABLE' }, 503);
    }
  };
}

