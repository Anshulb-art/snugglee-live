# Snugglee voice room prototype

Open `index.html` in a recent browser with `art/`, `fonts/`, the stylesheet and scripts in this directory. No build step, accounts, server or network connection are required. On a narrow screen, use A, B and C to switch between Jade Pavilion, Peach FM and Slipstream. A wide viewport shows all three together.

## Local controls

- Tap an open seat, change mute state and type in the chat field. Each theme uses the same fictional members and conversation.
- Tap the rabbit for reactions. The backpack opens the frame selector with static and animated modes. Frame selection is local to each theme.
- The room menu includes artwork, motion controls and a sample entrance. Device reduced motion settings take priority.
- The Games drawer uses Snugglee cover art for Pool, Chess, Ludo and Carrom. Invites and gifts are simulations. No microphone, account or payment APIs are called.
- Escape closes an open sheet. Reload to restore the initial state.

This standalone study is isolated from the Expo runtime. The [game inventory and local test results](games-audit.md) are separate from the simulated game picker. No game rules, storage, app routes or backend services are modified.

## Files

- `room.js` and `room.css` implement the shared fixture and the three responsive layouts.
- `reaction.js` draws and animates the character's individual joints.
- `frames.js` contains the fitting controls and frame details.
- `gameshelf.js` supplies the in-room game picker.
- `art/` contains AI-assisted original concept environments, illustrated 4 by 4 asset sheets, fictional portraits and a sheet of existing Snugglee game covers.
- `fonts/` contains the fonts and their [licenses](fonts/LICENSES.txt).

