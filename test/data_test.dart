import 'package:duzgun_nitq/data/phrases.dart';
import 'package:duzgun_nitq/data/words.dart';
import 'package:duzgun_nitq/school/content.dart';
import 'package:duzgun_nitq/school/lessons.dart';
import 'package:duzgun_nitq/services/updater.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('söz id-ləri təkrarlanmır', () {
    final ids = [
      for (final c in allCategories)
        for (final w in c.items) w.id,
    ];
    expect(ids.toSet().length, ids.length);
  });

  test('hər kateqoriyada ən azı 4 söz var (anlama oyunu üçün)', () {
    for (final c in allCategories) {
      expect(c.items.length, greaterThanOrEqualTo(4), reason: c.title);
    }
  });

  test('səs təqlidi siyahısı boş deyil', () {
    expect(soundItems, isNotEmpty);
  });

  test('versiya müqayisəsi', () {
    expect(Updater.isNewer('0.2.0', '0.1.0'), isTrue);
    expect(Updater.isNewer('0.1.0', '0.1.0'), isFalse);
    expect(Updater.isNewer('0.1.10', '0.1.9'), isTrue);
    expect(Updater.isNewer('1.0.0', '0.9.9'), isTrue);
    expect(Updater.isNewer('0.1.0', '0.2.0'), isFalse);
  });

  test('səs ifadələrinin id-ləri təkrarlanmır', () {
    final ids = Phrases.all().map((p) => p.id).toList();
    expect(ids.toSet().length, ids.length);
  });

  test('rəqəmlər Azərbaycanca', () {
    expect(numberWord(0), 'sıfır');
    expect(numberWord(7), 'yeddi');
    expect(numberWord(40), 'qırx');
    expect(numberWord(58), 'əlli səkkiz');
    expect(numberWord(100), 'yüz');
  });

  test('hər sinif üçün hər fənnin dərsi var və testlər düzgün qurulur', () {
    for (var g = 0; g <= 7; g++) {
      for (final s in subjects) {
        final lessons = s.lessons(g);
        if (g < 5 && (s.id == 'cografiya' || s.id == 'biologiya')) {
          expect(lessons, isEmpty);
          continue;
        }
        expect(lessons, isNotEmpty, reason: '${s.title} $g');
      }
    }
  });

  test('əlifbada 32 hərf var', () {
    expect(alphabet.length, 32);
  });

  test('cihaza uyğun APK seçimi', () {
    const assets = {
      'Tutuqusu-0.3.1.apk': 'arm64',
      'Tutuqusu-0.3.1-kohne-planset.apk': 'arm32',
      'Tutuqusu-0.3.1-universal.apk': 'uni',
    };
    expect(Updater.pickApk(assets, ['arm64-v8a', 'armeabi-v7a']), 'arm64');
    expect(Updater.pickApk(assets, ['armeabi-v7a', 'armeabi']), 'arm32');
    expect(Updater.pickApk(assets, ['x86_64']), 'uni');
    expect(
      Updater.pickApk({'Tutuqusu-0.3.0.apk': 'old'}, ['arm64-v8a']),
      'old',
    );
  });

  test('latest.json-dan APK seçimi', () {
    const j = {'version': '0.4.1', 'arm64': 'a64', 'arm': 'a32'};
    expect(Updater.pickFromManifest(j, ['arm64-v8a', 'armeabi-v7a']), 'a64');
    expect(Updater.pickFromManifest(j, ['armeabi-v7a', 'armeabi']), 'a32');
    expect(Updater.pickFromManifest(j, []), 'a64');
    expect(Updater.pickFromManifest(j, ['x86_64']), isNull);
    // 32-bit cihaz, yalnız 64-bit fayl: uyğun fayl yoxdur
    expect(
      Updater.pickApk({'Tutuqusu-0.4.0.apk': 'x'}, ['armeabi-v7a']),
      isNull,
    );
  });
}
