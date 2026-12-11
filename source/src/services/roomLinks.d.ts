export type PendingRoomLink = { publicId: string; openKey: string; createdAt: number };
export function roomLink(publicId: string | number): string;
export function parseRoomLink(value: string): { publicId: string } | null;
export function roomLinkInText(value: string): { publicId: string } | null;
export function shareMessage(room: { publicId: string; name: string; hostName: string }): string;
export function createPendingRoomLinkStore(storage: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void> }, newId: () => string): {
 restore(): Promise<PendingRoomLink | null>; capture(url: string): boolean; consume(key: string): Promise<void>;
 subscribe(fn: (value: PendingRoomLink | null) => void): () => void; readonly pending: PendingRoomLink | null; readonly initialized: boolean;
};
