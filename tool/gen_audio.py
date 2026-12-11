"""assets/audio/<id>.mp3 səs fayllarını yaradır.

İstifadə: python tool/gen_audio.py build/phrases.json assets/audio

- ELEVENLABS_API_KEY varsa (GitHub Secret), Azərbaycan dilindəki ifadələr
  ElevenLabs (Eleven v3) ilə səsləndirilir. Pulsuz planın aylıq limitinə
  görə hər yığımda ən çox ELEVEN_BUDGET simvol göndərilir. Əvvəlcə sözlər,
  sonra təriflər və suallar. Limit bitəndə qalanlar edge-tts ilə qalır və
  növbəti aylarda tədricən ElevenLabs səsinə keçir.
- Açar yoxdursa hər şey edge-tts (az-AZ-BanuNeural) ilə yaradılır.
- .engine.json hansı faylın hansı mətnlə və hansı xidmətlə yarandığını
  saxlayır. Mətn dəyişəndə fayl yenidən yaradılır.
- Diktorun yazdığı fayllara (manifestdə olmayan) toxunulmur.
"""
import asyncio
import hashlib
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request

import edge_tts

VOICES = {"az": "az-AZ-BanuNeural", "en": "en-US-AnaNeural"}
ELEVEN_KEY = os.environ.get("ELEVENLABS_API_KEY", "").strip()
ELEVEN_VOICE = os.environ.get("ELEVENLABS_VOICE_ID", "").strip()
# Şagird personajlar üçün uşaq səsi (ElevenLabs səs kitabxanasından). Yoxdursa edge-tts ilə incə səs.
ELEVEN_KID_VOICE = os.environ.get("ELEVENLABS_KID_VOICE_ID", "").strip()
ELEVEN_MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_v3")
ELEVEN_BUDGET = int(os.environ.get("ELEVEN_BUDGET", "8000"))


def digest(item) -> str:
    v = item.get("voice", "adult")
    key = f"{item['text']}|{item['slow']}|{item.get('lang', 'az')}" + ("" if v == "adult" else f"|{v}")
    return hashlib.sha1(key.encode()).hexdigest()[:12]


def priority(item) -> int:
    """Kiçik rəqəm: ElevenLabs-a birinci göndərilir."""
    i = item["id"]
    if item.get("lang", "az") != "az":
        return 9
    if i.startswith(("praise_", "sp_", "q_", "greet", "lesson_done", "your_turn", "look_again", "finished")):
        return 1
    if "_" not in i:  # sözlər: pisik, alma ...
        return 0
    if i.endswith("_yavas"):
        return 2
    if i.startswith("num_"):
        return 3
    return 4


class Eleven:
    def __init__(self):
        self.left = ELEVEN_BUDGET
        self.on = bool(ELEVEN_KEY)
        self.voice = ELEVEN_VOICE

    def _voice(self):
        if self.voice:
            return self.voice
        req = urllib.request.Request("https://api.elevenlabs.io/v1/voices", headers={"xi-api-key": ELEVEN_KEY})
        with urllib.request.urlopen(req, timeout=30) as r:
            voices = json.load(r).get("voices", [])
        if not voices:
            raise RuntimeError("ElevenLabs hesabında səs yoxdur")
        self.voice = voices[0]["voice_id"]
        print(f"ElevenLabs səsi: {voices[0].get('name')}")
        return self.voice

    def speak(self, item, path: pathlib.Path) -> bool:
        if not self.on or len(item["text"]) > self.left:
            return False
        text = item["text"]
        body = json.dumps({
            "text": text,
            "model_id": ELEVEN_MODEL,
            "language_code": "az",
            "voice_settings": {"stability": 0.5, "similarity_boost": 0.75, "speed": 0.8 if item["slow"] else 0.95},
        }).encode()
        try:
            req = urllib.request.Request(
                f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVEN_KID_VOICE if item.get('voice') == 'kid' else self._voice()}?output_format=mp3_44100_64",
                data=body,
                method="POST",
                headers={"xi-api-key": ELEVEN_KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"},
            )
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
        except urllib.error.HTTPError as e:
            msg = e.read()[:200].decode("utf-8", "replace")
            print(f"ElevenLabs xətası {e.code}: {msg}. Qalanlar edge-tts ilə.", file=sys.stderr)
            self.on = False  # limit bitib və ya açar səhvdir
            return False
        except Exception as e:  # noqa: BLE001
            print(f"ElevenLabs: {e}", file=sys.stderr)
            return False
        if len(data) < 500:
            return False
        path.write_bytes(data)
        self.left -= len(text)
        return True


async def edge(item, path: pathlib.Path, sem) -> bool:
    rate = "-35%" if item["slow"] else "-10%"
    lang = item.get("lang", "az")
    pitch = "+8Hz" if lang == "az" else "+0Hz"
    if item.get("voice") == "kid":
        # Uşaq səsi: daha incə və bir az cəld
        pitch, rate = "+60Hz", ("-20%" if item["slow"] else "+4%")
    async with sem:
        for attempt in range(4):
            try:
                await edge_tts.Communicate(item["text"], VOICES[lang], rate=rate, pitch=pitch).save(str(path))
                if path.stat().st_size > 0:
                    return True
            except Exception as e:  # şəbəkə xətası: yenidən cəhd
                print(f"{item['id']}: {e}", file=sys.stderr)
            await asyncio.sleep(2 * (attempt + 1))
    if path.exists():
        path.unlink()
    return False


async def main():
    phrases = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    out = pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    man_path = out / ".engine.json"
    try:
        manifest = json.loads(man_path.read_text())
    except (OSError, ValueError):
        # Köhnə keş: bütün mövcud fayllar CI-də edge-tts ilə yaradılıb
        manifest = {
            p["id"]: {"engine": "edge", "hash": digest(p)}
            for p in phrases
            if (out / f"{p['id']}.mp3").exists()
        }

    eleven = Eleven()
    sem = asyncio.Semaphore(6)
    stats = {"eleven": 0, "edge": 0, "kept": 0, "failed": 0}

    # 1) ElevenLabs: prioritet sırası ilə, edge-tts ilə olanları da əvəzləyir
    if eleven.on:
        order = sorted(phrases, key=priority)
        for item in order:
            if item.get("lang", "az") != "az" or not eleven.on:
                continue
            if item.get("voice") == "kid" and not ELEVEN_KID_VOICE:
                continue
            m = manifest.get(item["id"])
            path = out / f"{item['id']}.mp3"
            if m and m.get("engine") == "eleven" and m.get("hash") == digest(item) and path.exists():
                continue
            if path.exists() and not m:
                continue  # diktor faylı
            if eleven.left < len(item["text"]):
                continue
            if eleven.speak(item, path):
                manifest[item["id"]] = {"engine": "eleven", "hash": digest(item)}
                stats["eleven"] += 1
        print(f"ElevenLabs: {stats['eleven']} fayl, qalan büdcə {eleven.left} simvol")

    # 2) Qalanlar: edge-tts
    async def one(item):
        path = out / f"{item['id']}.mp3"
        m = manifest.get(item["id"])
        if path.exists() and path.stat().st_size > 0 and (not m or m.get("hash") == digest(item)):
            if not m:
                manifest[item["id"]] = {"engine": "file", "hash": digest(item)}
            stats["kept"] += 1
            return
        if await edge(item, path, sem):
            manifest[item["id"]] = {"engine": "edge", "hash": digest(item)}
            stats["edge"] += 1
        else:
            stats["failed"] += 1
            print(f"XƏBƏRDARLIQ: səs yaradılmadı, TTS işlənəcək: {item['id']}", file=sys.stderr)

    await asyncio.gather(*(one(p) for p in phrases))
    man_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=0))
    print(f"{len(phrases)} ifadə: {stats}")
    if stats["failed"] > len(phrases) * 0.05:
        raise SystemExit("Səs xidməti cavab vermir, yığım dayandırıldı.")


asyncio.run(main())
