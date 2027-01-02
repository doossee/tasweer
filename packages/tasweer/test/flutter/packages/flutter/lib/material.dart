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
  static const IconData favorite_border = IconData(0xe25c, fontFamily: 'MaterialIcons');
  static const IconData home = IconData(0xe318, fontFamily: 'MaterialIcons');
  static const IconData home_outlined = IconData(0xf107, fontFamily: 'MaterialIcons');
  static const IconData house = IconData(0xe318, fontFamily: 'MaterialIcons');
  static const IconData search = IconData(0xe567, fontFamily: 'MaterialIcons');
  static const IconData star = IconData(0xe5f9, fontFamily: 'MaterialIcons');
}

const Map<int, List<BoxShadow>> kElevationToShadow = <int, List<BoxShadow>>{0: <BoxShadow>[], 4: <BoxShadow>[BoxShadow(blurRadius: 5)]};

enum ThemeMode { system, light, dark }

class ColorScheme {
  const ColorScheme({this.brightness = Brightness.light, required this.primary, required this.onPrimary, required this.surface, required this.onSurface, required this.outline});
  const ColorScheme.light({this.brightness = Brightness.light, this.primary = const Color(0xff6200ee), this.onPrimary = Colors.white, this.surface = Colors.white, this.onSurface = const Color(0xff000000), this.outline = const Color(0xff000000)});
  const ColorScheme.dark({this.brightness = Brightness.dark, this.primary = const Color(0xffbb86fc), this.onPrimary = const Color(0xff000000), this.surface = const Color(0xff121212), this.onSurface = Colors.white, this.outline = Colors.white});
  factory ColorScheme.fromSeed({required Color seedColor, Brightness brightness = Brightness.light, Color? primary, Color? onPrimary, Color? surface, Color? onSurface, Color? outline}) => throw '';
  ColorScheme copyWith({Brightness? brightness, Color? primary, Color? onPrimary, Color? surface, Color? onSurface, Color? outline}) => throw '';
  final Brightness brightness;
  final Color primary;
  final Color onPrimary;
  final Color surface;
  final Color onSurface;
  final Color outline;
}

class TextTheme {
  const TextTheme({this.displayLarge, this.displayMedium, this.displaySmall, this.headlineLarge, this.headlineMedium, this.headlineSmall, this.titleLarge, this.titleMedium, this.titleSmall, this.bodyLarge, this.bodyMedium, this.bodySmall, this.labelLarge, this.labelMedium, this.labelSmall});
  final TextStyle? displayLarge;
  final TextStyle? displayMedium;
  final TextStyle? displaySmall;
  final TextStyle? headlineLarge;
  final TextStyle? headlineMedium;
  final TextStyle? headlineSmall;
  final TextStyle? titleLarge;
  final TextStyle? titleMedium;
  final TextStyle? titleSmall;
  final TextStyle? bodyLarge;
  final TextStyle? bodyMedium;
  final TextStyle? bodySmall;
  final TextStyle? labelLarge;
  final TextStyle? labelMedium;
  final TextStyle? labelSmall;
  TextTheme copyWith({TextStyle? displayLarge, TextStyle? displayMedium, TextStyle? displaySmall, TextStyle? headlineLarge, TextStyle? headlineMedium, TextStyle? headlineSmall, TextStyle? titleLarge, TextStyle? titleMedium, TextStyle? titleSmall, TextStyle? bodyLarge, TextStyle? bodyMedium, TextStyle? bodySmall, TextStyle? labelLarge, TextStyle? labelMedium, TextStyle? labelSmall}) => throw '';
  TextTheme merge(TextTheme? other) => throw '';
  TextTheme apply({String? fontFamily, double fontSizeFactor = 1.0, double fontSizeDelta = 0.0, Color? displayColor, Color? bodyColor}) => throw '';
}

abstract class ThemeExtension<T extends ThemeExtension<T>> {
  const ThemeExtension();
}

class AppBarThemeData {
  const AppBarThemeData({this.backgroundColor, this.foregroundColor});
  final Color? backgroundColor;
  final Color? foregroundColor;
}

class CardThemeData {
  const CardThemeData({this.color, this.elevation, this.margin, this.shape});
  final Color? color;
  final double? elevation;
  final EdgeInsets? margin;
  final ShapeBorder? shape;
}

class ChipThemeData {
  const ChipThemeData({this.backgroundColor, this.side, this.shape});
  final Color? backgroundColor;
  final BorderSide? side;
  final ShapeBorder? shape;
}

class BottomSheetThemeData {
  const BottomSheetThemeData({this.backgroundColor, this.elevation, this.shape});
  final Color? backgroundColor;
  final double? elevation;
  final ShapeBorder? shape;
}

class FilledButtonThemeData {
  const FilledButtonThemeData({this.style});
  final ButtonStyle? style;
}

class OutlinedButtonThemeData {
  const OutlinedButtonThemeData({this.style});
  final ButtonStyle? style;
}

class ThemeData {
  factory ThemeData({Iterable<ThemeExtension<dynamic>>? extensions, bool? useMaterial3, Brightness? brightness, Color? colorSchemeSeed, ColorScheme? colorScheme, Color? scaffoldBackgroundColor, TextTheme? textTheme, TextTheme? primaryTextTheme, AppBarThemeData? appBarTheme, CardThemeData? cardTheme, ChipThemeData? chipTheme, BottomSheetThemeData? bottomSheetTheme, FilledButtonThemeData? filledButtonTheme, OutlinedButtonThemeData? outlinedButtonTheme, InputDecorationTheme? inputDecorationTheme}) => throw '';
  factory ThemeData.from({required ColorScheme colorScheme, TextTheme? textTheme, bool? useMaterial3}) => throw '';
  factory ThemeData.light({bool? useMaterial3}) => ThemeData(brightness: Brightness.light, useMaterial3: useMaterial3);
  factory ThemeData.dark({bool? useMaterial3}) => ThemeData(brightness: Brightness.dark, useMaterial3: useMaterial3);
  ThemeData copyWith({Iterable<ThemeExtension<dynamic>>? extensions, Brightness? brightness, ColorScheme? colorScheme, Color? scaffoldBackgroundColor, TextTheme? textTheme, TextTheme? primaryTextTheme, AppBarThemeData? appBarTheme, CardThemeData? cardTheme, ChipThemeData? chipTheme, BottomSheetThemeData? bottomSheetTheme, FilledButtonThemeData? filledButtonTheme, OutlinedButtonThemeData? outlinedButtonTheme, InputDecorationTheme? inputDecorationTheme}) => throw '';
  final ColorScheme? colorScheme;
  final Color scaffoldBackgroundColor;
  final TextTheme? textTheme;
  final TextTheme? primaryTextTheme;
  final AppBarThemeData appBarTheme;
  final CardThemeData cardTheme;
  final ChipThemeData chipTheme;
  final BottomSheetThemeData bottomSheetTheme;
  final FilledButtonThemeData filledButtonTheme;
  final OutlinedButtonThemeData outlinedButtonTheme;
  final InputDecorationTheme inputDecorationTheme;
}

class Theme extends StatelessWidget {
  const Theme({super.key, required this.data, required this.child});
  final ThemeData data;
  final Widget child;
  static ThemeData of(BuildContext context) => throw '';
}

class MaterialApp extends StatefulWidget {
  const MaterialApp({super.key, this.home, this.title, this.theme, this.darkTheme, this.themeMode = ThemeMode.system});
  final Widget? home;
  final String? title;
  final ThemeData? theme;
  final ThemeData? darkTheme;
  final ThemeMode? themeMode;
}

class Scaffold extends StatefulWidget {
  const Scaffold({super.key, this.appBar, this.body, this.backgroundColor});
  final PreferredSizeWidget? appBar;
  final Widget? body;
  final Color? backgroundColor;
}

class AppBar extends StatefulWidget implements PreferredSizeWidget {
  AppBar({super.key, this.title, this.actions, this.centerTitle, this.backgroundColor, this.foregroundColor, this.elevation, this.titleTextStyle});
  final Widget? title;
  final List<Widget>? actions;
  final bool? centerTitle;
  final Color? backgroundColor;
  final Color? foregroundColor;
  final double? elevation;
  final TextStyle? titleTextStyle;
}

class Tab extends StatelessWidget implements PreferredSizeWidget {
  const Tab({super.key, this.text, this.icon, this.child})
      : assert(text != null || child != null || icon != null),
        assert(text == null || child == null);
  final String? text;
  final Widget? icon;
  final Widget? child;
}

/// It asks the bar around it which of them it is.
class NavigationDestination extends StatelessWidget {
  const NavigationDestination({super.key, required this.icon, required this.label});
  final Widget icon;
  final String label;
}

class NavigationBar extends StatelessWidget {
  const NavigationBar({super.key, this.selectedIndex = 0, required this.destinations, this.onDestinationSelected});
  final int selectedIndex;
  final List<Widget> destinations;
  final ValueChanged<int>? onDestinationSelected;
}

class MaterialPage<T> {
  const MaterialPage({required this.child, this.fullscreenDialog = false, this.name});
  final Widget child;
  final bool fullscreenDialog;
  final String? name;
}

class BottomNavigationBarItem {
  const BottomNavigationBarItem({required this.icon, this.label, Widget? activeIcon}) : activeIcon = activeIcon ?? icon;
  final Widget icon;
  final Widget activeIcon;
  final String? label;
}

class BottomNavigationBar extends StatefulWidget {
  BottomNavigationBar({super.key, required this.items, this.onTap, this.currentIndex = 0}) : assert(items.length >= 2);
  final List<BottomNavigationBarItem> items;
  final ValueChanged<int>? onTap;
  final int currentIndex;
}

class DataColumn {
  const DataColumn({required this.label, this.numeric = false});
  final Widget label;
  final bool numeric;
}

class DataCell {
  const DataCell(this.child, {this.placeholder = false});
  final Widget child;
  final bool placeholder;
}

class DataRow {
  const DataRow({this.selected = false, required this.cells});
  final bool selected;
  final List<DataCell> cells;
}

class DataTable extends StatelessWidget {
  DataTable({super.key, required this.columns, required this.rows});
  final List<DataColumn> columns;
  final List<DataRow> rows;
}

class DropdownMenuItem<T> extends StatelessWidget {
  const DropdownMenuItem({super.key, this.value, required this.child});
  final T? value;
  final Widget child;
}

class DropdownButton<T> extends StatefulWidget {
  const DropdownButton({super.key, required this.items, this.value, required this.onChanged});
  final List<DropdownMenuItem<T>>? items;
  final T? value;
  final ValueChanged<T?>? onChanged;
}

class RadioListTile<T> extends StatelessWidget {
  const RadioListTile({super.key, required this.value, this.groupValue, this.onChanged, this.title});
  final T value;
  final T? groupValue;
  final ValueChanged<T?>? onChanged;
  final Widget? title;
}

class ToggleButtons extends StatelessWidget {
  const ToggleButtons({super.key, required this.children, required this.isSelected, this.onPressed});
  final List<Widget> children;
  final List<bool> isSelected;
  final void Function(int index)? onPressed;
}

class ReorderableListView extends StatefulWidget {
  const ReorderableListView({super.key, required this.children, required this.onReorder});
  final List<Widget> children;
  final void Function(int from, int to) onReorder;
}

class TabController {
  TabController({int initialIndex = 0, required this.length, required Object vsync});
  final int length;
}

class DefaultTabController extends StatefulWidget {
  const DefaultTabController({super.key, required this.length, this.initialIndex = 0, required this.child});
  final int length;
  final Widget child;
}

class TabBar extends StatefulWidget implements PreferredSizeWidget {
  const TabBar({super.key, required this.tabs, this.controller});
  final List<Widget> tabs;
  final TabController? controller;
}

class TabBarView extends StatefulWidget {
  const TabBarView({super.key, required this.children, this.controller});
  final List<Widget> children;
  final TabController? controller;
}

/// It counts what it holds, and nothing is counted before the app runs.
class Section extends StatelessWidget {
  const Section({super.key, this.header, this.children}) : assert((children != null && children.length > 0) || header != null);
  final Widget? header;
  final List<Widget>? children;
}

Future<T?> showMenu<T>({required BuildContext context, required List<PopupMenuEntry<T>> items}) async => null;

abstract class PopupMenuEntry<T> extends StatefulWidget {
  const PopupMenuEntry({super.key});
}

class PopupMenuDivider extends PopupMenuEntry<Never> {
  const PopupMenuDivider({super.key});
}

class PopupMenuItem<T> extends PopupMenuEntry<T> {
  const PopupMenuItem({super.key, this.value, required this.child});
  final T? value;
  final Widget? child;
}

typedef PopupMenuItemBuilder<T> = List<PopupMenuEntry<T>> Function(BuildContext context);

class PopupMenuButton<T> extends StatefulWidget {
  const PopupMenuButton({super.key, required this.itemBuilder, this.child});
  final PopupMenuItemBuilder<T> itemBuilder;
  final Widget? child;
}

class SnackBar extends StatefulWidget {
  const SnackBar({super.key, required this.content});
  final Widget content;
}

class ScaffoldMessenger extends StatefulWidget {
  const ScaffoldMessenger({super.key, required this.child});
  final Widget child;
  static ScaffoldMessengerState of(BuildContext context) => throw '';
}

class ScaffoldMessengerState extends State<ScaffoldMessenger> {
  void showSnackBar(SnackBar snackBar) {}
}

class Card extends StatelessWidget {
  const Card({super.key, this.color, this.elevation, this.shape, this.margin, this.child});
  const Card.filled({super.key, this.color, this.elevation, this.shape, this.margin, this.child});
  const Card.outlined({super.key, this.color, this.elevation, this.shape, this.margin, this.child});
  final Color? color;
  final double? elevation;
  final ShapeBorder? shape;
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

class Chip extends StatelessWidget {
  const Chip({super.key, this.avatar, required this.label, this.backgroundColor});
  final Widget? avatar;
  final Widget label;
  final Color? backgroundColor;
}

class FloatingActionButton extends StatelessWidget {
  const FloatingActionButton({super.key, this.child, this.backgroundColor, required this.onPressed});
  const FloatingActionButton.extended({super.key, this.backgroundColor, required this.onPressed, required Widget label}) : child = label;
  final Widget? child;
  final Color? backgroundColor;
  final VoidCallback? onPressed;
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

class ExpansionTile extends StatefulWidget {
  const ExpansionTile({super.key, required this.title, this.children = const <Widget>[]});
  final Widget title;
  final List<Widget> children;
}

enum WidgetState { hovered, pressed, disabled }

abstract class WidgetStateProperty<T> {
  static WidgetStateProperty<T> resolveWith<T>(T Function(Set<WidgetState> states) callback) => throw '';
  static WidgetStateProperty<T> all<T>(T value) => throw '';
}

class WidgetStatePropertyAll<T> implements WidgetStateProperty<T> {
  const WidgetStatePropertyAll(this.value);
  final T value;
}

abstract class ShapeBorder {
  const ShapeBorder();
}

class RoundedRectangleBorder extends ShapeBorder {
  const RoundedRectangleBorder({this.side, this.borderRadius});
  final BorderSide? side;
  final BorderRadius? borderRadius;
}

class StadiumBorder extends ShapeBorder {
  const StadiumBorder({this.side});
  final BorderSide? side;
}

class ButtonStyle {
  const ButtonStyle({this.textStyle, this.backgroundColor, this.foregroundColor, this.elevation, this.padding, this.side, this.shape});
  final WidgetStateProperty<TextStyle?>? textStyle;
  final WidgetStateProperty<Color?>? backgroundColor;
  final WidgetStateProperty<Color?>? foregroundColor;
  final WidgetStateProperty<double?>? elevation;
  final WidgetStateProperty<EdgeInsets?>? padding;
  final WidgetStateProperty<BorderSide?>? side;
  final WidgetStateProperty<ShapeBorder?>? shape;
}

class ElevatedButton extends StatefulWidget {
  const ElevatedButton({super.key, required this.onPressed, this.style, required this.child});
  factory ElevatedButton.icon({Key? key, required VoidCallback? onPressed, ButtonStyle? style, Widget? icon, required Widget label}) => throw '';
  final VoidCallback? onPressed;
  final ButtonStyle? style;
  final Widget? child;
  static ButtonStyle styleFrom({Color? foregroundColor, Color? backgroundColor, double? elevation, TextStyle? textStyle, EdgeInsets? padding, BorderSide? side, ShapeBorder? shape}) => throw '';
}

class Tooltip extends StatelessWidget {
  const Tooltip({super.key, this.message, this.child});
  final String? message;
  final Widget? child;
}

class Material extends StatefulWidget {
  const Material({super.key, this.elevation = 0.0, this.color, this.borderRadius, this.shape, this.child});
  final double elevation;
  final Color? color;
  final BorderRadius? borderRadius;
  final ShapeBorder? shape;
  final Widget? child;
}

class Ink extends StatefulWidget {
  Ink({super.key, this.padding, this.color, this.decoration, this.width, this.height, this.child});
  final EdgeInsets? padding;
  final Color? color;
  final BoxDecoration? decoration;
  final double? width;
  final double? height;
  final Widget? child;
}

class InkWell extends StatelessWidget {
  const InkWell({super.key, this.onTap, this.borderRadius, this.child});
  final VoidCallback? onTap;
  final BorderRadius? borderRadius;
  final Widget? child;
}

class FilledButton extends StatefulWidget {
  const FilledButton({super.key, required this.onPressed, required this.child});
  const FilledButton.tonal({super.key, required this.onPressed, required this.child});
  factory FilledButton.icon({Key? key, required VoidCallback? onPressed, Widget? icon, required Widget label}) => throw '';
  final VoidCallback? onPressed;
  final Widget child;
}

class OutlinedButton extends StatefulWidget {
  const OutlinedButton({super.key, required this.onPressed, this.style, required this.child});
  factory OutlinedButton.icon({Key? key, required VoidCallback? onPressed, ButtonStyle? style, Widget? icon, required Widget label}) => throw '';
  final VoidCallback? onPressed;
  final ButtonStyle? style;
  final Widget child;
  static ButtonStyle styleFrom({Color? foregroundColor, Color? backgroundColor, double? elevation, TextStyle? textStyle, EdgeInsets? padding, BorderSide? side, ShapeBorder? shape}) => throw '';
}

class IconButton extends StatelessWidget {
  const IconButton({super.key, this.iconSize, this.color, required this.onPressed, this.tooltip, required this.icon});
  const IconButton.filled({super.key, this.iconSize, this.color, required this.onPressed, this.tooltip, required this.icon});
  final double? iconSize;
  final Color? color;
  final VoidCallback? onPressed;
  final String? tooltip;
  final Widget icon;
}

class Checkbox extends StatefulWidget {
  const Checkbox({super.key, required this.value, required this.onChanged});
  final bool? value;
  final void Function(bool?)? onChanged;
}

abstract class InputBorder {
  const InputBorder({this.borderSide = BorderSide.none});
  static const InputBorder none = _NoInputBorder();
  final BorderSide borderSide;
}

class _NoInputBorder extends InputBorder {
  const _NoInputBorder();
}

class UnderlineInputBorder extends InputBorder {
  const UnderlineInputBorder({super.borderSide = const BorderSide(), this.borderRadius = BorderRadius.zero});
  final BorderRadius borderRadius;
}

class OutlineInputBorder extends InputBorder {
  const OutlineInputBorder({super.borderSide = const BorderSide(), this.borderRadius = BorderRadius.zero, this.gapPadding = 4.0});
  final BorderRadius borderRadius;
  final double gapPadding;
}

class InputDecoration {
  const InputDecoration({this.label, this.labelText, this.labelStyle, this.helperText, this.hintText, this.hintStyle, this.isDense, this.contentPadding, this.prefixIcon, this.suffixIcon, this.filled, this.fillColor, this.border, this.enabledBorder, this.focusedBorder, this.errorBorder});
  const InputDecoration.collapsed({required this.hintText, this.filled = false, this.fillColor}) : labelText = null, border = InputBorder.none;
  final Widget? label;
  final String? labelText;
  final TextStyle? labelStyle;
  final String? helperText;
  final String? hintText;
  final TextStyle? hintStyle;
  final bool? isDense;
  final EdgeInsetsGeometry? contentPadding;
  final Widget? prefixIcon;
  final Widget? suffixIcon;
  final bool? filled;
  final Color? fillColor;
  final InputBorder? border;
  final InputBorder? enabledBorder;
  final InputBorder? focusedBorder;
  final InputBorder? errorBorder;
}

class InputDecorationTheme {
  const InputDecorationTheme({this.filled = false, this.fillColor, this.contentPadding, this.border, this.enabledBorder, this.focusedBorder});
  final bool filled;
  final Color? fillColor;
  final EdgeInsetsGeometry? contentPadding;
  final InputBorder? border;
  final InputBorder? enabledBorder;
  final InputBorder? focusedBorder;
}

class TextField extends StatefulWidget {
  const TextField({super.key, this.controller, this.decoration = const InputDecoration(), this.style, this.textAlign = TextAlign.start, this.obscureText = false, this.maxLines = 1, this.enabled});
  final TextEditingController? controller;
  final InputDecoration? decoration;
  final TextStyle? style;
  final TextAlign textAlign;
  final bool obscureText;
  final int? maxLines;
  final bool? enabled;
}

class TextFormField extends StatefulWidget {
  TextFormField({super.key, this.controller, String? initialValue, this.decoration = const InputDecoration(), this.style, this.textAlign = TextAlign.start, bool obscureText = false});
  final TextEditingController? controller;
  final InputDecoration? decoration;
  final TextStyle? style;
  final TextAlign textAlign;
}
