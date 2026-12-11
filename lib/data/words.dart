/// Tətbiqdəki bütün söz və şəkil məzmunu.
///
/// Şəkillər hələlik emoji ilə göstərilir. Peşəkar illüstrasiyalar
/// hazır olanda `image` sahəsi ilə `assets/images/` qovluğundakı
/// fayllara keçmək mümkündür.
library;

class WordItem {
  const WordItem({
    required this.id,
    required this.word,
    required this.emoji,
    this.sound,
    this.syllables,
  });

  /// Səs faylının adı da budur: `assets/audio/<id>.mp3`
  final String id;
  final String word;
  final String emoji;

  /// Səs təqlidi oyunu üçün: "miyav-miyav"
  final String? sound;

  /// Hecalara bölünmüş yazılış: "pi-şik"
  final String? syllables;
}

class Category {
  const Category({
    required this.id,
    required this.title,
    required this.emoji,
    required this.colorValue,
    required this.items,
  });

  final String id;
  final String title;
  final String emoji;
  final int colorValue;
  final List<WordItem> items;
}

const animals = Category(
  id: 'heyvanlar',
  title: 'Heyvanlar',
  emoji: '🐱',
  colorValue: 0xFFFFE0B2,
  items: [
    WordItem(
      id: 'pisik',
      word: 'Pişik',
      emoji: '🐱',
      sound: 'miyav-miyav',
      syllables: 'pi-şik',
    ),
    WordItem(
      id: 'it',
      word: 'İt',
      emoji: '🐶',
      sound: 'hav-hav',
      syllables: 'it',
    ),
    WordItem(
      id: 'inek',
      word: 'İnək',
      emoji: '🐮',
      sound: 'mö-ö-ö',
      syllables: 'i-nək',
    ),
    WordItem(
      id: 'qoyun',
      word: 'Qoyun',
      emoji: '🐑',
      sound: 'me-e-e',
      syllables: 'qo-yun',
    ),
    WordItem(
      id: 'keci',
      word: 'Keçi',
      emoji: '🐐',
      sound: 'mə-ə-ə',
      syllables: 'ke-çi',
    ),
    WordItem(
      id: 'at',
      word: 'At',
      emoji: '🐴',
      sound: 'i-hi-hi',
      syllables: 'at',
    ),
    WordItem(
      id: 'toyuq',
      word: 'Toyuq',
      emoji: '🐔',
      sound: 'qaq-qaq',
      syllables: 'to-yuq',
    ),
    WordItem(
      id: 'xoruz',
      word: 'Xoruz',
      emoji: '🐓',
      sound: 'quqquluqu',
      syllables: 'xo-ruz',
    ),
    WordItem(
      id: 'ordek',
      word: 'Ördək',
      emoji: '🦆',
      sound: 'vak-vak',
      syllables: 'ör-dək',
    ),
    WordItem(
      id: 'qurbaga',
      word: 'Qurbağa',
      emoji: '🐸',
      sound: 'vaq-vaq',
      syllables: 'qur-ba-ğa',
    ),
    WordItem(
      id: 'ari',
      word: 'Arı',
      emoji: '🐝',
      sound: 'vız-vız',
      syllables: 'a-rı',
    ),
    WordItem(
      id: 'ilan',
      word: 'İlan',
      emoji: '🐍',
      sound: 'fış-fış',
      syllables: 'i-lan',
    ),
    WordItem(
      id: 'aslan',
      word: 'Aslan',
      emoji: '🦁',
      sound: 'rrr-rrr',
      syllables: 'as-lan',
    ),
    WordItem(
      id: 'sican',
      word: 'Siçan',
      emoji: '🐭',
      sound: 'cik-cik',
      syllables: 'si-çan',
    ),
    WordItem(
      id: 'qus',
      word: 'Quş',
      emoji: '🐦',
      sound: 'cik-cik-cik',
      syllables: 'quş',
    ),
    WordItem(
      id: 'bayqus',
      word: 'Bayquş',
      emoji: '🦉',
      sound: 'u-hu, u-hu',
      syllables: 'bay-quş',
    ),
  ],
);

const fruits = Category(
  id: 'meyveler',
  title: 'Meyvələr',
  emoji: '🍎',
  colorValue: 0xFFFFCDD2,
  items: [
    WordItem(id: 'alma', word: 'Alma', emoji: '🍎', syllables: 'al-ma'),
    WordItem(id: 'armud', word: 'Armud', emoji: '🍐', syllables: 'ar-mud'),
    WordItem(id: 'banan', word: 'Banan', emoji: '🍌', syllables: 'ba-nan'),
    WordItem(id: 'uzum', word: 'Üzüm', emoji: '🍇', syllables: 'ü-züm'),
    WordItem(
      id: 'portagal',
      word: 'Portağal',
      emoji: '🍊',
      syllables: 'por-ta-ğal',
    ),
    WordItem(id: 'limon', word: 'Limon', emoji: '🍋', syllables: 'li-mon'),
    WordItem(
      id: 'ciyelek',
      word: 'Çiyələk',
      emoji: '🍓',
      syllables: 'çi-yə-lək',
    ),
    WordItem(id: 'qarpiz', word: 'Qarpız', emoji: '🍉', syllables: 'qar-pız'),
    WordItem(id: 'gilas', word: 'Gilas', emoji: '🍒', syllables: 'gi-las'),
    WordItem(
      id: 'saftali',
      word: 'Şaftalı',
      emoji: '🍑',
      syllables: 'şaf-ta-lı',
    ),
  ],
);

const food = Category(
  id: 'qida',
  title: 'Yemək',
  emoji: '🍞',
  colorValue: 0xFFFFF9C4,
  items: [
    WordItem(id: 'corek', word: 'Çörək', emoji: '🍞', syllables: 'çö-rək'),
    WordItem(id: 'sud', word: 'Süd', emoji: '🥛', syllables: 'süd'),
    WordItem(id: 'su', word: 'Su', emoji: '💧', syllables: 'su'),
    WordItem(
      id: 'yumurta',
      word: 'Yumurta',
      emoji: '🥚',
      syllables: 'yu-mur-ta',
    ),
    WordItem(id: 'pendir', word: 'Pendir', emoji: '🧀', syllables: 'pen-dir'),
    WordItem(id: 'tort', word: 'Tort', emoji: '🎂', syllables: 'tort'),
    WordItem(
      id: 'dondurma',
      word: 'Dondurma',
      emoji: '🍦',
      syllables: 'don-dur-ma',
    ),
    WordItem(id: 'kok', word: 'Kökə', emoji: '🍪', syllables: 'kö-kə'),
  ],
);

const things = Category(
  id: 'esyalar',
  title: 'Əşyalar',
  emoji: '⚽',
  colorValue: 0xFFC8E6C9,
  items: [
    WordItem(id: 'top', word: 'Top', emoji: '⚽', syllables: 'top'),
    WordItem(id: 'kitab', word: 'Kitab', emoji: '📖', syllables: 'ki-tab'),
    WordItem(id: 'saat', word: 'Saat', emoji: '⏰', syllables: 'sa-at'),
    WordItem(id: 'acar', word: 'Açar', emoji: '🔑', syllables: 'a-çar'),
    WordItem(id: 'qasiq', word: 'Qaşıq', emoji: '🥄', syllables: 'qa-şıq'),
    WordItem(id: 'ev', word: 'Ev', emoji: '🏠', syllables: 'ev'),
    WordItem(id: 'qapi', word: 'Qapı', emoji: '🚪', syllables: 'qa-pı'),
    WordItem(id: 'stul', word: 'Stul', emoji: '🪑', syllables: 'stul'),
    WordItem(id: 'lampa', word: 'Lampa', emoji: '💡', syllables: 'lam-pa'),
    WordItem(
      id: 'telefon',
      word: 'Telefon',
      emoji: '📱',
      syllables: 'te-le-fon',
    ),
    WordItem(
      id: 'ayaqqabi',
      word: 'Ayaqqabı',
      emoji: '👟',
      syllables: 'a-yaq-qa-bı',
    ),
    WordItem(id: 'papaq', word: 'Papaq', emoji: '🧢', syllables: 'pa-paq'),
  ],
);

const transport = Category(
  id: 'neqliyyat',
  title: 'Nəqliyyat',
  emoji: '🚗',
  colorValue: 0xFFBBDEFB,
  items: [
    WordItem(
      id: 'masin',
      word: 'Maşın',
      emoji: '🚗',
      sound: 'bi-bip',
      syllables: 'ma-şın',
    ),
    WordItem(
      id: 'avtobus',
      word: 'Avtobus',
      emoji: '🚌',
      sound: 'bi-bi-bip',
      syllables: 'av-to-bus',
    ),
    WordItem(
      id: 'qatar',
      word: 'Qatar',
      emoji: '🚂',
      sound: 'çuf-çuf, tu-tu',
      syllables: 'qa-tar',
    ),
    WordItem(
      id: 'teyyare',
      word: 'Təyyarə',
      emoji: '✈️',
      sound: 'vıy-y-y',
      syllables: 'təy-ya-rə',
    ),
    WordItem(
      id: 'gemi',
      word: 'Gəmi',
      emoji: '🚢',
      sound: 'tu-u-u',
      syllables: 'gə-mi',
    ),
    WordItem(
      id: 'velosiped',
      word: 'Velosiped',
      emoji: '🚲',
      sound: 'dzın-dzın',
      syllables: 've-lo-si-ped',
    ),
    WordItem(
      id: 'tecili',
      word: 'Təcili yardım',
      emoji: '🚑',
      sound: 'iu-iu-iu',
      syllables: 'tə-ci-li yar-dım',
    ),
  ],
);

const body = Category(
  id: 'beden',
  title: 'Bədən',
  emoji: '👂',
  colorValue: 0xFFE1BEE7,
  items: [
    WordItem(id: 'goz', word: 'Göz', emoji: '👁️', syllables: 'göz'),
    WordItem(id: 'qulaq', word: 'Qulaq', emoji: '👂', syllables: 'qu-laq'),
    WordItem(id: 'burun', word: 'Burun', emoji: '👃', syllables: 'bu-run'),
    WordItem(id: 'agiz', word: 'Ağız', emoji: '👄', syllables: 'a-ğız'),
    WordItem(id: 'el', word: 'Əl', emoji: '✋', syllables: 'əl'),
    WordItem(id: 'ayaq', word: 'Ayaq', emoji: '🦶', syllables: 'a-yaq'),
    WordItem(id: 'dis', word: 'Diş', emoji: '🦷', syllables: 'diş'),
  ],
);

const nature = Category(
  id: 'tebiet',
  title: 'Təbiət',
  emoji: '☀️',
  colorValue: 0xFFB2EBF2,
  items: [
    WordItem(id: 'gunes', word: 'Günəş', emoji: '☀️', syllables: 'gü-nəş'),
    WordItem(id: 'ay', word: 'Ay', emoji: '🌙', syllables: 'ay'),
    WordItem(id: 'ulduz', word: 'Ulduz', emoji: '⭐', syllables: 'ul-duz'),
    WordItem(id: 'gul', word: 'Gül', emoji: '🌸', syllables: 'gül'),
    WordItem(id: 'agac', word: 'Ağac', emoji: '🌳', syllables: 'a-ğac'),
    WordItem(id: 'yagis', word: 'Yağış', emoji: '🌧️', syllables: 'ya-ğış'),
    WordItem(id: 'qar', word: 'Qar', emoji: '❄️', syllables: 'qar'),
    WordItem(id: 'dag', word: 'Dağ', emoji: '⛰️', syllables: 'dağ'),
  ],
);

const allCategories = [animals, fruits, food, things, transport, body, nature];

/// Səs təqlidi oyunu üçün: səsi olan bütün şəkillər.
final List<WordItem> soundItems = [
  for (final c in allCategories)
    for (final w in c.items)
      if (w.sound != null) w,
];

/// AAC (alternativ ünsiyyət) lövhəsi.
class AacItem {
  const AacItem(this.id, this.label, this.emoji, this.phrase, this.colorValue);
  final String id;
  final String label;
  final String emoji;
  final String phrase;
  final int colorValue;
}

const aacItems = [
  AacItem('aac_su', 'Su', '💧', 'Su istəyirəm', 0xFFBBDEFB),
  AacItem('aac_yemek', 'Yemək', '🍽️', 'Yemək istəyirəm', 0xFFFFF9C4),
  AacItem('aac_tualet', 'Tualet', '🚽', 'Tualetə getmək istəyirəm', 0xFFE1BEE7),
  AacItem('aac_yatmaq', 'Yatmaq', '🛏️', 'Yatmaq istəyirəm', 0xFFD1C4E9),
  AacItem('aac_oynamaq', 'Oynamaq', '🧸', 'Oynamaq istəyirəm', 0xFFC8E6C9),
  AacItem('aac_gezmek', 'Gəzmək', '🌳', 'Gəzməyə getmək istəyirəm', 0xFFDCEDC8),
  AacItem('aac_ana', 'Ana', '👩', 'Ana, gəl', 0xFFFFCDD2),
  AacItem('aac_ata', 'Ata', '👨', 'Ata, gəl', 0xFFFFE0B2),
  AacItem('aac_komek', 'Kömək', '🙋', 'Kömək et', 0xFFFFECB3),
  AacItem(
    'aac_agriyir',
    'Ağrıyır',
    '🤕',
    'Mənim bir yerim ağrıyır',
    0xFFFFCCBC,
  ),
  AacItem('aac_beli', 'Bəli', '👍', 'Bəli', 0xFFC8E6C9),
  AacItem('aac_xeyr', 'Xeyr', '👎', 'Xeyr', 0xFFFFCDD2),
  AacItem('aac_yene', 'Yenə', '🔁', 'Yenə istəyirəm', 0xFFB2EBF2),
  AacItem('aac_bitdi', 'Bitdi', '✅', 'Bitdi', 0xFFCFD8DC),
  AacItem('aac_sevinirem', 'Sevinirəm', '😊', 'Mən sevinirəm', 0xFFFFF59D),
  AacItem('aac_kederliyem', 'Kədərliyəm', '😢', 'Mən kədərliyəm', 0xFFB3E5FC),
];
