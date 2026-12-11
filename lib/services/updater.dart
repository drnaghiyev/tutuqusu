import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:package_info_plus/package_info_plus.dart';

/// GitHub Releases üzərindən yeni versiyanı yoxlayır.
class UpdateInfo {
  UpdateInfo(this.version, this.apkUrl, this.pageUrl, this.notes);
  final String version;
  final String? apkUrl;
  final String pageUrl;
  final String notes;
}

class Updater {
  static const repo = 'drnaghiyev/tutuqusu';

  static Future<String> currentVersion() async {
    final info = await PackageInfo.fromPlatform();
    return info.version;
  }

  /// Yeni versiya varsa qaytarır, yoxdursa null.
  static Future<UpdateInfo?> check() async {
    final res = await http
        .get(
          Uri.parse('https://api.github.com/repos/$repo/releases/latest'),
          headers: {'Accept': 'application/vnd.github+json'},
        )
        .timeout(const Duration(seconds: 10));
    if (res.statusCode != 200) return null;
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    final tag = (j['tag_name'] as String? ?? '').replaceFirst('v', '');
    final current = await currentVersion();
    if (!isNewer(tag, current)) return null;
    String? apk;
    for (final a in (j['assets'] as List? ?? const [])) {
      final name = (a as Map)['name'] as String? ?? '';
      if (name.endsWith('.apk')) {
        apk = a['browser_download_url'] as String?;
        break;
      }
    }
    return UpdateInfo(
      tag,
      apk,
      j['html_url'] as String? ?? 'https://github.com/$repo/releases',
      j['body'] as String? ?? '',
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
}
