import 'widgets.dart';

export 'widgets.dart';

class MaterialColor extends Color {
  const MaterialColor(super.primary, this.swatch);
  final Map<int, Color> swatch;
}

abstract final class Colors {
  static const Color transparent = Color(0x00000000);
  static const Color white = Color(0xFFFFFFFF);
  static const MaterialColor red = MaterialColor(_redPrimaryValue, <int, Color>{100: Color(0xFFFFCDD2), 500: Color(_redPrimaryValue)});
  static const int _redPrimaryValue = 0xFFF44336;
}

abstract final class Icons {
  static const IconData home = IconData(0xe318, fontFamily: 'MaterialIcons');
  static const IconData home_outlined = IconData(0xf107, fontFamily: 'MaterialIcons');
  static const IconData house = IconData(0xe318, fontFamily: 'MaterialIcons');
  static const IconData search = IconData(0xe567, fontFamily: 'MaterialIcons');
  static const IconData star = IconData(0xe5f9, fontFamily: 'MaterialIcons');
}

class ColorScheme {
  const ColorScheme({required this.primary, required this.onPrimary, required this.surface, required this.onSurface, required this.outline});
  final Color primary;
  final Color onPrimary;
  final Color surface;
  final Color onSurface;
  final Color outline;
}

class TextTheme {
  const TextTheme({this.headlineSmall, this.titleMedium, this.bodyLarge, this.bodyMedium});
  final TextStyle? headlineSmall;
  final TextStyle? titleMedium;
  final TextStyle? bodyLarge;
  final TextStyle? bodyMedium;
}

class ThemeData {
  ThemeData({this.colorScheme, this.textTheme});
  final ColorScheme? colorScheme;
  final TextTheme? textTheme;
}

class Theme extends StatelessWidget {
  const Theme({super.key, required this.data, required this.child});
  final ThemeData data;
  final Widget child;
  static ThemeData of(BuildContext context) => throw '';
}

class MaterialApp extends StatefulWidget {
  const MaterialApp({super.key, this.home, this.title, this.theme});
  final Widget? home;
  final String? title;
  final ThemeData? theme;
}

class Scaffold extends StatefulWidget {
  const Scaffold({super.key, this.appBar, this.body, this.backgroundColor});
  final PreferredSizeWidget? appBar;
  final Widget? body;
  final Color? backgroundColor;
}

class AppBar extends StatefulWidget implements PreferredSizeWidget {
  AppBar({super.key, this.title, this.actions, this.backgroundColor, this.foregroundColor, this.elevation});
  final Widget? title;
  final List<Widget>? actions;
  final Color? backgroundColor;
  final Color? foregroundColor;
  final double? elevation;
}

class Card extends StatelessWidget {
  const Card({super.key, this.color, this.elevation, this.margin, this.child});
  final Color? color;
  final double? elevation;
  final EdgeInsets? margin;
  final Widget? child;
}

class CircleAvatar extends StatelessWidget {
  const CircleAvatar({super.key, this.child, this.backgroundColor, this.backgroundImage, this.foregroundImage, this.foregroundColor, this.radius});
  final Widget? child;
  final ImageProvider? backgroundImage;
  final ImageProvider? foregroundImage;
  final Color? backgroundColor;
  final Color? foregroundColor;
  final double? radius;
}

class Divider extends StatelessWidget {
  const Divider({super.key, this.height, this.color});
  final double? height;
  final Color? color;
}

class ListTile extends StatelessWidget {
  const ListTile({super.key, this.leading, this.title, this.subtitle, this.trailing, this.onTap});
  final Widget? leading;
  final Widget? title;
  final Widget? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;
}

class FilledButton extends StatefulWidget {
  const FilledButton({super.key, required this.onPressed, required this.child});
  final VoidCallback? onPressed;
  final Widget child;
}

class InputDecoration {
  const InputDecoration({this.labelText, this.hintText});
  final String? labelText;
  final String? hintText;
}

class TextField extends StatefulWidget {
  const TextField({super.key, this.decoration});
  final InputDecoration? decoration;
}
