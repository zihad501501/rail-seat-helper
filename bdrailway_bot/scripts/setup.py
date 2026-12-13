"""First-time setup. Run from the project root inside a virtual environment."""

import shutil
import subprocess
import sys
from pathlib import Path


def main():
    if sys.prefix == sys.base_prefix:
        sys.exit("Error: activate a virtual environment first (see docs/SETUP.md).")
    if not Path("pyproject.toml").exists():
        sys.exit("Error: run this from the project root.")

    print("Installing the project...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-e", ".[dev]"])

    for example, target in [
        (".env.example", ".env"),
        ("config/config.example.yaml", "config/config.yaml"),
        ("config/preferences.example.yaml", "config/preferences.yaml"),
    ]:
        if not Path(target).exists():
            shutil.copy(example, target)
            print(f"Created {target}")

    print("Setup complete. Next: python scripts/health_check.py")


if __name__ == "__main__":
    main()
