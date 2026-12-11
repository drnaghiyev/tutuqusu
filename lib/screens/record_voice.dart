import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../data/words.dart';
import '../services/recordings.dart';
import '../services/settings.dart';
import '../services/speech.dart';

/// Valideyn sözləri öz səsi ilə yazır. Uşaq tanış səsi daha yaxşı qəbul edir.
class RecordVoiceScreen extends StatelessWidget {
  const RecordVoiceScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final sections = <(String, List<(String, Phrase)>)>[
      for (final c in allCategories)
        (
          '${c.emoji} ${c.title}',
          [
            for (final w in c.items) ...[
              (w.emoji, Phrases.word(w)),
              if (w.sound != null) (w.emoji, Phrases.sound(w)),
            ],
          ],
        ),
      ('🗣️ İstəyirəm', [for (final a in aacItems) (a.emoji, Phrases.aac(a))]),
      (
        '⭐ Təriflər',
        [for (var i = 0; i < praises.length; i++) ('⭐', Phrases.praise(i))],
      ),
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('Səsimi yaz')),
      body: ListenableBuilder(
        listenable: Listenable.merge([
          Recordings.instance,
          AppSettings.instance,
        ]),
        builder: (context, _) => ListView(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                'Qırmızı mikrofona toxunun, sözü aydın və yavaş deyin, sonra yenə toxunun. '
                'Yazdığınız ${Recordings.instance.count} səs hazır səsin yerinə işlədiləcək.',
                style: const TextStyle(fontSize: 16, height: 1.4),
              ),
            ),
            SwitchListTile(
              title: const Text('Mənim səsimə üstünlük ver'),
              value: AppSettings.instance.useParentVoice,
              onChanged: (v) => AppSettings.instance.update(useParentVoice: v),
            ),
            for (final s in sections)
              ExpansionTile(
                title: Text(
                  s.$1,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                subtitle: Text(
                  '${s.$2.where((e) => Recordings.instance.has(e.$2.id)).length}/${s.$2.length} yazılıb',
                ),
                children: [
                  for (final e in s.$2) _RecordRow(emoji: e.$1, phrase: e.$2),
                ],
              ),
            const SizedBox(height: 32),
          ],
        ),
      ),
    );
  }
}

class _RecordRow extends StatelessWidget {
  const _RecordRow({required this.emoji, required this.phrase});

  final String emoji;
  final Phrase phrase;

  @override
  Widget build(BuildContext context) {
    final r = Recordings.instance;
    final recording = r.recordingId == phrase.id;
    final busy = r.recordingId != null && !recording;
    final has = r.has(phrase.id);
    return ListTile(
      leading: Text(emoji, style: const TextStyle(fontSize: 32)),
      title: Text(phrase.text, style: const TextStyle(fontSize: 18)),
      subtitle: has ? const Text('✓ Sizin səsiniz') : null,
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          IconButton(
            tooltip: 'Dinlə',
            icon: const Icon(Icons.play_arrow_rounded),
            onPressed: recording ? null : () => Speech.instance.play(phrase),
          ),
          if (has && !recording)
            IconButton(
              tooltip: 'Sil',
              icon: const Icon(Icons.delete_outline),
              onPressed: () => r.delete(phrase.id),
            ),
          IconButton.filled(
            tooltip: recording ? 'Dayandır' : 'Yaz',
            style: IconButton.styleFrom(
              backgroundColor: recording ? Colors.red : const Color(0xFFEF9A9A),
            ),
            icon: Icon(
              recording ? Icons.stop_rounded : Icons.mic_rounded,
              color: Colors.white,
            ),
            onPressed: busy
                ? null
                : () async {
                    if (recording) {
                      await r.stop();
                      Speech.instance.play(phrase);
                    } else {
                      await Speech.instance.stop();
                      final ok = await r.start(phrase.id);
                      if (!ok && context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Mikrofon icazəsi verilmədi.'),
                          ),
                        );
                      }
                    }
                  },
          ),
        ],
      ),
    );
  }
}
