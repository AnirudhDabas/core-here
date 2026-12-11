"""Check the patient and nursing workspaces with disposable same-origin browser storage."""
import os
import time
from urllib.parse import parse_qs, urlsplit
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(os.getenv("UI_REVIEW_OUTPUT", ".evaluation/care-views"))
out.mkdir(exist_ok=True, parents=True)
url = os.getenv("APP_URL", "http://127.0.0.1:8128")
with sync_playwright() as pw:
    exe = Path(pw.chromium.executable_path)
    if not exe.exists():
        exe = next((Path(os.environ["LOCALAPPDATA"]) / "ms-playwright").glob("chromium-*/chrome-win64/chrome.exe"))
    browser = pw.chromium.launch(executable_path=str(exe))
    context = browser.new_context(viewport={"width":1366,"height":850}, reduced_motion="reduce",
                                  permissions=["clipboard-read", "clipboard-write"])
    errors = []
    context.on("page", lambda p: p.on("pageerror", lambda e: errors.append(str(e))))
    physician = context.new_page()
    physician.goto(url)
    physician.locator("#advanceClock").click()  # The 3 h sample is now available to the phone brief.
    physician.locator('#directoryRows [data-patient="shah-demo"]').click()
    physician.wait_for_function("typeof current==='function' && current()?.extraction")
    physician.locator('#pvBtn').click()
    physician.locator('#pvOpen').wait_for()
    physician.locator('#pvClose').click()
    physician.locator('.view-switch summary').click()
    tabs = []
    for label in ("Patient view", "Nurse view"):
        with context.expect_page() as new:
            physician.get_by_role("link", name=label).click()
        new.value.locator('main h1').wait_for()
        tabs.append(new.value)
    patient,nurse = tabs
    patient.wait_for_url("**/patient.html?t=*")
    assert "not ready to share" in patient.locator('.result').inner_text()
    assert patient.locator('a[href="watch.html"]').count() == 1
    assert "185" not in patient.locator('main').inner_text()
    nurse.get_by_role("button", name="Prepare handoff").click()
    assert "confirmation pending" in nurse.locator('.ledger h2').inner_text()
    physician.locator('[data-tab=chart]').click()
    physician.locator('#inputForm .review-foot button').click()
    physician.wait_for_function("current().prediction?.model?.kind==='mock'")
    brief_url = url + "/patient-view/" + parse_qs(urlsplit(patient.url).query)["t"][0]
    def wait_for_shared_results(count):
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            brief = patient.request.get(brief_url).json()
            if brief["results_confirmed"] and len(brief["troponins"]) == count:
                patient.reload()
                return
            time.sleep(.2)
        raise AssertionError("Phone brief did not receive the confirmed chart revision")
    wait_for_shared_results(2)
    patient.get_by_text("Your latest troponin level was higher than your first.",exact=True).wait_for()
    assert "%" not in patient.locator('main').inner_text()
    patient.locator('.numbers summary').first.click()
    assert '342' in patient.locator('.numbers ol').inner_text()
    patient.locator('[data-q]').first.check()
    patient.locator('#ownQ').fill('Can we go over the timing together?')
    patient.locator('#showQs').click()
    assert patient.locator('dialog[open] li').count()==2
    patient.locator('dialog button').click()
    nurse.locator('#bedside').fill('Patient asks to review the blood test timing.')
    nurse.locator('#request').fill('Please review the serial results at handover.')
    nurse.locator('#copyHandoff').click()
    nurse.get_by_text('Copied to clipboard',exact=False).wait_for()
    copied=nurse.evaluate("navigator.clipboard.readText()")
    assert '342 ng/L' in copied and 'Please review' in copied and 'Patient asks' in copied
    nurse.evaluate("Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async()=>{throw Error('test clipboard denied')}})")
    nurse.locator('#copyHandoff').click()
    nurse.get_by_text('Clipboard unavailable.',exact=False).wait_for()
    nurse.evaluate("delete navigator.clipboard.writeText")
    nurse.get_by_role("button", name="Observations",exact=True).click()
    for width, device in [(1366,"desktop"),(390,"mobile"),(320,"compact")]:
        for p, role in [(patient,"patient"),(nurse,"nurse")]:
            p.set_viewport_size({"width":width,"height":850})
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (device,role)
            if width!=320:
                p.screenshot(path=out/f"{role}-{device}.png",full_page=True)
    nurse.get_by_role("button", name="Prepare handoff").click()
    nurse.set_viewport_size({"width":980,"height":820})
    nurse.screenshot(path=out/"nurse-handoff.png",full_page=True)
    if os.getenv("CARE_LIVE_UPDATE") == "1":
        physician.locator('[data-tab=summary]').click()
        if not physician.locator('#physicianVoice').is_visible():
            physician.locator('#openPhysicianVoice').click()
        physician.locator('[data-voice=text]').fill('Withdraw the 342 ng/L three-hour troponin result because it was filed under the wrong encounter.')
        physician.locator('[data-voice=submit]').click()
        physician.locator('[data-voice=apply]:visible, [data-voice=retry]:visible').first.wait_for(timeout=90000)
        if physician.locator('[data-voice=retry]').is_visible():
            physician.locator('[data-voice=retry]').click(timeout=90000)
        physician.locator('[data-voice=apply]').click(timeout=90000)
        nurse.get_by_text('One troponin result was withdrawn in this revision.',exact=False).wait_for(timeout=90000)
    else:
        # Simulate another tab persisting the next confirmed revision. The physician reducer
        # and the actual proposal workflow have their own tests. This checks reactivity at the storage boundary.
        physician.evaluate("""() => {
          const p=current();
          p.revision++;
          for (const o of p.temporal.observations) if (o.value===342 && /troponin/i.test(o.test)) o.retraction={revision:p.revision};
          persist(); render();
        }""")
    wait_for_shared_results(1)
    patient.get_by_text("Your first heart blood test is back.",exact=True).wait_for()
    assert '342' not in patient.locator('.numbers ol').inner_text()
    assert nurse.locator('#bedside').input_value()==''
    assert nurse.locator('#request').input_value()==''
    assert nurse.locator('#copyHandoff').is_disabled()
    assert 'previous draft was cleared' in nurse.locator('#copyStatus').inner_text()
    assert '342 ng/L' not in nurse.locator('.handoff').inner_text()
    other=context.new_page()
    other.goto(url+'/care.html?view=patient&case=missing')
    other.get_by_text('Encounter unavailable',exact=True).wait_for()
    assert 'Mr. Shah' not in other.locator('main').inner_text()
    # Isolated contract fixture for the unavailable approved-model export.
    approved = browser.new_context()
    # Isolate the original care component's approved-score contract from the phone-page redirect.
    # The normal phone route was exercised above and always omits the probability.
    approved.route("**/care-survey.js", lambda route: route.fulfill(content_type="text/javascript", body=""))
    approved.route("**/health", lambda route: route.fulfill(json={
        "model_selection":"approved","model_version":"fixture-version","model_status":"ready"
    }))
    fixture = approved.new_page()
    fixture.goto(url+'/care.html?view=patient&case=contract')
    fixture.evaluate("""() => {
      const p={id:'contract',name:'Contract fixture',revision:3,confirmed:true,
               predictedRevision:3, prediction:{model_status:'ready', probability:0.12,
               model:{kind:'approved',version:'fixture-version'}}};
      localStorage.setItem(clinicalStorageKey('approved'),JSON.stringify({version:2,patients:[p]}));
    }""")
    fixture.reload()
    fixture.get_by_text('See my computer estimate',exact=True).click()
    assert '12%' in fixture.locator('.numbers').inner_text()
    for field,value in [('version','earlier-version'),('kind','mock')]:
        fixture.evaluate("""([field,value]) => {
          const key=clinicalStorageKey('approved'), s=JSON.parse(localStorage.getItem(key));
          s.patients[0].prediction.model={kind:'approved',version:'fixture-version',[field]:value};
          localStorage.setItem(key,JSON.stringify(s));
        }""", [field,value])
        fixture.reload()
        fixture.locator('.visit-head').wait_for()
        assert not fixture.get_by_text('See my computer estimate').count()
    fixture.route("**/health", lambda route: route.fulfill(status=503))
    fixture.reload()
    fixture.get_by_text('Encounter unavailable',exact=True).wait_for()
    assert '12%' not in fixture.locator('main').inner_text()
    approved.close()
    assert not errors,errors
    print("Desktop, mobile, handoff, revision change and case isolation passed.")
    browser.close()
