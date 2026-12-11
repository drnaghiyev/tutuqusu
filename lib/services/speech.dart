import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';

import 'settings.dart';

/// Səsləndirmə xidməti.
///
/// Əvvəlcə `assets/audio/<id>.mp3` faylını axtarır (peşəkar diktor
/// yazısı). Fayl yoxdursa, telefonun mətn-nitq (TTS) mühərrikindən
/// istifadə edir: əvvəl Azərbaycan dili, olmasa Türk dili.
class Speech {
  Speech._();
  static final Speech instance = Speech._();

  final FlutterTts _tts = FlutterTts();
  final AudioPlayer _player = AudioPlayer();
  Set<String> _recorded = {};
  bool _ready = false;
  String? language;

  Future<void> init() async {
    if (_ready) return;
    _ready = true;
    try {
      final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
      _recorded = manifest
          .listAssets()
          .where((a) => a.startsWith('assets/audio/') && a.endsWith('.mp3'))
          .map((a) => a.substring('assets/audio/'.length, a.length - 4))
          .toSet();
    } catch (_) {}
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

  bool hasRecording(String id) => _recorded.contains(id);

  Future<void> stop() async {
    try {
      await _tts.stop();
      await _player.stop();
    } catch (_) {}
  }

  /// [id] üçün yazı varsa onu, yoxdursa [text]-i TTS ilə səsləndirir.
  Future<void> say(String text, {String? id}) async {
    final s = AppSettings.instance;
    if (!s.soundOn) return;
    await stop();
    if (id != null && _recorded.contains(id)) {
      await _player.play(AssetSource('audio/$id.mp3'));
      return;
    }
    try {
      await _tts.setSpeechRate(s.speechRate);
      await _tts.setPitch(1.05);
      await _tts.speak(text);
    } catch (_) {}
  }
}
