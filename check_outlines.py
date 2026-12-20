"""List countries whose SVG has no outline. Usage: python check_outlines.py public/svgs"""
import json
import sys
from pathlib import Path

svg_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "public/svgs")
manifest = json.loads((svg_dir / "manifest.json").read_text(encoding="utf-8"))
missing = [m["answer"] for m in manifest
           if 'id="outline"' not in (svg_dir / m["file"]).read_text(encoding="utf-8")]
print(f"{len(manifest) - len(missing)} of {len(manifest)} countries have an outline.")
if missing:
    print("Missing:", ", ".join(missing))
    sys.exit(1)
