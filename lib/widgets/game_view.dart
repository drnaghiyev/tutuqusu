import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// 3D səhnə (three.js, `web3d/`) üçün WebView körpüsü.
class GameBridge {
  GameBridge({required this.onMessage}) {
    controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFFFFF8E1))
      ..addJavaScriptChannel(
        'FlutterBridge',
        onMessageReceived: (m) {
          Map<String, dynamic> msg;
          try {
            msg = Map<String, dynamic>.from(jsonDecode(m.message) as Map);
          } catch (_) {
            return;
          }
          if (msg['type'] == 'ready' && !_ready.isCompleted) _ready.complete();
          onMessage(msg);
        },
      )
      ..loadFlutterAsset('assets/school/index.html');
  }

  late final WebViewController controller;
  final void Function(Map<String, dynamic>) onMessage;
  final Completer<void> _ready = Completer<void>();

  Future<void> get ready => _ready.future;

  /// `window.game.<fn>(args...)` çağırır.
  Future<void> call(String fn, [List<Object?> args = const []]) async {
    await ready;
    final a = args.map(jsonEncode).join(',');
    await controller.runJavaScript('window.game.$fn($a)');
  }
}

class GameView extends StatelessWidget {
  const GameView({super.key, required this.bridge});
  final GameBridge bridge;

  @override
  Widget build(BuildContext context) =>
      WebViewWidget(controller: bridge.controller);
}
