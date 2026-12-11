import 'package:duzgun_nitq/school/lessons.dart';
import 'package:duzgun_nitq/school/quiz.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

/// Hər test generatorunu dəfələrlə işlədib düzgün cavabın variantlarda olduğunu yoxlayır.
void main() {
  test('bütün test sualları etibarlıdır', () {
    for (var g = 0; g <= 4; g++) {
      for (final s in subjects) {
        for (final l in s.lessons(g)) {
          final w = l.open();
          if (w is! QuizScreen) continue;
          for (var i = 0; i < 60; i++) {
            final q = w.next(i);
            expect(
              q.options.length,
              greaterThanOrEqualTo(2),
              reason: '${s.id}/${l.title}',
            );
            expect(
              q.correct,
              inInclusiveRange(0, q.options.length - 1),
              reason: '${s.id}/${l.title}: ${q.prompt}',
            );
            final labels = q.options
                .map((o) => o.text ?? o.emoji ?? o.color.toString())
                .toList();
            expect(
              labels.toSet().length,
              labels.length,
              reason: 'təkrarlanan variant: ${s.id}/${l.title} $labels',
            );
          }
        }
      }
    }
  });

  test('Widget tipi', () => expect(const SizedBox(), isA<Widget>()));
}
