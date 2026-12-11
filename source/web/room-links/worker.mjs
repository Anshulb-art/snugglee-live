import { handleRoomRequest } from './handler.mjs';
export default {async fetch(request,env) {
 const handled = await handleRoomRequest(request,env);
 if (handled) return handled;
 if (new URL(request.url).pathname.startsWith('/room-assets/')) return env.ASSETS.fetch(request);
 return new Response('Not found',{status:404});
}};
