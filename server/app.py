"""Tutuquşu səs serveri. OpenAI açarı varsa dərs səslərini o hazırlayır.
ElevenLabs konfiqurasiyası ilə əvvəlki sorğular da işləyir.
Açarlar serverin mühitində qalır.

  POST /tts   {"text": "...", "voice": "<istəyə görə>"}  -> audio/mpeg
  POST /stt   (audio faylı, body-də xam bayt)            -> {"text": "..."}
  GET  /health                                           -> {"ok": true, ...}

Səs üçün hər POST sorğusunda X-App-Key başlığı APP_KEY ilə eyni olmalıdır.
Eyni mətn bir dəfə yaradılır və diskdə saxlanılır (kredit qənaəti).
Aylıq simvol limiti (MONTHLY_CHAR_LIMIT) keçiləndə 429 qaytarır.
"""

import hashlib
import hmac
import json
import os
import shutil
import threading
import time
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

API_KEY = os.environ.get("ELEVENLABS_API_KEY", "")
OPENAI_KEY = os.environ.get("OPENAI_API_KEY", "").strip()
APP_KEY = os.environ.get("APP_KEY", "")
OPENAI_AUDIO = "https://api.openai.com/v1/audio"
LESSON_VOICES = {
    "adult": os.environ.get("OPENAI_ADULT_VOICE") or "marin",
    "male": os.environ.get("OPENAI_MALE_VOICE") or "cedar",
    "kid": os.environ.get("OPENAI_KID_VOICE") or "shimmer",
    "boy": os.environ.get("OPENAI_BOY_VOICE") or "echo",
}
VOICE = os.environ.get("ELEVENLABS_VOICE_ID", "")
if OPENAI_KEY:
    TTS_MODEL = os.environ.get("OPENAI_TTS_MODEL") or "gpt-4o-mini-tts"
    STT_MODEL = os.environ.get("OPENAI_STT_MODEL") or "gpt-transcribe"
else:
    TTS_MODEL = os.environ.get("TTS_MODEL", "eleven_v3")
    STT_MODEL = os.environ.get("STT_MODEL", "scribe_v1")
MONTHLY_CHAR_LIMIT = int(os.environ.get("MONTHLY_CHAR_LIMIT", "9000"))
MONTHLY_STT_SECONDS = int(os.environ.get("MONTHLY_STT_SECONDS", "1800"))
PER_IP_PER_MIN = int(os.environ.get("PER_IP_PER_MIN", "30"))
DATA = os.environ.get("DATA_DIR", "/data")
PORT = int(os.environ.get("PORT", "8080"))
MAX_TEXT = 300
MAX_AUDIO = 2 * 1024 * 1024
BASE = "https://api.elevenlabs.io/v1"

os.makedirs(os.path.join(DATA, "cache"), exist_ok=True)
_lock = threading.Lock()
_hits: dict[str, list[float]] = {}


def _usage_path() -> str:
    return os.path.join(DATA, f"usage-{time.strftime('%Y-%m')}.json")


def _usage() -> dict:
    try:
        with open(_usage_path()) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"chars": 0, "stt_seconds": 0.0, "tts_calls": 0, "stt_calls": 0, "cache_hits": 0}


def _save_usage(u: dict) -> None:
    tmp = _usage_path() + ".tmp"
    with open(tmp, "w") as f:
        json.dump(u, f)
    os.replace(tmp, _usage_path())


def _rate_ok(ip: str) -> bool:
    now = time.time()
    with _lock:
        lst = [t for t in _hits.get(ip, []) if now - t < 60]
        if len(lst) >= PER_IP_PER_MIN:
            _hits[ip] = lst
            return False
        lst.append(now)
        _hits[ip] = lst
        return True


def _call(url: str, body: bytes, ctype: str, accept: str) -> bytes:
    auth = {"Authorization": f"Bearer {OPENAI_KEY}"} if OPENAI_KEY else {"xi-api-key": API_KEY}
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={**auth, "Content-Type": ctype, "Accept": accept},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def _default_voice() -> str:
    """Səs seçilməyibsə, hesabdakı ilk səsi götürür (bir dəfə)."""
    global VOICE
    if VOICE:
        return VOICE
    req = urllib.request.Request(f"{BASE}/voices", headers={"xi-api-key": API_KEY})
    with urllib.request.urlopen(req, timeout=20) as r:
        voices = json.load(r).get("voices", [])
    VOICE = voices[0]["voice_id"] if voices else ""
    return VOICE


# Only nicknames and relationships persist. A live school position expires in memory.
import math
import re
import secrets
import sqlite3
from contextlib import closing

_social_lock = threading.Lock()
_presence = {}
_limits = {}
_friends_db = os.path.join(DATA, 'friends.sqlite3')
with closing(sqlite3.connect(_friends_db)) as db:
    db.executescript('''
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS pupils (
          id INTEGER PRIMARY KEY, token TEXT UNIQUE, nick TEXT, alias TEXT UNIQUE, code TEXT UNIQUE);
        CREATE TABLE IF NOT EXISTS pairs (
          a INTEGER, b INTEGER, sender INTEGER, state TEXT,
          PRIMARY KEY(a,b), CHECK(a<b));
        CREATE INDEX IF NOT EXISTS by_b ON pairs(b);
    ''')


def _allow(key, limit, seconds=60):
    now = time.monotonic()
    if len(_limits) > 1024:
        for old in [k for k, v in _limits.items() if v[0] <= now]:
            del _limits[old]
    until, count = _limits.get(key, (0, 0))
    if until <= now:
        until, count = now + seconds, 0
    if count >= limit:
        return False
    _limits[key] = until, count + 1
    return True


def _pose(p):
    if not isinstance(p, dict):
        return None
    if not all(type(p.get(k)) in (float, int) and abs(p[k]) <= 500 and math.isfinite(p[k])
               for k in ('x', 'z', 'ry')):
        return None
    if type(p.get('f')) != int or not 0 <= p['f'] <= 20:
        return None
    return {k: round(p[k], 2) for k in ('x','z','ry','f')} | {'sit': p.get('sit') is True}


def _friends(db, ip, token, req):
    action = req.get('action')
    if not isinstance(action, str) or not isinstance(req.get('target', ''), str):
        return {'error': 'invalid'}
    target = req.get('target', '').strip().lstrip('@')
    if len(target) > 24:
        return {'error': 'invalid'}
    if not _allow(('ip',ip), 1800):
        return {'error': 'limit'}
    me = db.execute('SELECT * FROM pupils WHERE token=?', (token,)).fetchone()
    if not me:
        if action != 'register':
            return {'error': 'register'}
        if not _allow(('register',ip), 30, 3600):
            return {'error': 'limit'}
        if not re.fullmatch('[a-zA-ZəƏğĞüÜöÖşŞçÇıİ][a-zA-ZəƏğĞüÜöÖşŞçÇıİ0-9_]{2,17}', target):
            return {'error': 'nickname'}
        code = str(secrets.randbelow(90000000) + 10000000)
        while db.execute('SELECT 1 FROM pupils WHERE code=?', (code,)).fetchone():
            code = str(secrets.randbelow(90000000) + 10000000)
        try:
            db.execute('INSERT INTO pupils(token,nick,alias,code) VALUES(?,?,?,?)',
                       (token, target, target.replace('İ','i').casefold(), code))
        except sqlite3.IntegrityError:
            return {'error': 'taken'}
        me = db.execute('SELECT * FROM pupils WHERE token=?', (token,)).fetchone()
    uid = me['id']
    now = time.monotonic()
    if not _allow(('user',uid), 120):
        return {'error': 'limit'}
    if action == 'offline':
        _presence.pop(uid, None)
        return {'ok': True}
    result = {'nick': me['nick'], 'code': me['code'], 'people': []}
    if action not in ('register','sync'):
        if not _allow(('edit',uid), 24) or not _allow(('edit-ip',ip), 240):
            return {'error': 'limit'}
        other = db.execute('SELECT id,nick,code FROM pupils WHERE code=? OR alias=?',
                           (target, target.replace('İ','i').casefold())).fetchone()
        if not other:
            return {'error': 'missing'}
        oid = other['id']
        if uid == oid:
            return {'error': 'self'}
        pair = tuple(sorted([uid,oid]))
        link = db.execute('SELECT * FROM pairs WHERE a=? AND b=?', pair).fetchone()
        state = link['state'] if link else None
        if state == 'blocked':
            if action != 'unblock' or link['sender'] != uid:
                return {'error': 'missing'}
            db.execute('DELETE FROM pairs WHERE a=? AND b=?', pair)
        elif action == 'find':
            result['found'] = other['nick']
        elif action == 'invite':
            if link:
                return {'error': 'exists'}
            if not _allow(('invite',uid), 12, 600):
                return {'error': 'limit'}
            for person in pair:
                if db.execute("SELECT COUNT(*) FROM pairs WHERE (a=? OR b=?) AND state!='blocked'",
                              (person,person)).fetchone()[0] >= 80:
                    return {'error': 'full'}
            db.execute('INSERT INTO pairs VALUES (?,?,?,?)', (*pair, uid, 'pending'))
        elif not link:
            return {'error': 'missing'}
        elif action == 'block':
            db.execute("UPDATE pairs SET state='blocked', sender=? WHERE a=? AND b=?", (uid,*pair))
        elif action == 'accept' and state == 'pending' and link['sender'] != uid:
            db.execute("UPDATE pairs SET state='friends' WHERE a=? AND b=?", pair)
        elif (action == 'remove' and state == 'friends') or (state == 'pending' and
                action == ('cancel' if link['sender'] == uid else 'decline')):
            db.execute('DELETE FROM pairs WHERE a=? AND b=?', pair)
        else:
            return {'error': 'invalid'}
    for old in [k for k,v in _presence.items() if now-v[0] > 18]:
        del _presence[old]
    _presence[uid] = now, _pose(req.get('pose'))
    for row in db.execute('''SELECT p.id,p.nick,f.state,f.sender FROM pairs f
        JOIN pupils p ON p.id=CASE WHEN f.a=? THEN f.b ELSE f.a END
        WHERE f.a=? OR f.b=? ORDER BY p.alias''', (uid, uid, uid)):
        status = row['state']
        if status == 'blocked' and row['sender'] != uid:
            continue
        if status == 'pending':
            status = 'out' if row['sender'] == uid else 'in'
        item = {'nick': row['nick'], 'state': status}
        if status == 'friends':
            active = _presence.get(row['id'])
            item['online'] = bool(active)
            if active and active[1] and now-active[0] < 9:
                item['pose'] = active[1]
        result['people'].append(item)
    return result


class Handler(BaseHTTPRequestHandler):
    server_version = "Tutuqusu/1.0"

    def _send(self, code: int, body: bytes, ctype: str = "application/json", extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code: int, obj: dict):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode())

    def _ip(self) -> str:
        return (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()

    def _auth(self) -> bool:
        key = self.headers.get("X-App-Key", "")
        if not APP_KEY or not hmac.compare_digest(key, APP_KEY):
            self._json(401, {"error": "unauthorized"})
            return False
        if not _rate_ok(self._ip()):
            self._json(429, {"error": "too_many_requests"})
            return False
        return True

    def log_message(self, fmt, *args):  # mətnləri loga yazmırıq
        if self.path == '/friends':
            return
        print(f"{time.strftime('%H:%M:%S')} {self.command} {self.path.split('?')[0]} {args[1] if len(args) > 1 else ''}", flush=True)

    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/")
        downloads = {
            "": "Tutuqusu.apk",
            "/Tutuqusu.apk": "Tutuqusu.apk",
            "/Tutuqusu-kohne-planset.apk": "Tutuqusu-kohne-planset.apk",
        }
        if path in downloads:
            name = downloads[path]
            try:
                apk = open(os.path.join(DATA, "downloads", name), "rb")
            except FileNotFoundError:
                return self._json(404, {"error": "release_unavailable"})
            with apk:
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.android.package-archive")
                self.send_header("Content-Disposition", f'attachment; filename="{name}"')
                self.send_header("Content-Length", str(os.fstat(apk.fileno()).st_size))
                self.end_headers()
                shutil.copyfileobj(apk, self.wfile)
            return
        if path.endswith("/health"):
            u = _usage()
            return self._json(200, {
                "ok": True,
                "friends": True,
                "configured": bool((OPENAI_KEY or API_KEY) and APP_KEY),
                "provider": "openai" if OPENAI_KEY else "elevenlabs" if API_KEY else None,
                "chars_used": u["chars"],
                "chars_limit": MONTHLY_CHAR_LIMIT,
                "stt_seconds_used": round(u["stt_seconds"]),
                "stt_seconds_limit": MONTHLY_STT_SECONDS,
            })
        self._json(404, {"error": "not_found"})

    def _friends_post(self):
        auth = self.headers.get('Authorization', '')
        if not re.fullmatch('Bearer [0-9a-f]{64}', auth):
            return self._json(401, {'error': 'unauthorized'})
        token = hashlib.sha256(auth[7:].encode()).hexdigest()
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 2048:
                raise ValueError
            self.connection.settimeout(6)
            req = json.loads(self.rfile.read(size))
            if not isinstance(req,dict):
                raise ValueError
            with _social_lock, closing(sqlite3.connect(_friends_db)) as db, db:
                db.row_factory = sqlite3.Row
                result = _friends(db, self._ip(), token, req)
            self._json(429 if result.get('error') == 'limit' else 200, result)
        except (ValueError, RecursionError, TimeoutError):
            self._json(400, {'error': 'invalid'})
        except sqlite3.Error:
            self._json(503, {'error': 'network'})

    def do_POST(self):
        path = self.path.split("?")[0].rstrip("/")
        if path == '/friends':
            return self._friends_post()
        if not self._auth():
            return
        if not (OPENAI_KEY or API_KEY):
            return self._json(503, {"error": "not_configured"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0:
                return self._json(400, {"error": "invalid_length"})
            if path.endswith("/tts"):
                return self._tts(length)
            if path.endswith("/stt"):
                return self._stt(length)
        except urllib.error.HTTPError as e:
            print("upstream", e.code, flush=True)
            return self._json(502 if e.code >= 500 else e.code, {"error": "upstream", "status": e.code})
        except ValueError:
            return self._json(400, {"error": "invalid_input"})
        except Exception as e:  # noqa: BLE001
            print("error", type(e).__name__, flush=True)
            return self._json(500, {"error": "server"})
        self._json(404, {"error": "not_found"})

    def _tts(self, length: int):
        if length > 4096:
            return self._json(413, {"error": "too_large"})
        req = json.loads(self.rfile.read(length) or b"{}")
        if not isinstance(req, dict) or not isinstance(req.get("text"), str):
            return self._json(400, {"error": "invalid_text"})
        text = req["text"].strip()[:MAX_TEXT]
        if not text:
            return self._json(400, {"error": "empty"})
        voice = str(req.get("voice") or "")
        if OPENAI_KEY:
            role = voice or "adult"
            voice = LESSON_VOICES.get(role, role)
            if voice not in LESSON_VOICES.values():
                return self._json(400, {"error": "unknown_lesson_voice"})
            instructions = "Speak clearly and gently in Azerbaijani, for a school lesson."
            if req.get("lang") == "en":
                instructions = "Speak clearly in English for a school lesson."
            if req.get("slow") is True:
                instructions += " Speak slowly, with natural pauses."
            url = f"{OPENAI_AUDIO}/speech"
            payload = {"model": TTS_MODEL, "voice": voice, "input": text,
                       "instructions": instructions, "response_format": "mp3"}
            cache_key = json.dumps(payload, sort_keys=True)
        else:
            voice = voice or _default_voice()
            url = f"{BASE}/text-to-speech/{voice}?output_format=mp3_44100_64"
            payload = {"text": text, "model_id": TTS_MODEL, "language_code": "az"}
            cache_key = f"{TTS_MODEL}|{voice}|{text}"
        key = hashlib.sha256(cache_key.encode()).hexdigest()
        path = os.path.join(DATA, "cache", key + ".mp3")
        if os.path.exists(path):
            with _lock:
                u = _usage()
                u["cache_hits"] += 1
                _save_usage(u)
            with open(path, "rb") as f:
                return self._send(200, f.read(), "audio/mpeg", {"X-Cache": "hit"})
        with _lock:
            u = _usage()
            if u["chars"] + len(text) > MONTHLY_CHAR_LIMIT:
                return self._json(429, {"error": "monthly_limit"})
            u["chars"] += len(text)
            u["tts_calls"] += 1
            _save_usage(u)
        try:
            audio = _call(url, json.dumps(payload).encode(), "application/json", "audio/mpeg")
            if not audio:
                raise OSError("empty audio")
        except Exception:
            with _lock:
                u = _usage()
                u["chars"] = max(0, u["chars"] - len(text))
                u["tts_calls"] = max(0, u["tts_calls"] - 1)
                _save_usage(u)
            raise
        tmp = f"{path}.{uuid.uuid4().hex}.tmp"
        with open(tmp, "wb") as f:
            f.write(audio)
        os.replace(tmp, path)
        self._send(200, audio, "audio/mpeg", {"X-Cache": "miss"})

    def _stt(self, length: int):
        if length <= 0 or length > MAX_AUDIO:
            return self._json(413, {"error": "too_large"})
        audio = self.rfile.read(length)
        # Təxmini müddət: m4a 64 kbit/s ~ 8 KB/s
        seconds = max(1.0, len(audio) / 8000)
        with _lock:
            u = _usage()
            if u["stt_seconds"] + seconds > MONTHLY_STT_SECONDS:
                return self._json(429, {"error": "monthly_limit"})
            u["stt_seconds"] += seconds
            u["stt_calls"] += 1
            _save_usage(u)
        boundary = uuid.uuid4().hex
        ctype = self.headers.get("Content-Type") or "audio/mp4"
        parts = []
        if OPENAI_KEY:
            url = f"{OPENAI_AUDIO}/transcriptions"
            fields = (("model", STT_MODEL), ("language", "az"))
        else:
            url = f"{BASE}/speech-to-text"
            fields = (("model_id", STT_MODEL), ("language_code", "aze"), ("tag_audio_events", "false"))
        for name, value in fields:
            parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="audio.m4a"\r\n'
            f"Content-Type: {ctype}\r\n\r\n".encode() + audio + b"\r\n"
        )
        parts.append(f"--{boundary}--\r\n".encode())
        try:
            res = json.loads(_call(url, b"".join(parts), f"multipart/form-data; boundary={boundary}", "application/json"))
        except Exception:
            with _lock:
                u = _usage()
                u["stt_seconds"] = max(0.0, u["stt_seconds"] - seconds)
                u["stt_calls"] = max(0, u["stt_calls"] - 1)
                _save_usage(u)
            raise
        self._json(200, {"text": res.get("text", ""), "language": res.get("language_code", "az" if OPENAI_KEY else "")})


if __name__ == "__main__":
    print(f"Tutuqusu ses serveri :{PORT} (TTS {TTS_MODEL}, STT {STT_MODEL})", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
