import { useCallback, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Friend } from "../friend/FriendSession";

// A local contact is just a shortcut, independent of sessions, human friendships and presence.
const names: readonly Friend[] = ["Mira", "Arin"];
type Contacts = {
  saved: readonly Friend[];
  loading: boolean;
  saving?: Friend;
  error?: "load" | Friend;
};
type Slot = { value: Contacts; listeners: Set<() => void> };
const slots = new Map<string, Slot>();
const initial: Contacts = { saved: [], loading: true };
const key = (owner: string) => "snugglee.ai-friends.v1." + owner;

function publish(slot: Slot, value: Contacts) {
  slot.value = value;
  slot.listeners.forEach((notify) => notify());
}

async function load(owner: string, slot: Slot) {
  publish(slot, initial);
  try {
    const raw = await AsyncStorage.getItem(key(owner));
    const data: unknown = raw ? JSON.parse(raw) : [];
    const saved = names.filter((name) => Array.isArray(data) && data.includes(name));
    publish(slot, { saved, loading: false });
  } catch {
    publish(slot, { ...initial, loading: false, error: "load" });
  }
}

function subscribe(owner: string | undefined, notify: () => void) {
  if (!owner) return () => {};
  let slot = slots.get(owner);
  if (!slot) {
    slot = { value: initial, listeners: new Set() };
    slots.set(owner, slot);
    void load(owner, slot);
  }
  slot.listeners.add(notify);
  return () => {
    slot.listeners.delete(notify);
    // Keep an in-flight write serialized even if navigation remounts the list.
    if (!slot.listeners.size && !slot.value.saving) slots.delete(owner);
  };
}

async function change(owner: string, friend: Friend, add: boolean) {
  const slot = slots.get(owner);
  if (!slot?.listeners.size || !names.includes(friend)) return;
  const { saved, loading, saving, error } = slot.value;
  if (loading || saving || error === "load" || saved.includes(friend) === add) return;
  const next = names.filter((name) => (name === friend ? add : saved.includes(name)));
  publish(slot, { saved, loading: false, saving: friend });
  try {
    if (next.length) await AsyncStorage.setItem(key(owner), JSON.stringify(next));
    else await AsyncStorage.removeItem(key(owner));
    publish(slot, { saved: next, loading: false });
  } catch {
    publish(slot, { saved, loading: false, error: friend });
  } finally {
    if (!slot.listeners.size) slots.delete(owner);
  }
}

export function useAIContacts(owner?: string) {
  const contacts = useSyncExternalStore(
    useCallback((notify: () => void) => subscribe(owner, notify), [owner]),
    () => (owner && slots.get(owner)?.value) || initial,
    () => initial,
  );
  return {
    ...contacts,
    setSaved: (friend: Friend, add: boolean) => {
      if (owner) return change(owner, friend, add);
    },
    retry: () => {
      const slot = owner && slots.get(owner);
      if (slot && slot.value.error === "load") void load(owner, slot);
    },
  };
}
