import 'package:material_ui/material_ui.dart';

import '../../services/profiles.dart';
import '../../widgets/game_view.dart';

const _skins = ['#FFE0BD', '#F1C27D', '#E0AC69', '#C68642', '#8D5524'];
const _hairColors = [
  '#1B1B1B',
  '#3B2219',
  '#6D4C41',
  '#B5651D',
  '#E6BE8A',
  '#C0392B',
  '#8E44AD',
  '#29B6F6',
];
const _clothes = [
  '#42A5F5',
  '#EF5350',
  '#66BB6A',
  '#FFCA28',
  '#AB47BC',
  '#EC407A',
  '#26A69A',
  '#FF7043',
  '#FFFFFF',
  '#37474F',
];
const _hairStyles = {
  'short': 'Qısa',
  'long': 'Uzun',
  'ponytail': 'Quyruq',
  'buns': 'Topuz',
  'curly': 'Qıvrım',
  'spiky': 'Tikanlı',
};
const _accessories = {
  'none': 'Yox',
  'glasses': '👓 Eynək',
  'cap': '🧢 Papaq',
  'bow': '🎀 Bant',
  'crown': '👑 Tac',
};

Color _hex(String h) => Color(int.parse('FF${h.substring(1)}', radix: 16));

/// 3D personaj yaratma. [onDone] seçilmiş görünüşü qaytarır.
class AvatarCreatorScreen extends StatefulWidget {
  const AvatarCreatorScreen({
    super.key,
    this.initial,
    required this.onDone,
    this.title = 'Personajını yarat',
    this.doneLabel = 'Hazırdır',
  });

  final Map<String, dynamic>? initial;
  final void Function(Map<String, dynamic> avatar) onDone;
  final String title;
  final String doneLabel;

  @override
  State<AvatarCreatorScreen> createState() => _AvatarCreatorScreenState();
}

class _AvatarCreatorScreenState extends State<AvatarCreatorScreen> {
  late final Map<String, dynamic> _a = {...defaultAvatar, ...?widget.initial};
  late final GameBridge _bridge = GameBridge(
    onMessage: (m) {
      if (m['type'] == 'ready') _bridge.call('showCreator', [_a]);
    },
  );
  int _tab = 0;

  void _set(String key, Object value) {
    setState(() => _a[key] = value);
    _bridge.call('updateAvatar', [_a]);
  }

  Widget _colors(String key, List<String> colors) => Wrap(
    spacing: 12,
    runSpacing: 12,
    alignment: WrapAlignment.center,
    children: [
      for (final c in colors)
        GestureDetector(
          onTap: () => _set(key, c),
          child: Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: _hex(c),
              shape: BoxShape.circle,
              border: Border.all(
                color: _a[key] == c
                    ? const Color(0xFF00897B)
                    : const Color(0xFFCFD8DC),
                width: _a[key] == c ? 5 : 2,
              ),
            ),
          ),
        ),
    ],
  );

  Widget _choices(String key, Map<String, String> options) => Wrap(
    spacing: 10,
    runSpacing: 10,
    alignment: WrapAlignment.center,
    children: [
      for (final e in options.entries)
        ChoiceChip(
          label: Text(e.value, style: const TextStyle(fontSize: 20)),
          selected: _a[key] == e.key,
          onSelected: (_) => _set(key, e.key),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        ),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final tabs = <(String, Widget)>[
      ('🙂 Üz', _colors('skin', _skins)),
      ('💇 Saç', _choices('hair', _hairStyles)),
      ('🎨 Saç rəngi', _colors('hairColor', _hairColors)),
      ('👕 Köynək', _colors('shirt', _clothes)),
      ('👖 Şalvar', _colors('pants', _clothes)),
      ('👟 Ayaqqabı', _colors('shoes', _clothes)),
      ('✨ Aksesuar', _choices('accessory', _accessories)),
    ];
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, c) {
            final wide = c.maxWidth > c.maxHeight;
            final preview = ClipRRect(
              borderRadius: BorderRadius.circular(28),
              child: GameView(bridge: _bridge),
            );
            final panel = Column(
              children: [
                SizedBox(
                  height: 56,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    children: [
                      for (var i = 0; i < tabs.length; i++)
                        Padding(
                          padding: const EdgeInsets.all(4),
                          child: ChoiceChip(
                            label: Text(
                              tabs[i].$1,
                              style: const TextStyle(fontSize: 16),
                            ),
                            selected: _tab == i,
                            onSelected: (_) => setState(() => _tab = i),
                          ),
                        ),
                    ],
                  ),
                ),
                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.all(16),
                    child: tabs[_tab].$2,
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(12),
                  child: SizedBox(
                    width: double.infinity,
                    height: 64,
                    child: FilledButton.icon(
                      icon: const Icon(Icons.check_rounded, size: 32),
                      label: Text(
                        widget.doneLabel,
                        style: const TextStyle(fontSize: 24),
                      ),
                      onPressed: () =>
                          widget.onDone(Map<String, dynamic>.from(_a)),
                    ),
                  ),
                ),
              ],
            );
            return wide
                ? Row(
                    children: [
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: preview,
                        ),
                      ),
                      Expanded(child: panel),
                    ],
                  )
                : Column(
                    children: [
                      Expanded(
                        flex: 5,
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: preview,
                        ),
                      ),
                      Expanded(flex: 4, child: panel),
                    ],
                  );
          },
        ),
      ),
    );
  }
}
