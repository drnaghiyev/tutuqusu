import 'package:duzgun_nitq/data/phrases.dart';
import 'package:duzgun_nitq/school/arena_content.dart';
import 'package:duzgun_nitq/school/class_lesson.dart';
import 'package:duzgun_nitq/school/lessons.dart';
import 'package:duzgun_nitq/services/listen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('danışığın yoxlanması yumşaqdır', () {
    expect(matchScore(['pişik'], ['Pişik']), 1.0);
    expect(matchScore(['bu pişikdir'], ['Pişik']), greaterThan(0.6));
    expect(matchScore(['pişi'], ['Pişik']), greaterThanOrEqualTo(0.6));
    expect(matchScore(['İT'], ['İt']), 1.0);
    expect(matchScore(['maşın'], ['Pişik']), lessThan(0.6));
    expect(matchScore([], ['Pişik']), 0);
    expect(matchScore(['5'], ['beş', '5']), 1.0);
  });

  test('mərtəbə və meydança oyunları qurulur', () {
    expect(floors.length, 3);
    for (final f in floors) {
      for (final s in f.rooms) {
        for (var g = 5; g <= 7; g++) {
          expect(s.lessons(g), isNotEmpty, reason: s.id);
        }
        for (var g = 0; g <= 4; g++) {
          if (s.id == 'cografiya' || s.id == 'biologiya') continue;
          expect(s.lessons(g), isNotEmpty, reason: s.id);
        }
      }
    }
    for (final c in courts) {
      expect(c.lessons(1), isNotEmpty);
      expect(findSubject(c.id), isNotNull);
    }
    final ids = <String>{};
    for (final list in [subjects, speakFloor, logicFloor, courts]) {
      for (final s in list) {
        expect(ids.add(s.id), isTrue, reason: 'təkrar id ${s.id}');
      }
    }
  });

  test('danışıq raundları düzgündür', () {
    for (final f in [
      oppositeItems(),
      riddleItems(),
      countSay(20),
      anyWords(),
    ]) {
      for (var i = 0; i < 20; i++) {
        final s = f(i);
        expect(s.targets, isNotEmpty);
        expect(s.audio, isNotEmpty);
        expect(matchScore([s.targets.first], s.targets), 1.0);
      }
    }
    for (final l in hardSounds) {
      final w = wordsWithSound(l);
      if (w.length >= 3) expect(soundWords(l)(0).targets, isNotEmpty);
    }
  });

  test('bütün səs id-ləri təkdir', () {
    final all = Phrases.all();
    final ids = <String, String>{};
    for (final p in all) {
      final prev = ids[p.id];
      expect(prev == null || prev == p.text, isTrue, reason: p.id);
      ids[p.id] = p.text;
    }
  });

  test('məktəb günü: hər sinif və gün üçün dərslər, 20 sual, düz cavab variantlarda', () {
    for (var g = 0; g <= 7; g++) {
      for (var wd = 1; wd <= 7; wd++) {
        final day = schoolDay(g, now: DateTime(2026, 12, 6 + wd));
        final lessons = day['lessons'] as List;
        expect(lessons, isNotEmpty);
        for (final l in lessons.cast<Map>()) {
          final qs = (l['questions'] as List).cast<Map>();
          if (l['pe'] == true) continue;
          expect(qs.length, 20, reason: '$g $wd ${l['id']}');
          for (final q in qs) {
            final opts = q['options'] as List;
            expect(opts[q['correct'] as int], q['answer']);
          }
        }
      }
    }
    // 7-ci sinifdə 1-ci sinif hesabı olmasın: riyaziyyat sualları böyük ədədlərlə
    final g7 = lessonQuestions('riyaziyyat', 7);
    expect(
      g7.any(
        (q) =>
            (q['prompt'] as String).contains('×') ||
            (q['prompt'] as String).contains('x'),
      ),
      isTrue,
    );
  });
}
