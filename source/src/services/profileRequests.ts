export type ProfileRequestResult<T> = { data: T | null; error: unknown };

// Supabase normally resolves with an error, but a transport can reject too.
// Keep each section independent so one failed collection cannot hide the profile.
export async function captureProfileRequest<T>(
  request: PromiseLike<ProfileRequestResult<T>>,
): Promise<ProfileRequestResult<T>> {
  try {
    return await request;
  } catch (error) {
    return { data: null, error };
  }
}

export type ProfileVisitor = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  username: string;
  public_id: number;
  visited_at?: string;
  visit_count?: number;
  verified?: boolean;
  role?: string;
};

export function readVisitorPage(data: unknown): {
  locked: boolean;
  people: ProfileVisitor[];
} {
  if (!data || typeof data !== "object") throw new Error("Invalid visitor response");
  const result = data as Record<string, unknown>;
  if (typeof result.locked !== "boolean" || !Array.isArray(result.people))
    throw new Error("Invalid visitor response");
  // An entitlement response must never accidentally render identity rows.
  if (result.locked) return { locked: true, people: [] };
  const seen = new Set<string>();
  const people = result.people.filter((row): row is ProfileVisitor => {
    if (!row || typeof row !== "object" || typeof row.id !== "string" || !row.id ||
      typeof row.display_name !== "string") throw new Error("Invalid visitor response");
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
  return { locked: false, people };
}
