import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'screens/school/onboarding.dart';
import 'services/profiles.dart';
import 'services/progress.dart';
import 'services/recordings.dart';
import 'services/settings.dart';
import 'services/speech.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AppSettings.instance.load();
  await Progress.instance.load();
  await Profiles.instance.load();
  await Recordings.instance.init();
  await Speech.instance.init();
  runApp(const TutuqusuApp());
}

class TutuqusuApp extends StatelessWidget {
  const TutuqusuApp({super.key});

  @override
  Widget build(BuildContext context) {
    const seed = Color(0xFF26A69A); // tutuquşu yaşılı, sakit ton
    return ListenableBuilder(
      listenable: AppSettings.instance,
      builder: (context, _) => MaterialApp(
        title: 'Tutuquşu',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(seedColor: seed),
          scaffoldBackgroundColor: const Color(0xFFFFFDF7),
          appBarTheme: const AppBarTheme(
            backgroundColor: Color(0xFFFFFDF7),
            centerTitle: true,
            titleTextStyle: TextStyle(
              fontSize: 26,
              fontWeight: FontWeight.w800,
              color: Color(0xFF00695C),
            ),
            iconTheme: IconThemeData(size: 32, color: Color(0xFF00695C)),
            systemOverlayStyle: SystemUiOverlayStyle.dark,
          ),
          pageTransitionsTheme: AppSettings.instance.reduceMotion
              ? const PageTransitionsTheme(
                  builders: {
                    TargetPlatform.android:
                        FadeForwardsPageTransitionsBuilder(),
                  },
                )
              : null,
        ),
        home: const WelcomeScreen(),
      ),
    );
  }
}
