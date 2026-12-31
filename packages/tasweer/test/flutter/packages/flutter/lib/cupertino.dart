import 'widgets.dart';

export 'widgets.dart';

class CupertinoApp extends StatefulWidget {
  const CupertinoApp({super.key, this.home});
  final Widget? home;
}

class CupertinoButton extends StatefulWidget {
  const CupertinoButton({super.key, required this.child, required this.onPressed});
  const CupertinoButton.filled({super.key, required this.child, required this.onPressed});
  final Widget child;
  final VoidCallback? onPressed;
}

class CupertinoTextField extends StatefulWidget {
  const CupertinoTextField({super.key, this.placeholder});
  final String? placeholder;
}
