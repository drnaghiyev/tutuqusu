import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'arena_content.dart';
import 'content.dart';
import 'lessons.dart';
import 'quiz.dart';

/// Məktəb günü: cədvəl üzrə dərslər, zənglər, tənəffüs, yeməkxana, ev tapşırığı.
/// Dərslər uşağın öz sinfində keçir; hər dərsdə 20 sual, sinfə uyğun.

export 'class_phrases.dart';

final _r = Random();

/// Hər fənnin müəllimi: kişi və ya qadın.
const maleTeacher = {'riyaziyyat', 'informatika', 'idman', 'cografiya'};

// ---------- Sualın JSON forması ----------
String _hex(Color c) =>
    '#${(c.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';

final _letters = RegExp(r'[0-9A-Za-zÇçƏəĞğIıİiÖöŞşÜü]');

Map<String, Object> _fromQuiz(QuizQuestion q) {
  final labels = <String>[];
  final colors = <String>[];
  for (final o in q.options) {
    labels.add(o.text ?? o.emoji ?? '');
    colors.add(o.color != null ? _hex(o.color!) : '');
  }
  final right = labels[q.correct];
  final targets = <String>[];
  if (_letters.hasMatch(right)) {
    targets.add(right);
    final n = int.tryParse(right);
    if (n != null && n >= 0 && n <= 100) targets.add(numberWord(n));
  }
  return {
    'emoji': q.visual ?? '',
    'prompt': q.prompt,
    'listenOnly': q.listenOnly,
    if (q.listenOnly) 'cue': q.audio.first.text,
    'text': '',
    'audio': [for (final p in q.audio) p.id],
    'targets': targets,
    'answer': right,
    'options': labels,
    'spoken': [
      for (final o in q.options) o.text ?? o.phrase?.text ?? o.emoji ?? '',
    ],
    'colors': colors,
    'correct': q.correct,
  };
}

String _label(SpeakItem s) =>
    s.targets.length > 1 && RegExp(r'^\d+$').hasMatch(s.targets[1])
    ? s.targets[1]
    : s.targets.first;

Map<String, Object> _fromSpeak(SpeakItem Function(int) g, int i) {
  final s = g(i);
  final right = _label(s);
  final opts = <String>{right};
  var guard = 0;
  while (opts.length < 3 && guard++ < 30) {
    opts.add(_label(g(i + 7 + guard)));
  }
  final l = opts.toList()..shuffle(_r);
  return {
    'emoji': s.emoji,
    'prompt': s.prompt,
    'text': s.text ?? '',
    'audio': [for (final p in s.audio) p.id],
    'targets': s.targets,
    'answer': right,
    'options': l,
    'colors': const <String>[],
    'correct': l.indexOf(right),
  };
}

/// Bir fənn üzrə dərs: [count] sual, uşağın sinfinə uyğun.
List<Map<String, Object>> lessonQuestions(
  String subjectId,
  int grade, {
  int count = 20,
}) {
  if (subjectId == 'nitq') {
    final gens = <SpeakItem Function(int)>[
      anyWords(maxSyllables: grade <= 1 ? 2 : null),
      syllableWords(grade <= 1 ? 2 : 3),
      soundWords(hardSounds[_r.nextInt(hardSounds.length)]),
      oppositeItems(),
      if (grade >= 2) riddleItems(),
    ];
    return [
      for (var i = 0; i < count; i++) _fromSpeak(gens[i % gens.length], i),
    ];
  }
  final s = findSubject(subjectId);
  final gens = <QuizQuestion Function(int)>[];
  for (final l in s?.lessons(grade) ?? const <Lesson>[]) {
    final w = l.open();
    if (w is QuizScreen) gens.add(w.next);
  }
  if (gens.isEmpty) return const [];
  return [for (var i = 0; i < count; i++) _fromQuiz(gens[i % gens.length](i))];
}

// ---------- Cədvəl ----------
const _junior = {
  1: ['azdili', 'riyaziyyat', 'heyat', 'idman'],
  2: ['riyaziyyat', 'azdili', 'ingilis', 'nitq'],
  3: ['azdili', 'informatika', 'riyaziyyat', 'resm'],
  4: ['riyaziyyat', 'azdili', 'heyat', 'idman'],
  5: ['azdili', 'ingilis', 'riyaziyyat', 'nitq'],
  6: ['nitq', 'riyaziyyat', 'azdili', 'informatika'],
  7: ['azdili', 'riyaziyyat', 'heyat', 'idman'],
};
const _senior = {
  1: ['azdili', 'riyaziyyat', 'cografiya', 'ingilis', 'idman'],
  2: ['riyaziyyat', 'biologiya', 'azdili', 'informatika'],
  3: ['azdili', 'riyaziyyat', 'ingilis', 'cografiya', 'resm'],
  4: ['riyaziyyat', 'azdili', 'biologiya', 'informatika', 'idman'],
  5: ['azdili', 'ingilis', 'riyaziyyat', 'nitq'],
  6: ['riyaziyyat', 'azdili', 'cografiya', 'biologiya'],
  7: ['azdili', 'riyaziyyat', 'ingilis', 'idman'],
};
const _prep = ['nitq', 'riyaziyyat', 'azdili', 'resm'];
const weekdayNames = {
  1: 'Bazar ertəsi',
  2: 'Çərşənbə axşamı',
  3: 'Çərşənbə',
  4: 'Cümə axşamı',
  5: 'Cümə',
  6: 'Şənbə',
  7: 'Bazar',
};

List<String> scheduleFor(int grade, int weekday) {
  if (grade == 0) return _prep;
  return (grade >= 5 ? _senior : _junior)[weekday] ?? _junior[1]!;
}

String _time(int min) =>
    '${(min ~/ 60).toString().padLeft(2, '0')}:${(min % 60).toString().padLeft(2, '0')}';

/// Bu günün məktəb günü: dərslər (sualları ilə), vaxtlar, böyük tənəffüs.
Map<String, Object> schoolDay(int grade, {DateTime? now}) {
  final d = now ?? DateTime.now();
  final ids = scheduleFor(grade, d.weekday);
  var t = 8 * 60 + 30;
  final lessons = <Map<String, Object>>[];
  for (var i = 0; i < ids.length; i++) {
    final s = findSubject(ids[i]);
    final male = maleTeacher.contains(ids[i]);
    lessons.add({
      'id': ids[i],
      'title': s?.title ?? ids[i],
      'emoji': s?.emoji ?? '📘',
      'male': male,
      'start': _time(t),
      'end': _time(t + 45),
      'pe': ids[i] == 'idman',
      'questions': ids[i] == 'idman'
          ? const []
          : lessonQuestions(ids[i], grade),
    });
    t += 45 + (i == 1 ? 20 : 10); // 2-ci dərsdən sonra böyük tənəffüs
  }
  return {
    'grade': grade,
    'weekday': weekdayNames[d.weekday] ?? '',
    'weekend': d.weekday >= 6,
    'lunchAfter': 1,
    'lessons': lessons,
  };
}

/// Ev tapşırığı: günün fənlərindən 10 sual.
List<QuizQuestion Function(int)> homeworkGens(int grade, {DateTime? now}) {
  final d = now ?? DateTime.now();
  final out = <QuizQuestion Function(int)>[];
  for (final id in scheduleFor(grade, d.weekday)) {
    for (final l in findSubject(id)?.lessons(grade) ?? const <Lesson>[]) {
      final w = l.open();
      if (w is QuizScreen) out.add(w.next);
    }
  }
  return out;
}
