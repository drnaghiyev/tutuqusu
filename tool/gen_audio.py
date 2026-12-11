"""Azərbaycan dili neyron səsi ilə assets/audio/<id>.mp3 fayllarını yaradır.

İstifadə: python tool/gen_audio.py build/phrases.json assets/audio
Artıq mövcud olan fayllara (məs. peşəkar diktor yazıları) toxunmur.
"""
import asyncio
import json
import pathlib
import sys

import edge_tts

VOICE = "az-AZ-BanuNeural"


async def make(item, out: pathlib.Path, sem):
    path = out / f"{item['id']}.mp3"
    if path.exists() and path.stat().st_size > 0:
        return False
    rate = "-35%" if item["slow"] else "-10%"
    async with sem:
        for attempt in range(4):
            try:
                await edge_tts.Communicate(item["text"], VOICE, rate=rate, pitch="+8Hz").save(str(path))
                if path.stat().st_size > 0:
                    return True
            except Exception as e:  # şəbəkə xətası: yenidən cəhd
                print(f"{item['id']}: {e}", file=sys.stderr)
            await asyncio.sleep(2 * (attempt + 1))
    raise SystemExit(f"Səs yaradıla bilmədi: {item['id']}")


async def main():
    phrases = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    out = pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(6)
    made = await asyncio.gather(*(make(p, out, sem) for p in phrases))
    print(f"{len(phrases)} ifadə, {sum(made)} yeni səs faylı yaradıldı.")


asyncio.run(main())
