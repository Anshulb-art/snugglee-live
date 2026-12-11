import { headers, json, sameSecret, serviceClient } from '../_shared/http.ts';
Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!await sameSecret(request.headers.get('Authorization'), Deno.env.get('WORKER_AUTH'))) return json({ error: 'Unauthorized' }, 401);
  const { data, error } = await serviceClient().rpc('deliver_event_reminders');
  return error ? json({ error: 'Event reminder delivery failed' }, 500) : json(data);
});

