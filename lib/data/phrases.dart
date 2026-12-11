/// Tətbiqdə səslənən bütün ifadələr və onların səs faylı id-ləri.
///
/// Həm tətbiq, həm də səs yaradan alət (`tool/phrases.dart`) bu
/// siyahıdan istifadə edir, ona görə id-lər həmişə üst-üstə düşür.
library;

import '../school/content.dart';
import 'words.dart';

class Phrase {
  const Phrase(
    this.id,
    this.text, {
    this.slow = false,
    this.lang = 'az',
    this.voice = 'adult',
  });

  /// Fayl adı: `assets/audio/<id>.mp3`
  final String id;
  final String text;

  /// Hecalarla, yavaş oxunuş.
  final bool slow;

  /// 'az' və ya 'en' (ingilis dili dərsləri)
  final String lang;

  /// 'adult' (müəllim, diktor) və ya 'kid' (şagird personajlar).
  final String voice;

  Map<String, Object> toJson() => {
    'id': id,
    'text': text,
    'slow': slow,
    'lang': lang,
    if (voice != 'adult') 'voice': voice,
  };
}

const praises = ['Əla!', 'Afərin!', 'Çox gözəl!', 'Bəh-bəh!', 'Super!', 'Ura!'];

class Phrases {
  static Phrase word(WordItem w) => Phrase(w.id, w.word);

  static Phrase slow(WordItem w) => Phrase(
    '${w.id}_yavas',
    (w.syllables ?? w.word).split('-').join('... '),
    slow: true,
  );

  static Phrase sound(WordItem w) => Phrase('${w.id}_ses', '${w.sound!}!');

  static Phrase howSays(WordItem w) =>
      Phrase('${w.id}_nece', '${w.word} necə deyir?');

  static Phrase where(WordItem w) =>
      Phrase('${w.id}_harda', '${w.word} hardadır?');

  static Phrase category(Category c) => Phrase('cat_${c.id}', c.title);

  static Phrase aac(AacItem a) => Phrase(a.id, a.phrase);

  static Phrase praise(int i) => Phrase('praise_$i', praises[i]);

  static const lookAgain = Phrase('yene_bax', 'Yenə bax!');
  static const yourTurn = Phrase('sen_de', 'İndi sən de!');
  static const finished = Phrase(
    'finish',
    'Sən bütün kartları keçdin! Afərin!',
  );
  static const lessonDone = Phrase(
    'lesson_done',
    'Dərs bitdi! Sən çox yaxşı oxudun!',
  );
  static const greet = Phrase('greet', 'Xoş gəldin! Gəl, dərsə gedək!');

  /// Səsləndirilməli bütün ifadələr.
  static List<Phrase> all() {
    final out = <Phrase>[];
    for (final c in allCategories) {
      out.add(category(c));
      for (final w in c.items) {
        out
          ..add(word(w))
          ..add(slow(w))
          ..add(where(w));
        if (w.sound != null) {
          out
            ..add(sound(w))
            ..add(howSays(w));
        }
      }
    }
    for (final a in aacItems) {
      out.add(aac(a));
    }
    for (var i = 0; i < praises.length; i++) {
      out.add(praise(i));
    }
    out.addAll([lookAgain, yourTurn, finished, lessonDone, greet]);
    final seen = out.map((p) => p.id).toSet();
    for (final p in schoolPhrases()) {
      if (seen.add(p.id)) out.add(p);
    }
    return out;
  }
}
