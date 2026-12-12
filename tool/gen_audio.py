"""assets/audio/<id>.mp3 səs fayllarını yaradır.

Asılılıqlar: edge-tts və imageio-ffmpeg (və ya sistemdə ffmpeg)
İstifadə: python tool/gen_audio.py build/phrases.json assets/audio

- ELEVENLABS_API_KEY varsa (GitHub Secret), Azərbaycan dilindəki ifadələr
  ElevenLabs (Eleven v3) ilə səsləndirilir. Pulsuz planın aylıq limitinə
  görə hər yığımda ən çox ELEVEN_BUDGET simvol göndərilir. Əvvəlcə sözlər,
  sonra təriflər və suallar. Limit bitəndə qalanlar edge-tts ilə qalır və
  növbəti aylarda tədricən ElevenLabs səsinə keçir.
- OPENAI_API_KEY varsa (GitHub Secret), hamısı OpenAI gpt-4o-mini-tts ilə
  yaradılır: müəllim/diktor böyük səsi, şagird personajlar uşaq səsi kimi.
  Bu halda ElevenLabs işlədilmir.
- Açar yoxdursa hər şey edge-tts (az-AZ-BanuNeural) ilə yaradılır.
- .engine.json hansı faylın hansı mətnlə və hansı xidmətlə yarandığını
  saxlayır. Mətn dəyişəndə fayl yenidən yaradılır.
- Diktorun yazdığı fayllara (manifestdə olmayan) toxunulmur.
"""
import array
import asyncio
import subprocess
import hashlib
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request

import concurrent.futures
import time

import edge_tts

OPENAI_KEY = os.environ.get("OPENAI_API_KEY", "").strip()
OPENAI_MODEL = os.environ.get("OPENAI_TTS_MODEL") or "gpt-4o-mini-tts"
OPENAI_ADULT = (os.environ.get("OPENAI_ADULT_VOICE") or "marin").strip()
OPENAI_KID = (os.environ.get("OPENAI_KID_VOICE") or "shimmer").strip()  # qız
OPENAI_BOY = (os.environ.get("OPENAI_BOY_VOICE") or "echo").strip()
OPENAI_MALE = (os.environ.get("OPENAI_MALE_VOICE") or "cedar").strip()
ADULT_STYLE = (
    "Sən Azərbaycanda ibtidai sinif müəllimisən. Azərbaycan dilində, təbii Bakı tələffüzü ilə, "
    "mehriban, aydın və sakit danış. Hər səsi və hərfi dəqiq tələffüz et, tələsmə. "
    "Speak natural Azerbaijani with a native accent, warm and clear, like a kind teacher talking to young children."
)
KID_STYLE = (
    "Sən 8 yaşlı şən Azərbaycanlı uşaqsan. Azərbaycan dilində, təbii, cəld və sevincli danış, "
    "uşaq kimi incə və canlı səslə. "
    "Speak natural Azerbaijani with a native accent, sounding like a cheerful 8-year-old child: light, bright, playful."
)
BOY_STYLE = (
    "Sən 8 yaşlı şən Azərbaycanlı oğlan uşağısan. Azərbaycan dilində, təbii, cəld və sevincli danış, "
    "oğlan uşağı kimi incə, canlı səslə. "
    "Speak natural Azerbaijani with a native accent, sounding like a cheerful 8-year-old boy: bright, energetic, playful."
)
MALE_STYLE = (
    "Sən Azərbaycanda məktəb müəllimisən (kişi). Azərbaycan dilində, təbii Bakı tələffüzü ilə, "
    "mehriban, aydın və inamlı danış. Hər səsi dəqiq tələffüz et. "
    "Speak natural Azerbaijani with a native accent, warm, clear and confident, like a kind male teacher."
)
SLOW_STYLE = " Çox yavaş, hecaları bir-birindən ayıraraq de. Speak very slowly, syllable by syllable."
EN_STYLE = "Speak clear, friendly American English for young children learning their first English words."

VOICES = {"az": "az-AZ-BanuNeural", "en": "en-US-AnaNeural"}
ELEVEN_KEY = os.environ.get("ELEVENLABS_API_KEY", "").strip()
ELEVEN_VOICE = os.environ.get("ELEVENLABS_VOICE_ID", "").strip()
# Şagird personajlar üçün uşaq səsi (ElevenLabs səs kitabxanasından). Yoxdursa edge-tts ilə incə səs.
ELEVEN_KID_VOICE = os.environ.get("ELEVENLABS_KID_VOICE_ID", "").strip()
ELEVEN_MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_v3")
ELEVEN_BUDGET = int(os.environ.get("ELEVEN_BUDGET", "8000"))


# MP3 size alone cannot distinguish speech from an encoded silent interval.
# Decode new clips once and cache the test by exact file content.
try:
    from imageio_ffmpeg import get_ffmpeg_exe
    DECODER = get_ffmpeg_exe()
except ImportError:
    DECODER = 'ffmpeg'


def audible(data: bytes) -> bool:
    result = subprocess.run(
        [DECODER, '-nostdin', '-loglevel', 'error', '-i', 'pipe:0',
         '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'],
        input=data, capture_output=True, timeout=15,
    )
    if result.returncode:
        return False
    pcm = array.array('h', result.stdout)
    if sys.byteorder != 'little':
        pcm.byteswap()
    return len(pcm) >= 1600 and sum(abs(v) > 300 for v in pcm) >= 260


def audit_cache(out, manifest, phrases):
    def inspect(item):
        name = item['id']
        meta = manifest.get(name)
        path = out / f'{name}.mp3'
        if not meta or meta.get('engine') == 'file' or not path.is_file():
            return None
        data = path.read_bytes()
        fingerprint = hashlib.sha256(data).hexdigest()
        if meta.get('audible') == fingerprint:
            return None
        if audible(data):
            meta['audible'] = fingerprint
            return None
        return name

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        silent = {name for name in pool.map(inspect, phrases) if name}
    if len(silent) > max(5, len(phrases) // 10):
        raise SystemExit('Keşdə həddən çox səssiz fayl var. Dekoderi yoxlayın.')
    for name in silent:
        manifest[name]['hash'] = 'silent'
    print(f'Səssiz fayllar: {len(silent)}')
    return silent


def verified(item, engine, path):
    return {'engine': engine, 'hash': digest(item),
            'audible': hashlib.sha256(path.read_bytes()).hexdigest()}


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
        if len(data) < 500 or not audible(data):
            return False
        path.write_bytes(data)
        self.left -= len(text)
        return True


def too_small(item) -> int:
    """Bu mətn üçün mp3 bundan kiçikdirsə, səs yarımçıq kəsilib."""
    return 3000 if len(item["text"]) >= 4 else 500


class OpenAITTS:
    def __init__(self):
        self.repair = set()
        self.on = bool(OPENAI_KEY)
        self.fails = 0

    def speak(self, item, path: pathlib.Path) -> bool:
        if not self.on:
            return False
        lang = item.get("lang", "az")
        v = item.get("voice", "adult")
        styles = {"kid": KID_STYLE, "boy": BOY_STYLE, "male": MALE_STYLE}
        voices = {"kid": OPENAI_KID, "boy": OPENAI_BOY, "male": OPENAI_MALE}
        style = EN_STYLE if lang != "az" else styles.get(v, ADULT_STYLE)
        if item["slow"]:
            style += SLOW_STYLE
        text = item["text"].strip()
        if item["id"] in self.repair or len(text) <= 3:
            style += " Pronounce the supplied word or letter clearly and audibly, with no introductory words."
            text = text.rstrip('.!?') + '.'
        body = json.dumps({
            "model": OPENAI_MODEL,
            "voice": voices.get(v, OPENAI_ADULT),
            "input": text,
            "instructions": style,
            "response_format": "mp3",
        }).encode()
        for attempt in range(5):
            try:
                req = urllib.request.Request(
                    "https://api.openai.com/v1/audio/speech",
                    data=body,
                    method="POST",
                    headers={"Authorization": f"Bearer {OPENAI_KEY}", "Content-Type": "application/json"},
                )
                with urllib.request.urlopen(req, timeout=90) as r:
                    data = r.read()
                if len(data) < too_small(item) or not audible(data):
                    word = item['text'].strip().rstrip('.!?')
                    retry = [f'{word}!', f'“{word}”.', f'{word}. {word}.', f'{word}! {word}!']
                    if attempt >= len(retry):
                        return False
                    body = json.dumps({**json.loads(body), 'input': retry[attempt]}).encode()
                    continue
                path.write_bytes(data)
                return True
            except urllib.error.HTTPError as e:
                msg = e.read()[:200].decode("utf-8", "replace")
                if e.code in (429, 500, 502, 503) and "insufficient_quota" not in msg:
                    time.sleep(3 * (attempt + 1))
                    continue
                print(f"OpenAI xətası {e.code}: {msg}. Qalanlar köhnə səslə qalır.", file=sys.stderr)
                self.on = False  # açar səhvdir və ya balans bitib
                return False
            except Exception as e:  # noqa: BLE001
                print(f"OpenAI: {e}", file=sys.stderr)
                time.sleep(2 * (attempt + 1))
        self.fails += 1
        if self.fails > 20:
            self.on = False
        return False


async def edge(item, path: pathlib.Path, sem) -> bool:
    rate = "-35%" if item["slow"] else "-10%"
    lang = item.get("lang", "az")
    pitch = "+8Hz" if lang == "az" else "+0Hz"
    voice = VOICES[lang]
    v = item.get("voice")
    if v == "kid":
        # Qız uşaq səsi: daha incə və bir az cəld
        pitch, rate = "+60Hz", ("-20%" if item["slow"] else "+4%")
    elif v == "boy":
        voice, pitch, rate = "az-AZ-BabekNeural", "+45Hz", ("-20%" if item["slow"] else "+6%")
    elif v == "male":
        voice, pitch = "az-AZ-BabekNeural", "+0Hz"
    async with sem:
        for attempt in range(4):
            try:
                await edge_tts.Communicate(item["text"], voice, rate=rate, pitch=pitch).save(str(path))
                if path.stat().st_size > 0 and await asyncio.to_thread(audible, path.read_bytes()):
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

    # 0) OpenAI: təbii böyük və uşaq səsləri
    oa = OpenAITTS()
    oa.repair = audit_cache(out, manifest, phrases)
    if oa.on:
        eleven.on = False
        todo = []
        for item in sorted(phrases, key=priority):
            m = manifest.get(item["id"])
            path = out / f"{item['id']}.mp3"
            if (
                m
                and m.get("engine") == "openai"
                and m.get("hash") == digest(item)
                and path.exists()
                and path.stat().st_size >= too_small(item)
            ):
                continue
            if path.exists() and not m:
                continue  # diktor faylı
            todo.append(item)

        def job(item):
            return item, oa.speak(item, out / f"{item['id']}.mp3")

        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
            for item, ok in ex.map(job, todo):
                if ok:
                    manifest[item["id"]] = verified(item, 'openai', out / (item['id'] + '.mp3'))
                    stats["openai"] = stats.get("openai", 0) + 1
        print(f"OpenAI: {stats.get('openai', 0)} / {len(todo)} fayl")

    # 1) ElevenLabs: prioritet sırası ilə, edge-tts ilə olanları da əvəzləyir
    if eleven.on:
        order = sorted(phrases, key=priority)
        for item in order:
            if item.get("lang", "az") != "az" or not eleven.on:
                continue
            if item.get("voice") in ("boy", "male"):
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
                manifest[item["id"]] = verified(item, 'eleven', path)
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
            manifest[item["id"]] = verified(item, 'edge', path)
            stats["edge"] += 1
        else:
            stats["failed"] += 1
            print(f"XƏBƏRDARLIQ: səs yaradılmadı, TTS işlənəcək: {item['id']}", file=sys.stderr)

    await asyncio.gather(*(one(p) for p in phrases))
    man_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=0))
    print(f"{len(phrases)} ifadə: {stats}")
    if any(manifest[k].get('hash') == 'silent' for k in oa.repair):
        raise SystemExit('Səssiz faylların əvəzlənməsi tamamlanmadı.')
    if stats["failed"] > len(phrases) * 0.05:
        raise SystemExit("Səs xidməti cavab vermir, yığım dayandırıldı.")


asyncio.run(main())
