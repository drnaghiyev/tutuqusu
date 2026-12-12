import 'dart:async';
import 'dart:convert';
import 'dart:math' show Random;

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../data/phrases.dart';
import '../../school/answer_voice.dart';
import '../../school/arena_content.dart';
import '../../school/lessons.dart';
import '../../school/quiz.dart';
import '../../school/class_lesson.dart';
import '../../school/content.dart';
import '../../services/listen.dart';
import '../../services/profiles.dart';
import '../../services/progress.dart';
import '../../services/settings.dart';
import '../../services/speech.dart';
import '../../widgets/common.dart';
import '../../widgets/game_view.dart';
import '../../widgets/update_dialog.dart';
import '../parent_area.dart';
import 'avatar_creator.dart';
import 'onboarding.dart';

/// 3D məktəb: personaj həyətdə və dəhlizdə gəzir, qapıya yaxınlaşıb otağa girir.
class SchoolScreen extends StatefulWidget {
  const SchoolScreen({super.key});

  @override
  State<SchoolScreen> createState() => _SchoolScreenState();
}

class _SchoolScreenState extends State<SchoolScreen> {
  late final GameBridge _bridge = GameBridge(onMessage: _onMessage);
  Profile get _p => Profiles.instance.current!;
  late final AppLifecycleListener _life;

  @override
  void initState() {
    super.initState();
    Progress.instance.addListener(_stars);
    // Tətbiq arxa fondan qayıdanda da yeni versiyanı yoxla
    _life = AppLifecycleListener(
      // Tətbiq arxa fona keçəndə musiqi və oyun dayansın
      onHide: () {
        _hidden = true;
        _syncPause();
      },
      onShow: () {
        _hidden = false;
        _syncPause();
      },
      onResume: () {
        if (mounted && (ModalRoute.of(context)?.isCurrent ?? false)) {
          autoUpdate(context);
        }
      },
    );
  }

  @override
  void dispose() {
    _life.dispose();
    _question++;
    _stopMic();
    _resume?.complete();
    unawaited(Speech.instance.stop());
    unawaited(Speech.instance.setSchoolPaused(false));
    Progress.instance.removeListener(_stars);
    super.dispose();
  }

  void _stars() => _bridge.call('setStars', [Progress.instance.stars]);

  void _enter() => _bridge.call('enterSchool', [
    {
      'name': _p.name,
      'stars': Progress.instance.stars,
      'avatar': _p.avatar,
      'position': _p.position,
      'schoolName': 'Tutuquşu məktəbi',
      'quality': AppSettings.instance.graphics,
      'soundOn': AppSettings.instance.soundOn,
      'rooms': [for (final s in subjects) s.toRoom(_p.grade)],
      'floors': _floorsJson(),
      'day': schoolDay(_p.grade, now: _today),
      'courts': [for (final c in courts) c.toRoom(_p.grade)],
      'unlockAll': AppSettings.instance.unlockFloors,
      'music': AppSettings.instance.music,
      'npcQuestions': npcQuestions(_p.grade),
      'className': _p.classLabelText,
    },
  ]);

  void _savePos(Object? pos) {
    if (pos is Map) {
      _p.position = Map<String, dynamic>.from(pos);
      Profiles.instance.update(_p);
    }
  }

  /// 1-ci mərtəbənin ilk otağı uşağın öz sinfidir (4A sinfi və s.).
  List<Map<String, Object>> _floorsJson() {
    final l = [for (final f in floors) f.toJson(_p.grade)];
    (l[0]['rooms'] as List).insert(0, <String, Object>{
      'id': 'sinif',
      'title': '${_p.classLabelText} sinfi',
      'emoji': '🏫',
      'color': '#5C6BC0',
      'home': true,
      'lessons': [
        {'emoji': '🔔', 'title': 'Dərsə başla'},
      ],
    });
    (l[0]['rooms'] as List).insert(1, <String, Object>{
      'id': 'yemekxana',
      'title': 'Yeməkxana və bufet',
      'emoji': '🍽️',
      'color': '#FF8A65',
      'canteen': true,
      'lessons': [
        {'emoji': '🍲', 'title': 'Nahar et'},
        {'emoji': '🍵', 'title': 'Çay iç'},
        {'emoji': '🍎', 'title': 'Alma ye'},
      ],
    });
    return l;
  }

  /// Ev tapşırığı: günün fənlərindən 10 sual.
  Widget _homework() {
    final gens = homeworkGens(_p.grade, now: _today);
    return QuizScreen(
      title: '📒 Ev tapşırığı',
      gameId: 'ev_tapsirigi',
      rounds: 10,
      color: const Color(0xFFFFF8E1),
      next: (i) => gens[i % gens.length](i),
    );
  }

  int _layers = 0;
  bool _hidden = false;
  bool _micActive = false;
  int _micRevision = 0;
  int _question = 0;
  Completer<void>? _resume;

  void _stopMic() {
    _micRevision++;
    if (_micActive) {
      _micActive = false;
      unawaited(SpeechCheck.instance.stop().catchError((_) {}));
    }
  }

  void _syncPause() {
    final pause = _hidden || _layers > 0;
    if (pause == (_resume != null)) return;
    if (pause) {
      _resume = Completer<void>();
      _stopMic();
    } else {
      _resume?.complete();
      _resume = null;
    }
    unawaited(_bridge.call('pause', [pause]));
    unawaited(Speech.instance.setSchoolPaused(pause));
  }

  Future<void> _withPause(Future<void> Function() action) async {
    _layers++;
    _syncPause();
    try {
      await action();
    } finally {
      _layers--;
      if (mounted) _syncPause();
    }
  }

  Future<void> _ask(Map<String, dynamic> m) async {
    final request = ++_question;
    _stopMic();
    final ids = (m['ids'] as List?) ?? const [];
    final targets = [for (final t in (m['targets'] as List? ?? const [])) '$t'];
    final male = m['male'] == true;
    await Speech.instance.enqueue([
      for (final id in ids)
        if (_ph(id, male) != null) _ph(id, male)!,
      if (m['listenOnly'] != true) tYou(male),
    ], force: true);
    while (mounted && request == _question) {
      await _resume?.future;
      if (!mounted || request != _question) return;
      final revision = _micRevision;
      final available = await SpeechCheck.instance.init();
      if (!mounted || request != _question) return;
      if (revision != _micRevision || _resume != null) continue;
      if (!available) {
        await _bridge.call('lessonResult', [
          {'ok': false, 'heard': '', 'available': false, 'id': m['id']},
        ]);
        return;
      }
      await _bridge.call('lessonListening', [true]);
      if (!mounted || request != _question) return;
      if (revision != _micRevision || _resume != null) continue;
      _micActive = true;
      final heard = await SpeechCheck.instance.listen();
      if (!mounted || request != _question) return;
      _micActive = false;
      if (revision != _micRevision || _resume != null) continue;
      await _bridge.call('lessonResult', [
        {
          'ok': matchScore(heard, targets) >= 0.6,
          'heard': heard.isEmpty ? '' : heard.first,
          'available': true,
          'id': m['id'],
        },
      ]);
      return;
    }
  }

  // Evdə yatanda oyunda yeni gün başlayır
  int _dayOffset = 0;
  DateTime get _today => DateTime.now().add(Duration(days: _dayOffset));

  static final _phraseById = {for (final p in Phrases.all()) p.id: p};

  /// Kişi müəllim danışanda ifadənin kişi səsli forması (varsa).
  static Phrase? _ph(Object? id, bool male) =>
      (male ? _phraseById['${id}_m'] : null) ?? _phraseById['$id'];

  // Never expose a device credential or the child's local profile to JS peers.
  Future<void> _friends(Map<String, dynamic> message) async {
    final profile = Profiles.instance.current?.id;
    if (profile == null) return;
    final action = message['action'];
    final key = 'school.friends.v1.$profile';
    Map<String, dynamic> result = {'error': 'network'};
    try {
      final prefs = await SharedPreferences.getInstance();
      var token = prefs.getString(key);
      if (token == null && action == 'register') {
        final rng = Random.secure();
        token = List.generate(32, (_) => rng.nextInt(256).toRadixString(16).padLeft(2, '0')).join();
        if (!await prefs.setString(key, token)) throw StateError('storage');
      }
      if (token == null) {
        result = {'error': 'register'};
      } else if (action == 'sync' && prefs.getBool('$key.hidden') == true) {
        result = {'error': 'hidden'};
      } else {
        if (action == 'offline' || action == 'resume') {
          await prefs.setBool('$key.hidden', action == 'offline');
        }
        final response = await http.post(
          Uri.https('tutuqusu.radaz.space', '/friends'),
          headers: {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'},
          body: jsonEncode({
            'action': action == 'resume' ? 'sync' : action,
            'target': message['target'] ?? '',
            'pose': message['pose'],
          }),
        ).timeout(const Duration(seconds: 7));
        result = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
      }
    } catch (_) {
      // A disconnected network must never interrupt offline lessons.
    }
    if (!mounted || Profiles.instance.current?.id != profile) return;
    await _bridge.call('friendsResult', [message['request'], result]);
  }

  Future<void> _onMessage(Map<String, dynamic> m) async {
    switch (m['type']) {
      case 'friends':
        await _friends(m);
      case 'ready':
        _enter();
      case 'greet':
        Speech.instance.enqueue([Phrases.greet]);
      case 'lesson':
        _savePos(m['position']);
        final s = findSubject('${m['room']}');
        if (s == null) return;
        final lessons = s.lessons(_p.grade);
        final i = (m['index'] as num?)?.toInt() ?? 0;
        if (i >= 0 && i < lessons.length) await _push(lessons[i].open());
      case 'room':
        _savePos(m['position']);
        final s = findSubject('${m['room']}');
        if (s == null) return;
        await _push(SubjectScreen(subject: s, grade: _p.grade));
      case 'menu':
        _savePos(m['position']);
        await _menu();
      case 'score':
        Speech.instance.enqueue([m['sport'] == 'futbol' ? spGoal : spBasket]);
      case 'point':
        Speech.instance.enqueue([spPoint]);
      case 'floor':
        Speech.instance.enqueue([Phrases.praise(0)]);
      case 'say':
        final ids = (m['ids'] as List?) ?? const [];
        final male = m['male'] == true;
        await Speech.instance.enqueue([
          for (final id in ids)
            if (_ph(id, male) != null) _ph(id, male)!,
        ], force: m['sid'] != null || m['lesson'] == true);
        if (m['sid'] != null) await _bridge.call('sayDone', [m['sid']]);
      case 'mateAnswer':
        await Speech.instance.enqueue(
          mateSays('${m['text']}', m['boy'] == true, option: m['option'] as int?),
          force: true,
        );
        if (m['sid'] != null) await _bridge.call('sayDone', [m['sid']]);
      case 'ask':
        await _ask(m);
      case 'classAnswer':
        _question++;
        _stopMic();
        if (m['correct'] == true) {
          await Progress.instance.addStar('sinif_dersi');
        }
      case 'homework':
        await _push(_homework());
      case 'eat':
        Speech.instance.enqueue([tEat]);
      case 'home':
        Speech.instance.enqueue([hHome]);
      case 'sleep':
        Speech.instance.enqueue([hNight]);
        _dayOffset++;
        await _bridge.call('setDay', [schoolDay(_p.grade, now: _today)]);
      case 'npc':
        final boy = m['boy'] == true;
        if (m['correct'] == true) {
          await Progress.instance.addStar('npc_sual');
          Speech.instance.enqueue([boy ? npcRightB : npcRight]);
        } else {
          Speech.instance.enqueue([boy ? npcWrongB : npcWrong]);
        }
    }
  }

  Future<void> _push(Widget page) => _withPause(() async {
    if (!mounted) return;
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
  });

  Future<void> _pickClass() async {
    var g = _p.grade;
    var l = _p.section;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          title: const Text('🏫 Sinfini seç', textAlign: TextAlign.center),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 8,
                alignment: WrapAlignment.center,
                children: [
                  for (final e in gradeNames.entries)
                    ChoiceChip(
                      label: Text(
                        e.value,
                        style: const TextStyle(fontSize: 18),
                      ),
                      selected: g == e.key,
                      onSelected: (_) => set(() => g = e.key),
                    ),
                ],
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                alignment: WrapAlignment.center,
                children: [
                  for (final s in sectionLetters)
                    ChoiceChip(
                      label: Text(s, style: const TextStyle(fontSize: 22)),
                      selected: l == s,
                      onSelected: (_) => set(() => l = s),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                classLabel(g, l),
                style: const TextStyle(
                  fontSize: 30,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Ləğv et'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Yadda saxla'),
            ),
          ],
        ),
      ),
    );
    if (ok != true || !mounted) return;
    _p.grade = g;
    _p.section = l;
    await Profiles.instance.update(_p);
    _enter();
  }

  Future<void> _menu() => _withPause(() async {
    final selected = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            for (final item in [
              ('class', '🏫', 'Sinfim: ${_p.classLabelText}'),
              ('avatar', '🧍', 'Personajı dəyiş'),
              ('exit', '🚪', 'Başqa şagird / Çıxış'),
              ('update', '🔄', 'Yenilənməni yoxla'),
              ('parent', '🔒', 'Ayarlar · Valideyn bölməsi'),
              ('back', '▶️', 'Davam et'),
            ])
              ListTile(
                leading: Text(item.$2, style: const TextStyle(fontSize: 30)),
                title: Text(item.$3, style: const TextStyle(fontSize: 20)),
                onTap: () => Navigator.pop(ctx, item.$1),
              ),
          ]),
        ),
      ),
    );
    if (!mounted) return;
    switch (selected) {
      case 'class':
        await _pickClass();
      case 'avatar':
        await _push(AvatarCreatorScreen(
          initial: _p.avatar,
          title: 'Personajı dəyiş',
          doneLabel: 'Yadda saxla',
          onDone: (a) {
            _p.avatar = a;
            Profiles.instance.update(_p);
            Navigator.of(context).pop();
          },
        ));
        if (mounted) _enter();
      case 'exit':
        _hidden = true;
        Profiles.instance.current = null;
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const WelcomeScreen()),
          (_) => false,
        );
      case 'update':
        await autoUpdate(context, manual: true);
      case 'parent':
        if (await parentGate(context) && mounted) {
          await _push(const ParentArea());
          if (!mounted) return;
          await _bridge.call('setQuality', [AppSettings.instance.graphics]);
          await _bridge.call('setMusic', [AppSettings.instance.music]);
          await _bridge.call('setVoice', [AppSettings.instance.soundOn]);
        }
    }
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(body: GameView(bridge: _bridge));
  }
}

/// Otağın içi: sinfə uyğun dərslərin siyahısı.
class SubjectScreen extends StatelessWidget {
  const SubjectScreen({super.key, required this.subject, required this.grade});

  final Subject subject;
  final int grade;

  @override
  Widget build(BuildContext context) {
    final color = hexColor(subject.color);
    final lessons = subject.lessons(grade);
    return Scaffold(
      backgroundColor: Color.lerp(color, Colors.white, 0.85),
      appBar: AppBar(
        backgroundColor: Color.lerp(color, Colors.white, 0.6),
        title: Text('${subject.emoji} ${subject.title} · ${gradeNames[grade]}'),
        actions: const [StarCounter()],
      ),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, c) => GridView.count(
            padding: const EdgeInsets.all(16),
            crossAxisCount: c.maxWidth > 900 ? 4 : (c.maxWidth > 560 ? 3 : 2),
            mainAxisSpacing: 16,
            crossAxisSpacing: 16,
            children: [
              for (final l in lessons)
                BigTile(
                  emoji: l.emoji,
                  label: l.title,
                  color: Colors.white,
                  onTap: () =>
                      Navigator.of(context)
                          .push(MaterialPageRoute(builder: (_) => l.open())),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
