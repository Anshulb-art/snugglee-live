"""Room: top supporters panel in the room menu."""
from overlaylib import replace_once

ROOM = "src/room/LiveRoomScreen.tsx"
replace_once(
    ROOM,
    '  RoomMusicPanel,\n} from "./RoomPanels";',
    '  RoomMusicPanel,\n} from "./RoomPanels";\nimport { ContributionPanel } from "./ContributionPanel";',
)
replace_once(ROOM, '  | "blocks"\n  | null;', '  | "blocks"\n  | "supporters"\n  | null;')
replace_once(
    ROOM,
    '    blocks: "Room block list",\n  };',
    '    blocks: "Room block list",\n    supporters: "Top supporters",\n  };',
)
replace_once(
    ROOM,
    'scroll={panel !== "audience" && panel !== "admins"}',
    'scroll={panel !== "audience" && panel !== "admins" && panel !== "supporters"}',
)
replace_once(
    ROOM,
    '            <Action label="Room information" onPress={() => setPanel("info")} />',
    '            <Action label="Top supporters" onPress={() => setPanel("supporters")} />\n'
    '            <Action label="Room information" onPress={() => setPanel("info")} />',
)
replace_once(
    ROOM,
    '        {panel === "requests" ? (',
    '        {panel === "supporters" ? (\n'
    '          <ContributionPanel onPerson={openPerson} />\n'
    '        ) : null}\n'
    '        {panel === "requests" ? (',
)
ROOM_TEST = "tests/live-room-screen-integration-native.test.cjs"
replace_once(
    ROOM_TEST,
    "    './ModerationSheet': { ModerationHistory: 'History' },",
    "    './ContributionPanel': { ContributionPanel: 'Supporters' },\n"
    "    './ModerationSheet': { ModerationHistory: 'History' },",
)
replace_once(
    ROOM_TEST,
    "for (const role of ['listener', 'cohost', 'host', 'owner', 'super_admin']) test(`${role} sees only the management scope",
    "test('the everyday room menu opens the top supporters ranking', async () => {\n"
    "  const r = runtime(); await r.mount(); await r.more();\n"
    "  assert.ok(r.actions.includes('Top supporters'));\n"
    "  await r.press('Top supporters');\n"
    "  assert.equal(r.tree.root.findAllByType('Supporters').length, 1);\n"
    "  await r.unmount();\n"
    "});\n"
    "for (const role of ['listener', 'cohost', 'host', 'owner', 'super_admin']) test(`${role} sees only the management scope",
)
print("room supporters panel applied")
