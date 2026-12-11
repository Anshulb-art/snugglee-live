import { createClient } from 'npm:@supabase/supabase-js@2.116.0';
import { createLogoutHandler } from './handler.ts';

const service = createClient(
  Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
Deno.serve(createLogoutHandler({
  verifyToken: async token => {
    const { data, error } = await service.auth.getUser(token);
    return error ? null : data.user;
  },
  record: async args => {
    const { data, error } = await service.rpc('record_login_activity', args);
    return { data, error };
  },
  prepare: async (user, session) => {
    const { data, error } = await service.rpc('prepare_logout_activity', { p_user: user, p_session: session });
    return { data, error };
  },
  signOut: token => service.auth.admin.signOut(token, 'global'),
  complete: async (user, session, sessions) => {
    const { data, error } = await service.rpc('complete_logout_activity', {
      p_user: user, p_session: session, p_sessions: sessions,
    });
    return { data, error };
  },
}));

