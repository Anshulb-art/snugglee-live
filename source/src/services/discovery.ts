import { supabase } from './supabase';

export type DiscoverProfile = {
  id: string;
  display_name: string;
  username: string;
  public_id: number;
  avatar_url: string | null;
  verified: boolean;
  role: string;
};

export type DiscoverRoom = {
  id: string;
  publicId: number;
  name: string;
  coverUrl: string | null;
  description: string;
  category: string;
  languageCode: string;
  themeKey: string;
  locked: boolean;
  seatCount: number;
  listenerCount: number;
  activeSpeakers: number;
  createdBy: string;
  creator: DiscoverProfile | null;
  /** Server activity score. Present when the server ranked the list. */
  heat?: number;
};

function toRoom(r: any, listeners: number, speakers: number, creator: DiscoverProfile | null): DiscoverRoom {
  return {
    id: r.id,
    publicId: Number(r.room_id),
    name: r.name,
    coverUrl: typeof r.cover_url === 'string' && r.cover_url.trim() ? r.cover_url.trim() : null,
    description: r.description || 'Live voice room',
    category: r.category || 'Social',
    languageCode: r.language_code || 'en',
    themeKey: r.theme_key || 'midnight',
    locked: Boolean(r.is_private),
    seatCount: Number(r.seat_count || 8),
    listenerCount: listeners,
    activeSpeakers: speakers,
    createdBy: r.created_by,
    creator,
  };
}

// PostgREST answers PGRST202 when a function is not on the server yet.
const notDeployed = (error: { code?: string } | null | undefined) =>
  error?.code === 'PGRST202' || error?.code === '42883';

/**
 * Live public rooms, busiest first. The server ranks them by who is present,
 * who is on a mic and recent gifts, and counts listeners exactly. Until that
 * server update is applied, the earlier client-side listing is used.
 */
export async function listLiveRooms(limit = 40): Promise<DiscoverRoom[]> {
  const ranked = await supabase.rpc('discover_live_rooms', { p_limit: limit });
  if (!ranked.error && Array.isArray(ranked.data)) {
    return ranked.data.map((r: any) => ({
      ...toRoom(r, Number(r.listeners || 0), Number(r.speakers || 0), (r.creator as DiscoverProfile | null) || null),
      heat: Number(r.heat || 0),
    }));
  }
  if (ranked.error && !notDeployed(ranked.error)) throw ranked.error;
  return listRecentlyUpdatedRooms(limit);
}

async function listRecentlyUpdatedRooms(limit: number): Promise<DiscoverRoom[]> {
  const { data: roomRows, error } = await supabase
    .from('rooms')
    .select('id,room_id,created_by,name,cover_url,description,category,language_code,theme_key,is_private,seat_count,is_primary,updated_at')
    .eq('is_live', true)
    .eq('is_private', false)
    .order('is_primary', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(Math.max(limit * 2, limit));
  if (error) throw error;

  // One discoverable live room per host. Prefer that host's primary room.
  const unique: any[] = [];
  const seen = new Set<string>();
  for (const row of roomRows || []) {
    if (seen.has(row.created_by)) continue;
    seen.add(row.created_by);
    unique.push(row);
    if (unique.length >= limit) break;
  }
  if (!unique.length) return [];

  const roomIds = unique.map(r => r.id);
  const creatorIds = [...new Set(unique.map(r => r.created_by))];
  const [{ data: memberRows, error: memberError }, { data: profileRows }] = await Promise.all([
    // Match the room's 90-second presence window. A moderator may be in the audience.
    supabase.from('room_members').select('room_id,seat_number').in('room_id', roomIds)
      .gt('last_seen_at', new Date(Date.now() - 90_000).toISOString()),
    supabase.from('profiles').select('id,display_name,username,public_id,avatar_url,verified,role').in('id', creatorIds),
  ]);

  if (memberError) throw new Error('Room attendance is unavailable. Please try again.');
  const profiles = new Map<string, DiscoverProfile>((profileRows || []).map((p: any) => [p.id, p as DiscoverProfile]));
  const counts = new Map<string, { listeners: number; speakers: number }>();
  for (const member of memberRows || []) {
    const c = counts.get(member.room_id) || { listeners: 0, speakers: 0 };
    c.listeners += 1;
    if (member.seat_number != null && member.seat_number > 0) c.speakers += 1;
    counts.set(member.room_id, c);
  }

  return unique.map((r: any) => {
    const count = counts.get(r.id) || { listeners: 0, speakers: 0 };
    return toRoom(r, count.listeners, count.speakers, profiles.get(r.created_by) || null);
  });
}

export async function listPeople(limit = 80): Promise<DiscoverProfile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,display_name,username,public_id,avatar_url,verified,role')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []) as DiscoverProfile[];
}

export function filterPeople(rows: DiscoverProfile[], query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(p => `${p.display_name} ${p.username} ${p.public_id}`.toLowerCase().includes(q));
}

export function roomKind(category?: string) {
  const key = String(category || '').toLowerCase();
  if (key.includes('music') || key.includes('sing')) return 'music' as const;
  if (key.includes('game')) return 'games' as const;
  if (key.includes('friend') || key.includes('social')) return 'friends' as const;
  if (key.includes('tech') || key.includes('code')) return 'code' as const;
  if (key.includes('chill')) return 'chill' as const;
  return 'talk' as const;
}
