import 'widgets.dart';

export 'widgets.dart';

class CupertinoThemeData {
  const CupertinoThemeData({this.brightness, this.primaryColor, this.primaryContrastingColor, this.barBackgroundColor, this.scaffoldBackgroundColor});
  final Brightness? brightness;
  final Color? primaryColor;
  final Color? primaryContrastingColor;
  final Color? barBackgroundColor;
  final Color? scaffoldBackgroundColor;
}

class CupertinoApp extends StatefulWidget {
  const CupertinoApp({super.key, this.home, this.theme});
  final Widget? home;
  final CupertinoThemeData? theme;
}

class CupertinoButton extends StatefulWidget {
  const CupertinoButton({super.key, required this.child, this.padding, required this.onPressed});
  const CupertinoButton.filled({super.key, required this.child, required this.onPressed});
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final VoidCallback? onPressed;
}

class CupertinoTextField extends StatefulWidget {
  const CupertinoTextField({super.key, this.placeholder});
  final String? placeholder;
}

class CupertinoIcons {
  static const IconData search = IconData(0xf4a5, fontFamily: 'CupertinoIcons');
}

class CupertinoNavigationBar extends StatefulWidget {
  const CupertinoNavigationBar({super.key, this.leading, this.middle, this.trailing});
  final Widget? leading;
  final Widget? middle;
  final Widget? trailing;
}
