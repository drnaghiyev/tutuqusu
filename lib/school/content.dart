/// Məktəb dərslərinin məzmunu: əlifba, rəqəmlər, ingilis sözləri,
/// həyat bilgisi sualları, idman hərəkətləri və onların səsləri.
library;

import '../data/phrases.dart';
import 'arena_content.dart';
import 'answer_voice.dart';
import 'male_lesson_ids.dart';
import 'class_phrases.dart';

// ---------- Rəqəmlər ----------
const _ones = [
  '',
  'bir',
  'iki',
  'üç',
  'dörd',
  'beş',
  'altı',
  'yeddi',
  'səkkiz',
  'doqquz',
];
const _tens = [
  '',
  'on',
  'iyirmi',
  'otuz',
  'qırx',
  'əlli',
  'altmış',
  'yetmiş',
  'səksən',
  'doxsan',
];

String numberWord(int n) {
  if (n == 0) return 'sıfır';
  if (n == 100) return 'yüz';
  final t = n ~/ 10, o = n % 10;
  return [_tens[t], _ones[o]].where((e) => e.isNotEmpty).join(' ');
}

Phrase numPhrase(int n) => Phrase('num_$n', numberWord(n));

const plus = Phrase('op_plus', 'üstəgəl');
const minus = Phrase('op_minus', 'çıx');
const times = Phrase('op_times', 'vurulsun');
const divided = Phrase('op_div', 'bölünsün');
const equalsQ = Phrase('q_equals', 'neçə edir?');
const qCount = Phrase('q_count', 'Say görək, neçədir?');
const qMore = Phrase('q_more', 'Hansı çoxdur?');
const qNumber = Phrase('q_number', 'Bu hansı rəqəmdir?');
const qFindNumber = Phrase('q_find_number', 'Bu rəqəmi tap:');

// ---------- Əlifba ----------
/// Hərf, adı (səslənməsi), həmin hərflə başlayan söz və emoji.
const alphabet = <(String, String, String, String)>[
  ('A', 'a', 'Alma', '🍎'),
  ('B', 'be', 'Balıq', '🐟'),
  ('C', 'ce', 'Cücə', '🐥'),
  ('Ç', 'çe', 'Çiyələk', '🍓'),
  ('D', 'de', 'Dovşan', '🐰'),
  ('E', 'e', 'Ev', '🏠'),
  ('Ə', 'ə', 'Əl', '✋'),
  ('F', 'fe', 'Fil', '🐘'),
  ('G', 'ge', 'Gül', '🌸'),
  ('Ğ', 'ğe', 'Dağ', '⛰️'),
  ('H', 'he', 'Hamburger', '🍔'),
  ('X', 'xe', 'Xoruz', '🐓'),
  ('I', 'ı', 'Ildırım', '⚡'),
  ('İ', 'i', 'İt', '🐶'),
  ('J', 'je', 'Jele', '🍮'),
  ('K', 'ke', 'Kitab', '📖'),
  ('Q', 'qe', 'Qurbağa', '🐸'),
  ('L', 'le', 'Limon', '🍋'),
  ('M', 'me', 'Maşın', '🚗'),
  ('N', 'ne', 'Nağara', '🥁'),
  ('O', 'o', 'Ot', '🌿'),
  ('Ö', 'ö', 'Ördək', '🦆'),
  ('P', 'pe', 'Pişik', '🐱'),
  ('R', 're', 'Raket', '🚀'),
  ('S', 'se', 'Saat', '⏰'),
  ('Ş', 'şe', 'Şar', '🎈'),
  ('T', 'te', 'Top', '⚽'),
  ('U', 'u', 'Uşaq', '🧒'),
  ('Ü', 'ü', 'Üzüm', '🍇'),
  ('V', 've', 'Velosiped', '🚲'),
  ('Y', 'ye', 'Yumurta', '🥚'),
  ('Z', 'ze', 'Zürafə', '🦒'),
];

/// Söz əvvəlində gəlməyən hərf (Ğ) "hansı hərflə başlayır" sualında işlədilmir.
final startLetters = alphabet
    .where((e) => e.$3[0].toUpperCase() == e.$1 || e.$1 == 'I')
    .where((e) => e.$1 != 'Ğ')
    .toList();

Phrase letterPhrase(String letter) {
  final e = alphabet.firstWhere((x) => x.$1 == letter);
  return Phrase('letter_${_slug(e.$1)}', e.$2);
}

Phrase alphaWordPhrase(int i) =>
    Phrase('aw_${_slug(alphabet[i].$1)}', alphabet[i].$3);

String _slug(String l) =>
    const {
      'Ç': 'ch',
      'Ə': 'ae',
      'Ğ': 'gh',
      'I': 'ii',
      'İ': 'i',
      'Ö': 'oe',
      'Ş': 'sh',
      'Ü': 'ue',
    }[l] ??
    l.toLowerCase();

const qFirstLetter = Phrase('q_first_letter', 'Bu söz hansı hərflə başlayır?');
const qFindLetter = Phrase('q_find_letter', 'Bu hərfi tap:');
const qSyllables = Phrase('q_syllables', 'Bu sözdə neçə heca var?');
const qFindWord = Phrase('q_find_word', 'Bu sözü tap:');
const qSpelling = Phrase('q_spelling', 'Hansı söz düzgün yazılıb?');

/// Bənzər hərflər: yazılış səhvi yaratmaq üçün.
const confusable = {
  'ı': 'i',
  'i': 'ı',
  'o': 'ö',
  'ö': 'o',
  'u': 'ü',
  'ü': 'u',
  'e': 'ə',
  'ə': 'e',
  'k': 'q',
  'q': 'k',
  'g': 'ğ',
  'ğ': 'g',
  's': 'ş',
  'ş': 's',
  'c': 'ç',
  'ç': 'c',
  'x': 'h',
  'h': 'x',
};

// ---------- İngilis dili ----------
class EnWord {
  const EnWord(this.en, this.az, this.emoji, this.group, {this.color});
  final String en;
  final String az;
  final String emoji;
  final String group;
  final int? color;

  Phrase get phrase =>
      Phrase('en_${en.replaceAll(' ', '_').toLowerCase()}', en, lang: 'en');
}

const enWords = <EnWord>[
  EnWord('Red', 'Qırmızı', '🟥', 'colors', color: 0xFFE53935),
  EnWord('Blue', 'Göy', '🟦', 'colors', color: 0xFF1E88E5),
  EnWord('Green', 'Yaşıl', '🟩', 'colors', color: 0xFF43A047),
  EnWord('Yellow', 'Sarı', '🟨', 'colors', color: 0xFFFDD835),
  EnWord('Orange', 'Narıncı', '🟧', 'colors', color: 0xFFFB8C00),
  EnWord('Purple', 'Bənövşəyi', '🟪', 'colors', color: 0xFF8E24AA),
  EnWord('Black', 'Qara', '⬛', 'colors', color: 0xFF212121),
  EnWord('White', 'Ağ', '⬜', 'colors', color: 0xFFFFFFFF),
  EnWord('Brown', 'Qəhvəyi', '🟫', 'colors', color: 0xFF6D4C41),
  EnWord('Cat', 'Pişik', '🐱', 'animals'),
  EnWord('Dog', 'İt', '🐶', 'animals'),
  EnWord('Cow', 'İnək', '🐮', 'animals'),
  EnWord('Horse', 'At', '🐴', 'animals'),
  EnWord('Bird', 'Quş', '🐦', 'animals'),
  EnWord('Fish', 'Balıq', '🐟', 'animals'),
  EnWord('Rabbit', 'Dovşan', '🐰', 'animals'),
  EnWord('Lion', 'Aslan', '🦁', 'animals'),
  EnWord('Elephant', 'Fil', '🐘', 'animals'),
  EnWord('Monkey', 'Meymun', '🐵', 'animals'),
  EnWord('Apple', 'Alma', '🍎', 'food'),
  EnWord('Banana', 'Banan', '🍌', 'food'),
  EnWord('Orange fruit', 'Portağal', '🍊', 'food'),
  EnWord('Grapes', 'Üzüm', '🍇', 'food'),
  EnWord('Milk', 'Süd', '🥛', 'food'),
  EnWord('Bread', 'Çörək', '🍞', 'food'),
  EnWord('Water', 'Su', '💧', 'food'),
  EnWord('Cake', 'Tort', '🎂', 'food'),
  EnWord('Eye', 'Göz', '👁️', 'body'),
  EnWord('Ear', 'Qulaq', '👂', 'body'),
  EnWord('Nose', 'Burun', '👃', 'body'),
  EnWord('Mouth', 'Ağız', '👄', 'body'),
  EnWord('Hand', 'Əl', '✋', 'body'),
  EnWord('Foot', 'Ayaq', '🦶', 'body'),
  EnWord('Ball', 'Top', '⚽', 'things'),
  EnWord('Book', 'Kitab', '📖', 'things'),
  EnWord('Car', 'Maşın', '🚗', 'things'),
  EnWord('House', 'Ev', '🏠', 'things'),
  EnWord('Sun', 'Günəş', '☀️', 'things'),
  EnWord('Tree', 'Ağac', '🌳', 'things'),
  EnWord('Pencil', 'Karandaş', '✏️', 'things'),
  EnWord('Bag', 'Çanta', '🎒', 'things'),
];

const enNumbers = [
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];
Phrase enNumPhrase(int n) => Phrase('en_num_$n', enNumbers[n - 1], lang: 'en');

const enGroups = {
  'colors': ('🎨', 'Rənglər · Colors'),
  'animals': ('🐶', 'Heyvanlar · Animals'),
  'food': ('🍎', 'Yemək · Food'),
  'body': ('👂', 'Bədən · Body'),
  'things': ('⚽', 'Əşyalar · Things'),
};

const qEnFind = Phrase('q_en_find', 'Qulaq as və şəkli tap:');
const qEnWord = Phrase('q_en_word', 'Bu ingiliscə necədir?');
const qEnNumber = Phrase('q_en_number', 'Qulaq as və rəqəmi tap:');

// ---------- Rənglər (Azərbaycanca) ----------
Phrase azColorPhrase(EnWord w) => Phrase('col_${w.en.toLowerCase()}', w.az);
const qColor = Phrase('q_color', 'Bu rəngi tap:');

// ---------- Həyat bilgisi ----------
class LifeQ {
  const LifeQ(
    this.id,
    this.question,
    this.visual,
    this.options,
    this.correct,
    this.minGrade,
  );
  final String id;
  final String question;
  final String? visual;
  final List<String> options; // emoji
  final int correct;
  final int minGrade;

  Phrase get phrase => Phrase('hb_$id', question);
}

const lifeQuestions = <LifeQ>[
  LifeQ('qis', 'Qış hansıdır?', null, ['⛄', '🌸', '🏖️', '🍂'], 0, 0),
  LifeQ('yay', 'Yay hansıdır?', null, ['❄️', '🏖️', '🍂', '🌧️'], 1, 0),
  LifeQ('payiz', 'Payız hansıdır?', null, ['🍂', '⛄', '🌷', '☀️'], 0, 1),
  LifeQ(
    'yaz',
    'Yaz hansıdır? Çiçəklər açır.',
    null,
    ['❄️', '🌷', '🍂', '⛄'],
    1,
    1,
  ),
  LifeQ('gece', 'Gecə göydə nə olur?', null, ['🌙', '☀️', '🌈', '🌤️'], 0, 0),
  LifeQ(
    'gunduz',
    'Gündüz göydə nə parlayır?',
    null,
    ['🌙', '⭐', '☀️', '🔦'],
    2,
    0,
  ),
  LifeQ(
    'baliq',
    'Balıq harada yaşayır?',
    '🐟',
    ['🌊', '🌳', '🏜️', '🏠'],
    0,
    0,
  ),
  LifeQ('qus', 'Quş harada yaşayır?', '🐦', ['🪺', '🌊', '🕳️', '🚗'], 0, 1),
  LifeQ('ari', 'Arı nə hazırlayır?', '🐝', ['🍯', '🥛', '🍞', '🧀'], 0, 1),
  LifeQ('inek', 'İnək bizə nə verir?', '🐮', ['🥛', '🍯', '🥚', '🍎'], 0, 0),
  LifeQ('toyuq', 'Toyuq bizə nə verir?', '🐔', ['🥚', '🥛', '🍯', '🧶'], 0, 0),
  LifeQ('qoyun', 'Qoyundan nə alırıq?', '🐑', ['🧶', '🍯', '🥚', '🍞'], 0, 2),
  LifeQ(
    'saglam',
    'Hansı sağlam qidadır?',
    null,
    ['🍎', '🍭', '🍟', '🥤'],
    0,
    0,
  ),
  LifeQ(
    'saglam2',
    'Hansı sağlam qidadır?',
    null,
    ['🍩', '🥦', '🍬', '🍫'],
    1,
    1,
  ),
  LifeQ(
    'goz',
    'Gözlə nə edirik?',
    '👁️',
    ['👀 Görürük', '👂 Eşidirik', '👃 İyləyirik', '👅 Dadırıq'],
    0,
    1,
  ),
  LifeQ(
    'qulaq',
    'Qulaqla nə edirik?',
    '👂',
    ['👀 Görürük', '👂 Eşidirik', '👃 İyləyirik', '✋ Toxunuruq'],
    1,
    1,
  ),
  LifeQ(
    'burun',
    'Burunla nə edirik?',
    '👃',
    ['👃 İyləyirik', '👀 Görürük', '🦶 Gəzirik', '👂 Eşidirik'],
    0,
    1,
  ),
  LifeQ(
    'dis',
    'Dişlərini nə ilə təmizləyirsən?',
    '🦷',
    ['🪥', '🥄', '✏️', '🧦'],
    0,
    0,
  ),
  LifeQ(
    'el',
    'Yeməkdən əvvəl nə etməliyik?',
    null,
    ['🧼 Əl yumaq', '📺 TV baxmaq', '🛌 Yatmaq', '⚽ Top oynamaq'],
    0,
    0,
  ),
  LifeQ(
    'yagis',
    'Yağışda nə lazımdır?',
    '🌧️',
    ['☂️', '🕶️', '🩳', '🏖️'],
    0,
    0,
  ),
  LifeQ('qar', 'Qarda nə geyinirik?', '❄️', ['🧤', '🩳', '🩴', '👙'], 0, 1),
  LifeQ(
    'isiq',
    'Yol keçəndə yaşıl işıqda nə edirik?',
    '🚦',
    ['🚶 Keçirik', '🛑 Dururuq', '🏃 Qaçırıq', '😴 Yatırıq'],
    0,
    1,
  ),
  LifeQ(
    'isiq2',
    'Qırmızı işıqda nə edirik?',
    '🔴',
    ['🛑 Dururuq', '🚶 Keçirik', '🏃 Qaçırıq', '🎉 Oynayırıq'],
    0,
    1,
  ),
  LifeQ(
    'hekim',
    'Xəstələnəndə kimə gedirik?',
    '🤒',
    ['🧑‍⚕️', '🧑‍🍳', '👮', '🧑‍🚒'],
    0,
    1,
  ),
  LifeQ(
    'yangin',
    'Yanğını kim söndürür?',
    '🔥',
    ['🧑‍🚒', '🧑‍⚕️', '🧑‍🏫', '🧑‍🌾'],
    0,
    2,
  ),
  LifeQ(
    'muellim',
    'Məktəbdə bizə kim dərs keçir?',
    '🏫',
    ['🧑‍🏫', '🧑‍🍳', '👮', '🧑‍🚀'],
    0,
    0,
  ),
  LifeQ(
    'bitki',
    'Bitkinin böyüməsi üçün nə lazımdır?',
    '🌱',
    ['💧☀️', '🍬', '📺', '🧸'],
    0,
    2,
  ),
  LifeQ('ay', 'Ay hansıdır?', null, ['🌙', '☀️', '🌍', '⭐'], 0, 2),
  LifeQ(
    'yer',
    'Bizim planetimiz hansıdır?',
    null,
    ['🌍', '🌙', '☀️', '🪐'],
    0,
    3,
  ),
  LifeQ(
    'su_hali',
    'Su donanda nəyə çevrilir?',
    '💧',
    ['🧊', '☁️', '🔥', '🌈'],
    0,
    3,
  ),
  LifeQ(
    'bayraq',
    'Azərbaycan bayrağı hansıdır?',
    null,
    ['🇦🇿', '🇹🇷', '🇬🇧', '🇫🇷'],
    0,
    0,
  ),
  LifeQ(
    'paytaxt',
    'Azərbaycanın paytaxtı hansıdır?',
    null,
    ['Bakı', 'Gəncə', 'Şəki', 'Quba'],
    0,
    2,
  ),
  LifeQ(
    'xezer',
    'Bakı hansı dənizin sahilindədir?',
    null,
    ['🌊 Xəzər', '🌊 Qara dəniz', '🌊 Aralıq', '🌊 Qırmızı'],
    0,
    3,
  ),
  LifeQ(
    'hefte',
    'Bir həftədə neçə gün var?',
    '📅',
    ['7', '5', '10', '3'],
    0,
    2,
  ),
  LifeQ('il', 'Bir ildə neçə fəsil var?', null, ['4', '2', '7', '12'], 0, 2),
  LifeQ('ay_sayi', 'Bir ildə neçə ay var?', null, ['12', '7', '4', '30'], 0, 3),
];

// ---------- İnformatika ----------
const qNext = Phrase('q_next', 'Növbəti hansıdır?');
const qOdd = Phrase('q_odd', 'Fərqli olanı tap!');

// ---------- Musiqi ----------
const qRepeat = Phrase('q_repeat', 'Qulaq as və təkrarla!');
const qPlay = Phrase('q_play', 'İndi sən çal!');
const noteNames = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'Lya', 'Si', 'Do'];
Phrase notePhrase(int i) => Phrase('note_$i', noteNames[i]);

// ---------- Fiziki tərbiyə ----------
class Exercise {
  const Exercise(this.id, this.emoji, this.text, this.count);
  final String id;
  final String emoji;
  final String text;
  final int count;
  Phrase get phrase => Phrase('pe_$id', text);
}

const exercises = <Exercise>[
  Exercise('tullan', '🦘', 'Yerində tullan!', 10),
  Exercise('el', '🙆', 'Əllərini yuxarı qaldır və endir!', 8),
  Exercise('flamingo', '🦩', 'Bir ayağın üstə dur!', 10),
  Exercise('qac', '🏃', 'Yerində qaç!', 15),
  Exercise('otur', '🧎', 'Otur və qalx!', 6),
  Exercise('firlan', '💫', 'Yavaş-yavaş fırlan!', 5),
  Exercise('ayaq', '🦵', 'Dizini yuxarı qaldır!', 8),
  Exercise('nefes', '🌬️', 'Dərin nəfəs al və yavaşca üfür!', 5),
  Exercise('ulduz', '⭐', 'Ulduz kimi tullan: əllər və ayaqlar açılsın!', 8),
  Exercise('pisik', '🐱', 'Pişik kimi dartın!', 5),
];
const peStart = Phrase('pe_start', 'Hazır ol! Başlayırıq!');
const peDone = Phrase('pe_done', 'Əla! İdmançı kimisən!');

// ---------- Rəsm ----------
const drawPrompt = Phrase('draw_prompt', 'Gəl, şəkil çəkək!');

/// Bütün məktəb ifadələri (səs faylları yaratmaq üçün).
List<Phrase> schoolPhrases() {
  final base = _basePhrases();
  final byId = {for (final p in base) p.id: p};
  return [
    ...base,
    // Kişi müəllimin dərs sualları kişi səsi ilə
    for (final id in maleLessonIds)
      if (byId[id] != null)
        Phrase('${id}_m', byId[id]!.text, slow: byId[id]!.slow, voice: 'male'),
  ];
}

List<Phrase> _basePhrases() => [
  ...arenaPhrases(),
  ...classPhrases(),
  ...answerPhrases(),
  for (var n = 0; n <= 100; n++) numPhrase(n),
  plus,
  minus,
  times,
  divided,
  equalsQ,
  qCount,
  qMore,
  qNumber,
  qFindNumber,
  for (final a in alphabet) letterPhrase(a.$1),
  for (var i = 0; i < alphabet.length; i++) alphaWordPhrase(i),
  qFirstLetter,
  qFindLetter,
  qSyllables,
  qFindWord,
  qSpelling,
  for (final w in enWords) w.phrase,
  for (var n = 1; n <= 10; n++) enNumPhrase(n),
  qEnFind,
  qEnWord,
  qEnNumber,
  for (final w in enWords.where((w) => w.group == 'colors')) azColorPhrase(w),
  qColor,
  for (final q in lifeQuestions) q.phrase,
  for (final q in geoQuestions) q.phrase,
  for (final q in bioQuestions) q.phrase,
  qFraction,
  qEquation,
  npcHi,
  npcRight,
  npcWrong,
  npcHiB,
  npcRightB,
  npcWrongB,
  for (final q in _npcPool(7)) ...[kidAsk(q), kidAsk(q, boy: true)],
  qNext,
  qOdd,
  qRepeat,
  qPlay,
  for (var i = 0; i < noteNames.length; i++) notePhrase(i),
  for (final e in exercises) e.phrase,
  peStart,
  peDone,
  drawPrompt,
];

// ---------- V–VII siniflər: Coğrafiya, Biologiya, Riyaziyyat ----------
const qFraction = Phrase('q_fraction', 'Rənglənmiş hissə hansı kəsrdir?');
const qEquation = Phrase('q_equation', 'İksin qiyməti neçədir?');

const geoQuestions = [
  LifeQ(
    'geo_baki',
    'Azərbaycanın paytaxtı hansı şəhərdir?',
    '🇦🇿',
    ['Bakı', 'Gəncə', 'Şəki', 'Quba'],
    0,
    5,
  ),
  LifeQ(
    'geo_xezer',
    'Azərbaycan hansı dənizin sahilindədir?',
    '🌊',
    ['Xəzər dənizi', 'Qara dəniz', 'Aralıq dənizi', 'Qırmızı dəniz'],
    0,
    5,
  ),
  LifeQ(
    'geo_avrasiya',
    'Ən böyük materik hansıdır?',
    '🌍',
    ['Avrasiya', 'Afrika', 'Avstraliya', 'Antarktida'],
    0,
    5,
  ),
  LifeQ(
    'geo_sakit',
    'Ən böyük okean hansıdır?',
    '🌊',
    ['Sakit okean', 'Atlantik okeanı', 'Hind okeanı', 'Şimal Buzlu okeanı'],
    0,
    5,
  ),
  LifeQ(
    'geo_kur',
    'Azərbaycanın ən uzun çayı hansıdır?',
    '🏞️',
    ['Kür', 'Araz', 'Samur', 'Qanıx'],
    0,
    5,
  ),
  LifeQ(
    'geo_bazarduzu',
    'Azərbaycanın ən hündür zirvəsi hansıdır?',
    '🏔️',
    ['Bazardüzü', 'Şahdağ', 'Tufandağ', 'Kəpəz'],
    0,
    5,
  ),
  LifeQ(
    'geo_serq',
    'Günəş hansı tərəfdən doğur?',
    '🌅',
    ['Şərq', 'Qərb', 'Şimal', 'Cənub'],
    0,
    5,
  ),
  LifeQ(
    'geo_kompas',
    'Kompasın əqrəbi hansı tərəfi göstərir?',
    '🧭',
    ['Şimal', 'Cənub', 'Şərq', 'Qərb'],
    0,
    5,
  ),
  LifeQ(
    'geo_yer',
    'Biz hansı planetdə yaşayırıq?',
    '🪐',
    ['Yer', 'Mars', 'Venera', 'Yupiter'],
    0,
    5,
  ),
  LifeQ(
    'geo_naxcivan',
    'Naxçıvan Muxtar Respublikasının paytaxtı hansı şəhərdir?',
    '🏙️',
    ['Naxçıvan', 'Ordubad', 'Culfa', 'Şərur'],
    0,
    6,
  ),
  LifeQ(
    'geo_ekvator',
    'Ekvator yaxınlığında hava necə olur?',
    '🌴',
    ['İsti', 'Çox soyuq', 'Həmişə qarlı', 'Buzlu'],
    0,
    6,
  ),
  LifeQ(
    'geo_xerite',
    'Xəritədə mavi rəng nəyi göstərir?',
    '🗺️',
    ['Su', 'Dağ', 'Səhra', 'Meşə'],
    0,
    5,
  ),
];

const bioQuestions = [
  LifeQ(
    'bio_isiq',
    'Bitkilər qidanı nəyin köməyi ilə hazırlayır?',
    '🌱',
    ['Günəş işığı', 'Qaranlıq', 'Qar', 'Külək'],
    0,
    5,
  ),
  LifeQ(
    'bio_balina',
    'Balina hansı qrupa aiddir?',
    '🐋',
    ['Məməlilər', 'Balıqlar', 'Quşlar', 'Sürünənlər'],
    0,
    5,
  ),
  LifeQ(
    'bio_qurbaga',
    'Qurbağa hansı qrupa aiddir?',
    '🐸',
    ['Suda-quruda yaşayanlar', 'Quşlar', 'Məməlilər', 'Həşəratlar'],
    0,
    6,
  ),
  LifeQ(
    'bio_urek',
    'Qanı bütün bədənə hansı orqan vurur?',
    '❤️',
    ['Ürək', 'Mədə', 'Ağciyər', 'Böyrək'],
    0,
    5,
  ),
  LifeQ(
    'bio_agciyer',
    'Nəfəs almağa hansı orqan kömək edir?',
    '🫁',
    ['Ağciyər', 'Ürək', 'Qaraciyər', 'Mədə'],
    0,
    5,
  ),
  LifeQ(
    'bio_kok',
    'Bitkinin hansı hissəsi suyu torpaqdan alır?',
    '🌳',
    ['Kök', 'Çiçək', 'Yarpaq', 'Meyvə'],
    0,
    5,
  ),
  LifeQ(
    'bio_heserat',
    'Həşəratın neçə ayağı var?',
    '🐞',
    ['6', '4', '8', '2'],
    0,
    5,
  ),
  LifeQ(
    'bio_horumcek',
    'Hörümçəyin neçə ayağı var?',
    '🕷️',
    ['8', '6', '4', '10'],
    0,
    6,
  ),
  LifeQ(
    'bio_pinqvin',
    'Pinqvin hansı qrupa aiddir?',
    '🐧',
    ['Quşlar', 'Balıqlar', 'Məməlilər', 'Sürünənlər'],
    0,
    5,
  ),
  LifeQ(
    'bio_ilan',
    'İlan hansı qrupa aiddir?',
    '🐍',
    ['Sürünənlər', 'Məməlilər', 'Quşlar', 'Balıqlar'],
    0,
    5,
  ),
  LifeQ(
    'bio_huceyre',
    'Canlıların ən kiçik quruluş vahidi nədir?',
    '🔬',
    ['Hüceyrə', 'Orqan', 'Toxuma', 'Sümük'],
    0,
    6,
  ),
  LifeQ(
    'bio_oksigen',
    'Bitkilər havaya hansı qazı verir?',
    '🍃',
    ['Oksigen', 'Karbon qazı', 'Azot', 'Hidrogen'],
    0,
    6,
  ),
];

// ---------- Həyətdəki və dəhlizdəki uşaqların sualları ----------
// Şagird personajların səsi: qız (kid) və oğlan (boy) uşaq səsi
const npcHi = Phrase('kid_hi', 'Salam! Sənə bir sual verim?', voice: 'kid');
const npcRight = Phrase('kid_right', 'Düzdür! Afərin sənə!', voice: 'kid');
const npcWrong = Phrase('kid_wrong', 'Yox, bir də fikirləş.', voice: 'kid');
const npcHiB = Phrase('kidb_hi', 'Salam! Sənə bir sual verim?', voice: 'boy');
const npcRightB = Phrase('kidb_right', 'Düzdür! Afərin sənə!', voice: 'boy');
const npcWrongB = Phrase('kidb_wrong', 'Yox, bir də fikirləş.', voice: 'boy');
Phrase kidAsk(LifeQ q, {bool boy = false}) => Phrase(
  boy ? 'kidb_${q.id}' : 'kid_${q.id}',
  q.question,
  voice: boy ? 'boy' : 'kid',
);
List<LifeQ> _npcPool(int grade) => [
  ...lifeQuestions.where((q) => q.minGrade <= grade),
  if (grade >= 5) ...geoQuestions.where((q) => q.minGrade <= grade),
  if (grade >= 5) ...bioQuestions.where((q) => q.minGrade <= grade),
];

/// 3D-dəki uşaqlar üçün suallar: sinfə uyğun, yazı və ya emoji cavablı.
List<Map<String, Object>> npcQuestions(int grade) => [
  for (final q in _npcPool(grade))
    {
      'q': q.question,
      'visual': q.visual ?? '',
      'options': q.options,
      'correct': q.correct,
      'audio': kidAsk(q).id,
      'audioB': kidAsk(q, boy: true).id,
    },
];
