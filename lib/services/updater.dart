import 'dart:convert';

import 'package:device_info_plus/device_info_plus.dart';
import 'package:http/http.dart' as http;
import 'package:package_info_plus/package_info_plus.dart';

/// Yüklənəcək yeni versiya.
class UpdateInfo {
  UpdateInfo(this.version, this.apkUrl, this.pageUrl, this.notes);
  final String version;
  final String? apkUrl;
  final String pageUrl;
  final String notes;
}

enum UpdateState { available, upToDate, noApkForDevice, error }

/// Yoxlamanın nəticəsi: valideynə nə olduğunu aydın göstərmək üçün.
class UpdateResult {
  UpdateResult(
    this.state, {
    required this.current,
    this.latest,
    this.info,
    this.error,
  });
  final UpdateState state;
  final String current;
  final String? latest;
  final UpdateInfo? info;
  final String? error;
}

class Updater {
  static const repo = 'drnaghiyev/tutuqusu';
  static const _timeout = Duration(seconds: 15);

  static Future<String> currentVersion() async {
    final info = await PackageInfo.fromPlatform();
    return info.version;
  }

  static Future<List<String>> abis() async {
    try {
      final info = await DeviceInfoPlugin().androidInfo;
      return info.supportedAbis;
    } catch (_) {
      return const [];
    }
  }

  /// Yeni versiyanı yoxlayır. Əvvəlcə buraxılışın `latest.json` faylına
  /// baxır (GitHub API limitinə düşmür), alınmasa GitHub API-yə müraciət edir.
  static Future<UpdateResult> check() async {
    final current = await currentVersion();
    final deviceAbis = await abis();
    final stamp = DateTime.now().millisecondsSinceEpoch;

    // 1) latest.json
    try {
      final res = await http
          .get(
            Uri.parse(
              'https://github.com/$repo/releases/latest/download/latest.json?t=$stamp',
            ),
            headers: const {'Cache-Control': 'no-cache'},
          )
          .timeout(_timeout);
      if (res.statusCode == 200) {
        final j =
            jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
        final latest = '${j['version'] ?? ''}';
        if (latest.isNotEmpty) {
          return _result(
            current: current,
            latest: latest,
            apk: pickFromManifest(j, deviceAbis),
          );
        }
      }
    } catch (_) {
      // API ilə yenidən yoxlanılacaq
    }

    // 2) GitHub API
    try {
      final res = await http
          .get(
            Uri.parse('https://api.github.com/repos/$repo/releases/latest'),
            headers: const {
              'Accept': 'application/vnd.github+json',
              'User-Agent': 'Tutuqusu-app',
              'Cache-Control': 'no-cache',
            },
          )
          .timeout(_timeout);
      if (res.statusCode != 200) {
        return UpdateResult(
          UpdateState.error,
          current: current,
          error: res.statusCode == 403 || res.statusCode == 429
              ? 'GitHub bir az sonra yenidən yoxlamağı xahiş edir.'
              : 'Server cavab vermədi (${res.statusCode}).',
        );
      }
      final j = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
      final latest = (j['tag_name'] as String? ?? '').replaceFirst('v', '');
      final assets = <String, String>{
        for (final a in (j['assets'] as List? ?? const []))
          ((a as Map)['name'] as String? ?? ''):
              (a['browser_download_url'] as String? ?? ''),
      };
      return _result(
        current: current,
        latest: latest,
        apk: pickApk(assets, deviceAbis),
        notes: j['body'] as String? ?? '',
      );
    } catch (_) {
      return UpdateResult(
        UpdateState.error,
        current: current,
        error: 'İnternet bağlantısını yoxlayın.',
      );
    }
  }

  static UpdateResult _result({
    required String current,
    required String latest,
    required String? apk,
    String notes = '',
  }) {
    if (!isNewer(latest, current)) {
      return UpdateResult(
        UpdateState.upToDate,
        current: current,
        latest: latest,
      );
    }
    final info = UpdateInfo(
      latest,
      apk,
      'https://github.com/$repo/releases/latest',
      notes,
    );
    return UpdateResult(
      apk == null ? UpdateState.noApkForDevice : UpdateState.available,
      current: current,
      latest: latest,
      info: info,
    );
  }

  static bool isNewer(String remote, String local) {
    List<int> parse(String v) =>
        v.split('+').first.split('.').map((e) => int.tryParse(e) ?? 0).toList();
    final r = parse(remote), l = parse(local);
    for (var i = 0; i < 3; i++) {
      final a = i < r.length ? r[i] : 0, b = i < l.length ? l[i] : 0;
      if (a != b) return a > b;
    }
    return false;
  }

  /// `latest.json` faylından cihaza uyğun APK.
  static String? pickFromManifest(Map<String, dynamic> j, List<String> abis) {
    String? s(String k) {
      final v = j[k];
      return v is String && v.isNotEmpty ? v : null;
    }

    if (abis.contains('arm64-v8a')) return s('arm64') ?? s('universal');
    if (abis.contains('armeabi-v7a')) return s('arm') ?? s('universal');
    if (abis.isEmpty) return s('arm64') ?? s('universal');
    return s('universal');
  }

  /// Cihazın prosessoruna uyğun ən kiçik APK-nı seçir.
  static String? pickApk(Map<String, String> assets, List<String> abis) {
    String? find(bool Function(String) test) {
      for (final e in assets.entries) {
        if (e.key.endsWith('.apk') && test(e.key)) return e.value;
      }
      return null;
    }

    final universal = find((n) => n.contains('universal'));
    final arm64 = find((n) => !n.contains('universal') && !n.contains('kohne'));
    if (abis.contains('arm64-v8a')) return arm64 ?? universal;
    if (abis.contains('armeabi-v7a')) {
      return find((n) => n.contains('kohne')) ?? universal;
    }
    if (abis.isEmpty) return arm64 ?? universal;
    return universal;
  }
}
