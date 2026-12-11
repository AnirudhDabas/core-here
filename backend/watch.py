"""Short-lived foreground Watch sharing. Samples stay outside the MI chart and scorer."""
from datetime import datetime, timedelta, timezone
from hmac import compare_digest
from secrets import token_urlsafe
from threading import Lock, Timer
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Request, Response
from pydantic import AwareDatetime, BaseModel, Field

router = APIRouter(prefix="/watch-api/sessions", tags=["optional watch context"])
_sessions = {}
_lock = Lock()
_lifetime = timedelta(minutes=30)


class Reading(BaseModel):
    id: UUID
    kind: Literal["heart_rate", "respiratory_rate"]
    value: float = Field(gt=0, allow_inf_nan=False)
    taken_at: AwareDatetime


class Snapshot(BaseModel):
    readings: list[Reading] = Field(max_length=240)


def _now():
    return datetime.now(timezone.utc)


def _expire(key):
    with _lock:
        _sessions.pop(key, None)


def _session(key, authorization, role):
    s = _sessions.get(key)
    if s and s["expires"] <= _now():
        del _sessions[key]
        s = None
    token = authorization[7:] if authorization and authorization.startswith("Bearer ") else ""
    if not s or not token.isascii() or not any(compare_digest(token, s[r]) for r in role):
        raise HTTPException(404, "Sharing session unavailable")
    return s


@router.post("", status_code=201)
def create(request: Request, response: Response):
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") != str(request.base_url).rstrip("/"):
        raise HTTPException(403, "Open sharing from this application")
    response.headers["Cache-Control"] = "no-store"
    with _lock:
        now = _now()
        for key in [k for k, v in _sessions.items() if v["expires"] <= now]:
            del _sessions[key]
        if len(_sessions) >= 64:
            raise HTTPException(429, "Sharing capacity reached")
        key, reader, writer = (token_urlsafe(24) for _ in range(3))
        expires = now + _lifetime
        _sessions[key] = dict(reader=reader, writer=writer, created=now, expires=expires, received=None, readings=[])
        timer = Timer(_lifetime.total_seconds(), _expire, args=(key,))
        timer.daemon = True
        _sessions[key]["timer"] = timer
        timer.start()
        return dict(id=key, reader=reader, writer=writer, expires_at=expires)


@router.get("/{key}")
def read(key: str, response: Response, authorization: str | None = Header(default=None)):
    response.headers["Cache-Control"] = "no-store"
    with _lock:
        s = _session(key, authorization, ["reader"])
        return dict(expires_at=s["expires"], received_at=s["received"], readings=s["readings"])


@router.post("/{key}/samples")
def receive(key: str, body: Snapshot, authorization: str | None = Header(default=None)):
    with _lock:
        s = _session(key, authorization, ["writer"])
        now = _now()
        if any(r.taken_at < s["created"] or r.taken_at > now + timedelta(seconds=15) for r in body.readings):
            raise HTTPException(422, "Only samples collected during this sharing session are accepted")
        if len({r.id for r in body.readings}) != len(body.readings):
            raise HTTPException(422, "Duplicate sample identifiers")
        s["readings"] = sorted(body.readings, key=lambda r: r.taken_at)
        s["received"] = now
        return dict(accepted=len(s["readings"]))


@router.delete("/{key}", status_code=204)
def stop(key: str, authorization: str | None = Header(default=None)):
    with _lock:
        _session(key, authorization, ["reader", "writer"])["timer"].cancel()
        del _sessions[key]
    return Response(status_code=204)
