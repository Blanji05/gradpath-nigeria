from __future__ import annotations

import os
import sys
from pathlib import Path

# Add backend/ to sys.path so Vercel's Python runtime resolves main, database, intelligence, etc.
BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("VERCEL", "1")
os.environ.setdefault("DISABLE_AUTO_SYNC", "true")

from main import app  # noqa: E402, F401
