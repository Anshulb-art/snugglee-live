"""Runs every overlay step, in name order, against the restored source. Run from source/."""
import pathlib
import runpy
import sys

here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here))
steps = sorted(here.glob("steps/*.py"))
if not steps:
    raise SystemExit("no overlay steps found")
for step in steps:
    print(f"== {step.name}", flush=True)
    runpy.run_path(str(step), run_name="__main__")
