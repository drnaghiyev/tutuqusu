// Sinif dərsi səsləri: Flutter-siz (tool/phrases.dart da işlədir).
import '../data/phrases.dart';

// ---------- Səslər ----------
// Müəllimlər: qadın (adult) və kişi (male) səsi
Phrase _t(String id, String text, bool male) =>
    Phrase(male ? '${id}_m' : id, text, voice: male ? 'male' : 'adult');
Phrase tHello(bool m) =>
    _t('t_hello', 'Salam, uşaqlar! Yerinizə oturun, dərsə başlayaq.', m);
Phrase tWho(bool m) => _t('t_who', 'Kim cavab verər?', m);
Phrase tYou(bool m) => _t('t_you', 'İndi sən cavab ver!', m);
Phrase tSeat(bool m) => _t('t_seat', 'Yaxşı, indi yerinə keç.', m);
Phrase tGood(bool m) => _t('t_good', 'Afərin, düzdür!', m);
Phrase tTry(bool m) => _t('t_try', 'Bir də fikirləş.', m);
Phrase tEnd(bool m) => _t('t_end', 'Dərs bitdi. Hamınız sağ olun!', m);
Phrase tHomework(bool m) =>
    _t('t_homework', 'Bu gün ev tapşırığınız var. Evdə mütləq edin!', m);
Phrase tPe(bool m) =>
    _t('t_pe', 'İdman dərsinə xoş gəldiniz! Gəlin hərəkət edək.', m);
Phrase tWrong(bool m) =>
    _t('t_wrong', 'Yox, səhv cavab verdin. Düzgün cavaba bax.', m);
Phrase tBook(bool m) =>
    _t('t_book', 'Kitablarınızı və dəftərlərinizi açın.', m);
Phrase tTest(bool m) =>
    _t('t_test', 'İndi kağızda test yazırıq. Düzgün cavabı işarələyin!', m);
Phrase tChecked(bool m) =>
    _t('t_checked', 'Testləri yoxladım. Qiymətinizə baxın.', m);
Phrase tStand(bool m) => _t('t_stand', 'Ayağa dur, cavab ver.', m);

/// Sinif yoldaşlarının adları (oyundakı ilə eyni sıra).
const mateNames = {
  'aysel': 'Aysel',
  'murad': 'Murad',
  'nermin': 'Nərmin',
  'elvin': 'Elvin',
  'leman': 'Ləman',
  'tural': 'Tural',
  'zehra': 'Zəhra',
  'kamran': 'Kamran',
};
Phrase tBoard(bool m) =>
    _t('t_board', 'İndi sən lövhəyə gəl, bu misalı həll et!', m);
Phrase tBoardCall(String slug, bool m) =>
    _t('t_bcall_$slug', '${mateNames[slug]}, lövhəyə gəl!', m);
Phrase tCall(String slug, bool m) =>
    _t('t_call_$slug', '${mateNames[slug]}, sən cavab ver!', m);

const tBell = Phrase('t_bell', 'Zəng vuruldu! Hamı sinfə!');
const tBreak = Phrase('t_break', 'Tənəffüs! Dincəlin, oynayın.');
const tLunch = Phrase(
  't_lunch',
  'Böyük tənəffüs! Yeməkxanaya gedək, nahar edək.',
);
const tDayEnd = Phrase('t_dayend', 'Dərslər bitdi. Evə gedə bilərsən!');
const tEat = Phrase('t_eat', 'Nuş olsun!');
// Evdə: ana səsi
const hHome = Phrase('h_home', 'Evə xoş gəldin! Əllərini yu, yemək hazırdır.');
const hNight = Phrase('h_night', 'Gecən xeyrə qalsın. Şirin yuxular!');
const hMorning = Phrase(
  'h_morning',
  'Sabahın xeyir! Dur, səhər yeməyini ye, məktəbə gedirik.',
);
// Şagirdlər: oğlan (boy) və qız (girl) səsi
Phrase kidMe(bool boy) => Phrase(
  boy ? 'kidb_me' : 'kid_me',
  'Mən deyim!',
  voice: boy ? 'boy' : 'kid',
);

List<Phrase> classPhrases() => [
  for (final m in [false, true]) ...[
    tHello(m),
    tWho(m),
    tYou(m),
    tGood(m),
    tTry(m),
    tEnd(m),
    tHomework(m),
    tPe(m),
    tWrong(m),
    tBook(m),
    tTest(m),
    tChecked(m),
    tStand(m),
    tBoard(m),
    tSeat(m),
    for (final n in mateNames.keys) tCall(n, m),
    for (final n in mateNames.keys) tBoardCall(n, m),
  ],
  const Phrase('friend_request', 'Sənə dostluq dəvəti gəldi. Yalnız tanıdığın dostları qəbul et.'),
  tBell,
  tBreak,
  tLunch,
  tDayEnd,
  // Kişi müəllim dərsdən sonra da kişi səsi ilə danışır
  for (final p in [tBreak, tLunch, tDayEnd])
    Phrase('${p.id}_m', p.text, voice: 'male'),
  tEat,
  hHome,
  hNight,
  hMorning,
  kidMe(false),
  kidMe(true),
];
