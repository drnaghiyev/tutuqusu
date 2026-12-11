import 'dart:async';

import 'package:speech_to_text/speech_to_text.dart';

/// Uşağın dediyi sözü telefonun nitq tanıma xidməti ilə yoxlayır.
///
/// Azərbaycan dili (az_AZ) Google nitq tanımasında var. Cihazda xidmət
/// yoxdursa və ya internet yoxdursa [available] false olur və oyun
/// valideynin təsdiqinə keçir.
class SpeechCheck {
  SpeechCheck._();
  static final SpeechCheck instance = SpeechCheck._();

  final _stt = SpeechToText();
  bool? _ok;
  String? _locale;

  bool get available => _ok ?? false;

  Future<bool> init() async {
    if (_ok != null) return _ok!;
    try {
      _ok = await _stt.initialize(onError: (_) {});
      if (_ok!) {
        final locales = await _stt.locales();
        final az = locales.where(
          (l) => l.localeId.toLowerCase().replaceAll('-', '_').startsWith('az'),
        );
        _locale = az.isNotEmpty ? az.first.localeId : 'az_AZ';
      }
    } catch (_) {
      _ok = false;
    }
    return _ok!;
  }

  /// Dinləyir və tanınan variantları qaytarır (boş ola bilər).
  Future<List<String>> listen({
    Duration max = const Duration(seconds: 5),
    void Function(double level)? onLevel,
  }) async {
    if (!await init()) return const [];
    final done = Completer<List<String>>();
    var last = <String>[];
    Timer? guard;
    void finish() {
      guard?.cancel();
      if (!done.isCompleted) done.complete(last);
    }

    try {
      await _stt.listen(
        onResult: (r) {
          last = [
            for (final a in r.alternates)
              if (a.recognizedWords.trim().isNotEmpty) a.recognizedWords,
          ];
          if (r.finalResult) finish();
        },
        onSoundLevelChange: onLevel,
        listenOptions: SpeechListenOptions(
          localeId: _locale,
          listenFor: max,
          pauseFor: const Duration(milliseconds: 1600),
          partialResults: true,
          cancelOnError: true,
          listenMode: ListenMode.confirmation,
        ),
      );
    } catch (_) {
      finish();
    }
    guard = Timer(max + const Duration(seconds: 2), () async {
      await _stt.stop();
      finish();
    });
    return done.future;
  }

  Future<void> stop() => _stt.stop();
}

/// Mətnləri müqayisə üçün sadələşdirir: kiçik hərf, işarələrsiz.
String normalizeAz(String s) {
  var t = s.replaceAll('I', 'ı').replaceAll('İ', 'i').toLowerCase();
  t = t.replaceAll(RegExp(r"[^a-zəçğıöşü0-9 ]"), ' ');
  return t.replaceAll(RegExp(r'\s+'), ' ').trim();
}

int _lev(String a, String b) {
  if (a == b) return 0;
  if (a.isEmpty) return b.length;
  if (b.isEmpty) return a.length;
  var prev = List<int>.generate(b.length + 1, (i) => i);
  for (var i = 1; i <= a.length; i++) {
    final cur = List<int>.filled(b.length + 1, 0)..[0] = i;
    for (var j = 1; j <= b.length; j++) {
      final cost = a[i - 1] == b[j - 1] ? 0 : 1;
      cur[j] = [
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + cost,
      ].reduce((x, y) => x < y ? x : y);
    }
    prev = cur;
  }
  return prev[b.length];
}

/// Sözün nə qədər düz deyildiyi: 1.0 tam düz, 0 tamam fərqli.
/// Uşaqlar üçün yumşaq: tanınan cümlədə hər hansı söz hədəfə yaxındırsa
/// yetərlidir. [targets] bir neçə düzgün cavab ola bilər.
double matchScore(List<String> heard, List<String> targets) {
  var best = 0.0;
  for (final h in heard) {
    final hn = normalizeAz(h);
    final words = {hn, ...hn.split(' ')};
    for (final t in targets) {
      final tn = normalizeAz(t);
      if (tn.isEmpty) continue;
      for (final w in words) {
        if (w.isEmpty) continue;
        final d = _lev(w, tn);
        final score = 1 - d / (w.length > tn.length ? w.length : tn.length);
        if (score > best) best = score;
      }
    }
  }
  return best;
}
