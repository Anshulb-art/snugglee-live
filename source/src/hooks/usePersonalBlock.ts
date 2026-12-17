import { useEffect, useRef, useState } from "react";
import { readPersonalBlock, setPersonalBlock } from "../services/moderation";
import { publicError } from "../services/publicError";

/** Only the viewer's own block can be changed. Do not infer it from friendship or a missing profile. */
export function usePersonalBlock(actor: string, target?: string) {
  const available = !!actor && !!target && actor !== target;
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [requested, setRequested] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(available);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const generation = useRef(0);
  const pending = useRef(false);

  useEffect(() => {
    const ticket = ++generation.current;
    pending.current = false;
    setSaving(false);
    setLoading(available);
    setRequested(null);
    setBlocked(null);
    setError("");
    if (!available) return;
    void readPersonalBlock(actor, target)
      .then((value) => {
        if (generation.current === ticket) setBlocked(value);
      })
      .catch(() => {
        if (generation.current === ticket)
          setError("Couldn’t check your block list. You can still block this account.");
      })
      .finally(() => {
        if (generation.current === ticket) setLoading(false);
      });
    return () => {
      generation.current++;
    };
  }, [actor, target, available, refresh]);

  const confirm = async () => {
    if (!available || pending.current || loading || requested === null) return;
    const ticket = generation.current;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      await setPersonalBlock(target, requested);
      if (generation.current !== ticket) return;
      setBlocked(requested);
      setRequested(null);
    } catch (e) {
      if (generation.current === ticket)
        setError(publicError(e instanceof Error ? e.message : "Couldn’t change your block list."));
    } finally {
      if (generation.current === ticket) {
        pending.current = false;
        setSaving(false);
      }
    }
  };

  return {
    available,
    blocked,
    requested,
    loading,
    saving,
    error,
    confirm,
    request: () => {
      if (available && !pending.current && !loading) setRequested(!blocked);
    },
    cancel: () => {
      if (!pending.current) setRequested(null);
    },
    retry: () => {
      if (!pending.current) setRefresh((n) => n + 1);
    },
  };
}

export function contactExplanation(block: boolean) {
  return block
    ? "This stops direct messages, mic invitations and direct room replies between you. In shared rooms you can still hear their voice and see general messages. Use Mute for me to silence their voice. Blocking doesn’t send a report."
    : "This removes your block on direct messages. Room audio settings and any reports you’ve sent stay unchanged.";
}
