# Səs yazıları

Peşəkar diktorun yazdığı səsləri bu qovluğa `.mp3` kimi qoyun. Fayl varsa,
tətbiq telefonun TTS səsi əvəzinə onu səsləndirir.

Fayl adları:

| Nə | Fayl adı | Nümunə |
|---|---|---|
| Söz | `<id>.mp3` | `pisik.mp3` → "Pişik" |
| Heyvan/əşya səsi | `<id>_ses.mp3` | `pisik_ses.mp3` → "Miyav-miyav" |
| Anlama sualı | `<id>_harda.mp3` | `alma_harda.mp3` → "Alma hardadır?" |
| AAC cümləsi | `aac_<ad>.mp3` | `aac_su.mp3` → "Su istəyirəm" |

Bütün id-lər `lib/data/words.dart` faylındadır.

Bu qovluqda fayl olmayan ifadələr üçün GitHub Actions yığım zamanı
`tool/gen_audio.py` ilə Azərbaycan dili neyron səsi (az-AZ-BanuNeural)
yaradır. Peşəkar yazı əlavə etsəniz, o üstün tutulur.
