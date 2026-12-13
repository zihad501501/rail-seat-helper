"""Builds RailSeatHelper.apk with the Android SDK tools alone. Needs no Gradle and no internet.

Usage: python android_app/build_apk.py          the real app, into the android_app folder next to this project
       python android_app/build_apk.py --test   a test app that shows a fake railway site, into build/
"""

from __future__ import annotations

import os
import secrets
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXT = HERE.parent / "chrome_extension"
SRC = HERE / "src"
BUILD = HERE / "build"
OUT = HERE.parent.parent / "android_app" / "RailSeatHelper.apk"
# Updates only install over the old app when signed with this same key, so keep a copy of the file.
KEYSTORE = BUILD / "rail_helper_release.jks"
KEY_PASSWORD_FILE = BUILD / "rail_helper_release.password"


def newest(folder: Path) -> Path:
    return max(folder.iterdir(), key=lambda path: path.stat().st_mtime)


def find_tools() -> tuple[Path, Path, Path]:
    sdk = Path(os.environ.get("ANDROID_HOME") or Path(os.environ["LOCALAPPDATA"], "Android", "Sdk"))
    homes = [
        os.environ.get("JAVA_HOME", ""),
        r"D:\progrm files\Android Studio\jbr",
        r"C:\Program Files\Android\Android Studio\jbr",
    ]
    java = next((Path(h) for h in homes if h and Path(h, "bin", "javac.exe").exists()), None)
    if not java or not sdk.exists():
        sys.exit("Install Android Studio first. This needs its SDK and its Java.")
    return newest(sdk / "build-tools"), newest(sdk / "platforms") / "android.jar", java


def collect_assets(folder: Path, test: bool) -> None:
    """The extension's own files, plus the few that let them run in the app."""
    shutil.copytree(SRC / "assets", folder)
    shutil.copytree(EXT / "src", folder / "src")
    popup = folder / "src" / "popup.html"
    first = '<script src="core.js"></script>'
    html = popup.read_text(encoding="utf-8")
    if html.count(first) != 1:
        sys.exit("popup.html no longer loads core.js first. Update build_apk.py.")
    shim = '<script src="/app-shim.js"></script>\n  '
    popup.write_text(html.replace(first, shim + first), encoding="utf-8")
    if test:
        shutil.copy2(EXT / "tests" / "fake_site.html", folder)


def build(test: bool) -> Path:
    tools, platform, java = find_tools()
    env = os.environ | {"JAVA_HOME": str(java)}
    work = BUILD / ("test" if test else "release")
    shutil.rmtree(work, ignore_errors=True)
    for name in ("java", "classes", "dex"):
        (work / name).mkdir(parents=True)

    def run(tool: Path, *args: object) -> None:
        subprocess.run([str(tool), *map(str, args)], check=True, env=env)

    manifest = (SRC / "AndroidManifest.xml").read_text(encoding="utf-8")
    sources = list((SRC / "java").rglob("*.java"))
    if test:
        extra = '<application android:name=".TestApp" android:debuggable="true"'
        manifest = manifest.replace("<application", extra)
        sources += (HERE / "test" / "java").rglob("*.java")
    (work / "AndroidManifest.xml").write_text(manifest, encoding="utf-8")
    collect_assets(work / "assets", test)

    apk = work / "app.apk"
    aapt2 = tools / "aapt2.exe"
    run(aapt2, "compile", "--dir", SRC / "res", "-o", work / "res.zip")
    link = ["-I", platform, "--manifest", work / "AndroidManifest.xml", "-A", work / "assets"]
    run(aapt2, "link", *link, "--java", work / "java", "-o", apk, work / "res.zip")
    sources += (work / "java").rglob("*.java")
    options = ["-encoding", "UTF-8", "--release", "11", "-Xlint:-options", "-cp", platform]
    run(java / "bin" / "javac.exe", *options, "-d", work / "classes", *sources)
    classes = list((work / "classes").rglob("*.class"))
    run(tools / "d8.bat", "--min-api", "26", "--lib", platform, "--output", work / "dex", *classes)
    with zipfile.ZipFile(apk, "a", zipfile.ZIP_DEFLATED) as archive:
        archive.write(work / "dex" / "classes.dex", "classes.dex")
    run(tools / "zipalign.exe", "-f", "4", apk, work / "aligned.apk")

    if not KEY_PASSWORD_FILE.exists():
        if KEYSTORE.exists():
            raise SystemExit(f"{KEY_PASSWORD_FILE.name} is missing. Put it back beside {KEYSTORE.name}.")
        KEY_PASSWORD_FILE.write_text(secrets.token_urlsafe(24), encoding="utf-8")
    password = KEY_PASSWORD_FILE.read_text(encoding="utf-8").strip()
    if not KEYSTORE.exists():
        store = ["-keystore", KEYSTORE, "-storepass", password, "-keypass", password]
        kind = ["-alias", "bdrail", "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000"]
        keytool = java / "bin" / "keytool.exe"
        run(keytool, "-genkeypair", *store, *kind, "-dname", "CN=Rail Seat Helper")
    out = work / "RailSeatHelper-test.apk" if test else OUT
    out.parent.mkdir(parents=True, exist_ok=True)
    key = ["--ks", KEYSTORE, "--ks-pass", f"pass:{password}", "--ks-key-alias", "bdrail"]
    signer = tools / "apksigner.bat"
    run(signer, "sign", *key, "--v4-signing-enabled", "false", "--out", out, work / "aligned.apk")
    run(signer, "verify", out)
    return out


if __name__ == "__main__":
    print(f"built {build('--test' in sys.argv)}")
