# Tutuquşu səs serveri

ElevenLabs API açarını tətbiqdən gizli saxlayan kiçik server (Python, əlavə paket yoxdur).

- `POST /tts` — `{"text": "Alma"}` → mp3. Eyni mətn bir dəfə yaradılır, sonra keşdən verilir.
- `POST /stt` — xam audio (m4a) → `{"text": "..."}` (ElevenLabs Scribe, Azərbaycan dili).
- `GET /health` — ayın istifadəsi və limitlər.

Hər sorğuda `X-App-Key` başlığı `.env`-dəki `APP_KEY` ilə eyni olmalıdır.

## Quraşdırma (VPS)

```bash
git clone https://github.com/drnaghiyev/tutuqusu /opt/tutuqusu
cd /opt/tutuqusu/server
cp .env.example .env && chmod 600 .env
nano .env        # ELEVENLABS_API_KEY və APP_KEY yazılır
docker compose up -d --build
curl -s localhost:5195/health
```

Server yalnız `127.0.0.1:5195`-də dinləyir. Çölə HTTPS ilə Caddy açır, məsələn:

```
tutuqusu.radaz.space {
    reverse_proxy 127.0.0.1:5195
}
```

## Limitlər

Pulsuz ElevenLabs planı ayda 10 000 kreditdir və yalnız qeyri-kommersiya istifadə üçündür.
Server ayda 9 000 simvoldan çox səsləndirmə etmir (`MONTHLY_CHAR_LIMIT`), limit dolanda
tətbiq öz səs fayllarına qayıdır. Satışa çıxmazdan əvvəl ödənişli plana keçmək lazımdır.
