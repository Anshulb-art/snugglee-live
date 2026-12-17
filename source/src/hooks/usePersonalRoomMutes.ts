import { useCallback, useEffect, useRef, useState } from "react";

/** Playback preferences follow the room session, including a minimized room or a reconnect. */
export function usePersonalRoomMutes(
  roomId: string | undefined,
  apply: (next: ReadonlyMap<string, number>, userId: string) => void,
) {
  const mutedPeople = useRef<ReadonlyMap<string, number>>(new Map());
  const room = useRef(roomId);
  const [personallyMuted, setPersonallyMuted] = useState(mutedPeople.current);
  useEffect(() => {
    if (room.current !== roomId) {
      room.current = roomId;
      mutedPeople.current = new Map();
      setPersonallyMuted(mutedPeople.current);
    }
  }, [roomId]);

  const setPersonMuted = useCallback(
    (userId: string, publicId: number, muted: boolean) => {
      if (!roomId || room.current !== roomId || !userId)
        throw new Error("Open this member in the current room and try again.");
      const next = new Map(mutedPeople.current);
      if (muted) next.set(userId, publicId);
      else next.delete(userId);

      // Update the visible state only after the engine accepts this playback change.
      apply(next, userId);
      mutedPeople.current = next;
      setPersonallyMuted(next);
    },
    [roomId, apply],
  );

  return { personallyMuted, setPersonMuted, mutedPeople };
}
