# Troubleshooting Guide

**`Live railway access is not implemented yet`**
Expected without `--mock`. Put `--mock` before the command: `bdrail --mock search ...`.

**`Journey date cannot be in the past`**
Your saved journey date has passed. Pick a new one on the **Config & Journey** page.

**`Invalid config config/config.yaml: ...`**
The message names the setting to fix. `bdrail dashboard` still starts, so you can correct it there.

**`No available seats found ... matching: ...`**
The message lists what was required. Loosen one of those preferences, or turn on **Allow Any Train**.

**`No saved password for this account`**
Run `bdrail config set-password`. Passwords are stored per username, so do this again if you change it.

**`Cannot decrypt saved passengers`**
`ENCRYPTION_KEY`, or the key in the OS credential store, changed since the passengers were saved.
Restore the old key, or clear `passengers` in `config/preferences.yaml` and add them again.

**`bdrail` is not recognized**
Activate the virtual environment: `.\.venv\Scripts\Activate.ps1`.
