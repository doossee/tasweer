// A made-up Flutter for tests: what its widgets are told, and nothing that they do.

import 'dart:math' as math;
import 'dart:ui' as ui show ImageFilter;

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
typedef ValueChanged<T> = void Function(T value);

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
  const EdgeInsets.all(double value) : left = value, top = value, right = value, bottom = value;
  const EdgeInsets.only({this.left = 0.0, this.top = 0.0, this.right = 0.0, this.bottom = 0.0});
  const EdgeInsets.symmetric({double vertical = 0.0, double horizontal = 0.0}) : left = horizontal, top = vertical, right = horizontal, bottom = vertical;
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

abstract class OffsetBase {
  const OffsetBase(this._dx, this._dy);
  final double _dx;
  final double _dy;
}

class Offset extends OffsetBase {
  const Offset(super.dx, super.dy);
  Offset.fromDirection(double direction, [double distance = 1.0]) : super(distance * math.cos(direction), distance * math.sin(direction));
  static const Offset zero = Offset(0.0, 0.0);
}

class Size extends OffsetBase {
  const Size(super.width, super.height);
  const Size.square(double dimension) : super(dimension, dimension);
  const Size.fromHeight(double height) : super(double.infinity, height);
  static const Size infinite = Size(double.infinity, double.infinity);
}

class BoxConstraints {
  const BoxConstraints({this.minWidth = 0.0, this.maxWidth = double.infinity, this.minHeight = 0.0, this.maxHeight = double.infinity});
  const BoxConstraints.tightFor({double? width, double? height}) : minWidth = width ?? 0.0, maxWidth = width ?? double.infinity, minHeight = height ?? 0.0, maxHeight = height ?? double.infinity;
  const BoxConstraints.expand({double? width, double? height}) : minWidth = width ?? double.infinity, maxWidth = width ?? double.infinity, minHeight = height ?? double.infinity, maxHeight = height ?? double.infinity;
  final double minWidth;
  final double maxWidth;
  final double minHeight;
  final double maxHeight;
  BoxConstraints tighten({double? width, double? height}) => this;
}

class Radius {
  const Radius.circular(double radius) : this.elliptical(radius, radius);
  const Radius.elliptical(this.x, this.y);
  static const Radius zero = Radius.circular(0);
  final double x;
  final double y;
}

class BorderRadius {
  BorderRadius.circular(double radius) : this.all(Radius.circular(radius));
  const BorderRadius.all(Radius radius) : this.only(topLeft: radius, topRight: radius, bottomLeft: radius, bottomRight: radius);
  const BorderRadius.only({this.topLeft = Radius.zero, this.topRight = Radius.zero, this.bottomLeft = Radius.zero, this.bottomRight = Radius.zero});
  const BorderRadius.vertical({Radius top = Radius.zero, Radius bottom = Radius.zero}) : this.only(topLeft: top, topRight: top, bottomLeft: bottom, bottomRight: bottom);
  static const BorderRadius zero = BorderRadius.all(Radius.zero);
  final Radius topLeft;
  final Radius topRight;
  final Radius bottomLeft;
  final Radius bottomRight;
}

class BorderSide {
  const BorderSide({this.color = const Color(0xFF000000), this.width = 1.0});
  static const BorderSide none = BorderSide(width: 0.0);
  final Color color;
  final double width;
}

class Border {
  const Border({this.top = const BorderSide(), this.right = const BorderSide(), this.bottom = const BorderSide(), this.left = const BorderSide()});
  factory Border.all({Color color = const Color(0xFF000000), double width = 1.0}) => const Border();
  final BorderSide top;
  final BorderSide right;
  final BorderSide bottom;
  final BorderSide left;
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

  static Widget merge({Key? key, TextStyle? style, required Widget child}) {
    return Builder(builder: (BuildContext context) => DefaultTextStyle(key: key, style: style!, child: child));
  }
}

class Container extends StatelessWidget {
  Container({super.key, this.alignment, this.padding, this.color, this.decoration, double? width, double? height, BoxConstraints? constraints, this.margin, this.child})
      : constraints = (width != null || height != null) ? constraints?.tighten(width: width, height: height) ?? BoxConstraints.tightFor(width: width, height: height) : constraints;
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

class Builder extends StatelessWidget {
  const Builder({super.key, required this.builder});
  final WidgetBuilder builder;
}

abstract class Listenable {
  const Listenable();
}

abstract class ValueListenable<T> extends Listenable {
  const ValueListenable();
  T get value;
}

abstract class Animation<T> extends ValueListenable<T> {
  const Animation();
}

class AnimationController extends Animation<double> {
  AnimationController({double? value, required Object vsync});
}

abstract class Notification {
  const Notification();
}

class ScrollNotification extends Notification {
  const ScrollNotification();
}

class NotificationListener<T extends Notification> extends StatelessWidget {
  const NotificationListener({super.key, this.onNotification, required this.child});
  final bool Function(T)? onNotification;
  final Widget child;
}

class TextEditingController extends ValueListenable<String> {
  TextEditingController({String? text});
}

class FocusNode extends Listenable {
  FocusNode({String? debugLabel});
}

class ScrollController extends Listenable {
  ScrollController({double initialScrollOffset = 0.0});
}

class AlwaysStoppedAnimation<T> extends Animation<T> {
  const AlwaysStoppedAnimation(this.value);
  @override
  final T value;
}

class ValueNotifier<T> extends ValueListenable<T> {
  ValueNotifier(this._value);
  T _value;
  @override
  T get value => _value;
  set value(T newValue) => _value = newValue;
}

class AsyncSnapshot<T> {
  T? get data => throw '';
  bool get hasData => throw '';
}

class StreamBuilder<T> extends StatefulWidget {
  const StreamBuilder({super.key, this.stream, required this.builder});
  final Object? stream;
  final Widget Function(BuildContext context, AsyncSnapshot<T> snapshot) builder;
}

/// What it is told for its `position` it has by another name.
class SlideTransition extends StatefulWidget {
  const SlideTransition({super.key, required Animation<Offset> position, this.child}) : listenable = position;
  final Listenable listenable;
  final Widget? child;
}

class FadeTransition extends Widget {
  const FadeTransition({super.key, required this.opacity, this.child});
  final Animation<double> opacity;
  final Widget? child;
}

class Matrix4 {
  factory Matrix4.rotationZ(double radians) => Matrix4._();
  factory Matrix4.zero() = Matrix4._;
  Matrix4._() : _m4storage = Float64List(16);
  final Float64List _m4storage;
}

class Transform extends Widget {
  const Transform({super.key, required this.transform, this.child});
  Transform.rotate({super.key, required double angle, this.child}) : transform = Matrix4.rotationZ(angle);
  Transform.translate({super.key, required Offset offset, this.child}) : transform = Matrix4.rotationZ(0);
  final Matrix4 transform;
  final Widget? child;
}

class ImageFiltered extends Widget {
  const ImageFiltered({super.key, required this.imageFilter, this.enabled = true, this.child});
  final ui.ImageFilter imageFilter;
  final bool enabled;
  final Widget? child;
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
  GridView({super.key, this.padding, required this.gridDelegate, List<Widget> children = const <Widget>[]}) : childrenDelegate = SliverChildListDelegate(children);
  GridView.builder({super.key, this.padding, required this.gridDelegate, required Widget Function(BuildContext context, int index) itemBuilder, int? itemCount}) : childrenDelegate = SliverChildBuilderDelegate(itemBuilder, childCount: itemCount);
  final EdgeInsets? padding;
  final SliverGridDelegate gridDelegate;
  final SliverChildDelegate childrenDelegate;
}

abstract class SliverChildDelegate {
  const SliverChildDelegate();
}

class SliverChildBuilderDelegate extends SliverChildDelegate {
  const SliverChildBuilderDelegate(this.builder, {this.childCount});
  final Widget? Function(BuildContext context, int index) builder;
  final int? childCount;
}

class SliverChildListDelegate extends SliverChildDelegate {
  const SliverChildListDelegate(this.children);
  final List<Widget> children;
}

class SliverList extends Widget {
  const SliverList({super.key, required this.delegate});
  SliverList.builder({super.key, required Widget? Function(BuildContext context, int index) itemBuilder, int? itemCount}) : delegate = SliverChildBuilderDelegate(itemBuilder, childCount: itemCount);
  SliverList.list({super.key, required List<Widget> children}) : delegate = SliverChildListDelegate(children);
  final SliverChildDelegate delegate;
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

class PageController {
  PageController({this.initialPage = 0, this.viewportFraction = 1.0});
  final int initialPage;
  final double viewportFraction;
}

class PageView extends StatefulWidget {
  PageView({super.key, this.scrollDirection = Axis.horizontal, this.controller, List<Widget> children = const <Widget>[]}) : childrenDelegate = SliverChildListDelegate(children);
  PageView.builder({super.key, this.scrollDirection = Axis.horizontal, this.controller, required Widget? Function(BuildContext context, int index) itemBuilder, int? itemCount}) : childrenDelegate = SliverChildBuilderDelegate(itemBuilder, childCount: itemCount);
  final Axis scrollDirection;
  final PageController? controller;
  final SliverChildDelegate childrenDelegate;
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
