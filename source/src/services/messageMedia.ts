import { randomUUID } from "expo-crypto";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { localMediaBytes } from "./media";
import { supabase } from "./supabase";

const BUCKET = "message-media";
const MAX_BYTES = 50 * 1024 * 1024;
const SIGN_SECONDS = 3600;
const UNCONFIRMED = "Couldn’t confirm delivery. Check the conversation before trying again.";
type Input = {
  conversationId: string;
  userId: string;
  uri: string;
  name: string;
  mimeType: string;
  size?: number | null;
  durationMs?: number;
  peaks?: string;
  type: "image" | "video" | "audio";
};
type Attachment = {
  id: string;
  sender_id: string;
  conversation_id: string;
  message_type: Input["type"];
  media_url: string;
  media_mime_type: string;
  media_name: string;
  media_size_bytes: number;
  voice_duration_ms?: number;
  voice_peaks?: string;
};

class AttachmentError extends Error {}

export function attachmentErrorMessage(error: unknown): string {
  return error instanceof AttachmentError
    ? error.message
    : "Couldn’t send the attachment. Check your connection and try again.";
}

// Android's picker may compress an image to JPEG but preserve a HEIC
// filename/MIME. Use the actual container for both Storage and playback.
function identify(body: ArrayBuffer, type: Input["type"]): keyof typeof extensions | "convert" {
  const b = new Uint8Array(body, 0, Math.min(body.byteLength, 32));
  const tag = (start: number, end: number) => String.fromCharCode(...b.slice(start, end));
  const box = tag(4, 8),
    brand = tag(8, 12);
  if (type === "image") {
    if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
    if (b[0] === 137 && tag(1, 4) === "PNG") return "image/png";
    if (tag(0, 4) === "RIFF" && brand === "WEBP") return "image/webp";
    if (box === "ftyp" && /^(heic|heix|hevc|hevx|heif|mif1|msf1|avif|avis)$/.test(brand)) return "convert";
    throw new AttachmentError("Choose a JPEG, PNG, WebP or compatible HEIC photo.");
  }
  if (type === "video") {
    if ((brand === "qt  " && box === "ftyp") || ["moov", "wide", "mdat"].includes(box))
      return "video/quicktime";
    if (box === "ftyp" && /^(iso.|mp4.|avc1|M4V |dash|MSNV|3g[ep].)$/.test(brand)) return "video/mp4";
    throw new AttachmentError("Choose a video in MP4 or MOV format.");
  }
  if (box === "ftyp" && /^(M4A |M4B |iso.|mp4.|dash|3g[ep].)$/.test(brand)) return "audio/mp4";
  if (tag(0, 4) === "RIFF" && brand === "WAVE") return "audio/wav";
  if (tag(0, 4) === "OggS") return "audio/ogg";
  if (tag(0, 3) === "ID3" || (b[0] === 255 && (b[1] & 0xe6) === 0xe2)) return "audio/mpeg";
  throw new AttachmentError("Choose an M4A, MP3, WAV or Ogg audio file.");
}

const extensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/quicktime": "mov",
  "video/mp4": "mp4",
  "audio/mp4": "m4a",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
};

async function jpegCopy(uri: string) {
  const editor = ImageManipulator.manipulate(uri);
  try {
    const rendered = await editor.renderAsync();
    try {
      const copy = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
      try {
        return await localMediaBytes(copy.uri, MAX_BYTES);
      } finally {
        if (copy.uri !== uri) {
          try {
            new File(copy.uri).delete();
          } catch {
            /* OS cache cleanup remains available. */
          }
        }
      }
    } finally {
      rendered.release();
    }
  } catch {
    throw new AttachmentError("Can’t prepare this photo. Try a smaller JPEG or PNG.");
  } finally {
    editor.release();
  }
}

async function prepare(input: Input) {
  if ((input.size ?? 0) > MAX_BYTES) throw new AttachmentError("Choose a file up to 50 MB.");
  let body: ArrayBuffer;
  try {
    body = await localMediaBytes(input.uri, MAX_BYTES);
  } catch {
    throw new AttachmentError("Choose the file again. It must be available on this device and up to 50 MB.");
  }
  let mime = identify(body, input.type);
  if (mime === "convert") {
    body = await jpegCopy(input.uri);
    mime = identify(body, "image");
    if (mime !== "image/jpeg") throw new AttachmentError("Couldn’t convert this photo to JPEG.");
  }
  const id = randomUUID();
  const ext = extensions[mime];
  const name =
    input.type === "image"
      ? "Photo"
      : input.type === "video"
        ? "Video"
        : /^voice[ _-]?note/i.test(input.name)
          ? "Voice note"
          : "Audio";
  const row: Attachment = {
    id,
    sender_id: input.userId,
    conversation_id: input.conversationId,
    message_type: input.type,
    media_url: input.userId + "/" + input.conversationId + "/" + id + "." + ext,
    media_mime_type: mime,
    media_name: name + "." + ext,
    media_size_bytes: body.byteLength,
  };
  if (
    name === "Voice note" &&
    input.durationMs &&
    Number.isInteger(input.durationMs) &&
    input.durationMs >= 1000 &&
    input.durationMs <= 120000
  ) {
    row.voice_duration_ms = input.durationMs;
    if (input.peaks && /^[0-9a-f]{24}$/.test(input.peaks)) row.voice_peaks = input.peaks;
  }
  return { body, row };
}

// Retry an indeterminate database insert with the same primary key and object.
// Never delete a file after a timeout that may have followed a committed insert.
const inFlight = new Map<string, Promise<string>>();
const uncertain = new Map<string, Attachment>();

async function delivered(row: Attachment): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("direct_messages")
      .select("id")
      .eq("id", row.id)
      .eq("conversation_id", row.conversation_id)
      .eq("sender_id", row.sender_id)
      .eq("media_url", row.media_url)
      .is("deleted_at", null)
      .maybeSingle();
    return !error && data?.id === row.id;
  } catch {
    return false;
  }
}

async function send(input: Input, key: string): Promise<string> {
  const bucket = supabase.storage.from(BUCKET);
  const retry = uncertain.get(key);
  let row: Attachment;
  if (retry) {
    row = retry;
    if (await delivered(retry)) {
      uncertain.delete(key);
      return row.media_url;
    }
  } else {
    const prepared = await prepare(input);
    row = prepared.row;
    const { error } = await bucket.upload(row.media_url, prepared.body, {
      contentType: row.media_mime_type,
      upsert: false,
    });
    if (error)
      throw new AttachmentError("Upload failed. Check your connection and chat access, then try again.");
  }

  let status = 0;
  try {
    const result = await supabase.from("direct_messages").insert(row);
    if (!result.error) {
      uncertain.delete(key);
      return row.media_url;
    }
    status = result.status;
  } catch {
    /* Transport failures may arrive after a commit. */
  }
  if (!retry && [400, 401, 403, 404, 413, 422].includes(status)) {
    try {
      await bucket.remove([row.media_url]);
    } catch {
      /* Preserve the original send error. */
    }
    throw new AttachmentError("Couldn’t send. Check you still have access to this conversation.");
  }
  if (await delivered(row)) {
    uncertain.delete(key);
    return row.media_url;
  }
  if (!retry && uncertain.size >= 24) uncertain.delete(uncertain.keys().next().value!);
  uncertain.set(key, row);
  throw new AttachmentError(UNCONFIRMED);
}

export function uploadMessageAttachment(input: Input): Promise<string> {
  const key = JSON.stringify([input.userId, input.conversationId, input.type, input.uri, input.size]);
  const existing = inFlight.get(key);
  if (existing) return existing;
  const request = send(input, key).finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

// A failed or withdrawn attachment must not blank out an entire chat.
export async function createMessageMediaUrls(paths: string[]): Promise<Record<string, string>> {
  const urls: Record<string, string> = Object.create(null);
  const keys = [...new Set(paths.filter((path) => !!path && path.split("/").length === 3))];
  const bucket = supabase.storage.from(BUCKET);
  for (let i = 0; i < keys.length; i += 50) {
    const group = keys.slice(i, i + 50);
    try {
      const { data, error } = await bucket.createSignedUrls(group, SIGN_SECONDS);
      if (error) continue;
      for (const item of data ?? []) {
        if (!item.error && item.path && group.includes(item.path) && item.signedUrl) {
          urls[item.path] = item.signedUrl;
        }
      }
    } catch {
      /* A manual retry signs just the selected item. */
    }
  }
  return urls;
}

export async function createMessageMediaUrl(path: string) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGN_SECONDS);
  if (error || !data?.signedUrl) throw new AttachmentError("This attachment is unavailable.");
  return data.signedUrl;
}
