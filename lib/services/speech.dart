import 'dart:async';
import 'dart:io';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';

import '../data/phrases.dart';
import 'recordings.dart';
import 'settings.dart';

/// Səsləndirmə xidməti. Hər ifadə üçün bu ardıcıllıqla axtarır:
/// 1. Valideynin öz yazdığı səs (ayarlarda açıqdırsa)
/// 2. Tətbiqə daxil edilmiş Azərbaycan dili səs faylı (`assets/audio/<id>.mp3`)
/// 3. Telefonun mətn-nitq (TTS) mühərriki
class Speech {
  Speech._();
  static final Speech instance = Speech._();

  final FlutterTts _tts = FlutterTts();
  final AudioPlayer _player = AudioPlayer();
  Set<String> _bundled = {};
  bool _ready = false;
  String? language;

  int _token = 0;
  Completer<void>? _playing;

  Future<void> init() async {
    if (_ready) return;
    _ready = true;
    try {
      final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
      _bundled = manifest
          .listAssets()
          .where((a) => a.startsWith('assets/audio/') && a.endsWith('.mp3'))
          .map((a) => a.substring('assets/audio/'.length, a.length - 4))
          .toSet();
    } catch (e) {
      initError = '$e';
    }
    _player.onPlayerComplete.listen((_) => _finishPlaying());
    try {
      for (final lang in ['az-AZ', 'az', 'tr-TR']) {
        final ok = await _tts.isLanguageAvailable(lang);
        if (ok == true || ok == 1) {
          await _tts.setLanguage(lang);
          language = lang;
          break;
        }
      }
      await _tts.awaitSpeakCompletion(true);
    } catch (_) {}
  }

  int get bundledCount => _bundled.length;

  // Səs yoxlaması üçün: sonuncu ifadə nə ilə səsləndi
  String lastSource = '';
  String lastError = '';
  int lastMs = 0;
  String initError = '';

  /// Valideyn bölməsindəki "Səsi yoxla" düyməsi üçün hesabat.
  Future<String> diagnose(Phrase test) async {
    lastError = '';
    lastSource = '';
    await stop();
    await _playOne(test);
    final lines = [
      'Tətbiqdəki səs faylları: $bundledCount',
      if (initError.isNotEmpty) 'Siyahı xətası: $initError',
      'Bu faylı var: ${hasBundled(test.id) ? "bəli" : "xeyr"}',
      'Səsləndi: $lastSource${lastMs > 0 ? " ($lastMs ms)" : ""}',
      if (lastError.isNotEmpty) 'Xəta: $lastError',
      'Valideyn səsi açıq: ${AppSettings.instance.useParentVoice ? "bəli" : "xeyr"}',
      'Telefon TTS dili: ${language ?? "-"}',
    ];
    return lines.join('\n');
  }

  bool hasBundled(String id) => _bundled.contains(id);

  void _finishPlaying() {
    final c = _playing;
    _playing = null;
    if (c != null && !c.isCompleted) c.complete();
  }

  Future<void> stop() async {
    _token++;
    _finishPlaying();
    try {
      await _tts.stop();
      await _player.stop();
    } catch (_) {}
  }

  /// Bir ifadəni səsləndirir və bitənə qədər gözləyir.
  Future<void> play(Phrase p) => playAll([p]);

  /// İfadələri ardıcıl səsləndirir. Yeni çağırış köhnəni dayandırır.
  Future<void> playAll(List<Phrase> phrases) async {
    if (!AppSettings.instance.soundOn) return;
    await stop();
    final my = _token;
    for (final p in phrases) {
      if (my != _token) return;
      await _playOne(p);
    }
  }

  Future<void> _chain = Future.value();
  int _queued = 0;

  /// Oyun üçün: ifadələri növbəyə qoyur, əvvəlki səsi kəsmir.
  /// Növbə çox uzananda (3-dən çox) yenisi atılır ki, səs gecikməsin.
  Future<void> enqueue(List<Phrase> phrases, {bool force = false}) {
    if (!AppSettings.instance.soundOn || phrases.isEmpty) {
      return Future.value();
    }
    if (_queued >= 3 && !force) return _chain;
    _queued++;
    final my = _token;
    final f = _chain.then((_) async {
      for (final p in phrases) {
        if (my != _token) return;
        await _playOne(p);
      }
    });
    _chain = f.catchError((_) {}).whenComplete(() => _queued--);
    return _chain;
  }

  Future<void> _playOne(Phrase p) async {
    final s = AppSettings.instance;
    Source? src;
    final own = s.useParentVoice ? Recordings.instance.fileFor(p.id) : null;
    if (own != null && File(own).existsSync()) {
      src = DeviceFileSource(own);
    } else if (_bundled.contains(p.id)) {
      src = AssetSource('audio/${p.id}.mp3');
    }
    if (src != null) {
      final c = Completer<void>();
      _playing = c;
      final sw = Stopwatch()..start();
      try {
        try {
          // Köhnə Android-də sürət dəyişmək olmaya bilər: səs yenə çalınsın
          await _player.setPlaybackRate(s.playbackRate);
        } catch (e) {
          lastError = 'Sürət: $e';
        }
        await _player.play(src);
        await c.future.timeout(const Duration(seconds: 15), onTimeout: () {});
        lastSource = own != null ? 'valideyn səsi' : 'fayl (${p.id}.mp3)';
        lastMs = sw.elapsedMilliseconds;
        return;
      } catch (e) {
        lastError = 'Fayl çalınmadı (${p.id}): $e';
        _finishPlaying();
        // Fayl çalınmadısa, heç olmasa telefonun səsi ilə desin
      }
    }
    lastSource = 'telefonun TTS səsi';
    try {
      await _tts.setSpeechRate(p.slow ? s.speechRate * 0.7 : s.speechRate);
      await _tts.setPitch(1.05);
      await _tts.speak(p.text);
    } catch (_) {}
  }
}
