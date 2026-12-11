/** Only display mapping; authorization always uses the stable JWT subject. */
export function liveKitPublicId(participant: { metadata?: string; identity: string }): number | null {
  try {
    const id = JSON.parse(participant.metadata || '{}').publicId;
    return Number.isSafeInteger(id) && id > 0 && id <= 4294967295 ? id : null;
  } catch { return null; }
}
