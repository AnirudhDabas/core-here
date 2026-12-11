"""Optional local developer routes. Provider instrumentation runs only in a child process."""
import base64
import json
import re
import subprocess
import sys
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse

from extraction.config import REPO_ROOT, has_live_access

HERE = Path(__file__).resolve().parent
router = APIRouter(include_in_schema=False)
live_lock = Lock()


def module_url(source):
    return "data:text/javascript;base64," + base64.b64encode(source.encode()).decode()


@router.get("/developer", response_class=HTMLResponse)
def developer():
    shell = (REPO_ROOT/"frontend/index.html").read_text(encoding="utf-8")
    return shell.replace('<div class="sidebar-bottom">', '<a class="side-link" href="/lab" aria-label="Intelligence Lab">Intelligence Lab ↗</a><div class="sidebar-bottom">')


@router.get("/lab", response_class=HTMLResponse)
def lab():
    # A single response includes the receipt and the production reducer for offline stepping.
    assets = REPO_ROOT/"frontend"
    dependency = module_url((assets/"assessment-state.mjs").read_text(encoding="utf-8"))
    reducer = (assets/"voice-case-store.mjs").read_text(encoding="utf-8").replace("./assessment-state.mjs", dependency)
    html = (HERE/"lab.html").read_text(encoding="utf-8")
    data = (HERE/"recordings.json").read_text(encoding="utf-8").replace("<","\\u003c")
    script = (HERE/"lab.js").read_text(encoding="utf-8").replace("./voice-case-store.mjs",module_url(reducer))
    for name in ("latency.js", "inspection.js"):
        script += "\n" + (HERE/name).read_text(encoding="utf-8")
    return HTMLResponse(html.replace("/*LAB_STYLE*/",(HERE/"lab.css").read_text(encoding="utf-8"))
                        .replace("/*LAB_SCRIPT*/",script).replace("LAB_RECEIPTS",data),
                        headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer",
                                 "Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"})


@router.get("/lab/recording.html", response_class=HTMLResponse)
def offline_copy():
    page = lab()
    page.headers["content-disposition"] = 'attachment; filename="dil-intelligence-lab.html"'
    return page


@router.post("/lab/compare")
def compare(request: Request):
    # Cross-origin pages cannot initiate paid requests. Only the fixed synthetic pair is accepted.
    origin = request.headers.get("origin", "")
    if (not request.client or request.client.host not in {"127.0.0.1","::1"}
            or request.url.hostname not in {"localhost","127.0.0.1","::1"}
            or origin != str(request.base_url).rstrip("/") or urlsplit(origin).scheme not in {"http","https"}
            or request.headers.get("x-lab-action") != "compare"):
        raise HTTPException(403,"Live comparison requires the local developer page.")
    if not has_live_access():
        raise HTTPException(503,"Cohere credentials are unavailable on the developer server.")
    if not live_lock.acquire(blocking=False):
        raise HTTPException(409,"A comparison is already running.")
    try:
        from evaluation.lab.build import project_pair
        run = subprocess.run([sys.executable,"-m","evaluation","run","--live","--router","paired","--split","development",
                              "--scenarios","navigate","--budget","2","--label","lab-navigation"],
                             cwd=REPO_ROOT,capture_output=True,text=True,timeout=100)
        match = re.search(r"Live run ([a-f0-9]{32}) \|",run.stdout)
        if run.returncode or not match:
            raise HTTPException(502,"The evaluator did not complete. No comparison was published.")
        receipt = json.loads((REPO_ROOT/".evaluation"/match[1]/"run.json").read_text(encoding="utf-8"))
        if receipt["provider_calls"] > 2 or receipt["scenario_ids"] != ["navigate"]:
            raise ValueError("Unexpected execution")
        return project_pair(receipt)
    except subprocess.TimeoutExpired:
        raise HTTPException(504,"The evaluator exceeded its time limit.") from None
    except (ValueError,OSError):
        raise HTTPException(502,"The evaluator returned an incomplete or incompatible receipt.") from None
    finally:
        live_lock.release()
