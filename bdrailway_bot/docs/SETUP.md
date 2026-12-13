# Setup Guide (Windows)

## Prerequisites
- Windows 10 or 11
- Python 3.12+ installed and added to PATH
- Git

## Installation Steps

1. **Clone the repository:**
   ```powershell
   git clone <repository-url>
   cd bdrailway_bot
   ```

2. **Create a virtual environment:**
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

3. **Install the project and create your config files:**
   ```powershell
   python scripts/setup.py
   ```
   This installs the package and its dependencies, then copies the example files to `.env`,
   `config/config.yaml` and `config/preferences.yaml` if you do not have them yet.

4. **Save your railway password** (optional while only the simulation works):
   ```powershell
   bdrail config set-password
   ```

5. **Check the installation and run a simulation:**
   ```powershell
   python scripts/health_check.py
   bdrail dashboard
   ```
