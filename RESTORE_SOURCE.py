#!/usr/bin/env python3
"""Restore the verified current working source; preserve archived recovery separately."""
from pathlib import Path
import subprocess
import sys
root = Path(__file__).resolve().parent
args = sys.argv[1:]
helper = 'RESTORE_WORKING_SOURCE.py'
if '--original-only' in args:
    helper = 'RESTORE_ARCHIVED_SOURCE.py'
    if "add_argument('--original-only'" not in (root/helper).read_text():
        args = [arg for arg in args if arg != '--original-only']
raise SystemExit(subprocess.run([sys.executable, str(root/helper), *args]).returncode)
