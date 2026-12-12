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
  double speechRate = 0.45;

  /// Valideynin öz yazdığı səslər hazır səslərdən üstün tutulsun.
  bool useParentVoice = true;

  /// Səs fayllarının sürəti, danışıq sürətindən hesablanır (0.7–1.1).
  double get playbackRate => 0.7 + (speechRate - 0.2) * 0.8;

  /// Anlama oyununda neçə şəkil göstərilsin (2–4).
  int choiceCount = 2;

  /// 3D qrafika: 'auto' (cihaza görə), 'low' (zəif planşet), 'high'.
  String graphics = 'auto';

  /// Bütün mərtəbələr ulduzsuz açıq olsun (valideyn seçimi).
  bool unlockFloors = false;

  /// Məktəbdə fon musiqisi
  bool music = true;

  Future<void> load() async {
    _p = await SharedPreferences.getInstance();
    soundOn = _p.getBool('soundOn') ?? true;
    reduceMotion = _p.getBool('reduceMotion') ?? false;
    showText = _p.getBool('showText') ?? true;
    speechRate = _p.getDouble('speechRate') ?? 0.45;
    useParentVoice = _p.getBool('useParentVoice') ?? true;
    choiceCount = _p.getInt('choiceCount') ?? 2;
    graphics = _p.getString('graphics') ?? 'auto';
    unlockFloors = _p.getBool('unlockFloors') ?? false;
    music = _p.getBool('music') ?? true;
  }

  Future<void> update({
    bool? soundOn,
    bool? reduceMotion,
    bool? showText,
    double? speechRate,
    int? choiceCount,
    bool? useParentVoice,
    String? graphics,
    bool? unlockFloors,
    bool? music,
  }) async {
    if (music != null) {
      this.music = music;
      await _p.setBool('music', music);
    }
    if (unlockFloors != null) {
      this.unlockFloors = unlockFloors;
      await _p.setBool('unlockFloors', unlockFloors);
    }
    if (graphics != null) {
      this.graphics = graphics;
      await _p.setString('graphics', graphics);
    }
    if (useParentVoice != null) {
      this.useParentVoice = useParentVoice;
      await _p.setBool('useParentVoice', useParentVoice);
    }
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
