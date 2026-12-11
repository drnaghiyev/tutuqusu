// Səsləndirilməli bütün ifadələri JSON kimi çıxarır:
//   dart run tool/phrases.dart > build/phrases.json
import 'dart:convert';
import 'dart:io';

import 'package:duzgun_nitq/data/phrases.dart';

void main() {
  stdout.writeln(jsonEncode([for (final p in Phrases.all()) p.toJson()]));
}
