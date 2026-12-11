"""Tutuquşu səs serveri: ElevenLabs API açarını tətbiqdən gizli saxlayır.

Tətbiq bu serverə müraciət edir, server ElevenLabs-a. Açar yalnız serverdə,
ELEVENLABS_API_KEY mühit dəyişənində olur, APK-da olmur.

  POST /tts   {"text": "...", "voice": "<istəyə görə>"}  -> audio/mpeg
  POST /stt   (audio faylı, body-də xam bayt)            -> {"text": "..."}
  GET  /health                                           -> {"ok": true, ...}

Hər sorğuda X-App-Key başlığı APP_KEY ilə eyni olmalıdır.
Eyni mətn bir dəfə yaradılır və diskdə saxlanılır (kredit qənaəti).
Aylıq simvol limiti (MONTHLY_CHAR_LIMIT) keçiləndə 429 qaytarır.
"""

import hashlib
import hmac
import json
import os
import threading
import time
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

API_KEY = os.environ.get("ELEVENLABS_API_KEY", "")
APP_KEY = os.environ.get("APP_KEY", "")
VOICE = os.environ.get("ELEVENLABS_VOICE_ID", "")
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
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={"xi-api-key": API_KEY, "Content-Type": ctype, "Accept": accept},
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
        print(f"{time.strftime('%H:%M:%S')} {self.command} {self.path.split('?')[0]} {args[1] if len(args) > 1 else ''}", flush=True)

    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/")
        if path.endswith("/health"):
            u = _usage()
            return self._json(200, {
                "ok": True,
                "configured": bool(API_KEY and APP_KEY),
                "chars_used": u["chars"],
                "chars_limit": MONTHLY_CHAR_LIMIT,
                "stt_seconds_used": round(u["stt_seconds"]),
                "stt_seconds_limit": MONTHLY_STT_SECONDS,
            })
        self._json(404, {"error": "not_found"})

    def do_POST(self):
        path = self.path.split("?")[0].rstrip("/")
        if not self._auth():
            return
        if not API_KEY:
            return self._json(503, {"error": "not_configured"})
        length = int(self.headers.get("Content-Length") or 0)
        try:
            if path.endswith("/tts"):
                return self._tts(length)
            if path.endswith("/stt"):
                return self._stt(length)
        except urllib.error.HTTPError as e:
            detail = e.read()[:300].decode("utf-8", "replace")
            print("upstream", e.code, detail, flush=True)
            return self._json(502 if e.code >= 500 else e.code, {"error": "upstream", "status": e.code})
        except Exception as e:  # noqa: BLE001
            print("error", repr(e), flush=True)
            return self._json(500, {"error": "server"})
        self._json(404, {"error": "not_found"})

    def _tts(self, length: int):
        if length > 4096:
            return self._json(413, {"error": "too_large"})
        req = json.loads(self.rfile.read(length) or b"{}")
        text = str(req.get("text", "")).strip()[:MAX_TEXT]
        if not text:
            return self._json(400, {"error": "empty"})
        voice = str(req.get("voice") or "") or _default_voice()
        key = hashlib.sha256(f"{TTS_MODEL}|{voice}|{text}".encode()).hexdigest()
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
        body = json.dumps({"text": text, "model_id": TTS_MODEL, "language_code": "az"}).encode()
        audio = _call(
            f"{BASE}/text-to-speech/{voice}?output_format=mp3_44100_64",
            body, "application/json", "audio/mpeg",
        )
        tmp = path + ".tmp"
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
        for name, value in (("model_id", STT_MODEL), ("language_code", "aze"), ("tag_audio_events", "false")):
            parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="audio.m4a"\r\n'
            f"Content-Type: {ctype}\r\n\r\n".encode() + audio + b"\r\n"
        )
        parts.append(f"--{boundary}--\r\n".encode())
        res = json.loads(_call(f"{BASE}/speech-to-text", b"".join(parts), f"multipart/form-data; boundary={boundary}", "application/json"))
        self._json(200, {"text": res.get("text", ""), "language": res.get("language_code", "")})


if __name__ == "__main__":
    print(f"Tutuqusu ses serveri :{PORT} (TTS {TTS_MODEL}, STT {STT_MODEL})", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
