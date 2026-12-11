import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

/// Valideynin öz səsi ilə yazdığı sözlər. Fayllar yalnız telefonda qalır.
class Recordings extends ChangeNotifier {
  Recordings._();
  static final Recordings instance = Recordings._();

  late Directory _dir;
  final Set<String> _ids = {};
  final AudioRecorder _rec = AudioRecorder();
  String? recordingId;

  Future<void> init() async {
    final docs = await getApplicationDocumentsDirectory();
    _dir = Directory('${docs.path}/recordings');
    if (!_dir.existsSync()) _dir.createSync(recursive: true);
    for (final f in _dir.listSync().whereType<File>()) {
      final name = f.uri.pathSegments.last;
      if (name.endsWith('.m4a')) _ids.add(name.substring(0, name.length - 4));
    }
  }

  int get count => _ids.length;
  bool has(String id) => _ids.contains(id);

  String _path(String id) => '${_dir.path}/$id.m4a';

  /// Yazı varsa faylın yolunu qaytarır.
  String? fileFor(String id) => _ids.contains(id) ? _path(id) : null;

  Future<bool> start(String id) async {
    if (!await _rec.hasPermission()) return false;
    await _rec.start(
      const RecordConfig(
        encoder: AudioEncoder.aacLc,
        numChannels: 1,
        bitRate: 64000,
      ),
      path: '${_path(id)}.tmp.m4a',
    );
    recordingId = id;
    notifyListeners();
    return true;
  }

  Future<void> stop() async {
    final id = recordingId;
    final path = await _rec.stop();
    recordingId = null;
    if (id != null && path != null) {
      final f = File(path);
      // Çox qısa yazılar (təsadüfi toxunma) saxlanılmır.
      if (f.existsSync() && f.lengthSync() > 4000) {
        f.renameSync(_path(id));
        _ids.add(id);
      } else if (f.existsSync()) {
        f.deleteSync();
      }
    }
    notifyListeners();
  }

  Future<void> delete(String id) async {
    final f = File(_path(id));
    if (f.existsSync()) f.deleteSync();
    _ids.remove(id);
    notifyListeners();
  }
}
