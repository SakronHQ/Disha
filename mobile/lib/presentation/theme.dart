import 'package:flutter/material.dart';

class DishaTheme {
  static const Color emergencyRed = Color(0xFFDC2626);
  static const Color successGreen = Color(0xFF16A34A);
  static const Color warningAmber = Color(0xFFD97706);

  static ThemeData light() => ThemeData(
        useMaterial3: true,
        brightness: Brightness.light,
        colorScheme: ColorScheme.fromSeed(
          seedColor: emergencyRed,
          brightness: Brightness.light,
          surface: const Color(0xFFFAFAFA),
        ),
        scaffoldBackgroundColor: const Color(0xFFFAFAFA),
      );

  static ThemeData dark() => ThemeData(
        useMaterial3: true,
        brightness: Brightness.dark,
        colorScheme: ColorScheme.fromSeed(
          seedColor: emergencyRed,
          brightness: Brightness.dark,
          surface: const Color(0xFF111315),
        ),
        scaffoldBackgroundColor: const Color(0xFF0B0D0F),
      );
}
