import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Sinif: 0 = Hazırlıq (məktəbəqədər), 1–4 = ibtidai siniflər.
const gradeNames = {
  0: 'Hazırlıq',
  1: 'I sinif',
  2: 'II sinif',
  3: 'III sinif',
  4: 'IV sinif',
  5: 'V sinif',
  6: 'VI sinif',
  7: 'VII sinif',
};

/// Sinif hərfləri (4A, 4B ...).
const sectionLetters = ['A', 'B', 'C', 'Ç', 'D', 'E'];

/// Qısa sinif adı: "4A", hazırlıq üçün "Hazırlıq A".
String classLabel(int grade, String section) =>
    grade == 0 ? 'Hazırlıq $section' : '$grade$section';

/// Şagird profili. Bütün məlumat yalnız telefonda saxlanılır.
class Profile {
  Profile({
    required this.id,
    required this.name,
    required this.grade,
    required this.code,
    required this.avatar,
    this.section = 'A',
    this.position,
  });

  final String id;
  String name;
  int grade;

  /// Sinif hərfi: A, B, C ...
  String section;

  String get classLabelText => classLabel(grade, section);

  /// 4 rəqəmli giriş kodu
  String code;

  /// 3D personajın görünüşü (web3d/src/avatar.js ilə eyni açarlar)
  Map<String, dynamic> avatar;

  /// Məktəbdə son dayandığı yer
  Map<String, dynamic>? position;

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'grade': grade,
    'section': section,
    'code': code,
    'avatar': avatar,
    'position': position,
  };

  factory Profile.fromJson(Map<String, dynamic> j) => Profile(
    id: j['id'] as String,
    name: j['name'] as String,
    grade: (j['grade'] as num).toInt(),
    section: j['section'] as String? ?? 'A',
    code: j['code'] as String,
    avatar: Map<String, dynamic>.from(j['avatar'] as Map),
    position: j['position'] == null
        ? null
        : Map<String, dynamic>.from(j['position'] as Map),
  );
}

const defaultAvatar = <String, dynamic>{
  'skin': '#F1C27D',
  'hair': 'short',
  'hairColor': '#3B2219',
  'shirt': '#42A5F5',
  'pants': '#37474F',
  'shoes': '#EF5350',
  'accessory': 'none',
};

class Profiles extends ChangeNotifier {
  Profiles._();
  static final Profiles instance = Profiles._();

  late SharedPreferences _p;
  final List<Profile> list = [];
  Profile? current;

  Future<void> load() async {
    _p = await SharedPreferences.getInstance();
    list.clear();
    final raw = _p.getString('profiles');
    if (raw != null) {
      try {
        for (final j in jsonDecode(raw) as List) {
          list.add(Profile.fromJson(Map<String, dynamic>.from(j as Map)));
        }
      } catch (_) {}
    }
  }

  Future<void> _save() async {
    await _p.setString(
      'profiles',
      jsonEncode([for (final p in list) p.toJson()]),
    );
    notifyListeners();
  }

  Future<Profile> create({
    required String name,
    required int grade,
    required String code,
    required Map<String, dynamic> avatar,
    String section = 'A',
  }) async {
    final id =
        '${DateTime.now().millisecondsSinceEpoch}${Random().nextInt(999)}';
    final p = Profile(
      id: id,
      name: name,
      grade: grade,
      section: section,
      code: code,
      avatar: avatar,
    );
    list.add(p);
    await _save();
    return p;
  }

  Future<void> update(Profile p) => _save();

  Future<void> remove(Profile p) async {
    list.removeWhere((e) => e.id == p.id);
    if (current?.id == p.id) current = null;
    await _save();
  }
}
