// A made-up Flutter for tests: what its widgets are told, and nothing that they do.

abstract class Key {
  const Key();
}

class UniqueKey extends Key {
  UniqueKey();
}

class ValueKey<T> extends Key {
  const ValueKey(this.value);
  final T value;
}

abstract class BuildContext {}

typedef VoidCallback = void Function();
typedef WidgetBuilder = Widget Function(BuildContext context);

abstract class Widget {
  const Widget({this.key});
  final Key? key;
}

abstract class StatelessWidget extends Widget {
  const StatelessWidget({super.key});
  Widget build(BuildContext context);
}

abstract class StatefulWidget extends Widget {
  const StatefulWidget({super.key});
  State createState();
}

abstract class State<T extends StatefulWidget> {
  T get widget => throw '';
  BuildContext get context => throw '';
  void setState(VoidCallback fn) {}
  Widget build(BuildContext context);
}

/// What stands at the top of a page has to tell how high it is.
abstract class PreferredSizeWidget implements Widget {}

class Color {
  const Color(int value);
  const Color.fromARGB(int a, int r, int g, int b);
  Color withOpacity(double opacity) => this;
  Color withValues({double? alpha}) => this;
}

enum Axis { horizontal, vertical }
enum StackFit { loose, expand, passthrough }
enum MainAxisAlignment { start, end, center, spaceBetween, spaceAround, spaceEvenly }
enum TextBaseline { alphabetic, ideographic }

enum CrossAxisAlignment { start, end, center, stretch, baseline }
enum MainAxisSize { min, max }
enum WrapAlignment { start, end, center, spaceBetween, spaceAround, spaceEvenly }
enum FlexFit { tight, loose }
enum BoxFit { fill, contain, cover, fitWidth, fitHeight, none, scaleDown }
enum BlendMode { clear, src, srcOver, srcIn, modulate }
enum BoxShape { rectangle, circle }
enum FontStyle { normal, italic }
enum Brightness { dark, light }
enum TextAlign { left, right, center, justify, start, end }
enum TextOverflow { clip, fade, ellipsis, visible }

class FontWeight {
  static const FontWeight w400 = FontWeight._(400);
  static const FontWeight w500 = FontWeight._(500);
  static const FontWeight w600 = FontWeight._(600);
  static const FontWeight w700 = FontWeight._(700);
  static const FontWeight bold = w700;
  const FontWeight._(this.value);
  final int value;
}

class TextDecoration {
  static const TextDecoration underline = TextDecoration._(1);
  static const TextDecoration lineThrough = TextDecoration._(4);
  const TextDecoration._(int mask);
}

class EdgeInsets {
  const EdgeInsets.fromLTRB(this.left, this.top, this.right, this.bottom);
  const EdgeInsets.all(double value);
  const EdgeInsets.only({this.left = 0.0, this.top = 0.0, this.right = 0.0, this.bottom = 0.0});
  const EdgeInsets.symmetric({double vertical = 0.0, double horizontal = 0.0});
  static const EdgeInsets zero = EdgeInsets.only();
  final double left;
  final double top;
  final double right;
  final double bottom;
}

class EdgeInsetsDirectional {
  const EdgeInsetsDirectional.fromSTEB(this.start, this.top, this.end, this.bottom);
  const EdgeInsetsDirectional.all(double value);
  const EdgeInsetsDirectional.only({this.start = 0.0, this.top = 0.0, this.end = 0.0, this.bottom = 0.0});
  static const EdgeInsetsDirectional zero = EdgeInsetsDirectional.only();
  final double start;
  final double top;
  final double end;
  final double bottom;
}

abstract class AlignmentGeometry {
  const AlignmentGeometry();
}

class Alignment extends AlignmentGeometry {
  const Alignment(this.x, this.y);
  static const Alignment topLeft = Alignment(-1.0, -1.0);
  static const Alignment topCenter = Alignment(0.0, -1.0);
  static const Alignment topRight = Alignment(1.0, -1.0);
  static const Alignment centerLeft = Alignment(-1.0, 0.0);
  static const Alignment center = Alignment(0.0, 0.0);
  static const Alignment centerRight = Alignment(1.0, 0.0);
  static const Alignment bottomLeft = Alignment(-1.0, 1.0);
  static const Alignment bottomCenter = Alignment(0.0, 1.0);
  static const Alignment bottomRight = Alignment(1.0, 1.0);
  final double x;
  final double y;
}

class AlignmentDirectional extends AlignmentGeometry {
  const AlignmentDirectional(this.start, this.y);
  static const AlignmentDirectional topStart = AlignmentDirectional(-1.0, -1.0);
  static const AlignmentDirectional bottomEnd = AlignmentDirectional(1.0, 1.0);
  final double start;
  final double y;
}

class ColorFilter {
  const factory ColorFilter.mode(Color color, BlendMode blendMode) = ColorFilter._mode;
  const ColorFilter._mode(Color color, BlendMode blendMode);
}

abstract class ImageProvider {
  const ImageProvider();
}

class AssetImage extends ImageProvider {
  const AssetImage(this.assetName, {this.package});
  final String assetName;
  final String? package;
}

class NetworkImage extends ImageProvider {
  const NetworkImage(this.url, {this.scale = 1.0});
  final String url;
  final double scale;
}

class DecorationImage {
  const DecorationImage({required this.image, this.colorFilter, this.fit, this.alignment = Alignment.center});
  final ImageProvider image;
  final ColorFilter? colorFilter;
  final BoxFit? fit;
  final AlignmentGeometry alignment;
}

class Offset {
  const Offset(double dx, double dy);
}

class Size {
  const Size(double width, double height);
  const Size.square(double dimension);
  const Size.fromHeight(double height);
  static const Size infinite = Size(double.infinity, double.infinity);
}

class BoxConstraints {
  const BoxConstraints({this.minWidth = 0.0, this.maxWidth = double.infinity, this.minHeight = 0.0, this.maxHeight = double.infinity});
  const BoxConstraints.expand({double? width, double? height}) : minWidth = width ?? double.infinity, maxWidth = width ?? double.infinity, minHeight = height ?? double.infinity, maxHeight = height ?? double.infinity;
  final double minWidth;
  final double maxWidth;
  final double minHeight;
  final double maxHeight;
}

class Radius {
  const Radius.circular(double radius);
  static const Radius zero = Radius.circular(0);
}

class BorderRadius {
  BorderRadius.circular(double radius);
  const BorderRadius.all(Radius radius);
  const BorderRadius.only({Radius topLeft, Radius topRight, Radius bottomLeft, Radius bottomRight});
  const BorderRadius.vertical({Radius top, Radius bottom});
  static const BorderRadius zero = BorderRadius.all(Radius.zero);
}

class BorderSide {
  const BorderSide({Color color = const Color(0xFF000000), double width = 1.0});
}

class Border {
  const Border({BorderSide top, BorderSide right, BorderSide bottom, BorderSide left});
  factory Border.all({Color color = const Color(0xFF000000), double width = 1.0}) => const Border();
}

class BoxShadow {
  const BoxShadow({Color color, Offset offset, double blurRadius = 0.0, double spreadRadius = 0.0});
}

class BoxDecoration {
  const BoxDecoration({this.color, this.image, this.border, this.borderRadius, this.boxShadow, this.shape = BoxShape.rectangle});
  final Color? color;
  final Border? border;
  final BorderRadius? borderRadius;
  final List<BoxShadow>? boxShadow;
  final BoxShape shape;
  final DecorationImage? image;
}

class TextStyle {
  const TextStyle({this.color, this.fontSize, this.fontWeight, this.fontStyle, this.letterSpacing, this.height, this.decoration});
  final Color? color;
  final double? fontSize;
  final FontWeight? fontWeight;
  final FontStyle? fontStyle;
  final double? letterSpacing;
  final double? height;
  final TextDecoration? decoration;
  TextStyle copyWith({Color? color, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, double? letterSpacing, double? height, TextDecoration? decoration}) => this;
}

class InlineSpan {
  const InlineSpan({this.style});
  final TextStyle? style;
}

class TextSpan extends InlineSpan {
  const TextSpan({this.text, this.children, super.style, this.recognizer, this.semanticsLabel, this.semanticsIdentifier}) : assert(!(text == null && semanticsLabel != null));
  final String? text;
  final List<InlineSpan>? children;
  final GestureRecognizer? recognizer;
  final String? semanticsLabel;
  final String? semanticsIdentifier;
}

enum PlaceholderAlignment { baseline, aboveBaseline, belowBaseline, top, bottom, middle }

class WidgetSpan extends InlineSpan {
  const WidgetSpan({required this.child, this.alignment = PlaceholderAlignment.bottom, super.style});
  final Widget child;
  final PlaceholderAlignment alignment;
}

class RichText extends Widget {
  RichText({super.key, required this.text, this.textAlign = TextAlign.start, this.softWrap = true, this.overflow = TextOverflow.clip, this.maxLines});
  final InlineSpan text;
  final TextAlign textAlign;
  final bool softWrap;
  final TextOverflow overflow;
  final int? maxLines;
}

class Text extends StatelessWidget {
  const Text(String this.data, {super.key, this.style, this.textAlign, this.overflow, this.maxLines, this.semanticsLabel}) : textSpan = null;
  const Text.rich(InlineSpan this.textSpan, {super.key, this.style, this.textAlign, this.overflow, this.maxLines, this.semanticsLabel}) : data = null;
  final String? data;
  final InlineSpan? textSpan;
  final TextStyle? style;
  final TextAlign? textAlign;
  final TextOverflow? overflow;
  final int? maxLines;
  final String? semanticsLabel;
}

class DefaultTextStyle extends StatelessWidget {
  const DefaultTextStyle({super.key, required this.style, required this.child});
  final TextStyle style;
  final Widget child;
}

class Container extends StatelessWidget {
  Container({super.key, this.alignment, this.padding, this.color, this.decoration, double? width, double? height, this.constraints, this.margin, this.child});
  final Alignment? alignment;
  final EdgeInsets? padding;
  final Color? color;
  final BoxDecoration? decoration;
  final BoxConstraints? constraints;
  final EdgeInsets? margin;
  final Widget? child;
}

class DecoratedBox extends Widget {
  const DecoratedBox({super.key, required this.decoration, this.child});
  final BoxDecoration decoration;
  final Widget? child;
}

class ColoredBox extends Widget {
  const ColoredBox({super.key, required this.color, this.child});
  final Color color;
  final Widget? child;
}

class ClipRRect extends Widget {
  const ClipRRect({super.key, this.borderRadius = BorderRadius.zero, this.child});
  final BorderRadius borderRadius;
  final Widget? child;
}

class Opacity extends Widget {
  const Opacity({super.key, required this.opacity, this.child});
  final double opacity;
  final Widget? child;
}

class AspectRatio extends Widget {
  const AspectRatio({super.key, required this.aspectRatio, this.child});
  final double aspectRatio;
  final Widget? child;
}

class Align extends StatelessWidget {
  const Align({super.key, this.alignment = Alignment.center, this.widthFactor, this.heightFactor, this.child});
  final AlignmentGeometry alignment;
  final double? widthFactor;
  final double? heightFactor;
  final Widget? child;
}

class Padding extends Widget {
  const Padding({super.key, required this.padding, this.child});
  final EdgeInsets padding;
  final Widget? child;
}

class Center extends Align {
  const Center({super.key, super.widthFactor, super.heightFactor, super.child});
}

class SafeArea extends StatelessWidget {
  const SafeArea({super.key, required this.child});
  final Widget child;
}

class ConstrainedBox extends Widget {
  ConstrainedBox({super.key, required this.constraints, this.child});
  final BoxConstraints constraints;
  final Widget? child;
}

class IntrinsicWidth extends Widget {
  const IntrinsicWidth({super.key, this.child});
  final Widget? child;
}

class IntrinsicHeight extends Widget {
  const IntrinsicHeight({super.key, this.child});
  final Widget? child;
}

class LayoutBuilder extends Widget {
  const LayoutBuilder({super.key, required this.builder});
  final Widget Function(BuildContext context, BoxConstraints constraints) builder;
}

typedef TransitionBuilder = Widget Function(BuildContext context, Widget? child);

class AnimatedBuilder extends Widget {
  const AnimatedBuilder({super.key, required this.animation, required this.builder, this.child});
  final Object animation;
  final TransitionBuilder builder;
  final Widget? child;
}

class MediaQueryData {
  final Size size;
}

class MediaQuery extends Widget {
  const MediaQuery({super.key, required this.data, required this.child});
  final MediaQueryData data;
  final Widget child;
  static MediaQueryData of(BuildContext context) => throw '';
  static Size sizeOf(BuildContext context) => throw '';
}

class SizedBox extends Widget {
  const SizedBox({super.key, this.width, this.height, this.child});
  const SizedBox.shrink({super.key, this.child}) : width = 0.0, height = 0.0;
  final double? width;
  final double? height;
  final Widget? child;
}

class Flex extends Widget {
  const Flex({super.key, this.mainAxisAlignment = MainAxisAlignment.start, this.mainAxisSize = MainAxisSize.max, this.crossAxisAlignment = CrossAxisAlignment.center, this.spacing = 0.0, this.textBaseline, this.children = const <Widget>[]})
      : assert((crossAxisAlignment != CrossAxisAlignment.baseline) || textBaseline != null);
  final MainAxisAlignment mainAxisAlignment;
  final MainAxisSize mainAxisSize;
  final CrossAxisAlignment crossAxisAlignment;
  final double spacing;
  final TextBaseline? textBaseline;
  final List<Widget> children;
}

class Row extends Flex {
  const Row({super.key, super.mainAxisAlignment, super.mainAxisSize, super.crossAxisAlignment, super.spacing, super.children});
}

class Column extends Flex {
  const Column({super.key, super.mainAxisAlignment, super.mainAxisSize, super.crossAxisAlignment, super.spacing, super.children});
}

class Wrap extends Widget {
  const Wrap({super.key, this.alignment = WrapAlignment.start, this.spacing = 0.0, this.runSpacing = 0.0, this.children = const <Widget>[]});
  final WrapAlignment alignment;
  final double spacing;
  final double runSpacing;
  final List<Widget> children;
}

class Stack extends Widget {
  const Stack({super.key, this.alignment = AlignmentDirectional.topStart, this.fit = StackFit.loose, this.children = const <Widget>[]});
  final AlignmentGeometry alignment;
  final StackFit fit;
  final List<Widget> children;
}

class TableRow {
  const TableRow({this.children = const <Widget>[]});
  final List<Widget> children;
}

class IndexedStack extends StatelessWidget {
  const IndexedStack({super.key, this.index = 0, this.children = const <Widget>[]});
  final int? index;
  final List<Widget> children;
}

class Dismissible extends StatefulWidget {
  const Dismissible({required Key super.key, required this.child});
  final Widget child;
}

class KeyedSubtree extends StatelessWidget {
  const KeyedSubtree({super.key, required this.child});
  final Widget child;
}

class Table extends Widget {
  Table({super.key, this.children = const <TableRow>[]});
  final List<TableRow> children;
}

class Positioned extends Widget {
  const Positioned({super.key, this.left, this.top, this.right, this.bottom, required this.child});
  const Positioned.fill({super.key, this.left = 0.0, this.top = 0.0, this.right = 0.0, this.bottom = 0.0, required this.child});
  final double? left;
  final double? top;
  final double? right;
  final double? bottom;
  final Widget child;
}

class Flexible extends Widget {
  const Flexible({super.key, this.flex = 1, this.fit = FlexFit.loose, required this.child});
  final int flex;
  final FlexFit fit;
  final Widget child;
}

class Expanded extends Flexible {
  const Expanded({super.key, super.flex, required super.child});
}

class Spacer extends StatelessWidget {
  const Spacer({super.key, this.flex = 1});
  final int flex;
}

class GestureDetector extends StatelessWidget {
  const GestureDetector({super.key, this.onTap, this.child});
  final VoidCallback? onTap;
  final Widget? child;
}

abstract class ScrollPhysics {
  const ScrollPhysics();
}

class NeverScrollableScrollPhysics extends ScrollPhysics {
  const NeverScrollableScrollPhysics();
}

abstract class SliverGridDelegate {
  const SliverGridDelegate();
}

class SliverGridDelegateWithFixedCrossAxisCount extends SliverGridDelegate {
  const SliverGridDelegateWithFixedCrossAxisCount({required this.crossAxisCount, this.mainAxisSpacing = 0.0, this.crossAxisSpacing = 0.0});
  final int crossAxisCount;
  final double mainAxisSpacing;
  final double crossAxisSpacing;
}

class GridView extends StatelessWidget {
  GridView.builder({super.key, this.padding, required this.gridDelegate, required Widget Function(BuildContext context, int index) itemBuilder, int? itemCount});
  final EdgeInsets? padding;
  final SliverGridDelegate gridDelegate;
}

class ListView extends StatelessWidget {
  ListView({super.key, this.scrollDirection = Axis.vertical, this.physics, this.shrinkWrap = false, this.padding, this.children = const <Widget>[]});
  ListView.builder({super.key, this.scrollDirection = Axis.vertical, this.physics, this.shrinkWrap = false, this.padding, required Widget Function(BuildContext context, int index) itemBuilder, int? itemCount});
  ListView.separated({super.key, this.scrollDirection = Axis.vertical, this.physics, this.shrinkWrap = false, this.padding, required Widget Function(BuildContext context, int index) itemBuilder, required Widget Function(BuildContext context, int index) separatorBuilder, required int itemCount});
  final Axis scrollDirection;
  final ScrollPhysics? physics;
  final bool shrinkWrap;
  final EdgeInsets? padding;
  final List<Widget> children;
}

class SingleChildScrollView extends StatelessWidget {
  const SingleChildScrollView({super.key, this.scrollDirection = Axis.vertical, this.padding, this.child});
  final Axis scrollDirection;
  final EdgeInsets? padding;
  final Widget? child;
}

class PageView extends StatefulWidget {
  PageView({super.key, this.scrollDirection = Axis.horizontal, this.children = const <Widget>[]});
  final Axis scrollDirection;
  final List<Widget> children;
}

class CustomScrollView extends StatelessWidget {
  const CustomScrollView({super.key, this.scrollDirection = Axis.vertical, this.physics, this.shrinkWrap = false, this.slivers = const <Widget>[]});
  final Axis scrollDirection;
  final ScrollPhysics? physics;
  final bool shrinkWrap;
  final List<Widget> slivers;
}

class SliverToBoxAdapter extends Widget {
  const SliverToBoxAdapter({super.key, this.child});
  final Widget? child;
}

class SliverPadding extends Widget {
  const SliverPadding({super.key, required this.padding, this.sliver});
  final EdgeInsets padding;
  final Widget? sliver;
}

class SliverMainAxisGroup extends Widget {
  const SliverMainAxisGroup({super.key, this.slivers = const <Widget>[]});
  final List<Widget> slivers;
}

class IconData {
  const IconData(this.codePoint, {this.fontFamily, this.fontPackage});
  final int codePoint;
  final String? fontFamily;
  final String? fontPackage;
}

class Icon extends StatelessWidget {
  const Icon(this.icon, {super.key, this.size, this.color, this.semanticLabel});
  final IconData? icon;
  final double? size;
  final Color? color;
  final String? semanticLabel;
}

class Image extends StatefulWidget {
  const Image({super.key, required this.image, this.semanticLabel, this.width, this.height, this.color, this.fit, this.alignment = Alignment.center});
  Image.network(String src, {super.key, this.semanticLabel, this.width, this.height, this.color, this.fit, this.alignment = Alignment.center}) : image = NetworkImage(src);
  Image.asset(String name, {super.key, this.semanticLabel, this.width, this.height, this.color, this.fit, this.alignment = Alignment.center, String? package}) : image = AssetImage(name, package: package);
  final ImageProvider image;
  final String? semanticLabel;
  final double? width;
  final double? height;
  final Color? color;
  final BoxFit? fit;
  final AlignmentGeometry alignment;
}
