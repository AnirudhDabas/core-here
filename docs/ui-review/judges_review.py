"""Rehearse the judge walkthrough using disposable browser contexts and synthetic samples."""
import os
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import sync_playwright

out = Path(os.getenv("UI_REVIEW_OUTPUT", ".evaluation/judge-review"))
out.mkdir(parents=True, exist_ok=True)
base = os.getenv("APP_URL", "http://127.0.0.1:8128").rstrip("/")
errors = []
with sync_playwright() as pw:
    exe = Path(pw.chromium.executable_path)
    if not exe.exists():
        exe = next((Path(os.environ["LOCALAPPDATA"]) / "ms-playwright").glob("chromium-*/chrome-win64/chrome.exe"))
    browser = pw.chromium.launch(executable_path=str(exe))
    for width, height in [(1366, 850), (390, 844)]:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        page.on("pageerror", lambda err: errors.append(str(err)))

        def capture(name):
            page.screenshot(path=out / f"{name}-{width}.png", animations="disabled")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), name

        page.goto(base)
        graph = page.locator("six-hour-window")
        page.wait_for_function("document.querySelectorAll('.w-point').length===2")
        capture("landing")
        graph.locator("input").fill("0")
        assert "185" in graph.inner_text() and "342" not in graph.inner_text()
        graph.locator("button").click()
        page.wait_for_function("Number(document.querySelector('six-hour-window input').value)>0.05")
        graph.locator("button").click()
        graph.locator("input").fill("6")
        page.locator(".window-intro a").click()
        capture("map")
        page.locator('.map-node[href="#chart"]').click()
        page.get_by_role("button", name="Troponin · 342", exact=False).click()
        assert "342" in page.locator("blockquote").inner_text()
        capture("chart")
        page.locator("#next").click()
        page.locator("[data-request=score]").click()
        page.get_by_text("Illustrative prediction", exact=True).wait_for()
        assert page.locator(".bar-row").count() == 5
        capture("model")
        page.locator("#next").click()
        if os.getenv("REVIEW_LIVE_EVIDENCE") and width == 1366:
            page.locator("[data-request=evidence]").click()
            page.locator(".passage-list details a").first.wait_for(timeout=65000)
            capture("evidence")
            page.locator("[data-request=review]").click()
            page.wait_for_function("document.querySelectorAll('.passage-list').length===2", timeout=65000)
        page.locator("#next").click()
        page.locator("[data-trace]").last.click()
        assert page.locator(".trace-result strong").count() == 2
        capture("revision")
        page.locator("#next").click()
        page.locator(".watch-route a").click()
        assert page.locator("#measurement").inner_text() == "—"
        page.locator("#preview").click()
        assert "Illustrative" in page.locator("#source").inner_text()
        page.locator("[data-kind=respiratory_rate]").click()
        assert "breaths per minute" in page.locator("#unit").inner_text()
        page.locator("[data-kind=heart_rate]").click()
        capture("watch")
        page.locator("#pair").click()
        page.get_by_text("Waiting for the iPhone", exact=True).wait_for()
        assert page.locator("#measurement").inner_text() == "—"
        path, writer = page.locator("#pairing").input_value().split("#")
        headers = {"Authorization": "Bearer " + writer}
        row = {"kind":"heart_rate", "id":str(uuid4()), "value":73, "taken_at":datetime.now(timezone.utc).isoformat()}
        assert page.request.post(path+"/samples", headers=headers, data={"readings":[row]}).ok
        page.get_by_text("Receiving Watch readings", exact=True).wait_for()
        assert page.locator("#measurement").inner_text() == "73"
        page.locator("#stop").click()
        page.get_by_text("Sharing ended", exact=True).wait_for()
        assert page.request.post(path+"/samples", headers=headers, data={"readings":[]}).status == 404
        page.context.close()
    browser.close()
assert not errors, errors
print("Completed desktop and mobile walkthrough, cutoff playback, active scoring and synthetic relay round trips.")
