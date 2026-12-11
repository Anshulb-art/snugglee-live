**BUILD**

Rebuild the current Snugglee Live Voice Room from the ground
up.

The existing room should NOT simply be visually patched.
Redesign its UI, interaction model, permissions, microphone/seat management,
moderation, reactions, room persistence, user cards, animations and real-time
state management.

**PRODUCT REFERENCES**

Use these apps as product/UX references:

- Cuddle      Live
- ViYa
- WePlay

Study the way mature social voice-chat apps organize:

- microphone      seats
- host/admin      controls
- audience      members
- room      header
- room      information
- user      profile cards
- gifts
- reactions
- chat
- moderation
- invitations
- online      indicators
- room      announcements
- join      notifications
- speaking      animations
- menus      and bottom sheets

DO NOT blindly clone copyrighted graphics, icons,
illustrations, animations or proprietary branding.

Create an ORIGINAL Snugglee implementation that feels
equally polished or better.

The target experience is:

PREMIUM + SOCIAL + IMMERSIVE + CLEAN + MODERN

It must NOT look like a children's app.

---

**1. ROOM MUST REMAIN LIVE**

A live room is a persistent real-time session.

If the host or another participant:

- navigates      to another Snugglee screen
- opens      a profile
- opens      messages
- browses      Discover
- visits      the store
- minimizes      the app
- temporarily      backgrounds the app

the user should NOT automatically leave the room.

Keep the room session alive where technically permitted by
the operating system.

Show a persistent compact "Live Room"
mini-player/bar inside Snugglee while the user is elsewhere in the app.

Example:

[room avatar] Late Night Lounge

🎙 8 on mic • 👥 126

[Return]

Tapping it returns immediately to the active room.

Explicit actions must exist for:

- Leave      Room
- End      Room

Only the host can END the room.

Leaving and ending are NOT the same operation.

If the host temporarily navigates away from the room screen,
the room must continue.

---

**2. PREMIUM ROOM HEADER**

Redesign the top section.

LEFT:

Room cover/avatar

Room name

Room ID

Host identity

Room category/status

CENTER/RIGHT:

Live audience count

Follow room/host

Share

More •••

The header should be compact and elegant instead of
consuming excessive screen space.

Host/admin users should have additional management controls
available through the room menu.

---

**3. EDIT ROOM**

Host should be able to edit the active room without ending
it.

Host controls:

- Change      room name
- Change      room picture
- Change      room background/theme
- Edit      announcement
- Edit      description
- Change      room category
- Change      room language
- Set      room privacy
- Set      room password
- Enable/disable      seat requests
- Enable/disable      free mic joining
- Enable/disable      reactions
- Enable/disable      gifts
- Enable/disable      games
- Enable/disable      room music

Changes should propagate to everyone in the room in real
time.

---

**4. MICROPHONE / SEAT SYSTEM**

Implement a proper real-time mic-seat system.

Each seat needs independent states:

- empty
- occupied
- speaking
- self-muted
- admin-muted
- locked
- invited
- requested
- disconnected/reconnecting

Do NOT use one generic mute boolean for everything.

Each occupied seat should show:

Avatar

Avatar frame

Username

User level

Role indicator

Gender indicator where enabled

Mute state

Speaking animation

Gift/achievement effects when appropriate

Host should have a premium HOST badge/crown.

Admins should have an ADMIN badge.

---

**5. SPEAKING EFFECT**

When someone speaks, their seat should react smoothly to
actual audio level.

Use:

- animated      avatar ring
- subtle      waveform/pulse
- glow      intensity based on voice volume

Do NOT use excessive flashing.

The result should feel similar to a premium voice-chat
application.

---

**6. SELF-MUTE MUST WORK FOR HOST AND ADMINS**

Fix the current admin behaviour.

Host and admins MUST be able to:

Tap microphone → mute themselves

Tap again → unmute themselves

Being an admin must NOT prevent self-unmuting.

Maintain separate state for:

selfMute

and

moderatorMute

If a user was forcibly muted by moderation, they should not
bypass that state merely by pressing their own microphone button.

---

**7. INVITE USER TO MIC**

Host and admins should be able to invite audience members
onto an available microphone.

Tap user → user action card → "Invite to Mic"

Recipient receives:

"Anshul invited you to Mic 4"

[Decline] [Accept]

If accepted:

- assign      seat
- initialize      audio
- update      room state
- notify      room appropriately

If rejected, no seat change occurs.

Prevent duplicate invitations.

Invitations should automatically expire.

---

**8. MIC REQUEST SYSTEM**

Audience users should be able to tap:

Request Mic

The host/admin receives a request queue.

Example:

MIC REQUESTS (3)

Alex — Level 28

[Accept] [Decline]

Sara — Level 41

[Accept] [Decline]

Host/admin can assign an available seat.

Users should also be able to cancel their own request.

---

**9. USER PROFILE ACTION SHEET**

Tapping ANY avatar or username inside the room should open a
polished user card rather than immediately navigating away.

Show:

Avatar

Avatar frame

Nickname

Unique ID

Gender indicator

Country

User level

Host level

Gifter/wealth level

VIP

Aristocracy status

Family

Badges

Relationship/CP where applicable

Follow status

Friend status

Gift button

Profile button

Message button

Relevant moderation controls

The controls shown MUST depend on the viewer's permissions.

---

**10. HOST MODERATION**

When HOST taps another user's profile, provide:

Invite to Mic

Move Mic

Remove from Mic

Mute

Unmute

Kick from Room

Block from Room

Report

View Profile

Add/Remove Friend

Message

Send Gift

Block from Room is HOST ONLY.

Admins must NEVER receive host-only blocking privileges.

---

**11. ADMIN MODERATION**

Admins can:

Invite to Mic

Move Mic

Remove from Mic

Mute

Unmute

Kick from Room

Report

View Profile

Admins CANNOT permanently block users from the room.

Admins cannot moderate the host.

Admins should not be able to perform actions on users with
higher moderation authority unless explicitly allowed by the permission
hierarchy.

---

**12. TEMPORARY MODERATION DURATION**

For Kick and moderator Mute actions, display a duration
selector:

5 minutes

30 minutes

24 hours

7 days

30 days

Example:

Mute Alex

○ 5 minutes

○ 30 minutes

○ 24 hours

○ 7 days

○ 30 days

[Cancel] [Mute]

Do the equivalent for Kick.

Do NOT implement these as cosmetic timers.

Persist them server-side.

Example conceptual structure:

room\_moderation\_actions

room\_id

target\_user\_id

action\_type

created\_by

created\_at

expires\_at

reason

active

When a kicked user attempts to return, check the active
restriction.

Show:

"You cannot join this room until 21:35."

Expired restrictions must automatically stop applying.

---

**13. HOST-ONLY ROOM BLOCK**

Room Block is stronger than Kick.

Only the room host can block someone.

Host profile action:

Block from Room

Confirmation:

"Block Alex from this room?"

Explain that the person cannot rejoin until the host removes
the block.

[Cancel]

[Block]

Maintain a Room Block List accessible to the host.

Host can later unblock users.

This is different from personal account blocking.

---

**14. MODERATION HISTORY**

Host should have:

Room Settings → Moderation → Action History

Show:

User

Action

Moderator

Duration

Reason

Timestamp

Status

Example:

Alex

Kicked • 24 hours

by Admin Sara

18 Sep • 20:41

This makes moderation auditable.

---

**15. JOIN EVENTS**

When somebody enters:

Do NOT spam the normal conversation with huge repetitive
system messages.

Use a subtle temporary event:

"✨ Alex joined the room"

For VIP/Aristocracy/entrance-effect users, their equipped
entrance animation can play.

Ordinary join notifications should fade automatically.

Important joins can appear slightly more prominently.

The event system should support:

joined room

left room

joined mic

left mic

became admin

followed host

major gift

VIP entrance

Keep these visually distinct from normal human chat.

---

**16. HEART / LIKE SYSTEM — FIX COMPLETELY**

The existing heart button must NOT generate repeated chat
text.

REMOVE behaviour such as:

"Anshul sent a heart"

"Anshul liked the room"

repeated inside the chat feed.

Hearts are visual reactions, NOT ordinary chat messages.

When the heart button is tapped:

Generate floating hearts from the reaction button.

Each tap increases the reaction intensity.

Example:

Tap 1 → 1 heart

Rapid taps → multiple hearts

Continue tapping → increasingly rich heart burst

Use multiple:

- heart      sizes
- trajectories
- rotations
- opacity      levels
- velocities

Hearts float upward and fade naturally.

Do NOT move the entire room layout.

Do NOT block buttons.

Do NOT create one React component tree per heart
indefinitely.

Use a controlled animation pool/buffer.

Aggregate reaction count separately.

For example:

❤️ 1.2K

The reaction system must remain smooth even when many users
tap simultaneously.

---

**17. CHAT FEED**

Redesign the room chat.

Messages should be compact and easy to scan.

Example:

[LV.38] 👩 Sara: anyone playing
tonight?

[VIP] [LV.61] 👨 Alex: let's go 🔥

Badges should appear elegantly before usernames.

Support:

- normal      messages
- emojis
- mentions
- replies
- translation
- gifts
- system      notices

Do not let badges consume most of the horizontal space.

Long messages wrap naturally.

---

**18. GENDER DISPLAY**

After gender selection, gender should be visually
represented consistently across Snugglee.

Supported values:

Male

Female

Non-binary / Other

Prefer not to say

If gender visibility is disabled:

DO NOT expose it publicly.

For users who choose to show gender, use subtle profile
accents/icons.

Example concept:

Male → blue accent

Female → pink accent

Other → neutral/purple accent

Do NOT recolor the entire profile.

Gender styling may appear in:

- profile      card
- room      user card
- mic      seat
- followers/following
- friends
- messages

but should remain subtle.

---

**19. AUDIENCE / VISITOR PANEL**

Add a polished room audience panel.

Tabs can include:

Audience

On Mic

Admins

Host sees full room-management controls.

Users should display:

Avatar

Frame

Name

Level

VIP

Gender indicator if visible

Online status

Role

Host/admin tapping a user opens the corresponding moderation
action card.

---

**20. ROOM ADMIN MANAGEMENT**

Host can:

Add Admin

Remove Admin

View Admin List

Admins should receive immediate permission updates without
leaving/rejoining the room.

Display:

"⭐ Sara is now a room admin"

as a subtle system event.

---

**21. ROOM CONTROL PANEL**

The bottom control area should be redesigned.

Do NOT show a giant collection of childish colorful circles.

Create a premium action bar.

Primary controls:

🎙 Mic

💬 Message

🎁 Gift

❤️ Like

⋯ More

The More panel can contain:

Games

Music

Invite

Share

Room Info

Members

Mic Requests

Settings

Report

Leave Room

Host additionally gets:

Edit Room

Admin Management

Moderation

Room Block List

End Room

---

**22. LEAVE VS END ROOM**

Audience:

Leave Room

Admin:

Leave Room

Host:

Leave Room

End Room

If the host leaves the visible room screen but remains
inside Snugglee, do NOT end the room.

If host explicitly chooses End Room:

Show confirmation:

"End this live room for everyone?"

[Cancel]

[End Room]

Never terminate the room accidentally because the user
pressed Android Back.

---

**23. ANDROID BACK BUTTON**

Back button while inside room:

Return to previous Snugglee page while keeping room active.

Show persistent room mini-player.

Back button should NOT:

end room

disconnect audio immediately

destroy room state

unless the user explicitly chooses Leave Room.

---

**24. CONNECTION RECOVERY**

Voice rooms must tolerate temporary network problems.

States:

Connected

Poor Connection

Reconnecting

Disconnected

If connection temporarily drops:

Do not immediately remove the person.

Show:

"Reconnecting…"

Attempt reconnection.

Restore:

room

seat

mute state

role

chat

user state

where appropriate.

---

**25. PREMIUM VISUAL DIRECTION**

The existing room looks too childish.

Replace the visual language.

Use:

- sophisticated      dark/light surfaces
- translucent      overlays where appropriate
- restrained      gradients
- strong      typography hierarchy
- consistent      icon sizes
- clean      spacing
- subtle      depth
- premium      avatar frames
- polished      mic seats
- elegant      animation
- high-quality      bottom sheets

Avoid:

- oversized      emojis
- random      bright gradients everywhere
- excessive      glow
- giant      buttons
- cheap      gaming aesthetics
- excessive      text labels
- unnecessary      cards
- excessive      borders
- visual      clutter

Cuddle Live, ViYa and WePlay should be quality references,
but Snugglee must develop its own recognizable design language.

---

**26. REAL-TIME ARCHITECTURE**

Do NOT implement these features only locally.

Room state must synchronize across users.

Real-time events should include:

ROOM\_UPDATED

USER\_JOINED

USER\_LEFT

SEAT\_REQUESTED

SEAT\_INVITED

SEAT\_ACCEPTED

SEAT\_REJECTED

SEAT\_OCCUPIED

SEAT\_LEFT

SEAT\_MOVED

SEAT\_LOCKED

SEAT\_UNLOCKED

USER\_SELF\_MUTED

USER\_SELF\_UNMUTED

USER\_MOD\_MUTED

USER\_MOD\_UNMUTED

USER\_KICKED

USER\_ROOM\_BLOCKED

USER\_ROOM\_UNBLOCKED

ADMIN\_ADDED

ADMIN\_REMOVED

MESSAGE\_SENT

REACTION\_SENT

GIFT\_SENT

ROOM\_ENDED

Do not rely on UI state as the source of truth.

Backend room state is authoritative.

---

**27. PERMISSION MATRIX**

Implement a centralized permission system.

HOST:

Full room authority.

ADMIN:

Room moderation authority except host-only operations.

MIC USER:

Can manage their own mic and interaction state.

AUDIENCE:

Standard interaction privileges.

Example:

                
HOST   ADMIN   USER

Self mute/unmute YES YES YES

Invite to mic YES YES NO

Accept mic requests YES YES NO

Move users YES YES NO

Force mute YES YES NO

Kick user YES YES NO

Add admin YES NO NO

Remove admin YES NO NO

Edit room YES NO NO

Room block YES NO NO

End room YES NO NO

All permissions MUST also be validated server-side.

Hiding a UI button is NOT security.

---

**28. PROFILE INTERACTION**

Clicking a person's avatar must never be a dead action.

Every:

- mic      avatar
- chat      username
- audience      avatar
- gift      sender
- join      notification avatar

should resolve to the same reusable User Quick Profile
component.

This creates consistent behaviour throughout the room.

---

**29. PERFORMANCE**

The room must remain smooth with:

- large      audiences
- rapid      hearts
- chat      activity
- gifts
- entrance      animations
- several      simultaneous speakers

Optimize rendering.

Do NOT rerender the entire room every time:

- one      heart is sent
- someone      speaks
- one      chat message arrives
- one      seat changes

Separate state into appropriate stores/components.

Use memoization/selective subscriptions where applicable.

---

**30. ACCESSIBILITY / TOUCH TARGETS**

All interactive controls need reliable touch targets.

Icons must have tooltips/accessibility labels.

Maintain readable contrast.

Don't make important actions dependent entirely on colour.

Dangerous actions such as:

Kick

Block

End Room

Remove Admin

require appropriate confirmation.

---

**31. DO NOT CREATE FAKE FUNCTIONALITY**

This requirement is critical.

Do NOT add buttons that merely display:

"Coming soon"

or

"Feature activated"

when nothing actually happens.

If a button is implemented, wire the entire flow:

UI

→ permission check

→ backend request

→ database/state update

→ realtime event

→ receiving-client update

→ error handling

→ persistence where required.

The room should behave as a real production voice-room
product.

---

**32. REQUIRED REUSABLE COMPONENTS**

Refactor the room into maintainable components such as:

LiveRoomScreen

RoomHeader

RoomMiniPlayer

MicSeatGrid

MicSeat

SpeakingIndicator

RoomChat

ChatMessage

RoomReactionLayer

GiftOverlay

AudiencePanel

MicRequestPanel

UserQuickProfile

ModerationSheet

ModerationDurationSheet

RoomSettingsSheet

RoomAdminPanel

RoomBlockList

RoomMoreMenu

RoomConnectionIndicator

RoomJoinEvent

RoomActionBar

Do NOT keep the entire room inside one enormous component.

---

**33. REQUIRED BACKEND ENTITIES**

Review the existing schema first and reuse existing tables
where appropriate.

The system conceptually needs support for:

rooms

room\_members

room\_seats

room\_admins

room\_mic\_requests

room\_mic\_invites

room\_moderation\_actions

room\_blocks

room\_messages

room\_reactions

room\_gifts

room\_events

Do NOT create duplicate tables if equivalent production
tables already exist.

Create proper indexes, foreign keys and row-level
permissions.

---

**34. SECURITY**

Never trust role information supplied directly by the
client.

For sensitive operations verify server-side:

requesting user

room

host ownership

admin membership

target user

action permissions

restriction expiration

A malicious modified client must NOT be able to:

make itself admin

kick host

block users

end somebody else's room

force unmute users

modify another room

bypass active kicks

bypass room blocks

---

**35. FINAL QUALITY CHECK**

Before declaring this feature finished, manually test at
minimum:

Host + Admin + Mic User + Audience User simultaneously

**SNUGGLEE LIVE — LIVE ROOM CONTROL SYSTEM**

Use Cuddle Live, Viya Live, and WePlay only as UX/reference
inspiration. Build an original Snugglee implementation with a more premium,
mature visual language.

**1. ROLE HIERARCHY**

The live-room authority hierarchy must be:

**Super Admin / Platform Owner → Room Owner / Host → Room
Admin → Official → Normal User**

Permissions must be enforced by the backend. Hiding a button
in the UI is NOT sufficient security.

**SUPER ADMIN / PLATFORM OWNER**

Super Admin and Platform Owner are protected platform-level
accounts.

They:

- CANNOT      be kicked from any room.
- CANNOT      be muted by another user.
- CANNOT      be microphone-banned by another user.
- CANNOT      be chat-muted by another user.
- CANNOT      be blocked from a room.
- CANNOT      be room-banned.
- CANNOT      be suspended by a host/admin/official.
- CANNOT      have their microphone removed by room staff.

Super Admin / Platform Owner can moderate **every other
account**, including hosts and room owners where platform moderation requires
it.

They can:

- Kick      user from room
- Remove      user from microphone
- Room      chat mute
- Room      microphone mute
- Room      microphone ban
- Room      ban
- Global      chat mute
- Global      microphone restriction
- Global      account suspension
- Remove/override      room-admin privileges
- Enter      rooms for moderation
- View      moderation history
- View      active punishments
- Revoke      punishments
- Add      moderation notes

---

**2. ROOM OWNER / HOST**

The Room Owner/Host controls their own room.

Host can:

- Edit      room name
- Change      room picture
- Edit      room description
- Change      room settings
- Lock/unlock      room where supported
- Offer      microphone seats
- Invite      users onto microphone
- Remove      users from microphone
- Mute      users
- Kick      users
- Temporarily      ban users from the room
- Permanently      block users from their own room
- Appoint/remove      room admins
- Manage      microphone seats
- Manage      room permissions

The host cannot perform moderation actions against a Super
Admin/Platform Owner.

---

**3. ROOM ADMIN**

Room Admins assist the host.

Admins can:

- Offer      microphone seats
- Invite      users onto microphone
- Remove      normal users from microphone
- Mute      eligible users
- Kick      eligible users
- Temporarily      restrict eligible users
- Manage      users according to permissions granted by the host

Admins CANNOT:

- Kick      Super Admin/Platform Owner
- Mute      Super Admin/Platform Owner
- Block      Super Admin/Platform Owner
- Ban      Super Admin/Platform Owner
- Permanently      block users from the room unless the host explicitly has a separate      permission system granting that capability.

**Permanent room blocking remains a Host privilege by
default.**

---

**4. OFFICIAL ACCOUNTS**

"Official" status alone must NOT automatically
give moderation authority.

An Official without assigned moderation powers behaves like
a normal user for moderation purposes.

Therefore eligible Officials CAN be:

- Kicked
- Muted
- Removed      from microphone
- Temporarily      banned
- Blocked      by the host

Do not make every Official account immune simply because it
has an Official badge.

Platform Owner and Super Admin protection is separate from
Official status.

---

**5. NORMAL USER MICROPHONE BEHAVIOUR**

When a normal user is only listening in the audience, their
microphone is not active.

Every empty microphone seat should display a clear:

**+**

icon.

Do NOT use a microphone icon for an empty seat.

The **+** means:

**Join / Request / Invite to Mic**

depending on the user's permissions and room configuration.

Once a normal user successfully joins a microphone seat:

- Their      avatar replaces the +
- Their      microphone status appears
- They      can mute themselves
- They      can unmute themselves
- Speaking      animation appears when voice activity is detected
- Muted      state must be visually obvious

Normal users should NOT require an admin to unmute them
every time unless they are under an active moderation restriction.

---

**6. HOST / ADMIN MICROPHONE BEHAVIOUR**

Hosts and admins who occupy microphone seats must also be
able to:

**Mute themselves → Unmute themselves**

without requiring another moderator.

A room-level moderation mute applied to someone else is
different from that person's self-mute state.

Maintain separate backend states such as:

selfMuted

moderatorMuted

micRestricted

This prevents a moderated user from simply pressing Unmute
to bypass a moderator action.

Example:

If:

selfMuted = true

the user can unmute themselves.

If:

moderatorMuted = true

the user CANNOT override it themselves.

---

**7. USER PROFILE MODERATION MENU**

When Host/Admin/Super Admin taps an eligible user's avatar
inside the room, open the premium profile sheet.

Show:

- Avatar
- Display      name
- User      ID
- Gender      indicator
- Level
- VIP/Aristocracy      status
- Official      badge if applicable
- Follow/Friend      state
- Gift      information where appropriate
- Current      microphone state

Then show moderator controls based on permissions:

**Offer Mic**

**Remove From Mic**

**Mute**

**Kick**

**Ban From Room**

**Block** — Host only by default

Never show moderation actions that the current moderator
cannot actually execute.

---

**8. TEMPORARY MODERATION DURATIONS**

When selecting:

**Mute**

**Kick / Room Restriction**

**Mic Ban**

**Room Ban**

open a duration bottom sheet.

Available durations:

- 5      minutes
- 30      minutes
- 24      hours
- 7      days
- 30      days

For applicable Host/Super Admin actions, additionally allow:

- Permanent

The backend must store:

- targetUserId
- moderatorUserId
- roomId
- action
- reason
- startTime
- expiresAt
- scope
- status

Expired punishments should automatically stop applying.

---

**9. SUPER ADMIN GLOBAL CONTROL PANEL**

Create a dedicated **Moderation Control Center** for
Super Admin/Platform Owner.

This must be separate from ordinary room moderation.

Search for a user by:

- User      ID
- Username
- Display      name

Open the account and provide moderation scopes.

**A. GLOBAL CHAT MUTE**

Prevent the user from sending text messages across Snugglee.

Duration:

5 min / 30 min / 24 hr / 7 days / 30 days / Permanent

Show the affected user:

**Your chat access is temporarily restricted.**

Include expiry information when appropriate.

**B. ROOM CHAT MUTE**

Prevent the user from chatting only inside the selected
room.

They may continue listening and using other allowed
functions.

**C. GLOBAL MIC RESTRICTION**

The user:

- Cannot      occupy microphone seats
- Cannot      request microphone
- Cannot      accept microphone invitations
- Cannot      transmit room audio

They can still enter rooms unless another restriction
prevents it.

**D. ROOM MIC RESTRICTION**

The same restriction applies only to the selected room.

**E. FULL ROOM COMMUNICATION RESTRICTION**

Allow:

**Chat + Mic Restriction**

The user can enter/listen but:

- Cannot      send room messages
- Cannot      join microphone
- Cannot      request microphone
- Cannot      speak

**F. ACCOUNT SUSPENSION**

Super Admin can suspend an account for:

5 minutes / 30 minutes / 24 hours / 7 days / 30 days /
Permanent

During a full suspension, prevent normal account usage
according to the suspension policy.

Display a professional suspension screen containing:

**Account temporarily suspended**

Reason

Start time

Expiration time

Appeal/Support option

Do not expose internal moderator information to the
suspended user.

---

**10. MODERATION SCOPE**

Every punishment must explicitly contain a scope.

Use concepts such as:

ROOM\_CHAT

ROOM\_MIC

ROOM\_ACCESS

GLOBAL\_CHAT

GLOBAL\_MIC

GLOBAL\_ACCOUNT

Never treat all forms of "mute" as the same
action.

For example:

A user globally muted from text chat may still listen to a
room.

A user microphone-banned may still type.

A user room-banned cannot enter that particular room.

A globally suspended user cannot normally use the platform
until the suspension expires or is revoked.

---

**11. MODERATION PRECEDENCE**

Implement authority checks server-side.

Example hierarchy:

SUPER\_ADMIN > HOST > ROOM\_ADMIN > OFFICIAL >
USER

However, Official is primarily a status/badge unless
separate permissions have been granted.

Critical rule:

**No client request may kick, mute, block, ban or suspend a
Super Admin/Platform Owner.**

Do not merely disable the UI button.

The API/database security layer must reject the action.

Return something such as:

403 — PROTECTED\_ACCOUNT

---

**12. GENDER VISUAL INDICATOR**

After the user selects gender during profile setup, show a
subtle gender-associated visual treatment on supported profile surfaces.

Examples:

- Profile      card
- Room      mini-profile
- Microphone      avatar frame
- Followers/following      lists
- Friend      list

Keep this sophisticated rather than making the whole profile
a bright gender color.

If the user selects:

**Prefer not to say**

or:

**Hide gender**

do not expose a gender indicator publicly.

Privacy selection must override visual styling.

---

**13. ROOM JOIN EVENT**

Whenever somebody enters the room, display a small premium
system event such as:

**Anshul joined the room**

Do NOT generate it as an ordinary chat message.

It should be a temporary room event/system overlay and
disappear automatically.

For VIP/Aristocracy/level entrance effects, the join event
can use the equipped entrance animation without moving or resizing the
underlying room interface.

---

**14. HEART / LIKE SYSTEM**

Fix the current heart implementation completely.

Pressing the heart button must NOT generate text such as:

"sent a heart"

inside the chat repeatedly.

Instead:

**Tap heart → animated heart floats upward**

Multiple rapid taps should produce multiple independent
hearts.

Example:

1 tap → 1 floating heart

5 taps → several hearts floating upward

20 taps → continuous lightweight heart animation

The animation should:

- Rise      upward
- Slightly      drift
- Scale      naturally
- Fade      out
- Never      move the room UI
- Never      create chat spam
- Never      block microphone controls

Maintain a room like counter separately.

---

**15. BACKGROUND ROOM PERSISTENCE**

Leaving the live-room screen must NOT automatically leave
the room.

If the user:

- Opens      another Snugglee screen
- Goes      back to the main menu
- Opens      messages
- Opens      profile
- Minimizes      the app

the room session should remain active where technically and
permission-wise appropriate.

Show a persistent compact live-room indicator/player
allowing:

**Return to Room**

Actually leaving should require an explicit:

**Leave Room**

action.

Handle operating-system background audio rules correctly
rather than pretending the room is still connected when the OS has terminated
the session.

---

**16. PREMIUM UI DIRECTION**

The existing room must be redesigned.

Avoid:

- Childish      oversized buttons
- Random      gradients
- Excessive      glowing elements
- Giant      text
- Clutter
- Too      many floating controls
- Text      spam from reactions
- Cartoon-looking      moderation menus

Target the polished social-room feeling seen in Cuddle
Live/Viya/WePlay while retaining original Snugglee branding.

The screen hierarchy should roughly be:

**Top Bar**

Back

Room avatar

Room name

Room ID / category

Viewer count

More menu

**Room Stage**

Host seat

Mic seats arranged cleanly

Avatar

Level/VIP indicators

Speaking ring

Muted indicator

Empty seat = **+**

**Conversation Area**

Compact room/system events

Actual chat messages

Gift announcements only when meaningful

**Bottom Controls**

Message

Gift

Heart

More

Mic/request controls should adapt to whether the user is
currently seated.

---

**17. CRITICAL IMPLEMENTATION REQUIREMENT**

Do not implement these as visual mockups.

Every control must have actual state and permission logic.

Required systems include:

- Room      membership state
- Room      role state
- Mic-seat      state
- Self      mute
- Moderator      mute
- Room      bans
- Mic      restrictions
- Chat      restrictions
- Global      restrictions
- Suspension      expiry
- Permission      inheritance
- Protected      Super Admin accounts
- Realtime      moderation updates
- Moderation      audit log

If a moderator mutes someone, all connected clients should
receive the change immediately.

If a punishment expires, permissions should restore
automatically.

If Super Admin removes a restriction from the Control Panel,
the affected user's active session should update without requiring app
reinstall/logout.

The goal is a production-quality **voice social room**,
not a screen that merely resembles one.