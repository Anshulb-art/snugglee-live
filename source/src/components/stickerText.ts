import { PIP_MOODS, type PipMood } from "./PipSticker";

// Only a complete, known message triggers local artwork. The fallback stays
// readable in notifications and earlier clients. No attachment or URL is used.
export function stickerText(id: PipMood) {
  return `[Pip sticker · ${id}]`;
}

export function readSticker(body?: string | null) {
  return PIP_MOODS.find(entry => stickerText(entry.id) === body);
}
