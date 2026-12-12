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
  AudioPlayer _player = AudioPlayer();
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

  Completer<void>? _schoolHold;
  int _pauseCount = 0;
  int _epoch = 0;
  Future<void> _silent = Future.value();

  // Parent-area sound checks use playAll and remain available while the
  // game queue is held. Repeat only the interrupted phrase on return.
  Future<void> setSchoolPaused(bool pause) async {
    if (pause) {
      if (_schoolHold != null) return;
      _schoolHold = Completer<void>();
      _pauseCount++;
      await _interrupt();
    } else {
      final gate = _schoolHold;
      _schoolHold = null;
      gate?.complete();
    }
  }

  Future<void> _interrupt() {
    _epoch++;
    _finishPlaying();
    return _silent = _silent.then((_) async {
      try {
        await _player.stop().timeout(const Duration(seconds: 2));
      } catch (_) {}
      try {
        await _tts.stop().timeout(const Duration(seconds: 2));
      } catch (_) {}
    });
  }

  Future<void> stop() {
    _token++;
    return _interrupt();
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
        while (true) {
          await _schoolHold?.future;
          await _silent;
          if (my != _token || !AppSettings.instance.soundOn) return;
          if (_schoolHold != null) continue;
          final before = _pauseCount;
          await _playOne(p);
          if (before == _pauseCount) break;
        }
      }
    });
    _chain = f.catchError((_) {}).whenComplete(() => _queued--);
    return _chain;
  }

  Future<void> _playOne(Phrase p) async {
    final epoch = _epoch;
    final s = AppSettings.instance;
    final own = s.useParentVoice ? Recordings.instance.fileFor(p.id) : null;
    final sources = <Source>[
      if (own != null && File(own).existsSync()) DeviceFileSource(own),
      if (_bundled.contains(p.id)) AssetSource('audio/${p.id}.mp3'),
    ];
    for (final src in sources) {
      for (var attempt = 0; attempt < 2; attempt++) {
        if (epoch != _epoch || !s.soundOn) return;
        final player = _player;
        final done = Completer<void>();
        _playing = done;
        var failed = false;
        final sub = player.onPlayerComplete.listen((_) {
          if (!done.isCompleted) done.complete();
        }, onError: (Object error) {
          failed = true;
          lastError = 'Səs: $error';
          if (!done.isCompleted) done.complete();
        });
        final sw = Stopwatch()..start();
        try {
          await player.play(src).timeout(const Duration(seconds: 6));
          if (epoch != _epoch) return;
          // Only set speed after Android has prepared its media player.
          if (attempt == 0 && s.playbackRate != 1.0) {
            try {
              await player.setPlaybackRate(s.playbackRate).timeout(const Duration(seconds: 2));
            } catch (_) {}
          }
          final duration = await player.getDuration().timeout(
            const Duration(seconds: 2), onTimeout: () => null,
          );
          if (epoch != _epoch) return;
          final limit = duration == null ? const Duration(seconds: 18)
              : Duration(milliseconds: (duration.inMilliseconds * 2 + 3500).clamp(5500, 60000).toInt());
          await done.future.timeout(limit);
          if (epoch != _epoch) return;
          if (failed || (duration != null && duration.inMilliseconds > 400 && sw.elapsedMilliseconds < 110)) {
            throw StateError('Səs vaxtından əvvəl dayandı');
          }
          lastSource = src is DeviceFileSource ? 'valideyn səsi' : 'fayl (${p.id}.mp3)';
          lastMs = sw.elapsedMilliseconds;
          return;
        } catch (e) {
          if (epoch != _epoch) return;
          lastError = 'Fayl çalınmadı (${p.id}): $e';
          _player = AudioPlayer();
          try {
            await player.dispose().timeout(const Duration(seconds: 2));
          } catch (_) {}
        } finally {
          if (identical(_playing, done)) _playing = null;
          await sub.cancel();
        }
      }
    }
    if (epoch != _epoch || !s.soundOn || p.text.trim().isEmpty) return;
    lastSource = 'telefonun TTS səsi';
    try {
      await _tts.setSpeechRate(p.slow ? s.speechRate * 0.7 : s.speechRate);
      await _tts.setPitch(1.05);
      if (epoch == _epoch) {
        await _tts.speak(p.text).timeout(const Duration(seconds: 25));
      }
    } catch (e) {
      lastError = 'TTS: $e';
    }
  }
}
