// What the editor sees of the package google_fonts: functions that give a style of text in some letters. Most of them are kept in parts.
import 'package:flutter/material.dart';

import 'src/parts.dart';

class GoogleFonts {
  static Map<String, TextStyle Function({TextStyle? textStyle, Color? color, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, double? letterSpacing, double? height, TextDecoration? decoration})> asMap() => const {
    'Inter': PartI.inter,
    'Outfit': GoogleFonts.outfit,
    'Plus Jakarta Sans': PartP.plusJakartaSans,
  };

  static const inter = PartI.inter;
  static const interTextTheme = PartI.interTextTheme;
  static const plusJakartaSans = PartP.plusJakartaSans;
  static const plusJakartaSansTextTheme = PartP.plusJakartaSansTextTheme;

  static TextStyle outfit({TextStyle? textStyle, Color? color, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, double? letterSpacing, double? height, TextDecoration? decoration}) => const TextStyle();

  static TextStyle getFont(String fontFamily, {TextStyle? textStyle, Color? color, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, double? letterSpacing, double? height, TextDecoration? decoration}) => const TextStyle();
}
