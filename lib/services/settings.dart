import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Valideyn tərəfindən dəyişdirilən ayarlar.
class AppSettings extends ChangeNotifier {
  AppSettings._();
  static final AppSettings instance = AppSettings._();

  late SharedPreferences _p;

  bool soundOn = true;
  bool reduceMotion = false;
  bool showText = true;
  double speechRate = 0.4;

  /// Anlama oyununda neçə şəkil göstərilsin (2–4).
  int choiceCount = 2;

  Future<void> load() async {
    _p = await SharedPreferences.getInstance();
    soundOn = _p.getBool('soundOn') ?? true;
    reduceMotion = _p.getBool('reduceMotion') ?? false;
    showText = _p.getBool('showText') ?? true;
    speechRate = _p.getDouble('speechRate') ?? 0.4;
    choiceCount = _p.getInt('choiceCount') ?? 2;
  }

  Future<void> update({
    bool? soundOn,
    bool? reduceMotion,
    bool? showText,
    double? speechRate,
    int? choiceCount,
  }) async {
    if (soundOn != null) {
      this.soundOn = soundOn;
      await _p.setBool('soundOn', soundOn);
    }
    if (reduceMotion != null) {
      this.reduceMotion = reduceMotion;
      await _p.setBool('reduceMotion', reduceMotion);
    }
    if (showText != null) {
      this.showText = showText;
      await _p.setBool('showText', showText);
    }
    if (speechRate != null) {
      this.speechRate = speechRate;
      await _p.setDouble('speechRate', speechRate);
    }
    if (choiceCount != null) {
      this.choiceCount = choiceCount;
      await _p.setInt('choiceCount', choiceCount);
    }
    notifyListeners();
  }
}
