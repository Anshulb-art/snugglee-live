// A room visit is independent of Agora voice connectivity. Only a successfully
// loaded membership/cosmetics snapshot may attempt its own entrance.
exports.createRoomEntranceGate = function createRoomEntranceGate() {
  let ticket = 0;
  let active = false;
  let played = false;
  return {
    get ticket() { return ticket; },
    reset() { ticket += 1; active = true; played = false; return ticket; },
    pause() { ticket += 1; active = false; played = false; },
    isCurrent(candidate) { return active && candidate === ticket; },
    tryStart(candidate, ready, variant, start) {
      if (!active || candidate !== ticket || played || !ready || !variant) return false;
      if (!start()) return false;
      played = true;
      return true;
    },
  };
};
