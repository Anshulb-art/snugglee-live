import { supabase } from "./supabase";
export async function releaseAction<T = any>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await supabase.rpc("release_action", {
    p_action: action,
    p_payload: payload,
  });
  if (error)
    throw new Error(
      error.code === "PGRST202"
        ? "This feature is awaiting the server update. Please try again later."
        : error.message,
    );
  return data as T;
}
export async function edgeAction<T = any>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    try {
      const payload = await (error as any).context?.json();
      if (payload?.error) message = payload.error;
    } catch {}
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
