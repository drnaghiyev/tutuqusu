import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Ulduzlar və irəliləyiş. Məlumat yalnız telefonda saxlanılır.
class Progress extends ChangeNotifier {
  Progress._();
  static final Progress instance = Progress._();

  late SharedPreferences _p;

  int stars = 0;

  /// Oyun adı -> uğurlu cəhd sayı
  Map<String, int> gameCounts = {};

  /// Söz id -> neçə dəfə "dedi" kimi qeyd edilib
  Map<String, int> wordSaid = {};

  /// Tarix (yyyy-MM-dd) -> həmin gün qazanılan ulduz
  Map<String, int> daily = {};

  Future<void> load() async {
    _p = await SharedPreferences.getInstance();
    stars = _p.getInt('stars') ?? 0;
    gameCounts = _readMap('gameCounts');
    wordSaid = _readMap('wordSaid');
    daily = _readMap('daily');
  }

  Map<String, int> _readMap(String key) {
    final raw = _p.getString(key);
    if (raw == null) return {};
    try {
      return (jsonDecode(raw) as Map<String, dynamic>).map(
        (k, v) => MapEntry(k, (v as num).toInt()),
      );
    } catch (_) {
      return {};
    }
  }

  static String todayKey([DateTime? now]) {
    final d = now ?? DateTime.now();
    return '${d.year.toString().padLeft(4, '0')}-'
        '${d.month.toString().padLeft(2, '0')}-'
        '${d.day.toString().padLeft(2, '0')}';
  }

  Future<void> addStar(String game, {String? wordId}) async {
    stars++;
    gameCounts[game] = (gameCounts[game] ?? 0) + 1;
    if (wordId != null) wordSaid[wordId] = (wordSaid[wordId] ?? 0) + 1;
    final t = todayKey();
    daily[t] = (daily[t] ?? 0) + 1;
    await _p.setInt('stars', stars);
    await _p.setString('gameCounts', jsonEncode(gameCounts));
    await _p.setString('wordSaid', jsonEncode(wordSaid));
    await _p.setString('daily', jsonEncode(daily));
    notifyListeners();
  }

  Future<void> reset() async {
    stars = 0;
    gameCounts = {};
    wordSaid = {};
    daily = {};
    await _p.remove('stars');
    await _p.remove('gameCounts');
    await _p.remove('wordSaid');
    await _p.remove('daily');
    notifyListeners();
  }

  /// Son [days] gün üçün ulduz sayları (köhnədən yeniyə).
  List<MapEntry<String, int>> lastDays(int days) {
    final now = DateTime.now();
    return [
      for (var i = days - 1; i >= 0; i--)
        () {
          final k = todayKey(now.subtract(Duration(days: i)));
          return MapEntry(k, daily[k] ?? 0);
        }(),
    ];
  }
}
