import 'dart:math';

import '../data/phrases.dart';
import '../data/words.dart';
import 'content.dart';

/// Danışıq oyunlarının bir raundu: uşaq [targets]-dən birini deməlidir.
class SpeakItem {
  const SpeakItem({
    required this.emoji,
    required this.prompt,
    required this.audio,
    required this.targets,
    required this.answer,
    this.text,
    this.hint = const [],
    this.wordId,
  });

  /// Böyük şəkil (emoji)
  final String emoji;

  /// Ekrandakı sual: "De görüm!"
  final String prompt;

  /// Başlanğıcda səsləndirilən
  final List<Phrase> audio;

  /// Düz sayılan cavablar
  final List<String> targets;

  /// Ekranda göstərilən düz cavab (yazı)
  final String answer;

  /// Şəklin altındakı yazı (göstərilsin deyə), məsələn söz özü
  final String? text;

  /// Səhv olanda kömək: yavaş oxunuş və s.
  final List<Phrase> hint;

  /// İrəliləyiş üçün söz id-si
  final String? wordId;
}

const spSay = Phrase('sp_say', 'De görüm, bu nədir?');
const spRepeat = Phrase('sp_repeat', 'Qulaq as və təkrarla!');
const spOpp = Phrase('sp_opp', 'Əksini de!');
const spRiddle = Phrase('sp_riddle', 'Tapmacanı tap!');
const spCount = Phrase('sp_count', 'Say və rəqəmi de!');
const spAgain = Phrase('sp_again', 'Bir də de!');
const spSlow = Phrase('sp_slow', 'Yavaş-yavaş, hecalarla de.');
const spGoal = Phrase('sp_goal', 'Qol!');
const spBasket = Phrase('sp_basket', 'Səbətə düşdü!');
const spPoint = Phrase('sp_point', 'Xal qazandın!');
const spMemory = Phrase('sp_memory', 'Eyni şəkilləri tap!');
const spSeq = Phrase('sp_seq', 'Hansı rəqəm çatmır?');

// ---------- Əks sözlər ----------
const opposites = [
  ('Böyük', 'Kiçik', '🐘', '🐭'),
  ('Kiçik', 'Böyük', '🐭', '🐘'),
  ('İsti', 'Soyuq', '🔥', '🧊'),
  ('Soyuq', 'İsti', '🧊', '🔥'),
  ('Gündüz', 'Gecə', '☀️', '🌙'),
  ('Gecə', 'Gündüz', '🌙', '☀️'),
  ('Yuxarı', 'Aşağı', '⬆️', '⬇️'),
  ('Aşağı', 'Yuxarı', '⬇️', '⬆️'),
  ('Sürətli', 'Yavaş', '🐇', '🐢'),
  ('Yavaş', 'Sürətli', '🐢', '🐇'),
  ('Ağ', 'Qara', '⚪', '⚫'),
  ('Qara', 'Ağ', '⚫', '⚪'),
  ('Şən', 'Kədərli', '😀', '😢'),
  ('Kədərli', 'Şən', '😢', '😀'),
  ('Uzun', 'Qısa', '🦒', '🐕'),
  ('Dolu', 'Boş', '🥛', '🫙'),
  ('Açıq', 'Bağlı', '🔓', '🔒'),
  ('Yaş', 'Quru', '💧', '🏜️'),
];

Phrase oppAsk(int i) =>
    Phrase('opp_$i', '${opposites[i].$1}. Bunun əksi nədir?');
Phrase oppAnswer(int i) => Phrase('opp_ans_$i', opposites[i].$2);

// ---------- Tapmacalar ----------
const riddles = [
  ('Uzun qulaqlıdır, yerkökü sevir, hoppanır. Bu kimdir?', 'Dovşan', '🐰'),
  ('Göydə parlayır, bizi isidir. Bu nədir?', 'Günəş', '☀️'),
  ('Miyovlayır, siçan tutur. Bu kimdir?', 'Pişik', '🐱'),
  ('Dörd təkəri var, yolda gedir. Bu nədir?', 'Maşın', '🚗'),
  ('Qırmızıdır, yumrudur, ağacda bitir. Bu nədir?', 'Alma', '🍎'),
  ('Gecə göydə parlayır, bəzən yarım olur. Bu nədir?', 'Ay', '🌙'),
  ('Hav-hav deyir, evi qoruyur. Bu kimdir?', 'İt', '🐶'),
  ('Səhər banlayır, hamını oyadır. Bu kimdir?', 'Xoruz', '🐓'),
  ('Onunla vaxtı bilirik. Bu nədir?', 'Saat', '⏰'),
  ('Suda üzür, ayağı yoxdur. Bu kimdir?', 'Balıq', '🐟'),
  ('Çox böyükdür, uzun xortumu var. Bu kimdir?', 'Fil', '🐘'),
  ('Yağışda bizi islanmağa qoymur. Bu nədir?', 'Çətir', '☂️'),
  ('Vız-vız edir, bal verir. Bu kimdir?', 'Arı', '🐝'),
  ('Göydə uçur, qanadı var, amma quş deyil. Bu nədir?', 'Təyyarə', '✈️'),
  ('Soyuqdur, şirindir, yayda yeyirik. Bu nədir?', 'Dondurma', '🍦'),
  ('Qışda göydən ağ-ağ yağır. Bu nədir?', 'Qar', '❄️'),
];

Phrase riddleAsk(int i) => Phrase('rid_$i', riddles[i].$1);
Phrase riddleAnswer(int i) => Phrase('rid_ans_$i', riddles[i].$2);

// ---------- Səs sehri: çətin səslər ----------
const hardSounds = ['R', 'Ş', 'S', 'Z', 'L', 'Ç', 'K', 'Q'];

List<WordItem> wordsWithSound(String letter) {
  final l = letter.toLowerCase();
  return [
    for (final c in allCategories)
      for (final w in c.items)
        if (w.word.toLowerCase().contains(l)) w,
  ];
}

Phrase soundLesson(String letter) =>
    Phrase('snd_${letterSlug(letter)}', '${letterName(letter)} səsi');

String letterSlug(String l) =>
    const {
      'Ş': 'sh',
      'Ç': 'ch',
      'Ğ': 'gh',
      'Ə': 'ae',
      'Ö': 'oe',
      'Ü': 'ue',
      'I': 'ii',
      'İ': 'i',
    }[l] ??
    l.toLowerCase();

String letterName(String l) {
  for (final a in alphabet) {
    if (a.$1 == l) return a.$2;
  }
  return l;
}

// ---------- Raund generatorları ----------
final _r = Random();
T _pick<T>(List<T> l) => l[_r.nextInt(l.length)];

List<WordItem> get allWords => [for (final c in allCategories) ...c.items];

SpeakItem wordItem(WordItem w, {bool slowHint = true}) => SpeakItem(
  emoji: w.emoji,
  prompt: 'De görüm!',
  audio: const [spSay],
  targets: [w.word],
  answer: w.word,
  hint: [Phrases.word(w), if (slowHint) Phrases.slow(w)],
  wordId: w.id,
);

SpeakItem repeatItem(WordItem w) => SpeakItem(
  emoji: w.emoji,
  prompt: 'Təkrarla: ${w.word}',
  text: w.syllables?.toUpperCase(),
  audio: [spRepeat, Phrases.slow(w)],
  targets: [w.word],
  answer: w.word,
  hint: [Phrases.slow(w), Phrases.word(w)],
  wordId: w.id,
);

SpeakItem Function(int) categoryWords(Category c) {
  final pool = c.items.toList()..shuffle(_r);
  return (i) => wordItem(pool[i % pool.length]);
}

SpeakItem Function(int) anyWords({int? maxSyllables}) {
  final pool =
      allWords
          .where(
            (w) =>
                maxSyllables == null ||
                (w.syllables ?? w.word).split('-').length <= maxSyllables,
          )
          .toList()
        ..shuffle(_r);
  return (i) => wordItem(pool[i % pool.length]);
}

SpeakItem Function(int) syllableWords(int syllables) {
  var pool = allWords
      .where((w) => (w.syllables ?? w.word).split('-').length == syllables)
      .toList();
  if (pool.isEmpty) pool = allWords;
  pool.shuffle(_r);
  return (i) => repeatItem(pool[i % pool.length]);
}

SpeakItem Function(int) soundWords(String letter) {
  final pool = wordsWithSound(letter)..shuffle(_r);
  return (i) => repeatItem(pool[i % pool.length]);
}

SpeakItem Function(int) oppositeItems() {
  final order = List<int>.generate(opposites.length, (i) => i)..shuffle(_r);
  return (k) {
    final i = order[k % order.length];
    final o = opposites[i];
    return SpeakItem(
      emoji: '${o.$3}  ➡️  ❓',
      prompt: '${o.$1} — əksi nədir?',
      audio: [spOpp, oppAsk(i)],
      targets: [o.$2],
      answer: '${o.$4} ${o.$2}',
      hint: [oppAnswer(i)],
    );
  };
}

SpeakItem Function(int) riddleItems() {
  final order = List<int>.generate(riddles.length, (i) => i)..shuffle(_r);
  return (k) {
    final i = order[k % order.length];
    final r = riddles[i];
    return SpeakItem(
      emoji: '❓',
      prompt: r.$1,
      audio: [spRiddle, riddleAsk(i)],
      targets: [r.$2],
      answer: '${r.$3} ${r.$2}',
      hint: [riddleAnswer(i)],
    );
  };
}

SpeakItem Function(int) countSay(int max) {
  const things = ['🍎', '⭐', '🐥', '🎈', '🍓', '⚽', '🐟', '🌸'];
  return (_) {
    final n = 1 + _r.nextInt(max);
    final e = _pick(things);
    return SpeakItem(
      emoji: e * n,
      prompt: 'Neçədir? Say və de!',
      audio: const [spCount],
      targets: [numberWord(n), '$n'],
      answer: '$n — ${numberWord(n)}',
      hint: [numPhrase(n)],
    );
  };
}

List<Phrase> arenaPhrases() => [
  spSay,
  spRepeat,
  spOpp,
  spRiddle,
  spCount,
  spAgain,
  spSlow,
  spGoal,
  spBasket,
  spPoint,
  spMemory,
  spSeq,
  for (var i = 0; i < opposites.length; i++) ...[oppAsk(i), oppAnswer(i)],
  for (var i = 0; i < riddles.length; i++) ...[riddleAsk(i), riddleAnswer(i)],
  for (final l in hardSounds) soundLesson(l),
];
