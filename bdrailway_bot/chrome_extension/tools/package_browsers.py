"""Copies the extension into ready-to-load folders and zips for Chrome, Brave and Edge.

Usage: python chrome_extension/tools/package_browsers.py
"""

from __future__ import annotations

import io
import json
import shutil
import zipfile
from pathlib import Path

EXT = Path(__file__).resolve().parent.parent
OUT = EXT.parent.parent / "extension"
BROWSERS = {"chrome": "Google Chrome", "brave": "Brave", "edge": "Microsoft Edge"}

INSTALL = """Rail Seat Helper for {name}

1. Open {browser}://extensions and turn on Developer mode.
2. Press "Load unpacked" and choose this folder. Keep the folder where it is afterwards.
3. Press the puzzle icon in the toolbar and pin Rail Seat Helper.

After an update, press the round arrow on its card in {browser}://extensions.
"""


def extension_files(extra: dict[str, str] | None = None) -> dict[str, bytes]:
    """Every file the extension needs, by its path inside the extension folder."""
    manifest = json.loads((EXT / "manifest.json").read_text(encoding="utf-8")) | (extra or {})
    files = {"manifest.json": (json.dumps(manifest, indent=2) + "\n").encode()}
    for folder in ("src", "icons"):
        for path in sorted((EXT / folder).iterdir()):
            files[f"{folder}/{path.name}"] = path.read_bytes()
    return files


def zipped(files: dict[str, bytes]) -> bytes:
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in files.items():
            archive.writestr(name, content)
    return data.getvalue()


def write(folder: Path, files: dict[str, bytes]) -> None:
    for old in ("src", "icons"):
        shutil.rmtree(folder / old, ignore_errors=True)
    for name, content in files.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)


def main() -> None:
    files = extension_files()
    write(OUT, files)  # The folder itself can be loaded too.
    for browser, name in BROWSERS.items():
        guide = INSTALL.format(name=name, browser=browser)
        own = files | {"INSTALL.txt": guide.encode()}
        write(OUT / browser, own)
        (OUT / f"RailSeatHelper-{browser}.zip").write_bytes(zipped(own))
        print(f"built {OUT / browser}")


if __name__ == "__main__":
    main()
