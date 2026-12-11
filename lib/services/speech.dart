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
    } catch (_) {}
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
      try {
        await _player.setPlaybackRate(s.playbackRate);
        await _player.play(src);
        await c.future.timeout(const Duration(seconds: 15), onTimeout: () {});
      } catch (_) {
        _finishPlaying();
      }
      return;
    }
    try {
      await _tts.setSpeechRate(p.slow ? s.speechRate * 0.7 : s.speechRate);
      await _tts.setPitch(1.05);
      await _tts.speak(p.text);
    } catch (_) {}
  }
}
