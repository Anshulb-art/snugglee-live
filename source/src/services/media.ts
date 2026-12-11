import { File } from "expo-file-system";
/** File.arrayBuffer reads Android content/file URIs without the fetch/Blob upload trap. */
export async function localMediaBytes(
  uri: string,
  limit: number,
): Promise<ArrayBuffer> {
  const file = new File(uri);
  if (!file.exists)
    throw new Error(
      "The selected file is no longer available. Select it again.",
    );
  if (file.size > limit)
    throw new Error(
      "Choose a file smaller than " + Math.floor(limit / 1024 / 1024) + " MB.",
    );
  const bytes = await file.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > limit)
    throw new Error("The selected file is empty or too large.");
  return bytes;
}
