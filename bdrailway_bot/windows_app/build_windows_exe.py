"""Builds RailSeatHelper.exe with the C# compiler that comes with Windows.

Usage: python windows_app/build_windows_exe.py
"""

from __future__ import annotations

import struct
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXT = HERE.parent / "chrome_extension"
OUT = HERE.parent.parent / "windows_app" / "RailSeatHelper.exe"
CSC = Path(r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe")

# A public key only. It keeps the extension's id the same on every PC, so Launcher.cs can open its page.
KEY = (
    "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA6NivkjupVW8eerG9LFFWanpaWLoL0ebHCg5VtvFsf1fs4J"
    "S4x960mpSUEbZUajwKPKGPwqzK/Wg4ifkdX6/UFGiJoBXQyPWCq3X07fYcVlUfdeE0dzfHsw/5HowsimUlgVy1I7yj"
    "9fPUvnj5+2e85TQ/Y6u3kqtPYIzalZglinlDT3R0/kQ6CmCk2F7VOoxQFR0zDLG70i9u0+RCq5XF8jqId4OhOtkgdt"
    "zjYNcdQlSfSXPVCxNwc6Ky3nUVWqZ2y8V/kizqaE5iUek3NGad1yUi4jo7pZfYd73MLScaFiA+tq4eVxkv5R2TY1Hf"
    "T3AqpKLnugXyaVYYiTBYiruYUQIDAQAB"
)

sys.path.insert(0, str(EXT / "tools"))
from package_browsers import extension_files, zipped  # noqa: E402


def icon() -> bytes:
    """A Windows icon holding the extension's own pictures."""
    sizes = (16, 48, 128)
    pictures = [(EXT / "icons" / f"{size}.png").read_bytes() for size in sizes]
    head, at = struct.pack("<HHH", 0, 1, len(sizes)), 6 + 16 * len(sizes)
    for size, picture in zip(sizes, pictures, strict=True):
        head += struct.pack("<BBBBHHII", size, size, 0, 0, 1, 32, len(picture), at)
        at += len(picture)
    return head + b"".join(pictures)


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        (work / "extension.zip").write_bytes(zipped(extension_files({"key": KEY})))
        (work / "app.ico").write_bytes(icon())
        subprocess.run(
            [
                str(CSC), "/nologo", "/optimize+", "/target:winexe", "/warnaserror+",
                f"/out:{OUT}", f"/win32icon:{work / 'app.ico'}",
                f"/resource:{work / 'extension.zip'},extension.zip",
                "/r:System.Windows.Forms.dll", "/r:System.IO.Compression.dll",
                str(HERE / "Launcher.cs"),
            ],
            check=True,
        )
    print(f"built {OUT}")


if __name__ == "__main__":
    main()
