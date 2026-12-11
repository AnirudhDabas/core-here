"""Rehearse the in-product spotlight tour against a running instance using a fresh browser profile."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

base = os.getenv("APP_URL", "http://127.0.0.1:8135")
out = Path(os.getenv("UI_REVIEW_OUTPUT", ".evaluation/workspace-tour"))
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    exe = Path(os.getenv("CHROME_BINARY", pw.chromium.executable_path))
    if not exe.exists() and os.getenv("LOCALAPPDATA"):
        exe = next((Path(os.environ["LOCALAPPDATA"]) / "ms-playwright").glob("chromium-*/chrome-win64/chrome.exe"))
    browser = pw.chromium.launch(executable_path=str(exe))
    for width, height in [(1366,768), (390,844), (320,650)]:
        p = browser.new_page(viewport={"width":width,"height":height}, reduced_motion="reduce")
        errors = []
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.goto(base if width==1366 else base+"/?tour=1")
        if width==1366:
            p.get_by_role('link',name='Guided demo').click()
        guide=p.locator("#workspace-guide")
        for i in range(19):
            if i:
                guide.locator('[data-guide=next]').click()
            p.wait_for_function("document.querySelector('.guide-status')?.textContent === ''", timeout=14000)
            assert guide.locator(".guide-count").inner_text() == f"{i+1:02d} / 19"
            p.wait_for_function("document.querySelector('.guide-ring')?.getBoundingClientRect().height > 5")
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,i)
            if i==0:
                guide.get_by_role('button',name='Hide guide to explore').click()
                assert not guide.locator('.guide-card').is_visible()
                guide.locator('.guide-resume').click()
            if i==2:
                slider=p.locator('#rosterWindow input')
                slider.fill('0')
                assert '342' not in p.locator('#rosterWindow svg').text_content()
                slider.fill('3')
            if i==5:
                if not p.evaluate('current().confirmed'):
                    p.locator('#inputForm .review-foot button').click(timeout=4500)
                p.wait_for_function("current()?.prediction?.model_status==='ready'",timeout=12000)
            if i==6:
                displayed = p.locator('.reading .numeric').text_content().strip()
                assert displayed.endswith('%') and displayed in guide.locator('p').inner_text()
            if i==9:
                field=p.locator('#physicianVoice textarea').first
                field.fill('What does the ECG show?')
                field.press('ArrowRight')
                assert guide.locator(".guide-count").inner_text().startswith('10')
            if i==12:
                field=p.locator('#physicianVoice textarea').first
                field.fill('')
                guide.get_by_role('button', name='Use sample request').click()
                assert '342 ng/L' in field.input_value()
                if width==1366 and os.getenv("TOUR_LIVE_UPDATE")=="1":
                    revision=p.evaluate("current().revision")
                    p.locator('[data-voice=submit]').click()
                    p.locator('[data-voice=apply]').wait_for(timeout=60000)
                    assert p.evaluate("current().revision")==revision
                    p.locator('[data-voice=apply]').click()
                    p.wait_for_function("current().revision > "+str(revision))
            if i==13:
                if width==1366 and os.getenv("TOUR_LIVE_UPDATE")=="1":
                    assert p.locator('#voiceAssessment').is_visible()
                    assert "live assessment" in guide.locator("p").inner_text()
                    p.wait_for_function("current().voiceAssessment?.status==='draft' && current().voiceAssessment?.case_revision===current().revision", timeout=90000)
                else:
                    assert 'assessment' in p.frames[-1].locator('.trace-result').inner_text()
            if i==15:
                assert 'SBAR' in p.frames[-1].locator('.ledger').inner_text()
            if i==17:
                p.frames[-1].locator('#preview').click(timeout=4500)
                assert 'Illustrative' in p.frames[-1].locator('#status').inner_text()
            if width!=320:
                p.screenshot(path=out/f'{width}-{i+1:02d}.png',animations='disabled')
        guide.get_by_role('button',name='Finish').click()
        assert guide.count()==0 and p.locator('.guide-workspace').count()==0
        assert p.locator('#directoryRows').is_visible()
        p.get_by_role('link',name='Guided demo').click()
        p.keyboard.press('ArrowRight')
        p.keyboard.press('ArrowLeft')
        assert guide.locator('.guide-count').inner_text()=='01 / 19'
        p.keyboard.press('Escape')
        assert guide.count()==0
        assert not errors, errors
        p.close()
    # A missing feature must leave the presentation controls usable.
    p=browser.new_page()
    p.route("**/watch.html", lambda route: route.fulfill(status=503, body="Watch page unavailable"))
    p.goto(base+"/?tour=1")
    guide=p.locator("#workspace-guide")
    for _ in range(17):
        guide.locator("[data-guide=next]").click()
    guide.get_by_text("This feature is unavailable",exact=False).wait_for(timeout=16000)
    guide.locator("[data-guide=next]").click()
    assert "Back at the bedside" in guide.locator("h2").inner_text()
    guide.get_by_role("button",name="Finish").click()
    assert p.locator("#directoryRows").is_visible()
    browser.close()
print("19 real workspace features verified at 1366, 390 and 320 px.")
