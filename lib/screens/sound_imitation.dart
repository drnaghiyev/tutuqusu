import 'package:material_ui/material_ui.dart';

import '../data/words.dart';
import '../services/progress.dart';
import '../services/speech.dart';
import '../widgets/common.dart';

/// "Kim necə deyir?" — heyvan və əşya səslərinin təqlidi.
/// Onomatopeya gec danışan uşaqlarda ilk sözlərdən əvvəl gələn
/// ən asan səs birləşmələridir.
class SoundImitationScreen extends StatelessWidget {
  const SoundImitationScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Kim necə deyir?'),
        actions: const [StarCounter()],
      ),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, c) => GridView.count(
            padding: const EdgeInsets.all(16),
            crossAxisCount: c.maxWidth > 700 ? 5 : 3,
            mainAxisSpacing: 12,
            crossAxisSpacing: 12,
            children: [
              for (var i = 0; i < soundItems.length; i++)
                BigTile(
                  emoji: soundItems[i].emoji,
                  label: soundItems[i].word,
                  color: const Color(0xFFE8F5E9),
                  emojiSize: 56,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => _SoundCard(start: i)),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SoundCard extends StatefulWidget {
  const _SoundCard({required this.start});
  final int start;

  @override
  State<_SoundCard> createState() => _SoundCardState();
}

class _SoundCardState extends State<_SoundCard> {
  late int _i = widget.start;
  bool _revealed = false;

  WordItem get _w => soundItems[_i];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _ask());
  }

  @override
  void dispose() {
    Speech.instance.stop();
    super.dispose();
  }

  Future<void> _ask() async {
    setState(() => _revealed = false);
    await Speech.instance.say('${_w.word} necə deyir?');
  }

  Future<void> _reveal() async {
    setState(() => _revealed = true);
    await Speech.instance.say(_w.sound!, id: '${_w.id}_ses');
  }

  Future<void> _said() async {
    await Progress.instance.addStar('ses_teqlidi', wordId: '${_w.id}_ses');
    final praise = (praises.toList()..shuffle()).first;
    Speech.instance.say(praise);
    if (!mounted) return;
    await celebrate(context, text: praise);
    _next();
  }

  void _next() {
    setState(() => _i = (_i + 1) % soundItems.length);
    _ask();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_w.word), actions: const [StarCounter()]),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: GestureDetector(
                onTap: _reveal,
                child: Container(
                  margin: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE8F5E9),
                    borderRadius: BorderRadius.circular(40),
                  ),
                  child: Column(
                    children: [
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: FittedBox(
                            child: Text(
                              _w.emoji,
                              style: const TextStyle(fontSize: 200),
                            ),
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.only(
                          bottom: 24,
                          left: 12,
                          right: 12,
                        ),
                        child: Text(
                          _revealed
                              ? '${_w.sound!}!'
                              : '${_w.word} necə deyir? 👆',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: _revealed ? 44 : 28,
                            fontWeight: FontWeight.w800,
                            color: _revealed
                                ? const Color(0xFF2E7D32)
                                : const Color(0xFF455A64),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            if (_revealed)
              const Text(
                'İndi sən de! 🗣️',
                style: TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.w700,
                  color: Color(0xFF00897B),
                ),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 16),
              child: Wrap(
                alignment: WrapAlignment.spaceEvenly,
                spacing: 16,
                runSpacing: 12,
                children: [
                  RoundAction(
                    icon: Icons.volume_up_rounded,
                    label: 'Dinlə',
                    onPressed: _reveal,
                  ),
                  RoundAction(
                    icon: Icons.check_rounded,
                    label: 'Dedi!',
                    color: const Color(0xFF81C784),
                    onPressed: _said,
                  ),
                  RoundAction(
                    icon: Icons.arrow_forward_rounded,
                    label: 'Növbəti',
                    color: const Color(0xFFB0BEC5),
                    onPressed: _next,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
