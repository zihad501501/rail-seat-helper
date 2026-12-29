"""Runs the web app and the real extension together, against tests/fake_site.html. Nothing reaches the internet.

Start the web app first (cd web && npm run build && npm start), then:
Usage: python tests/web_e2e.py <path to chrome from Playwright's Chromium> [http://localhost:3000]
"""
import json
import shutil
import sys
import tempfile
from pathlib import Path

from e2e import EXT, TURNA, Rig, World, notices, opened_minutes_ago
from playwright.sync_api import expect, sync_playwright

WEB = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:3000"


class WebRig(Rig):
    """The browser's own permission question can't be pressed by a test, so this copy starts with the permission.

    Everything after the question is the real thing.
    """

    def __init__(self, pw, exe):
        copy = Path(tempfile.mkdtemp()) / "ext"
        shutil.copytree(EXT, copy, ignore=shutil.ignore_patterns("tests", "docs", "tools"))
        manifest = json.loads((copy / "manifest.json").read_text(encoding="utf8"))
        manifest["host_permissions"].append("http://localhost/*")
        (copy / "manifest.json").write_text(json.dumps(manifest), encoding="utf8")
        self.world = World([])
        self.ctx = pw.chromium.launch_persistent_context(
            tempfile.mkdtemp(), headless=True, executable_path=exe, viewport={"width": 1300, "height": 900},
            args=[f"--disable-extensions-except={copy}", f"--load-extension={copy}", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"],
        )
        self.ctx.route("**/*", self.serve)
        self.heard = []
        self.sw = self.ctx.service_workers[0] if self.ctx.service_workers else self.ctx.wait_for_event("serviceworker")
        self.ext_id = self.sw.url.split("/")[2]

    def serve(self, route):
        if route.request.url.startswith(WEB):
            return route.continue_()
        return super().serve(route)

    def connect(self, page):
        tab = self.sw.evaluate("async url => (await chrome.tabs.query({})).find(t => t.url?.startsWith(url)).id", WEB)
        popup = self.ctx.new_page()
        popup.goto(f"chrome-extension://{self.ext_id}/src/popup.html")
        reply = popup.evaluate("m => chrome.runtime.sendMessage(m)", {"type": "webConnect", "origin": WEB, "tabId": tab})
        popup.close()
        page.bring_to_front()
        return reply


def trip(**extra):
    date, open_time = opened_minutes_ago(2)
    return {"from": "Dhaka", "to": "Chattogram", "date": date, "openTime": open_time, "seats": 2, "classes": ["F_BERTH"], "trains": ["742"], "wanted": ["KA-3", "KA-4"], "autoContinue": False, **extra}


def plan_trip(page, **extra):
    page.goto(f"{WEB}/en/app/connect")
    page.evaluate("t => localStorage.setItem('rail-seat-helper', JSON.stringify({ version: 1, state: { trip: t } }))", trip(**extra))
    page.reload()


def main():
    with sync_playwright() as pw:
        rig = WebRig(pw, sys.argv[1])
        rig.world = World([TURNA])
        page = rig.ctx.new_page()
        plan_trip(page)
        expect(page.get_by_text("Waiting for the extension")).to_be_visible(timeout=10_000)
        print("ok   an unconnected website gets no answer")

        assert rig.connect(page) == {"ok": True}
        expect(page.get_by_text("The extension is connected")).to_be_visible(timeout=10_000)
        print("ok   connecting takes effect without a reload")

        leaked = page.evaluate("""() => new Promise(done => {
          const seen = []; addEventListener('message', e => { if (e.data?.dir === 'ext') seen.push(e.data); });
          for (const cmd of ['getLogin', 'saveLogin', 'clearLogin', 'constructor']) postMessage({ channel: 'rail-seat-helper/1', dir: 'page', id: cmd, cmd, data: {} }, location.origin);
          setTimeout(() => done(seen), 800); })""")
        assert len(leaked) == 4 and not any(m["ok"] for m in leaked), leaked
        print("ok   the page can't ask for the saved sign-in")

        page.goto(f"{WEB}/en/app/seats")
        page.get_by_role("button", name="Show seat plan").click()
        expect(page.get_by_role("group", name="Coach KA")).to_be_visible(timeout=20_000)
        expect(page.get_by_text("From the railway site").first).to_be_visible()
        expect(page.get_by_role("button", name="KA-5, booked")).to_be_visible()
        expect(page.get_by_role("button", name="KA-3, free, choice 1")).to_be_visible()
        print("ok   shows the seat plan the extension read")

        page.goto(f"{WEB}/en/app/booking")
        with rig.ctx.expect_page() as info:
            page.get_by_role("button", name="Look for seats now").click()
        rig.page = info.value
        rig.until(rig.run)  # The tab opens just before the run is saved.
        rig.status("held")
        assert rig.selected() == ["KA-3", "KA-4"], rig.selected()
        page.bring_to_front()
        expect(page.get_by_role("heading", name="Seats held. Time to pay.")).to_be_visible(timeout=10_000)
        expect(page.get_by_text("Nothing is booked until you have paid")).to_be_visible()
        assert "seat-helper-payment" in notices(rig), notices(rig)
        print("ok   starts a booking, holds the chosen seats and hands over to the person")

        page.get_by_role("button", name="I paid and got my ticket").click()
        page.get_by_label("Ticket or PNR number").fill("PNR123")
        page.get_by_role("button", name="Save").click()
        rig.until(lambda: rig.run()["status"] == "idle")
        page.goto(f"{WEB}/en/app/history")
        expect(page.get_by_text("Paid, marked by you")).to_be_visible()
        expect(page.get_by_text("Reference PNR123")).to_be_visible()
        print("ok   the person marks it as paid, and the history says who said so")
        rig.page.close()

        rig.world = World([])  # Nothing to find, so it keeps looking.
        page.goto(f"{WEB}/bn/app/booking")
        with rig.ctx.expect_page() as info:
            page.get_by_role("button", name="এখনই আসন খুঁজুন").click()
        rig.page = info.value
        page.bring_to_front()
        page.get_by_role("button", name="থামান").first.click()
        page.get_by_role("dialog").get_by_role("button", name="থামান").click()
        rig.until(lambda: rig.run()["status"] == "stopped")
        expect(page.get_by_role("main").get_by_text("থামানো হয়েছে।").first).to_be_visible()
        print("ok   stops from the Bangla page")

        popup = rig.ctx.new_page()
        popup.goto(f"chrome-extension://{rig.ext_id}/src/popup.html")
        popup.evaluate("m => chrome.runtime.sendMessage(m)", {"type": "webDisconnect", "origin": WEB})
        popup.close()
        page.goto(f"{WEB}/en/app/connect")
        expect(page.get_by_text("Waiting for the extension")).to_be_visible(timeout=10_000)
        print("ok   disconnecting cuts the website off")
        rig.ctx.close()


if __name__ == "__main__":
    main()
