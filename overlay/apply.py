"""Applies the age-confirmation edits to the restored Snugglee source. Run from source/."""
import pathlib


def replace_once(path, old, new):
    p = pathlib.Path(path)
    s = p.read_text(encoding="utf-8")
    if s.count(old) != 1:
        raise SystemExit(f"{path}: expected exactly one match, found {s.count(old)}")
    p.write_text(s.replace(old, new), encoding="utf-8")


NAV = "src/navigation/RootNavigator.tsx"
replace_once(
    NAV,
    "import { SetupProfileScreen } from '../screens/SetupProfileScreen';",
    "import { SetupProfileScreen } from '../screens/SetupProfileScreen';\n"
    "import { AgeGateScreen } from '../screens/AgeGateScreen';",
)
replace_once(NAV, "  SetupProfile: undefined;", "  SetupProfile: undefined;\n  AgeGate: undefined;")
replace_once(
    NAV,
    "  if (!profile?.onboarding_completed) {",
    "  if (profile && !profile.age_confirmed) {\n"
    "    return <Stack.Navigator screenOptions={{ headerShown:false }}>\n"
    "      <Stack.Screen name=\"AgeGate\" component={AgeGateScreen}/>\n"
    "    </Stack.Navigator>;\n"
    "  }\n"
    "  if (!profile?.onboarding_completed) {",
)
replace_once(
    "src/context/AuthContext.tsx",
    "onboarding_completed: boolean; gender:string|null;",
    "onboarding_completed: boolean; age_confirmed: boolean; gender:string|null;",
)
TEST = "tests/startup-release.test.cjs"
TAIL = "});const stack=find(tree,'Navigator');assert.equal(stack.props.initialRouteName,'Main');assert.equal(stack.children[0].props.name,'Main');});"
replace_once(
    TEST,
    "profile:{onboarding_completed:true}" + TAIL,
    "profile:{onboarding_completed:true,age_confirmed:true}" + TAIL + "\n"
    "test('member without a confirmed age sees only the age gate, before profile setup or Home',()=>{"
    "for(const profile of [{onboarding_completed:true},{onboarding_completed:false},{onboarding_completed:true,age_confirmed:false}]){"
    "const stack=find(navigator({loading:false,session:{user:{id:'member'}},profile}),'Navigator');"
    "assert.equal(stack.children.length,1);assert.equal(stack.children[0].props.name,'AgeGate');}});",
)
print("age confirmation edits applied")

# --- Room: top supporters panel -------------------------------------------------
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

# --- Checks: run on a copy so the published tree stays clean ----------------------
import glob
import os
import shutil
import subprocess
import sys
import tempfile

if os.environ.get("GITHUB_ACTIONS") == "true":
    def node_path():
        found = sorted(
            glob.glob("/opt/hostedtoolcache/node/22.*/x64/bin"),
            key=lambda d: [int(x) for x in d.split("/")[4].split(".")],
        )
        return found[-1] if found else None

    env = dict(os.environ, CI="1")
    preferred = node_path()
    if preferred:
        env["PATH"] = preferred + os.pathsep + env["PATH"]

    work = tempfile.mkdtemp(prefix="ci-")
    copy = os.path.join(work, "source")
    shutil.copytree(".", copy, symlinks=True)

    def run(label, cmd, timeout):
        try:
            r = subprocess.run(cmd, cwd=copy, env=env, shell=True, timeout=timeout,
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace")
            return label, r.returncode, r.stdout
        except subprocess.TimeoutExpired as e:
            return label, 124, (e.stdout or "") + "\n[timed out]"

    results = [run("node version", "node --version", 60), run("npm ci", "npm ci", 1500)]
    if results[-1][1] == 0:
        results.append(run("typecheck", "npm run typecheck", 900))
        results.append(run("tests", "node --test --test-concurrency=1 tests/*.test.cjs", 2400))
    ok = all(code == 0 for _, code, _ in results)

    lines = ["# CI report", "", "Result: " + ("PASS" if ok else "FAIL"),
             "Commit: " + os.environ.get("GITHUB_SHA", "unknown"), ""]
    for label, code, out in results:
        lines.append(f"## {label}: " + ("ok" if code == 0 else f"failed (exit {code})"))
        text = out.strip().splitlines()
        if label == "tests":
            summary = [l for l in text if l.startswith(("# tests", "# pass", "# fail", "# skipped"))]
            failing = [l for l in text if l.startswith("not ok")]
            lines += summary + failing[:40]
            if code != 0:
                lines += ["", "```"] + [l[:300] for l in text[-120:]] + ["```"]
        elif code != 0:
            lines += ["```"] + [l[:300] for l in text[-80:]] + ["```"]
        elif label == "node version":
            lines += text[:1]
        lines.append("")
    report = "\n".join(lines) + "\n"
    shutil.rmtree(work, ignore_errors=True)

    if ok:
        pathlib.Path("../CI-REPORT.md").write_text(report, encoding="utf-8")
        print("checks passed")
    else:
        print(report)
        try:
            ws = os.environ["GITHUB_WORKSPACE"]
            header = subprocess.run(["git", "-C", ws, "config", "--get", "http.https://github.com/.extraheader"],
                                    stdout=subprocess.PIPE, text=True).stdout.strip()
            tmp = tempfile.mkdtemp(prefix="report-")
            pathlib.Path(tmp, "CI-REPORT.md").write_text(report, encoding="utf-8")
            git = ["git", "-C", tmp, "-c", "user.name=github-actions[bot]",
                   "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com"]
            subprocess.run(git + ["init", "-q", "-b", "ci-report"], check=True)
            subprocess.run(git + ["add", "CI-REPORT.md"], check=True)
            subprocess.run(git + ["commit", "-q", "-m", "CI report (failed)"], check=True)
            subprocess.run(git + ["-c", "http.https://github.com/.extraheader=" + header, "push", "--force",
                                  "https://github.com/" + os.environ["GITHUB_REPOSITORY"] + ".git",
                                  "HEAD:refs/heads/ci-report"], check=True)
        except Exception as exc:  # the report branch is best-effort
            print("could not publish the CI report:", exc)
        sys.exit("checks failed; the app branch was not updated")
