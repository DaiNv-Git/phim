import 'package:flutter/material.dart';
import 'screens/home_screen.dart';

void main() {
  runApp(const OphimApp());
}

class OphimApp extends StatelessWidget {
  const OphimApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'OPhim Proxy App',
      theme: ThemeData.dark().copyWith(
        primaryColor: Colors.redAccent,
        scaffoldBackgroundColor: const Color(0xFF0F172A), // Dark slate
        appBarTheme: const AppBarTheme(
          backgroundColor: Color(0xFF0F172A),
          elevation: 0,
        ),
        colorScheme: ColorScheme.dark(
          primary: Colors.redAccent,
          secondary: Colors.redAccent.shade100,
        ),
      ),
      home: const HomeScreen(),
      debugShowCheckedModeBanner: false,
    );
  }
}
