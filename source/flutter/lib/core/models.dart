typedef Json = Map<String, dynamic>;

class Member {
  final String id, name, role;
  final int publicId;
  final String? avatar, cover, bio, username, country;
  final List<String> languages;
  final bool onboarded;
  const Member({
    required this.id,
    required this.name,
    required this.role,
    required this.publicId,
    this.avatar,
    this.cover,
    this.bio,
    this.username,
    this.country,
    this.languages = const [],
    this.onboarded = false,
  });
  factory Member.fromJson(Json j) => Member(
    id: j['id'] as String,
    name: j['display_name'] as String? ?? 'Member',
    role: j['role'] as String? ?? 'user',
    publicId: (j['public_id'] as num?)?.toInt() ?? 0,
    avatar: j['avatar_url'] as String?,
    cover: j['cover_url'] as String?,
    bio: j['bio'] as String?,
    username: j['username'] as String?,
    country: j['country_code'] as String?,
    languages: (j['languages'] as List? ?? []).whereType<String>().toList(),
    onboarded: j['onboarding_completed'] == true,
  );
  bool get owner => role == 'owner';
  bool get staff => owner || role == 'super_admin';
}

int moderationRank(Member member, String hostId, String roomRole) =>
    {
      'owner': 100,
      'super_admin': 90,
      'admin': 80,
      'moderator': 70,
    }[member.role] ??
    (member.id == hostId
        ? 3
        : ['host', 'cohost', 'moderator'].contains(roomRole)
        ? 2
        : 1);
bool canModerate(
  Member actor,
  Member target,
  String hostId,
  String actorRole,
  String targetRole,
) =>
    actor.id != target.id &&
    moderationRank(actor, hostId, actorRole) >= 2 &&
    moderationRank(actor, hostId, actorRole) >
        moderationRank(target, hostId, targetRole);
String safeFailure(Object error) =>
    'This action could not be completed. Check your connection and try again.';
