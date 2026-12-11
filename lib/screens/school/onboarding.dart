import 'package:material_ui/material_ui.dart';

import '../../services/profiles.dart';
import '../../services/progress.dart';
import '../../widgets/common.dart';
import '../../widgets/update_dialog.dart';
import '../parent_area.dart';
import 'avatar_creator.dart';
import 'school_screen.dart';

Color hexColor(String h) => Color(int.parse('FF${h.substring(1)}', radix: 16));

/// Başlanğıc: şagirdi seç və ya yeni qeydiyyat.
class WelcomeScreen extends StatefulWidget {
  const WelcomeScreen({super.key});

  @override
  State<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends State<WelcomeScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => autoUpdate(context));
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Profiles.instance,
      builder: (context, _) {
        final list = Profiles.instance.list;
        return Scaffold(
          appBar: AppBar(
            title: const Text('🦜 Tutuquşu məktəbi'),
            actions: [
              IconButton(
                tooltip: 'Valideyn bölməsi',
                icon: const Icon(Icons.lock_outline),
                onPressed: () async {
                  if (await parentGate(context) && context.mounted) {
                    Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const ParentArea()),
                    );
                  }
                },
              ),
            ],
          ),
          body: SafeArea(
            child: list.isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Text('🏫', style: TextStyle(fontSize: 120)),
                          const SizedBox(height: 12),
                          const Text(
                            'Məktəbə xoş gəldin!',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 34,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 28),
                          _bigButton(
                            context,
                            '✏️  Qeydiyyatdan keç',
                            () => _register(context),
                          ),
                        ],
                      ),
                    ),
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const Padding(
                        padding: EdgeInsets.only(bottom: 12),
                        child: Text(
                          'Sən kimsən?',
                          style: TextStyle(
                            fontSize: 30,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      Wrap(
                        spacing: 16,
                        runSpacing: 16,
                        children: [
                          for (final p in list)
                            SizedBox(
                              width: 180,
                              height: 200,
                              child: BigTile(
                                emoji: _faceFor(p),
                                label: p.name,
                                subtitle: '${p.classLabelText} sinfi',
                                color: hexColor(
                                  p.avatar['shirt'] as String? ?? '#42A5F5',
                                ).withValues(alpha: 0.35),
                                onTap: () => _login(context, p),
                              ),
                            ),
                          SizedBox(
                            width: 180,
                            height: 200,
                            child: BigTile(
                              emoji: '➕',
                              label: 'Yeni şagird',
                              color: const Color(0xFFECEFF1),
                              onTap: () => _register(context),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
          ),
        );
      },
    );
  }

  static String _faceFor(Profile p) {
    switch (p.avatar['hair']) {
      case 'long':
      case 'ponytail':
      case 'buns':
        return '👧';
      case 'curly':
        return '🧒';
      default:
        return '👦';
    }
  }

  void _register(BuildContext context) {
    Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => const RegisterScreen()));
  }

  Future<void> _login(BuildContext context, Profile p) async {
    final ok = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => CodeScreen(
          title: 'Salam, ${p.name}!',
          subtitle: 'Giriş kodunu yaz',
          expected: p.code,
        ),
      ),
    );
    if (ok == true && context.mounted) await openSchool(context, p);
  }
}

Widget _bigButton(BuildContext context, String label, VoidCallback onTap) =>
    SizedBox(
      height: 72,
      child: FilledButton(
        onPressed: onTap,
        style: FilledButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 32),
        ),
        child: Text(
          label,
          style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700),
        ),
      ),
    );

Future<void> openSchool(BuildContext context, Profile p) async {
  Profiles.instance.current = p;
  await Progress.instance.switchProfile(
    p.id,
    inheritLegacy: Profiles.instance.list.first.id == p.id,
  );
  if (!context.mounted) return;
  await Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute(builder: (_) => const SchoolScreen()),
    (r) => r.isFirst,
  );
}

/// Qeydiyyat: ad → sinif → personaj → giriş kodu.
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _name = TextEditingController();
  int _step = 0;
  int? _grade;
  String _section = 'A';

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _finish() async {
    final nav = Navigator.of(context);
    Map<String, dynamic>? avatar;
    await nav.push(
      MaterialPageRoute(
        builder: (ctx) => AvatarCreatorScreen(
          doneLabel: 'Davam et',
          onDone: (a) {
            avatar = a;
            Navigator.of(ctx).pop();
          },
        ),
      ),
    );
    if (avatar == null || !mounted) return;
    final code = await nav.push<String>(
      MaterialPageRoute(
        builder: (_) => const CodeScreen(
          title: 'Giriş kodu',
          subtitle: '4 rəqəmli kod seç',
          create: true,
        ),
      ),
    );
    if (code == null || !mounted) return;
    final p = await Profiles.instance.create(
      name: _name.text.trim(),
      grade: _grade!,
      section: _section,
      code: code,
      avatar: avatar!,
    );
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('🎉 Təbrik edirik!', textAlign: TextAlign.center),
        content: Text(
          '${p.name}, sən artıq Tutuquşu məktəbinin şagirdisən!\n\nGiriş kodun: ${p.code}\nBu kodu yadda saxla.',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 20),
        ),
        actions: [
          FilledButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Məktəbə get!', style: TextStyle(fontSize: 20)),
          ),
        ],
      ),
    );
    if (mounted) await openSchool(context, p);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Qeydiyyat')),
      body: SafeArea(
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 250),
          child: switch (_step) {
            0 => _nameStep(),
            1 => _gradeStep(),
            _ => _sectionStep(),
          },
        ),
      ),
    );
  }

  Widget _nameStep() => Center(
    key: const ValueKey(0),
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'Adın nədir?',
            style: TextStyle(fontSize: 34, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 20),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: TextField(
              controller: _name,
              autofocus: true,
              textCapitalization: TextCapitalization.words,
              textAlign: TextAlign.center,
              maxLength: 20,
              style: const TextStyle(fontSize: 32, fontWeight: FontWeight.w700),
              decoration: InputDecoration(
                hintText: 'Məsələn: Aysel',
                filled: true,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(24),
                ),
              ),
              onChanged: (_) => setState(() {}),
              onSubmitted: (_) => _name.text.trim().isNotEmpty
                  ? setState(() => _step = 1)
                  : null,
            ),
          ),
          const SizedBox(height: 12),
          _bigButton(
            context,
            'Davam et ➜',
            _name.text.trim().isEmpty ? () {} : () => setState(() => _step = 1),
          ),
        ],
      ),
    ),
  );

  Widget _gradeStep() => ListView(
    key: const ValueKey(1),
    padding: const EdgeInsets.all(16),
    children: [
      Text(
        '${_name.text.trim()}, neçənci sinifdə oxuyursan?',
        textAlign: TextAlign.center,
        style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
      ),
      const SizedBox(height: 16),
      Wrap(
        spacing: 14,
        runSpacing: 14,
        alignment: WrapAlignment.center,
        children: [
          for (final g in gradeNames.entries)
            SizedBox(
              width: 150,
              height: 150,
              child: BigTile(
                emoji: const [
                  '🧸',
                  '1️⃣',
                  '2️⃣',
                  '3️⃣',
                  '4️⃣',
                  '5️⃣',
                  '6️⃣',
                  '7️⃣',
                ][g.key],
                label: g.value,
                color: _grade == g.key
                    ? const Color(0xFF80CBC4)
                    : const Color(0xFFE0F2F1),
                onTap: () {
                  setState(() {
                    _grade = g.key;
                    _step = 2;
                  });
                },
              ),
            ),
        ],
      ),
    ],
  );

  Widget _sectionStep() => ListView(
    key: const ValueKey(2),
    padding: const EdgeInsets.all(16),
    children: [
      Text(
        'Hansı sinifdəsən? ${gradeNames[_grade ?? 0]}',
        textAlign: TextAlign.center,
        style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
      ),
      const SizedBox(height: 16),
      Wrap(
        spacing: 14,
        runSpacing: 14,
        alignment: WrapAlignment.center,
        children: [
          for (final l in sectionLetters)
            SizedBox(
              width: 130,
              height: 130,
              child: BigTile(
                emoji: '🏫',
                label: classLabel(_grade ?? 0, l),
                color: _section == l
                    ? const Color(0xFF80CBC4)
                    : const Color(0xFFE0F2F1),
                onTap: () {
                  setState(() => _section = l);
                  _finish();
                },
              ),
            ),
        ],
      ),
      const SizedBox(height: 12),
      Center(
        child: TextButton(
          onPressed: () => setState(() => _step = 1),
          child: const Text('⬅ Geri', style: TextStyle(fontSize: 20)),
        ),
      ),
    ],
  );
}

/// İri rəqəmli klaviatura ilə giriş kodu. [create] rejimində iki dəfə yazdırır.
class CodeScreen extends StatefulWidget {
  const CodeScreen({
    super.key,
    required this.title,
    required this.subtitle,
    this.expected,
    this.create = false,
  });

  final String title;
  final String subtitle;
  final String? expected;
  final bool create;

  @override
  State<CodeScreen> createState() => _CodeScreenState();
}

class _CodeScreenState extends State<CodeScreen> {
  String _code = '';
  String? _first;
  String? _error;

  void _tap(String d) {
    if (_code.length >= 4) return;
    setState(() {
      _code += d;
      _error = null;
    });
    if (_code.length == 4) {
      Future.delayed(const Duration(milliseconds: 200), _check);
    }
  }

  void _check() {
    if (!mounted) return;
    if (widget.create) {
      if (_first == null) {
        setState(() {
          _first = _code;
          _code = '';
        });
      } else if (_first == _code) {
        Navigator.pop(context, _code);
      } else {
        setState(() {
          _first = null;
          _code = '';
          _error = 'Kodlar eyni deyil. Yenidən seç.';
        });
      }
    } else if (_code == widget.expected) {
      Navigator.pop(context, true);
    } else {
      setState(() {
        _code = '';
        _error = 'Kod səhvdir. Yenə cəhd et 🙂';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final sub = widget.create && _first != null
        ? 'Kodu bir daha yaz'
        : widget.subtitle;
    Widget key(String label, VoidCallback onTap, {Color? color}) => Padding(
      padding: const EdgeInsets.all(6),
      child: SizedBox(
        width: 84,
        height: 84,
        child: FilledButton.tonal(
          style: FilledButton.styleFrom(
            shape: const CircleBorder(),
            backgroundColor: color,
            padding: EdgeInsets.zero,
          ),
          onPressed: onTap,
          child: Text(
            label,
            style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w800),
          ),
        ),
      ),
    );
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  sub,
                  style: const TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    for (var i = 0; i < 4; i++)
                      Container(
                        margin: const EdgeInsets.all(8),
                        width: 54,
                        height: 64,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: i < _code.length
                              ? const Color(0xFF80CBC4)
                              : const Color(0xFFECEFF1),
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Text(
                          i < _code.length ? _code[i] : '',
                          style: const TextStyle(
                            fontSize: 34,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                  ],
                ),
                SizedBox(
                  height: 34,
                  child: _error == null
                      ? null
                      : Text(
                          _error!,
                          style: const TextStyle(
                            fontSize: 18,
                            color: Color(0xFFE53935),
                          ),
                        ),
                ),
                for (final row in const [
                  ['1', '2', '3'],
                  ['4', '5', '6'],
                  ['7', '8', '9'],
                ])
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [for (final d in row) key(d, () => _tap(d))],
                  ),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    key(
                      '⌫',
                      () => setState(
                        () => _code = _code.isEmpty
                            ? ''
                            : _code.substring(0, _code.length - 1),
                      ),
                      color: const Color(0xFFFFE0B2),
                    ),
                    key('0', () => _tap('0')),
                    const SizedBox(width: 96),
                  ],
                ),
                if (!widget.create)
                  TextButton(
                    onPressed: () async {
                      if (await parentGate(context) && context.mounted) {
                        showDialog<void>(
                          context: context,
                          builder: (ctx) => AlertDialog(
                            title: const Text('Giriş kodu'),
                            content: Text(
                              widget.expected ?? '',
                              style: const TextStyle(fontSize: 40),
                              textAlign: TextAlign.center,
                            ),
                          ),
                        );
                      }
                    },
                    child: const Text(
                      'Kodu unutmusan? (valideyn)',
                      style: TextStyle(fontSize: 16),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
