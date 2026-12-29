# Extension source

This code runs the browser extension, the Windows app and the Android app. Plain JavaScript, with no build step.
To install or use it, see [the guide](../../README.md). How it works is in [docs/DESIGN.md](docs/DESIGN.md).

```powershell
# From bdrailway_bot
node --test chrome_extension/tests/*.test.js

# The whole extension against a made-up railway site. All other addresses are blocked.
.\.venv\Scripts\python.exe chrome_extension\tests\e2e.py

# The same in another browser
.\.venv\Scripts\python.exe chrome_extension\tests\e2e.py "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
```

`tests/web_e2e.py` runs the extension together with the website in `web/`. Its first lines say how.

`tools/build_timetable.py` makes `src/railway-data.js` from the railway's published timetable.
`tools/package_browsers.py` writes the finished copies to the top-level `extension` folder.
