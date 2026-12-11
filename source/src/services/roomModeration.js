// Display permissions mirror the server. The RPC always rechecks current roles.
function moderationRank(user, creatorId) {
  const platform = { owner: 100, super_admin: 90 };
  return (
    platform[user.platformRole] ||
    (user.id === creatorId
      ? 3
      : ["host", "cohost", "moderator"].includes(user.roomRole)
        ? 2
        : 1)
  );
}
function memberPermissions(actor, target, creatorId) {
  const a = moderationRank(actor, creatorId),
    b = moderationRank(target, creatorId);
  const moderate = actor.id !== target.id && a >= 2 && a > b && !["owner", "super_admin"].includes(target.platformRole);
  return {
    moderate,
    blockRoom: moderate && actor.id === creatorId,
    manageAdmin: moderate && a >= 3 && target.id !== creatorId,
    personalBlock: actor.id !== target.id,
  };
}
const MODERATION_TIMERS = [
  { label: "5 minutes", minutes: 5 },
  { label: "30 minutes", minutes: 30 },
  { label: "24 hours", minutes: 1440 },
  { label: "7 days", minutes: 10080 },
  { label: "30 days", minutes: 43200 },
];
module.exports = { moderationRank, memberPermissions, MODERATION_TIMERS };
