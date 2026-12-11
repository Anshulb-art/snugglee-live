# Snugglee role hierarchy — 3.8.15

Owner > Super Admin > platform Admin > platform Moderator > room creator (Host) > assigned room administrator > normal member.

- Owner public ID 1000 remains the only unlimited-system-spend account.
- Exactly two assignable super-admin slots. Owner → Admin control center → Staff positions → assign an existing user; revoke or replace later. No shared passwords or pre-created friend accounts.
- Super admins retain their existing public ID. Normal IDs begin at 10501; the server controls allocation.
- Room hosts can edit their room name/photo, assign room administrators, and moderate lower-ranked room participants.
- Room administrators can mute, request unmute, and kick ordinary participants. They cannot moderate the host, peers or platform staff.
- Nobody of a lower rank can kick, mute or room-ban the owner/super admins. Unmute never bypasses a participant's microphone consent or Android permission.
- Any user may personally block or report another account, including staff. This prevents personal contact or submits a review; it does not remove the staff account's authority or give a user room-ban power.
- Owner and super admins may listen invisibly, subject to audited server restrictions. They must become visible before speaking, chatting or other public interactions.
- Only owner may authorize payouts or assign the two super-admin slots. Real-money billing and payouts remain disabled until configured and verified.
