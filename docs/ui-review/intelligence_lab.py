"""Verify Lab replay after disconnecting the browser. LAB_LIVE=1 permits the bounded live pair."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base = os.getenv("APP_URL", "http://127.0.0.1:8176")
out = Path(os.getenv("UI_REVIEW_OUTPUT", ".evaluation/lab-qa"))
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    exe = Path(pw.chromium.executable_path)
    if not exe.exists():
        exe = next((Path(os.environ["LOCALAPPDATA"])/"ms-playwright").glob("chromium-*/chrome-win64/chrome.exe"))
    browser = pw.chromium.launch(executable_path=str(exe))
    for width,height in [(1440,960),(390,844)]:
        ctx = browser.new_context(viewport={"width":width,"height":height}, reduced_motion="reduce")
        p = ctx.new_page()
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.goto(base+"/developer")
        p.get_by_role("link",name="Intelligence Lab").click()
        p.get_by_role("heading",name="Intelligence Lab").wait_for()
        p.locator("#next").wait_for()
        requests = []
        p.on("request",lambda r: requests.append(r.url) if r.url.startswith(("http:","https:","ws:","wss:")) else None)
        ctx.set_offline(True)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        p.screenshot(path=out/f"{width}-trace.png")
        if width > 750:
            p.get_by_role("button",name="Commit case revision",exact=False).click()
        else:
            p.locator("#stageSelect").select_option(label="Commit case revision")
        assert "verified" in p.locator("#stage").inner_text()
        p.locator("#next").click()
        assert "Invalidate dependent items" in p.locator("#stage h2").inner_text()
        p.locator("#prev").click()
        assert "Commit case revision" in p.locator("#stage h2").inner_text()
        for name in ["audio","question","before","after","timeout","switch"]:
            p.locator("#trace").select_option(name)
            assert p.locator(".trace-list li").count() >= 3
        p.get_by_role("link",name="Router comparison").click()
        assert "9 / 12" in p.locator("table").inner_text() and "10 / 12" in p.locator("table").inner_text()
        p.screenshot(path=out/f"{width}-comparison.png")
        p.locator("#split").select_option("holdout")
        assert "4 / 4" in p.locator("table").inner_text()
        p.get_by_role("link",name="Evidence dependencies").click()
        assert "342" in p.locator(".dark").inner_text() and "+157" in p.locator("aside").inner_text()
        p.screenshot(path=out/f"{width}-dependencies.png")
        p.locator(".branches [data-record='troponin-trend']").click()
        assert p.evaluate("document.activeElement.id") == "record-troponin-trend"
        p.locator("aside details summary").first.click()
        assert p.locator("aside details[open] blockquote").first.inner_text().strip()
        p.get_by_role("button",name="185 ng/L").click()
        p.locator("#phase").select_option("final")
        assert "185" in p.locator(".flow").inner_text() and "342" not in p.locator(".flow").inner_text()
        p.get_by_role("link",name="Failure recovery").click()
        for fault, expected in [("timeout","awaiting review"),("switch","Stale response rejected"),
                                ("ambiguous","clarify"),("duplicate","already applied"),
                                ("missing","Prediction unavailable"),("reranker","curated passages")]:
            p.locator(f'[data-fault="{fault}"]').click()
            p.locator("#inject").click()
            assert expected in p.locator("[role=status]").inner_text()
            if fault=="timeout": p.screenshot(path=out/f"{width}-failure.png")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not requests, requests
        assert not errors, errors
        print(f"{width}px: replay, comparisons, dependencies and six simulations passed offline; 0 HTTP requests.",flush=True)
        if width==1440 and os.getenv("LAB_LIVE")=="1":
            ctx.set_offline(False)
            p.get_by_role("link",name="Router comparison").click()
            p.locator("#split").select_option("live")
            with p.expect_response(lambda r:r.url.endswith("/lab/compare"),timeout=110000) as res:
                p.locator("#runLive").click()
            assert res.value.ok, res.value.text()
            receipt = res.value.json()
            assert receipt["provider_calls"]<=2 and len(receipt["pairs"])==1
            p.locator("table").wait_for()
            (out/"live-summary.json").write_text(json.dumps(receipt,indent=2),encoding="utf-8")
            print("Live receipt",receipt["run_id"],"calls",receipt["provider_calls"],"outcomes",
                  [(k,v["actual"],v["status"],v["passed"]) for k,v in receipt["pairs"][0]["outcomes"].items()],flush=True)
        ctx.close()
    saved = out/"offline-lab.html"
    download = browser.new_context()
    saved.write_bytes(download.request.get(base+"/lab/recording.html").body())
    download.close()
    offline = browser.new_context(offline=True)
    page = offline.new_page()
    network = []
    page.on("request", lambda r: network.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.goto(saved.resolve().as_uri())
    page.get_by_role("button",name="Commit case revision",exact=False).click()
    assert "verified" in page.locator("#stage").inner_text()
    page.get_by_role("link",name="Failure recovery").click()
    page.locator('[data-fault="duplicate"]').click()
    page.locator('#inject').click()
    assert "already applied" in page.locator("[role=status]").inner_text()
    assert not network, network
    print("Standalone file opened and replayed with zero HTTP requests.",flush=True)
    browser.close()
