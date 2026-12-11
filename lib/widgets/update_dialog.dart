import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:ota_update/ota_update.dart';

import '../services/updater.dart';

bool _checkedThisRun = false;

/// Tətbiq açılanda bir dəfə yeni versiyanı yoxlayır. Varsa, özü yükləyir
/// və Android-in quraşdırma pəncərəsini açır (Android təhlükəsizlik
/// qaydasına görə "Yenilə" düyməsini istifadəçi bir dəfə basmalıdır).
Future<void> autoUpdate(BuildContext context, {bool manual = false}) async {
  if (!manual && _checkedThisRun) return;
  _checkedThisRun = true;
  UpdateInfo? info;
  try {
    info = await Updater.check();
  } catch (_) {
    if (manual && context.mounted) {
      _snack(context, 'İnternet bağlantısını yoxlayın.');
    }
    return;
  }
  if (!context.mounted) return;
  if (info == null || info.apkUrl == null) {
    if (manual) _snack(context, 'Ən son versiya quraşdırılıb ✓');
    return;
  }
  await showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (_) => _UpdateDialog(info: info!),
  );
}

void _snack(BuildContext context, String text) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

class _UpdateDialog extends StatefulWidget {
  const _UpdateDialog({required this.info});
  final UpdateInfo info;

  @override
  State<_UpdateDialog> createState() => _UpdateDialogState();
}

class _UpdateDialogState extends State<_UpdateDialog> {
  StreamSubscription<OtaEvent>? _sub;
  double? _progress;
  String _status = 'Yeni versiya yüklənir...';
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _start();
  }

  void _start() {
    setState(() {
      _failed = false;
      _progress = 0;
      _status = 'Yeni versiya yüklənir...';
    });
    try {
      _sub = OtaUpdate()
          .execute(
            widget.info.apkUrl!,
            destinationFilename: 'tutuqusu-${widget.info.version}.apk',
          )
          .listen(_onEvent, onError: (_) => _fail('Yükləmə alınmadı.'));
    } catch (_) {
      _fail('Yükləmə alınmadı.');
    }
  }

  void _onEvent(OtaEvent e) {
    if (!mounted) return;
    switch (e.status) {
      case OtaStatus.DOWNLOADING:
        setState(() => _progress = (double.tryParse(e.value ?? '') ?? 0) / 100);
      case OtaStatus.INSTALLING:
      case OtaStatus.INSTALLATION_DONE:
        setState(() {
          _progress = 1;
          _status = 'Hazırdır! Açılan pəncərədə "Yenilə" düyməsini basın.';
        });
      case OtaStatus.PERMISSION_NOT_GRANTED_ERROR:
        _fail(
          'Tutuquşuya "naməlum tətbiqləri quraşdırma" icazəsi verin və yenidən cəhd edin.',
        );
      case OtaStatus.CANCELED:
        Navigator.of(context).pop();
      default:
        _fail('Yenilənmə alınmadı: ${e.value ?? e.status.name}');
    }
  }

  void _fail(String text) {
    if (!mounted) return;
    setState(() {
      _failed = true;
      _status = text;
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(
        '🦜 Tutuquşu ${widget.info.version}',
        textAlign: TextAlign.center,
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            _status,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 18),
          ),
          const SizedBox(height: 16),
          if (!_failed)
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: LinearProgressIndicator(value: _progress, minHeight: 14),
            ),
          if (_progress != null && !_failed)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                '${((_progress ?? 0) * 100).round()}%',
                style: const TextStyle(fontSize: 16),
              ),
            ),
        ],
      ),
      actions: [
        if (_failed)
          FilledButton(onPressed: _start, child: const Text('Yenidən')),
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(_progress == 1 ? 'Bağla' : 'Sonra'),
        ),
      ],
    );
  }
}
