import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { createRecorderHandler } from "./handler.ts";

const service = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
Deno.serve(createRecorderHandler({
  verifyToken: async token => {
    const { data, error } = await service.auth.getUser(token);
    return error ? null : data.user;
  },
  record: async args => {
    const { data, error } = await service.rpc("record_login_activity", args);
    return { data, error };
  },
}));

