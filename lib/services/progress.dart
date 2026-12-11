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

  /// Hər şagirdin öz irəliləyişi olur: açarlar profil id-si ilə başlayır.
  String _prefix = '';
  String _k(String key) => '$_prefix$key';

  Future<void> load() async {
    _p = await SharedPreferences.getInstance();
    _reload();
  }

  void _reload() {
    stars = _p.getInt(_k('stars')) ?? 0;
    gameCounts = _readMap(_k('gameCounts'));
    wordSaid = _readMap(_k('wordSaid'));
    daily = _readMap(_k('daily'));
  }

  /// Profil dəyişəndə çağırılır. İlk profil köhnə (profilsiz) ulduzları alır.
  Future<void> switchProfile(String id, {bool inheritLegacy = false}) async {
    _prefix = 'p_${id}_';
    if (inheritLegacy && _p.getInt(_k('stars')) == null) {
      for (final key in ['stars', 'gameCounts', 'wordSaid', 'daily']) {
        final v = _p.get(key);
        if (v is int) await _p.setInt(_k(key), v);
        if (v is String) await _p.setString(_k(key), v);
      }
    }
    _reload();
    notifyListeners();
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
    await _p.setInt(_k('stars'), stars);
    await _p.setString(_k('gameCounts'), jsonEncode(gameCounts));
    await _p.setString(_k('wordSaid'), jsonEncode(wordSaid));
    await _p.setString(_k('daily'), jsonEncode(daily));
    notifyListeners();
  }

  Future<void> reset() async {
    stars = 0;
    gameCounts = {};
    wordSaid = {};
    daily = {};
    await _p.remove(_k('stars'));
    await _p.remove(_k('gameCounts'));
    await _p.remove(_k('wordSaid'));
    await _p.remove(_k('daily'));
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
