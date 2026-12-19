import { Directory, File, Paths } from "expo-file-system";
import { CryptoDigestAlgorithm, digest } from "expo-crypto";
import { AppState } from "react-native";
import { isWifi, watchWifi } from "./network";
import { readPreferences, subscribePreferences } from "./preferences";
import metadata from "./packs.json";

// A versioned public media CDN. Pack images and audio are checked against
// the bundled catalog before they become visible to any component.
const origin = (process.env.EXPO_PUBLIC_COSMETIC_BASE_URL ??
  "https://snugglee-media-25b534ef.vercel.app/v1/assets").replace(/\/+$/, "");
type Asset = { path: string; bytes: number; sha256: string };
type Pack = { revision: string; files: Asset[] };
const catalog: Record<string, Pack> = metadata;
const limit = 250_000_000;
const spare = 40_000_000;
const pins = new Map<string, number>();
const pendingDeletion = new Set<string>();
const reserved = new Map<string, number>();
type Job = { controller: AbortController; result: Promise<string[] | null>; users: number };
const jobs = new Map<string, Job>();
const known = (id: string) => Object.prototype.hasOwnProperty.call(catalog, id);
const folder = (id: string) => id.replace("/", "_") + "-" + catalog[id].revision;
const idsByFolder = new Map(Object.keys(catalog).map(id => [folder(id), id]));
const root = () => new Directory(Paths.cache, "snugglee-packs-v1");
const dir = (id: string) => new Directory(root(), folder(id));
const total = (id: string) => catalog[id].files.reduce((sum, f) => sum + f.bytes, 0);
const file = (d: Directory, spec: Asset) => new File(d, spec.path.split("/").pop()!);
const marker = (d: Directory) => new File(d, "ready");
const drop = (id: string) => {
  const d = dir(id);
  if (d.exists) d.delete();
  pendingDeletion.delete(id);
};

function ensureRoot() {
  const d = root();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

// A marker is written only after every file in a new revision has passed
// length and SHA-256 checks. Cache files can also be reclaimed by the OS.
function cached(id: string) {
  const d = dir(id);
  const completed = marker(d);
  if (pendingDeletion.has(id) || !completed.exists) return null;
  const files = catalog[id].files.map(spec => file(d, spec));
  if (files.some((f, i) => f.size !== catalog[id].files[i].bytes)) {
    if (!pins.has(id)) drop(id);
    return null;
  }
  completed.write("1");
  return files.map(f => f.uri);
}

function entries() {
  const out: {id:string; bytes:number; used:number}[] = [];
  for (const item of ensureRoot().list()) {
    const id = idsByFolder.get(item.name);
    if (!id) {
      // Only this module owns this directory. Remove obsolete and interrupted
      // revisions, never folders in use by another in-flight operation.
      if (![...reserved.keys()].some(k => item.name === folder(k)+".part")) item.delete();
      continue;
    }
    const used = marker(dir(id)).modificationTime;
    if (used == null) {
      if (!pins.has(id)) drop(id);
      continue;
    }
    out.push({ id, bytes:total(id), used });
  }
  return out.sort((a,b) => a.used - b.used);
}

export async function getCacheUsage() {
  const groups: Record<string, number> = {};
  const packs: Record<string, number> = {};
  let bytes = 0;
  for (const item of entries()) {
    const group = item.id.split("/")[0];
    groups[group] = (groups[group] ?? 0) + item.bytes;
    packs[item.id] = item.bytes;
    bytes += item.bytes;
  }
  return {bytes, limit, groups, packs};
}

// Reserve synchronously before starting I/O so competing requests cannot
// both spend the same free space. Never evict a pack while it is playing.
function reserve(id: string) {
  const need = total(id);
  const outstanding = Array.from(reserved.values()).reduce((a,b) => a + b, 0);
  const old = entries();
  let projected = old.reduce((n,e) => n + e.bytes, need + outstanding);
  if (need > limit) return false;
  for (const item of old) {
    if (projected <= limit && Paths.availableDiskSpace >= need + outstanding + spare) break;
    if (pins.has(item.id) || jobs.has(item.id)) continue;
    drop(item.id);
    projected -= item.bytes;
  }
  if (projected > limit || Paths.availableDiskSpace < need + outstanding + spare) return false;
  reserved.set(id, need);
  return true;
}

export function pinPack(id: string) {
  pins.set(id, (pins.get(id) ?? 0) + 1);
  let live = true;
  return () => {
    if (!live) return;
    live = false;
    const count = (pins.get(id) ?? 1) - 1;
    if (count) { pins.set(id, count); return; }
    pins.delete(id);
    if (pendingDeletion.has(id)) {
      try { drop(id); } catch { /* a future sweep retries */ }
    }
  };
}
async function remove(ids: string[]) {
  const active = ids.map(id => jobs.get(id)).filter((job): job is Job => !!job);
  for (const job of active) job.controller.abort();
  for (const id of ids) {
    if (pins.has(id)) pendingDeletion.add(id);
    else drop(id);
  }
  await Promise.all(active.map(job => job.result));
}
export async function removePack(id: string) {
  if (known(id)) await remove([id]);
}
export async function clearCosmeticCache() {
  const ids = new Set([...jobs.keys(), ...entries().map(item => item.id)]);
  await remove([...ids]);
}

// Bound parallel network and decode work. Reserve a chance for new music
// and scenery between sheets of long animations.
let transfers = 0;
const queue: Array<() => void> = [];
async function transfer(controller: AbortController, destination: Directory, spec: Asset) {
  if (transfers >= 2) await new Promise<void>(resume => queue.push(resume));
  else transfers++;
  const {signal} = controller;
  const stop = () => controller.abort();
  const timer = setTimeout(stop, 25000);
  try {
    if (signal.aborted) throw Error("Cancelled");
    const result = await File.downloadFileAsync(origin + "/" + spec.path, file(destination, spec), {
      signal,
      onProgress: event => { if (event.bytesWritten > spec.bytes) stop(); },
    });
    if (signal.aborted || result.size !== spec.bytes) throw Error("Wrong file length");
    const hash = new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, await result.bytes()));
    const hex = Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
    if (hex !== spec.sha256) throw Error("Invalid media");
  } finally {
    clearTimeout(timer);
    const next = queue.shift();
    if (next) next();
    else transfers--;
  }
}

async function acquire(id: string, controller: AbortController) {
  const {signal} = controller;
  if (signal.aborted || pendingDeletion.has(id)) return null;
  const hit = cached(id);
  if (hit) return hit;
  if (!/^https:\/\/[^\s?#]+$/.test(origin)) return null;
  const prefs = await readPreferences();
  if (signal.aborted || prefs.dataSaver || AppState.currentState !== "active") return null;
  const stop = () => controller.abort();
  const unwatch = prefs.wifiOnly ? watchWifi(stop) : () => {};
  const unsubscribe = subscribePreferences(() => {
    void readPreferences().then(next => {
      if (next.dataSaver || (next.wifiOnly && !prefs.wifiOnly)) stop();
    });
  });
  const app = AppState.addEventListener("change", state => { if (state !== "active") stop(); });
  const staging = new Directory(root(), folder(id) + ".part");
  try {
    if (prefs.wifiOnly && !await isWifi()) return null;
    if (signal.aborted || !reserve(id)) return null;
    if (staging.exists) staging.delete();
    staging.create();
    for (const spec of catalog[id].files) {
      if (signal.aborted) return null;
      await transfer(controller, staging, spec);
    }
    if (signal.aborted || pendingDeletion.has(id)) return null;
    marker(staging).write("1");
    const target = dir(id);
    if (target.exists) target.delete();
    staging.moveSync(target);
    return cached(id);
  } finally {
    unsubscribe();
    unwatch();
    app.remove();
    reserved.delete(id);
    // Expo updates the moved Directory object's URI. Never delete that object.
    const partial = new Directory(root(), folder(id) + ".part");
    if (partial.exists) partial.delete();
  }
}

export function loadPack(id: string, signal: AbortSignal): Promise<string[] | null> {
  if (!known(id) || signal.aborted || pendingDeletion.has(id)) return Promise.resolve(null);
  let job = jobs.get(id);
  if (job?.controller.signal.aborted) return job.result.then(() => loadPack(id, signal));
  if (!job) {
    const controller = new AbortController();
    const result = acquire(id, controller).catch(() => null).finally(() => jobs.delete(id));
    job = {controller, result, users:0};
    jobs.set(id, job);
  }
  const task = job;
  task.users++;
  return new Promise(resolve => {
    let finished = false;
    const done = (files: string[] | null) => {
      if (finished) return;
      finished = true;
      signal.removeEventListener("abort", cancel);
      task.users--;
      resolve(task.controller.signal.aborted ? null : files);
    };
    const cancel = () => {
      done(null);
      if (!task.users) task.controller.abort();
    };
    signal.addEventListener("abort", cancel);
    void task.result.then(done);
  });
}
export async function downloadPack(id: string, signal: AbortSignal) {
  return !!(await loadPack(id, signal));
}
