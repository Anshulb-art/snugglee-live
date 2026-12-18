# Snugglee voice room prototype

Open `index.html` in a recent browser with `art/`, `fonts/`, the stylesheet and scripts in this directory. No build step, accounts, server or network connection are required. On a narrow screen, use A, B and C to switch between Jade Pavilion, Peach FM and Slipstream. A wide viewport shows all three together.

## Room style

Peach FM opens first on phones. Jade Pavilion, Peach FM and Slipstream are free. The same normal seat shows a **+** on every available microphone. A locked microphone stays locked in every style.

- Tap **Room style** to preview a different seat or background in place. Closing the panel discards pending changes.
- Under **Background**, choose Moon lake, Sunroom or Night drive independently of the theme. **Match theme** restores the matching artwork automatically.
- Under **Seats**, choose Normal for free or preview Lotus cushion, Studio sofa and Race seat. Each optional design costs 500 demo coins. Review and confirm the simulated purchase before any demo coins are deducted.
- A purchased design stays available across all three themes during this session. Switching back to Normal or returning to an owned style costs nothing. Using a microphone never costs demo coins.

This offline example starts with 1,500 demo coins. Reloading resets its demo wallet and selections. No live purchase or account changes occur.

## Local controls

- Tap an open seat, change mute state and type in the chat field. Each theme uses the same fictional members and conversation.
- Tap the rabbit for reactions. The backpack opens the frame selector with static and animated modes. Frame selection is local to each theme.
- The room menu includes artwork, motion controls and a sample entrance. Device reduced motion settings take priority.
- The Games drawer uses Snugglee cover art for Pool, Chess, Ludo and Carrom. Invites and gifts are simulations. No microphone, account or payment APIs are called.
- Escape closes an open sheet. Reload to restore the initial state.

This standalone study is isolated from the Expo runtime. The [game inventory and local test results](games-audit.md) are separate from the simulated game picker. The offline study has no connection to live app routes or backend services.

## Files

- `room.js` and `room.css` implement the shared fixture and the three responsive layouts.
- `reaction.js` draws and animates the character's individual joints.
- `frames.js` contains the fitting controls and frame details.
- `gameshelf.js` supplies the in-room game picker.
- `art/` contains AI-assisted original concept environments, illustrated 4 by 4 asset sheets, fictional portraits and a sheet of existing Snugglee game covers.
- `fonts/` contains the fonts and their [licenses](fonts/LICENSES.txt).

