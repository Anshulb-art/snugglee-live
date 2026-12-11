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
print("room supporters panel applied")
