#!/usr/bin/env python3
"""Restore current source by default; --original-only selects the preserved archive."""
from pathlib import Path
import subprocess
import sys
root = Path(__file__).resolve().parent
helper = 'RESTORE_ARCHIVED_SOURCE.py' if '--original-only' in sys.argv[1:] else 'RESTORE_CURRENT_SOURCE.py'
raise SystemExit(subprocess.run([sys.executable, str(root / helper), *sys.argv[1:]]).returncode)
