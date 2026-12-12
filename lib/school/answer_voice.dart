// Dərsdə sinif yoldaşları cavabı səsli deyir: qız və oğlan uşaq səsi.
// Flutter-siz (tool/phrases.dart da işlədir).
import '../data/phrases.dart';
import 'answer_words.dart';
import 'content.dart';

/// Mətndən sabit qısa id (FNV-1a).
String _hash(String s) {
  var h = 0x811c9dc5;
  for (final c in s.codeUnits) {
    h ^= c;
    h = (h * 0x01000193) & 0xFFFFFFFF;
  }
  return h.toRadixString(36);
}

final _notSpoken = RegExp(r'[^0-9A-Za-zÇçƏəĞğIıİiÖöŞşÜü \-]');
String _spoken(String t) => t.replaceAll(_notSpoken, '').trim();

Phrase _word(String text, bool boy, {bool en = false}) => Phrase(
  '${boy ? 'kab' : 'ka'}_${_hash(text)}',
  _spoken(text),
  voice: boy ? 'boy' : 'kid',
  lang: en ? 'en' : 'az',
);
Phrase _num(int n, bool boy) => Phrase(
  '${boy ? 'kabn' : 'kan'}_$n',
  numberWord(n),
  voice: boy ? 'boy' : 'kid',
);
const _hundreds = [
  '',
  'yüz',
  'iki yüz',
  'üç yüz',
  'dörd yüz',
  'beş yüz',
  'altı yüz',
  'yeddi yüz',
  'səkkiz yüz',
  'doqquz yüz',
];
Phrase _hund(int h, bool boy) => Phrase(
  '${boy ? 'kabh' : 'kah'}_$h',
  _hundreds[h],
  voice: boy ? 'boy' : 'kid',
);

const _choices = ['Birinci variant', 'İkinci variant', 'Üçüncü variant', 'Dördüncü variant', 'Beşinci variant'];

/// Yaradılacaq bütün cavab səsləri.
List<Phrase> answerPhrases() => [
  for (final boy in [false, true]) ...[
    for (final w in _choices) _word(w, boy),
    for (final w in answerWordsAz)
      if (_spoken(w).isNotEmpty) _word(w, boy),
    for (final w in answerWordsEn) _word(w, boy, en: true),
    for (var n = 0; n <= 100; n++) _num(n, boy),
    for (var h = 2; h <= 9; h++) _hund(h, boy),
  ],
];

final _known = {
  for (final w in answerWordsAz) w,
  for (final w in answerWordsEn) w,
};
final _aliases = <String, String>{
  for (final w in _known)
    if (_spoken(w).isNotEmpty) _spoken(w).toLowerCase(): w,
};
final _repeat = RegExp(r'^(.+?)\1*$');

/// Sinif yoldaşının cavabı üçün səslər (tapılmasa boş siyahı).
List<Phrase> mateSays(String text, bool boy, {int? option}) {
  final t = text.trim();
  final n = int.tryParse(t);
  if (n != null && n >= 0 && n < 1000) {
    if (n <= 100) return [_num(n, boy)];
    final h = n ~/ 100, r = n % 100;
    return [
      if (h == 1) _num(100, boy) else _hund(h, boy),
      if (r > 0) _num(r, boy),
    ];
  }
  if (_known.contains(t) && _spoken(t).isNotEmpty) {
    return [_word(t, boy, en: answerWordsEn.contains(t))];
  }
  // Təkrarlanan emoji (🍎🍎🍎): sayını deyir
  final m = _repeat.firstMatch(t);
  if (m != null && !RegExp(r'[0-9A-Za-z]').hasMatch(t)) {
    final unit = m.group(1)!;
    final count = t.length ~/ unit.length;
    if (count > 1 && count <= 20) return [_num(count, boy)];
  }
  // Səs faylı yoxdursa, planşetin öz səsi ilə deyilir
  final sp = _spoken(t);
  final alias = _aliases[sp.toLowerCase()];
  if (alias != null) {
    return [_word(alias, boy, en: answerWordsEn.contains(alias))];
  }
  // Şəkil, rəng və ya ayrıca səs yazısı olmayan cavab üçün variantı səsləndir.
  if (option != null && option >= 0 && option < _choices.length) {
    return [_word(_choices[option], boy)];
  }
  if (sp.isEmpty) return const [];
  return [
    Phrase('ka_tts_${_hash(t)}', sp, voice: boy ? 'boy' : 'kid'),
  ];
}
