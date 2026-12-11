// Mount this handler BEFORE the website's SPA fallback, at /room/* and /.well-known/*.
// All credentials are server environment variables. This module also runs in a Cloudflare Worker.
const origin = 'https://snuggleeliveapp.com';
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const secureUrl = value => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
export function associations(env, platform) {
 const fingerprints = String(env.ANDROID_SHA256_FINGERPRINTS || '').split(',').map(s => s.trim()).filter(Boolean);
 if (platform !== 'apple' && (!fingerprints.length || fingerprints.some(s => !/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/i.test(s)))) throw Error('Configure the actual Android signing certificate SHA-256 fingerprints');
 if (platform !== 'android' && !/^[A-Z0-9]{10}$/.test(env.APPLE_TEAM_ID || '')) throw Error('Configure the actual Apple team ID');
 return { android: [{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:'com.snugglee.app',sha256_cert_fingerprints:fingerprints}}], apple:{applinks:{apps:[],details:[{appID:`${env.APPLE_TEAM_ID}.com.snugglee.app`,paths:['/room/*']}]}} };
}
export function renderRoom(room, id, env = {}) {
 const state = room.state, unavailable = state === 'unavailable', failed = state === 'error';
 const title = room.name || (unavailable ? 'Room unavailable' : failed ? 'Let’s reconnect' : 'Private room');
 const description = state === 'live' ? 'Join this live room on Snugglee' : state === 'offline' ? "This room isn’t live right now." : state === 'private' ? 'Open Snugglee to request access to this private room.' : failed ? 'Room details could not load. Please try again.' : 'This room is no longer available.';
 const link = `${origin}/room/${id}`, appLink = `snugglee://room/${id}`;
 const logo = secureUrl(env.LOGO_URL) || `${origin}/room-assets/snugglee.png`;
 const cover = secureUrl(room.coverUrl), download = secureUrl(env.DOWNLOAD_URL);
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Snugglee Live</title><meta name="description" content="${escape(description)}"><meta name="robots" content="noindex,follow"><link rel="canonical" href="${link}"><meta property="og:type" content="website"><meta property="og:site_name" content="Snugglee Live"><meta property="og:title" content="${escape(title)} · Snugglee Live"><meta property="og:description" content="${escape(description + (room.hostName ? ' · Hosted by ' + room.hostName : ''))}"><meta property="og:url" content="${link}"><meta property="og:image" content="${escape(cover || logo)}"><meta name="twitter:card" content="summary_large_image"><style>
*{box-sizing:border-box}body{margin:0;background:#10191f;color:#f4f2eb;font:16px/1.55 system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:28px 18px}main{width:100%;max-width:480px}.brand{display:flex;align-items:center;gap:12px;font-weight:750;font-size:21px;margin-bottom:30px}.brand img{width:46px;height:46px;object-fit:contain}.eyebrow{font-size:11px;letter-spacing:2px;color:#a6bbb9}.card{border:1px solid #354247;background:#1b282d;border-radius:24px;overflow:hidden}.cover{width:100%;height:240px;object-fit:cover;display:block}.fallback{height:150px;background:linear-gradient(135deg,#2a4948,#26313b);display:grid;place-items:center;font-size:13px;letter-spacing:4px;color:#d9bc7a}.content{padding:26px}.status{color:#9edcbd;font-size:12px;font-weight:650}.status:before{content:'●';margin-right:7px}h1{font-size:30px;line-height:1.2;margin:12px 0;overflow-wrap:anywhere}.host{color:#bac7ca;font-size:14px}.description{color:#d8dedc;margin:22px 0}.button{display:block;text-align:center;border-radius:13px;background:#ddc387;color:#152126;font-weight:700;text-decoration:none;padding:14px;margin-top:12px}.secondary{background:#27363d;color:#f3f1e9;border:1px solid #405056}.note{font-size:12px;color:#a9b8bd;margin:20px 0 0}footer{text-align:center;font-size:12px;color:#9dabad;padding:22px}footer a{color:inherit}.roomid{color:#c9b781;font-size:12px;letter-spacing:.3px}a:focus-visible{outline:3px solid #91d7c4;outline-offset:4px}@media(max-width:360px){.content{padding:20px}.cover{height:190px}h1{font-size:26px}}
</style></head><body><main><div class="brand"><img src="${escape(logo)}" alt="Snugglee logo"><div>Snugglee Live<div class="eyebrow">YOUR PEOPLE. YOUR PLACE.</div></div></div><section class="card">${cover ? `<img class="cover" src="${escape(cover)}" alt="Room cover">` : '<div class="fallback">LET’S TALK</div>'}<div class="content"><span class="status">${state === 'live' ? 'Live now' : state === 'offline' ? 'Offline' : 'Snugglee rooms'}</span><h1>${escape(title)}</h1>${room.hostName ? `<div class="host">Hosted by ${escape(room.hostName)}</div>` : ''}<p class="description">${escape(description)}</p>${!unavailable && !failed ? `<div class="roomid">ROOM ${id}</div><a class="button" href="${appLink}">Open in Snugglee</a>${state === 'offline' && room.hostName ? `<a class="button secondary" href="${appLink}">Follow host in Snugglee</a>` : ''}${download ? `<a class="button secondary" href="${escape(download)}">Get the App</a>` : '<p class="note">App downloads will appear here when the release is available.</p>'}<p class="note">After installing, return to this page and tap Open in Snugglee. This room link stays the same. Sign in to continue to this room.</p>` : `<a class="button" href="${origin}">Explore Live Rooms</a>${failed ? `<a class="button secondary" href="${link}">Try again</a>` : ''}`}</div></section><footer><a href="${origin}/privacy">Privacy</a> · <a href="${origin}/terms">Terms</a> · Snugglee Live</footer></main></body></html>`;
}
export async function handleRoomRequest(request, env, fetcher = fetch) {
 const url = new URL(request.url), path = url.pathname;
 if (!path.startsWith('/room/') && !['/.well-known/assetlinks.json','/.well-known/apple-app-site-association'].includes(path)) return null;
 if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
 const headers = {'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
 if (path.startsWith('/.well-known/')) {
  try { const docs = associations(env, path.endsWith('assetlinks.json')?'android':'apple'); return Response.json(path.endsWith('assetlinks.json') ? docs.android : docs.apple,{headers:{'Cache-Control':'public,max-age=300'}}); }
  catch { return Response.json({error:'App association is not configured'},{status:503}); }
 }
 const match = /^\/room\/([1-9][0-9]{0,15})\/?$/.exec(path);
 if (!match) return new Response('This room is no longer available.',{status:404,headers});
 const id = match[1]; let info, status = 200;
 try {
  const response = await fetcher(`${env.SUPABASE_URL}/rest/v1/rpc/room_link_preview`, {method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_public_id:id}),signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw Error('Preview unavailable'); info = await response.json();
  if (!['live','offline','private','unavailable'].includes(info.state)) throw Error('Invalid preview');
  if (info.state === 'unavailable') status = 404;
 } catch { info = {state:'error'}; status = 503; }
 // Optional aggregate measurement is opt-in at deployment. Never collect IP, UA or cookies.
 // A gateway must rate-limit this route. Crawlers/HEAD/prefetch do not count as visits.
 if (env.ENABLE_ROOM_OPEN_COUNTS === 'true' && env.SUPABASE_SERVICE_ROLE_KEY && request.method === 'GET' && request.headers.get('sec-fetch-dest') === 'document' && !request.headers.get('purpose') && ['live','offline'].includes(info.state)) {
  try { await fetcher(`${env.SUPABASE_URL}/rest/v1/rpc/record_room_web_open`, {method:'POST',headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({p_public_id:id,p_key:crypto.randomUUID()}),signal:AbortSignal.timeout(2000)}); } catch {}
 }
 return new Response(request.method === 'HEAD' ? null : renderRoom(info,id,env),{status,headers});
}
