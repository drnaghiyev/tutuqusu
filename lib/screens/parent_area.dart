import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../data/words.dart';
import '../services/progress.dart';
import '../services/recordings.dart';
import '../services/settings.dart';
import '../school/class_phrases.dart';
import '../services/speech.dart';
import '../services/updater.dart';
import '../widgets/update_dialog.dart';
import 'record_voice.dart';

/// Uşağın təsadüfən valideyn bölməsinə girməməsi üçün sadə sual.
Future<bool> parentGate(BuildContext context) async {
  final r = Random();
  final a = 3 + r.nextInt(6), b = 2 + r.nextInt(6);
  final answers = {a + b, a + b + 1, a + b - 1, a + b + 2}.toList()..shuffle(r);
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Valideyn üçün'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            '$a + $b = ?',
            style: const TextStyle(fontSize: 32, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final x in answers)
                FilledButton.tonal(
                  onPressed: () => Navigator.pop(ctx, x == a + b),
                  child: Text('$x', style: const TextStyle(fontSize: 24)),
                ),
            ],
          ),
        ],
      ),
    ),
  );
  return ok ?? false;
}

class ParentArea extends StatefulWidget {
  const ParentArea({super.key});

  @override
  State<ParentArea> createState() => _ParentAreaState();
}

class _ParentAreaState extends State<ParentArea> {
  String _version = '';
  String _device = '';
  String _updateNote = 'Yeni versiya avtomatik yüklənir';
  bool _checking = false;

  @override
  void initState() {
    super.initState();
    Updater.currentVersion().then(
      (v) => mounted ? setState(() => _version = v) : null,
    );
    Updater.abis().then((a) {
      if (!mounted) return;
      setState(
        () => _device = a.contains('arm64-v8a')
            ? '64-bit cihaz'
            : a.contains('armeabi-v7a')
            ? '32-bit cihaz'
            : a.join(', '),
      );
    });
  }

  Future<void> _checkUpdate() async {
    setState(() => _checking = true);
    final r = await autoUpdate(context, manual: true);
    if (!mounted) return;
    setState(() {
      _checking = false;
      if (r?.latest != null) _updateNote = 'Son versiya: ${r!.latest}';
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = AppSettings.instance;
    final p = Progress.instance;
    final days = p.lastDays(7);
    final maxDay = days.map((e) => e.value).fold<int>(1, max);
    const gameNames = {
      'soz_kartlari': '🃏 Söz kartları',
      'ses_teqlidi': '🐮 Kim necə deyir?',
      'anlama': '🔍 Tap görüm!',
    };
    final allWords = {
      for (final c in allCategories)
        for (final w in c.items) w.id: w,
    };
    final practiced =
        p.wordSaid.entries.where((e) => allWords.containsKey(e.key)).toList()
          ..sort((a, b) => b.value.compareTo(a.value));

    return Scaffold(
      appBar: AppBar(title: const Text('Valideyn bölməsi')),
      body: ListenableBuilder(
        listenable: Listenable.merge([s, p]),
        builder: (context, _) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            _section('İrəliləyiş'),
            Text(
              'Cəmi ulduz: ${p.stars} ⭐',
              style: const TextStyle(fontSize: 20),
            ),
            const SizedBox(height: 8),
            for (final g in gameNames.entries)
              Text(
                '${g.value}: ${p.gameCounts[g.key] ?? 0}',
                style: const TextStyle(fontSize: 16),
              ),
            const SizedBox(height: 16),
            const Text(
              'Son 7 gün',
              style: TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            SizedBox(
              height: 120,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  for (final d in days)
                    Expanded(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          Text(
                            '${d.value}',
                            style: const TextStyle(fontSize: 12),
                          ),
                          Container(
                            height: 80 * d.value / maxDay + 2,
                            margin: const EdgeInsets.symmetric(horizontal: 4),
                            decoration: BoxDecoration(
                              color: const Color(0xFF4DB6AC),
                              borderRadius: BorderRadius.circular(6),
                            ),
                          ),
                          Text(
                            d.key.substring(8),
                            style: const TextStyle(fontSize: 12),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            if (practiced.isNotEmpty) ...[
              const SizedBox(height: 16),
              const Text(
                'Ən çox deyilən sözlər',
                style: TextStyle(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 4),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final e in practiced.take(20))
                    Chip(
                      label: Text(
                        '${allWords[e.key]!.emoji} ${allWords[e.key]!.word} × ${e.value}',
                      ),
                    ),
                ],
              ),
            ],
            _section('Səs'),
            ListTile(
              leading: const Text('🎙️', style: TextStyle(fontSize: 32)),
              title: const Text('Səsimi yaz'),
              subtitle: Text(
                'Sözləri öz səsinizlə yazın. Yazılıb: ${Recordings.instance.count}',
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () async {
                await Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => const RecordVoiceScreen()),
                );
                if (mounted) setState(() {});
              },
            ),
            _section('Ayarlar'),
            SwitchListTile(
              title: const Text('Səs'),
              value: s.soundOn,
              onChanged: (v) => s.update(soundOn: v),
            ),
            SwitchListTile(
              title: const Text('Sözləri yazı ilə göstər'),
              value: s.showText,
              onChanged: (v) => s.update(showText: v),
            ),
            SwitchListTile(
              title: const Text('Hərəkəti azalt'),
              subtitle: const Text(
                'Həssas uşaqlar üçün animasiyaları söndürür',
              ),
              value: s.reduceMotion,
              onChanged: (v) => s.update(reduceMotion: v),
            ),
            SwitchListTile(
              title: const Text('Fon musiqisi'),
              subtitle: const Text('Məktəbdə sakit musiqi. Dərsdə özü susur'),
              value: s.music,
              onChanged: (v) => s.update(music: v),
            ),
            const ListTile(
              leading: Icon(Icons.info_outline),
              title: Text('Səslər haqqında'),
              subtitle: Text(
                'Müəllim və şagird səsləri süni intellektlə yaradılıb (OpenAI). '
                'Real insan səsi deyil. Öz səsinizlə yazdığınız sözlər onların yerinə səslənir.',
              ),
            ),
            ListTile(
              leading: const Icon(Icons.volume_up),
              title: const Text('🔊 Səsi yoxla'),
              subtitle: const Text(
                'Müəllim cümləsini çalır və səsin haradan gəldiyini göstərir',
              ),
              onTap: () async {
                final r = await Speech.instance.diagnose(tHello(false));
                if (!context.mounted) return;
                await showDialog<void>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    title: const Text('Səs yoxlaması'),
                    content: SelectableText(r),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(ctx),
                        child: const Text('Bağla'),
                      ),
                    ],
                  ),
                );
              },
            ),
            SwitchListTile(
              title: const Text('Bütün mərtəbələr açıq olsun'),
              subtitle: const Text(
                'Adətən 2-ci mərtəbə 5 ⭐, 3-cü mərtəbə 15 ⭐ ilə açılır',
              ),
              value: s.unlockFloors,
              onChanged: (v) => s.update(unlockFloors: v),
            ),
            ListTile(
              title: const Text('3D qrafika'),
              subtitle: const Text(
                'Zəif planşetdə "Sadə" seçin: kölgəsiz, daha sürətli',
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'auto', label: Text('Avto')),
                  ButtonSegment(value: 'low', label: Text('Sadə')),
                  ButtonSegment(value: 'high', label: Text('Gözəl')),
                ],
                selected: {s.graphics},
                onSelectionChanged: (v) => s.update(graphics: v.first),
              ),
            ),
            ListTile(
              title: const Text('Danışıq sürəti'),
              subtitle: Slider(
                min: 0.2,
                max: 0.7,
                divisions: 5,
                value: s.speechRate,
                onChanged: (v) => s.update(speechRate: v),
                onChangeEnd: (_) =>
                    Speech.instance.play(Phrases.word(animals.items.first)),
              ),
            ),
            ListTile(
              title: const Text('"Tap görüm!" oyununda şəkil sayı'),
              subtitle: SegmentedButton<int>(
                segments: const [
                  ButtonSegment(value: 2, label: Text('2')),
                  ButtonSegment(value: 3, label: Text('3')),
                  ButtonSegment(value: 4, label: Text('4')),
                ],
                selected: {s.choiceCount},
                onSelectionChanged: (v) => s.update(choiceCount: v.first),
              ),
            ),
            _section('Yenilənmə'),
            ListTile(
              title: Text('Versiya: $_version'),
              subtitle: Text(
                _device.isEmpty ? _updateNote : '$_updateNote · $_device',
              ),
              trailing: FilledButton(
                onPressed: _checking ? null : _checkUpdate,
                child: _checking
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Yoxla'),
              ),
            ),
            _section('Məlumat'),
            const Text(
              'Tutuquşu loqoped məşğələlərini əvəz etmir, onları evdə davam etdirməyə kömək edir. '
              'Məşğələləri qısa saxlayın (5–10 dəqiqə), uşağı tərifləyin, səhvə görə danlamayın. '
              'Bütün məlumatlar yalnız bu telefonda saxlanılır. Tətbiqdə reklam yoxdur.',
              style: TextStyle(fontSize: 15, height: 1.4),
            ),
            const SizedBox(height: 16),
            OutlinedButton.icon(
              icon: const Icon(Icons.restart_alt),
              label: const Text('İrəliləyişi sıfırla'),
              onPressed: () async {
                final yes = await showDialog<bool>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    title: const Text('Sıfırlansın?'),
                    content: const Text(
                      'Bütün ulduzlar və statistika silinəcək.',
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(ctx, false),
                        child: const Text('Xeyr'),
                      ),
                      FilledButton(
                        onPressed: () => Navigator.pop(ctx, true),
                        child: const Text('Bəli'),
                      ),
                    ],
                  ),
                );
                if (yes == true) await p.reset();
              },
            ),
            const SizedBox(height: 32),
          ],
        ),
      ),
    );
  }

  Widget _section(String t) => Padding(
    padding: const EdgeInsets.only(top: 24, bottom: 8),
    child: Text(
      t,
      style: const TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w800,
        color: Color(0xFF00897B),
      ),
    ),
  );
}
