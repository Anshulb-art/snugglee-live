import { headers, json, sameSecret, serviceClient } from '../_shared/http.ts';
Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!await sameSecret(request.headers.get('Authorization') || '', Deno.env.get('WORKER_AUTH') || '')) return json({ error: 'Unauthorized' }, 401);
  const client=serviceClient();
  const [{data,error},cleanup,games] = await Promise.all([
    client.rpc('sweep_room_presence'),client.rpc('sweep_support_diagnostics'),client.rpc('game_hub_sweep'),
  ]);
  if(error) return json({error:'Presence sweep failed'},500);
  if(cleanup.error) return json({error:'Device details cleanup failed'},500);
  if(games.error) return json({error:'Game table cleanup failed'},500);
  return json({...data,diagnostics_cleanup:cleanup.data,game_tables_closed:games.data});
});

