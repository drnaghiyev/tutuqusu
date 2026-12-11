<p align="center"><img src="assets/icon/icon.png" width="160" alt="Tutuquşu"></p>

# Tutuquşu 🦜

Nevroloji problemli, gec danışan və nitq qüsurları olan 2–7 yaşlı uşaqlar üçün
oyun və şəkil əsaslı Android tətbiqi. Azərbaycan dilində.

> Tətbiq loqoped məşğələlərini əvəz etmir, onları evdə davam etdirməyə kömək edir.

## Yükləmə

Ən son APK: **[Releases](../../releases/latest)** bölməsindən `Tutuqusu-x.y.z.apk` faylını yükləyin.
Tətbiqdə **Valideyn bölməsi → Yenilənmə → Yoxla** düyməsi yeni versiyanı göstərir.

## Modullar

| Modul | Məqsəd |
|---|---|
| 🃏 Söz kartları | Lüğət, təqlid, hecalarla tələffüz |
| 🐮 Kim necə deyir? | Onomatopeya, ilk səs birləşmələri |
| 🔍 Tap görüm! | Nitqi anlama, passiv lüğət |
| 🗣️ İstəyirəm | AAC — şəkillə ünsiyyət |
| 🔒 Valideyn bölməsi | İrəliləyiş, ayarlar, yenilənmə |

Prinsiplər: iri düymələr, sakit rənglər, reklam yoxdur, səhvə görə cəza yoxdur,
bütün məlumat yalnız telefonda saxlanılır.

## Plan

- [x] 0.1 — 4 əsas modul, ulduzlar, valideyn bölməsi, avtomatik yenilənmə
- [x] 0.2 — Azərbaycan dili neyron səsi (az-AZ), valideynin öz səsini yazması
- [x] 0.3 — 3D məktəb: qeydiyyat, personaj, sinfə uyğun 9 fənn otağı
- [x] 0.4 — otaqlara real giriş, yeni kamera, kölgələr, avtomatik yenilənmə
- [ ] Peşəkar diktor səsləri (`assets/audio/`)
- [ ] Nəfəs oyunları (mikrofona üfürmək)
- [ ] Artikulyasiya gimnastikası (kamera ilə güzgü rejimi)
- [ ] R, L, Ş, S, Z səslərinin avtomatlaşdırılması
- [ ] Hekayə şəkilləri (ardıcıllıq)
- [ ] Loqoped üçün PDF hesabat
- [ ] Nitq tanıma ilə tələffüzün yoxlanması

## Hazırlayanlar üçün

3D məktəb səhnəsi `web3d/` qovluğundadır (three.js). Dəyişiklikdən sonra:

```bash
cd web3d && npm ci && node build.mjs   # assets/school/index.html yenilənir
```

```bash
flutter pub get
flutter run
```

Yeni versiya buraxmaq: `pubspec.yaml`-da `version`-u artırın (məs. `0.2.0+2`),
`CHANGELOG_RELEASE.md`-ni yeniləyin və `main`-ə push edin. Bu versiya üçün Release
yoxdursa, GitHub Actions APK-nı imzalayıb avtomatik `vX.Y.Z` Release yaradır.

İmza açarı `android/app/release.jks.enc` faylında AES-256 ilə şifrələnib. Onu
`keystore.yml` iş axını bir dəfəlik yaradır. Şifrə yalnız GitHub Secrets-dədir
(`KEYSTORE_PASSWORD`), onu təhlükəsiz yerdə saxlayın.
