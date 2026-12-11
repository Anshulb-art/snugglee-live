import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { liveAction } from "./api";

type CreatedRoomBackgroundOptions = {
  requested: boolean;
  roomId: string;
  userId: string;
  hostId?: string;
  admitted: boolean;
  backgroundUrl?: string | null;
  onComplete: () => void;
  refresh: () => Promise<unknown>;
};

type ResetScope = {
  active: boolean;
  inflight: boolean;
  confirmed: boolean;
  completed: boolean;
  error: string;
};

/** A recreated room keeps its identity; clear its previous photo only as its admitted host. */
export function useCreatedRoomBackground({
  requested,
  roomId,
  userId,
  hostId,
  admitted,
  backgroundUrl,
  onComplete,
  refresh,
}: CreatedRoomBackgroundOptions): {
  preparing: boolean;
  error: string;
  retry: () => void;
} {
  const callbacks = useRef({ onComplete, refresh });
  const [revision, setRevision] = useState(0);
  // A separate record per destination invalidates old async work. Keeping the
  // record across effect replay also prevents a duplicate settings request.
  const scope = useMemo<ResetScope>(() => ({
    active: false,
    inflight: false,
    confirmed: false,
    completed: false,
    error: "",
  }), [roomId, userId, requested]);
  const eligible = requested && !!roomId && !!userId && admitted && userId === hostId;

  useEffect(() => {
    callbacks.current = { onComplete, refresh };
  }, [onComplete, refresh]);

  useEffect(() => {
    scope.active = true;
    return () => { scope.active = false; };
  }, [scope]);

  useEffect(() => {
    if (!eligible || !scope.active || scope.completed || scope.inflight) return;
    // A fresh snapshot can confirm the photo was already removed, including
    // when a previous request succeeded but its response was lost.
    if (scope.confirmed || !backgroundUrl) {
      scope.completed = true;
      scope.error = "";
      setRevision(value => value + 1);
      const current = callbacks.current;
      current.onComplete();
      if (scope.confirmed) {
        // Refresh is a read after a confirmed write; its failure must never
        // retry that write or present the completed reset as a failed one.
        void Promise.resolve().then(() => current.refresh()).catch(() => {});
      }
      return;
    }
    if (scope.error) return;
    scope.inflight = true;
    void (async () => {
      try {
        await liveAction(roomId, "settings", { background: "" });
        if (scope.active) scope.confirmed = true;
      } catch (error: unknown) {
        if (scope.active) {
          scope.error = error instanceof Error && error.message
            ? error.message
            : "Your room background could not be updated. Please try again.";
        }
      } finally {
        scope.inflight = false;
        if (scope.active) setRevision(value => value + 1);
      }
    })();
  }, [scope, eligible, roomId, backgroundUrl, revision]);

  const retry = useCallback(() => {
    if (!scope.active || scope.inflight || scope.completed) return;
    scope.error = "";
    setRevision(value => value + 1);
  }, [scope]);

  const waitingForHost = requested && !!roomId && !!userId && (!hostId || hostId === userId);
  return {
    preparing: waitingForHost && !scope.completed && !scope.error,
    error: requested ? scope.error : "",
    retry,
  };
}
