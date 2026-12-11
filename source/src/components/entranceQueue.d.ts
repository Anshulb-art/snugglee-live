export type QueuedEntrance<T> = { id: string; actor: T };
export function createEntranceQueue<T>(limit?: number, historyLimit?: number): {
 enqueue(id: string, actor: T): boolean;
 next(): QueuedEntrance<T> | null;
 finish(id: string): boolean;
 clear(): void;
 readonly active: QueuedEntrance<T> | null;
 readonly size: number;
 readonly historySize: number;
};
