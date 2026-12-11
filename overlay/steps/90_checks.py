"""Checks: install, type check and tests on a copy, so the published tree stays clean."""
import glob
import os
import pathlib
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
