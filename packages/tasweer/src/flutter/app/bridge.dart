// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// The editor works with elements of a page, and Flutter paints all of its own on one canvas. So the page gets an element for every widget
// that the code of the project has made, in the same place and with the same words and look, and keeps it there. See mirror.js.
import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'dart:ui_web' as ui_web;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import 'place.dart';

@JS('tasweerMirror')
external _Mirror? get _mirror;

extension type _Mirror._(JSObject _) implements JSObject {
  external void show(JSString boxes, JSNumber version);
  external void theme(JSString colors);
  external void address(JSString path);
  external void fault(JSString? message);
  external set app(JSObject app);
}

@JSExport()
class _App {
  void go(String path) => _address.open(path);
  void scroll(int key, double left, double top) => _look.scroll(key, left, top);
  void say(int key, String? text) => _look.say(key, text);
  void wear(int key, String? look) => _look.wear(key, look);
  String room(int key) => _look.room(key);
}

final _look = _Look();
final _address = _Address();

/// Begins before the app does. [version] tells which code runs, and [home] is the folder that it is in.
void begin(int Function() version, String home) {
  _look
    ..version = version
    ..home = home;
  WidgetsApp.debugAllowBannerOverride = false;
  // An app that has an opinion about its addresses goes on with that.
  ui_web.debugDefaultUrlStrategyOverride = _address;
  _mirror?.app = createJSInteropWrapper(_App());
  final FlutterExceptionHandler? before = FlutterError.onError;
  FlutterError.onError = (FlutterErrorDetails details) {
    _look.failed(details);
    before?.call(details);
  };
  // The app makes its own binding, and it may take its time before that.
  Timer.periodic(const Duration(milliseconds: 20), (Timer timer) {
    final SchedulerBinding binding;
    try {
      binding = SchedulerBinding.instance;
    } catch (_) {
      return;
    }
    timer.cancel();
    binding.addPersistentFrameCallback((_) => _look.later());
    _look.later();
  });
}

/// The addresses of the app are plain ones, `/cart`, and its steps back do not mix with those of the window that the editor is in.
class _Address implements ui_web.UrlStrategy {
  final List<(String, Object?)> _steps = [];
  final Set<ui_web.PopStateListener> _heard = {};
  int _at = 0;

  static String _now() {
    final Uri at = Uri.base;
    return at.hasQuery ? '${at.path}?${at.query}' : (at.path.isEmpty ? '/' : at.path);
  }

  (String, Object?) get _step => _steps.isEmpty ? (_now(), null) : _steps[_at];
  void _show() => _mirror?.address(_step.$1.toJS);

  @override
  ui.VoidCallback addPopStateListener(ui_web.PopStateListener fn) {
    _heard.add(fn);
    return () => _heard.remove(fn);
  }

  @override
  String getPath() => _step.$1;

  @override
  Object? getState() => _step.$2;

  @override
  String prepareExternalUrl(String internalUrl) => internalUrl.isEmpty ? '/' : internalUrl;

  @override
  void pushState(Object? state, String title, String url) {
    if (_steps.isEmpty) _steps.add((_now(), null));
    _steps
      ..removeRange(_at + 1, _steps.length)
      ..add((url.isEmpty ? _step.$1 : prepareExternalUrl(url), state));
    _at = _steps.length - 1;
    _show();
  }

  @override
  void replaceState(Object? state, String title, String url) {
    final (String, Object?) step = (url.isEmpty ? _step.$1 : prepareExternalUrl(url), state);
    if (_steps.isEmpty) {
      _steps.add(step);
    } else {
      _steps[_at] = step;
    }
    _show();
  }

  @override
  Future<void> go(int count) async {
    final int next = _at + count;
    if (next < 0 || next >= _steps.length) return;
    _at = next;
    _show();
    await Future<void>.value();
    for (final ui_web.PopStateListener fn in [..._heard]) {
      fn(_step.$2);
    }
  }

  /// As if a person had written the address themselves.
  void open(String path) {
    pushState(null, '', path);
    for (final ui_web.PopStateListener fn in [..._heard]) {
      fn(null);
    }
  }
}

/// Something that the page gets an element for.
class _Box {
  _Box(this.key, this.parent, this.kind, this.rect, this.element);
  final int key;
  final int parent;
  final String kind;
  final Rect rect;
  final Element element;
  final List<String> made = [];
  Map<String, String> css = {};

  /// What draws it, the outer ones first.
  final List<RenderObjectElement> parts = [];

  /// The container that it is, if it is one: that puts its margin and its frame into paddings.
  Container? container;
  String? text;
  List<num>? scroll;

  List<Object?> toJson() => [
    key,
    parent,
    kind,
    [for (final double n in [rect.left, rect.top, rect.width, rect.height]) (n * 100).round() / 100],
    made,
    css.entries.map((MapEntry<String, String> e) => '${e.key}:${e.value}').join(';'),
    text,
    scroll,
  ];
}

/// Where the walk is.
class _Way {
  const _Way({this.box, this.render, this.matrix, this.waiting = const [], this.isField = false, this.isIcon = false, this.isVeil = false, this.container});
  final _Box? box;
  final RenderObject? render;
  final Matrix4? matrix;

  /// Widgets of the project that have drawn nothing themselves so far.
  final List<String> waiting;
  final bool isField;
  final bool isIcon;

  /// What a window over the page darkens it with. A press there is not one on the page.
  final bool isVeil;
  final Container? container;

  _Way at(RenderObject render, Matrix4? matrix) => _Way(box: box, render: render, matrix: matrix, waiting: waiting, isField: isField, isIcon: isIcon, isVeil: isVeil, container: container);
  _Way into(_Box box, RenderObject? render, Matrix4? matrix) => _Way(box: box, render: render, matrix: matrix, isField: isField);
  _Way with_({List<String>? waiting, bool? isField, bool? isIcon, bool? isVeil, Container? container}) => _Way(
    box: box,
    render: render,
    matrix: matrix,
    waiting: waiting ?? this.waiting,
    isField: isField ?? this.isField,
    isIcon: isIcon ?? this.isIcon,
    isVeil: isVeil ?? this.isVeil,
    container: container ?? this.container,
  );
}

/// A look that is tried on, and what the box was like before.
class _Tried {
  _Tried(this.css, this.parts);
  final Map<String, String> css;
  final List<RenderObjectElement> parts;
  Map<String, Object?> look = const {};
}

String _px(double n) => '${(n * 100).round() / 100}px';
String _css(Color c) => 'rgba(${(c.r * 255).round()}, ${(c.g * 255).round()}, ${(c.b * 255).round()}, ${(c.a * 1000).round() / 1000})';
String _four(double top, double right, double bottom, double left) => '${_px(top)} ${_px(right)} ${_px(bottom)} ${_px(left)}';

class _Look {
  late int Function() version;
  late String home;

  final Expando<int> _keys = Expando('tasweer');
  final Expando<String> _made = Expando('tasweer');
  final Map<String, String?> _files = {};
  final Map<Type, bool> _themes = {};
  final Map<int, _Tried> _tried = {};
  final Map<int, String> _said = {};
  final Stopwatch _clock = Stopwatch()..start();
  Map<int, _Box> _boxes = {};
  int _count = 0;
  int _code = -1;
  Timer? _timer;
  int _rest = 0;
  bool _hasTheme = false;
  Object? _theme;
  String? _fault;
  String? _told;

  /// Tells the page about the next frames together: one that moves changes sixty times a second.
  void later() {
    if (_timer != null) return;
    final int wait = _said.isEmpty ? _rest - _clock.elapsedMilliseconds : 0;
    _timer = Timer(Duration(milliseconds: math.max(0, wait)), () {
      _timer = null;
      all();
    });
  }

  void all() {
    final _Mirror? page = _mirror;
    final Element? root = WidgetsBinding.instance.rootElement;
    if (page == null || root == null) return;
    final int from = _clock.elapsedMilliseconds;
    final int code = version();
    if (code != _code) {
      _code = code;
      _fault = null;
      // What was tried on is in the code now, or it is nowhere.
      if (_tried.isNotEmpty || _said.isNotEmpty) {
        [..._tried.keys].forEach(_undress);
        [..._said.keys].forEach(_unsay);
        return SchedulerBinding.instance.ensureVisualUpdate();
      }
    }
    // A widget that was made anew in the meantime has its own look back.
    _tried.values.forEach(_put);
    _said.forEach(_write);
    final Map<int, _Box> last = _boxes;
    _boxes = {};
    _hasTheme = false;
    try {
      _visit(root, const _Way());
      page.show(jsonEncode([..._boxes.values]).toJS, code.toJS);
    } catch (error, stack) {
      // The app is in the middle of something, and the next frame tells the rest.
      _boxes = last;
      debugPrint('Tasweer: $error\n$stack');
    }
    if (_fault != _told) page.fault((_told = _fault)?.toJS);
    final int now = _clock.elapsedMilliseconds;
    _rest = now + math.max(40, (now - from) * 4);
  }

  /// Something has failed while the app was drawn. What sticks out by some pixels is only a flaw, and other errors do not harm the page.
  void failed(FlutterErrorDetails details) {
    final String said = details.exceptionAsString();
    if (!RegExp(r'^(widgets|rendering) library$').hasMatch(details.library ?? '') || said.contains('overflowed by')) return;
    _fault ??= said.split('\n').first;
  }

  int _keyOf(Object thing) => _keys[thing] ??= ++_count;

  /// Where the code of the project has made this widget: `pages/home.dart:12:7`, with the number of the code and its name.
  String? _placeOf(Widget widget) {
    final String? known = _made[widget];
    if (known != null) return known.isEmpty ? null : known;
    final (String, int, int)? at = placeOf(widget);
    final String? file = at == null ? null : _files.putIfAbsent(at.$1, () => at.$1.startsWith(home) ? at.$1.substring(home.length + 1) : null);
    final String place = file == null ? '' : '${version()} $file:${at!.$2}:${at.$3} ${widget.runtimeType}';
    _made[widget] = place;
    return file == null ? null : place;
  }

  void _visit(Element e, _Way way) {
    final Widget widget = e.widget;
    final String? place = _placeOf(widget);
    _Way next = way;
    if (place != null) next = next.with_(waiting: [...way.waiting, place]);
    if (widget is Container) next = next.with_(container: widget);
    if (widget is Icon) next = next.with_(isIcon: true);
    if (widget is ModalBarrier && widget.color != null) next = next.with_(isVeil: true);
    if (e is RenderObjectElement) next = _draw(e, next);
    if (widget is EditableText) next = next.with_(isField: true);
    if (widget is ErrorWidget) _fault ??= widget.message.split('\n').first;
    if (e is StatefulElement && e.state is ScrollableState && !next.isField) next = _scrolled(e, e.state as ScrollableState, next) ?? next;
    if (!_hasTheme && (_themes[widget.runtimeType] ??= widget.runtimeType.toString() == 'Theme')) _paint(widget);
    e.debugVisitOnstageChildren((Element child) => _visit(child, next));
  }

  Matrix4? _matrixOf(RenderObject ro, _Way way) {
    final RenderObject? parent = ro.parent;
    if (parent != null && identical(parent, way.render) && way.matrix != null) {
      final Matrix4 matrix = way.matrix!.clone();
      parent.applyPaintTransform(ro, matrix);
      return matrix;
    }
    return ro.attached ? ro.getTransformTo(null) : null;
  }

  Rect? _roomOf(RenderObject ro) => switch (ro) {
    RenderBox(hasSize: true) => Offset.zero & ro.size,
    RenderSliver(geometry: != null) => ro.paintBounds,
    _ => null,
  };

  /// A widget that draws something. The first one after a widget of the project is what that one looks like.
  _Way _draw(RenderObjectElement e, _Way way) {
    final RenderObject ro = e.renderObject;
    final Matrix4? matrix = _matrixOf(ro, way);
    final Rect? room = _roomOf(ro);
    if (matrix == null || room == null) return way.at(ro, matrix);
    // The first padding of a box with a margin is that margin, and the box itself comes after it.
    if (way.waiting.isNotEmpty && way.container?.margin != null && ro is RenderPadding && e.widget is Padding && (e.widget as Padding).padding == way.container!.margin) return way.at(ro, matrix);
    final bool isText = ro is RenderParagraph || ro is RenderEditable;
    if (way.waiting.isEmpty && (!isText || way.box?.kind == 'svg') && ro is! RenderImage && !way.isVeil) {
      if (way.box != null) _dress(way.box!, e, ro, isOwn: false);
      return way.at(ro, matrix);
    }
    final Rect rect = MatrixUtils.transformRect(matrix, room);
    final _Box box = _Box(_keyOf(e), way.box?.key ?? 0, way.isIcon ? 'svg' : _kindOf(ro), rect, e)
      ..made.addAll(way.waiting)
      ..container = way.container;
    _boxes[box.key] = box;
    _dress(box, e, ro, isOwn: true);
    return way.into(box, ro, matrix);
  }

  String _kindOf(RenderObject ro) {
    if (ro is RenderImage) return 'img';
    if (ro is RenderParagraph) return _isIcon(ro) ? 'svg' : 'span';
    return 'div';
  }

  /// Icons are letters of a font of their own.
  bool _isIcon(RenderParagraph ro) {
    final String text = ro.text.toPlainText();
    return text.runes.length == 1 && text.runes.first >= 0xE000 && text.runes.first != 0xFFFC && !(text.runes.first >= 0xFE00 && text.runes.first < 0x1F000);
  }

  /// What scrolls gets an element that scrolls as well.
  _Way? _scrolled(Element e, ScrollableState state, _Way way) {
    final ScrollPosition position = state.position;
    final RenderObject? ro = state.context.findRenderObject();
    if (!position.hasPixels || !position.hasViewportDimension || !position.hasContentDimensions || ro is! RenderBox || !ro.hasSize || !ro.attached) return null;
    if (position.maxScrollExtent - position.minScrollExtent < 1) return null;
    final bool isAcross = position.axis == Axis.horizontal;
    final Rect rect = MatrixUtils.transformRect(ro.getTransformTo(null), Offset.zero & ro.size);
    final double from = position.minScrollExtent;
    final double extent = position.maxScrollExtent - from;
    final double at = axisDirectionIsReversed(position.axisDirection) ? extent - (position.pixels - from) : position.pixels - from;
    // The widgets of the project that wait stand for the whole of it.
    final _Box box = _Box(_keyOf(state), way.box?.key ?? 0, 'div', rect, e)
      ..made.addAll(way.waiting)
      ..container = way.container
      ..css.addAll({'display': 'flex', 'flex-direction': isAcross ? 'row' : 'column'})
      ..scroll = [if (isAcross) ...[at, 0, extent, 0] else ...[0, at, 0, extent]];
    _boxes[box.key] = box;
    return way.into(box, way.render, way.matrix);
  }

  void scroll(int key, double left, double top) {
    final Element? e = _boxes[key]?.element;
    if (e is! StatefulElement || !e.mounted || e.state is! ScrollableState) return;
    final ScrollPosition position = (e.state as ScrollableState).position;
    if (!position.hasPixels) return;
    final double at = position.axis == Axis.horizontal ? left : top;
    final double extent = position.maxScrollExtent - position.minScrollExtent;
    final double to = position.minScrollExtent + (axisDirectionIsReversed(position.axisDirection) ? extent - at : at);
    if ((position.pixels - to).abs() > 0.5) position.jumpTo(to.clamp(position.minScrollExtent, position.maxScrollExtent));
  }

  /// The look of a box, in the words of a page.
  void _dress(_Box box, RenderObjectElement e, RenderObject ro, {required bool isOwn}) {
    if (!isOwn && _isOfAnother(box, ro)) return;
    final Map<String, String> css = box.css;
    void say(String name, String value) => css.putIfAbsent(name, () => value);
    box.parts.add(e);
    switch (ro) {
      case RenderPadding() || RenderSliverPadding():
        final EdgeInsets p = _paddingOf(box, ro);
        say('padding', _four(p.top, p.right, p.bottom, p.left));
      case RenderFlex():
        if (!isOwn) break;
        say('display', 'flex');
        say('flex-direction', ro.direction == Axis.horizontal ? 'row' : 'column');
        say(ro.direction == Axis.horizontal ? 'column-gap' : 'row-gap', _px(ro.spacing));
        say('justify-content', _justify[ro.mainAxisAlignment]!);
        say('align-items', _items[ro.crossAxisAlignment]!);
      case RenderWrap():
        if (!isOwn) break;
        say('display', 'flex');
        say('flex-wrap', 'wrap');
        say('column-gap', _px(ro.direction == Axis.horizontal ? ro.spacing : ro.runSpacing));
        say('row-gap', _px(ro.direction == Axis.horizontal ? ro.runSpacing : ro.spacing));
      case RenderDecoratedBox():
        _decorate(ro.decoration, say);
      case RenderPhysicalModel():
        say('background-color', _css(ro.color));
        if (ro.borderRadius != null) say('border-radius', _round(ro.borderRadius!));
        _lift(ro.elevation, say);
      case RenderPhysicalShape():
        say('background-color', _css(ro.color));
        _lift(ro.elevation, say);
        final CustomClipper<Path>? clipper = ro.clipper;
        if (clipper is ShapeBorderClipper) _shape(clipper.shape, say);
      case RenderClipRRect():
        say('border-radius', _round(ro.borderRadius.resolve(TextDirection.ltr)));
        if (isOwn) say('overflow', 'hidden');
      case RenderClipOval():
        say('border-radius', '50%');
        if (isOwn) say('overflow', 'hidden');
      case RenderClipRect() || RenderClipPath():
        if (isOwn) say('overflow', 'hidden');
      case RenderOpacity():
        if (ro.opacity < 1) say('opacity', '${ro.opacity}');
      case RenderMouseRegion():
        if (ro.cursor == SystemMouseCursors.click) say('cursor', 'pointer');
      case RenderStack():
        if (isOwn) say('position', 'absolute');
      case RenderImage():
        say('object-fit', switch (ro.fit) {
          BoxFit.cover => 'cover',
          BoxFit.fill => 'fill',
          BoxFit.none => 'none',
          BoxFit.scaleDown || null => 'scale-down',
          _ => 'contain',
        });
      case RenderParagraph():
        _letters(box, ro, say);
      default:
        if (e.widget case ColoredBox(:final Color color)) say('background-color', _css(color));
    }
    final Object? data = ro.parentData;
    if (isOwn && data is FlexParentData && (data.flex ?? 0) > 0) say('flex-grow', '${data.flex}');
    // Its own look comes back as soon as the other one is off.
    if (_tried[box.key] case final _Tried tried) box.css = {...tried.css};
  }

  /// What is drawn inside of a box, but not all over it, is a look of its own: the switch in a row of settings.
  bool _isOfAnother(_Box box, RenderObject ro) {
    if (ro is RenderPadding || ro is RenderParagraph || ro is! RenderBox || !ro.hasSize) return false;
    return ro.size.width < box.rect.width * 0.6 || ro.size.height < box.rect.height * 0.6;
  }

  static const Map<MainAxisAlignment, String> _justify = {
    MainAxisAlignment.start: 'flex-start',
    MainAxisAlignment.end: 'flex-end',
    MainAxisAlignment.center: 'center',
    MainAxisAlignment.spaceBetween: 'space-between',
    MainAxisAlignment.spaceAround: 'space-around',
    MainAxisAlignment.spaceEvenly: 'space-evenly',
  };
  static const Map<CrossAxisAlignment, String> _items = {
    CrossAxisAlignment.start: 'flex-start',
    CrossAxisAlignment.end: 'flex-end',
    CrossAxisAlignment.center: 'center',
    CrossAxisAlignment.stretch: 'stretch',
    CrossAxisAlignment.baseline: 'baseline',
  };

  /// The room inside of a box. A container adds the width of its frame to that.
  EdgeInsets _paddingOf(_Box box, RenderObject ro) {
    final EdgeInsets all = ro is RenderPadding ? ro.padding.resolve(ro.textDirection ?? TextDirection.ltr) : (ro as RenderSliverPadding).padding.resolve(ro.textDirection ?? TextDirection.ltr);
    final EdgeInsets frame = _frameOf(box);
    return EdgeInsets.fromLTRB(math.max(0, all.left - frame.left), math.max(0, all.top - frame.top), math.max(0, all.right - frame.right), math.max(0, all.bottom - frame.bottom));
  }

  EdgeInsets _frameOf(_Box box) => box.container?.decoration?.padding.resolve(TextDirection.ltr) ?? EdgeInsets.zero;

  void _decorate(Decoration decoration, void Function(String, String) say) {
    if (decoration is BoxDecoration) {
      if (decoration.color != null) say('background-color', _css(decoration.color!));
      if (decoration.gradient != null || decoration.image != null) say('background-image', 'linear-gradient(#0000,#0000)');
      if (decoration.shape == BoxShape.circle) say('border-radius', '50%');
      if (decoration.borderRadius != null) say('border-radius', _round(decoration.borderRadius!.resolve(TextDirection.ltr)));
      if (decoration.border case final Border border) {
        for (final (String name, BorderSide side) in [('top', border.top), ('right', border.right), ('bottom', border.bottom), ('left', border.left)]) {
          if (side.style == BorderStyle.none || side.width == 0) continue;
          say('border-$name', '${_px(side.width)} solid ${_css(side.color)}');
        }
      }
      if (decoration.boxShadow != null) _shade(decoration.boxShadow!, say);
    }
    if (decoration is ShapeDecoration) {
      if (decoration.color != null) say('background-color', _css(decoration.color!));
      if (decoration.gradient != null || decoration.image != null) say('background-image', 'linear-gradient(#0000,#0000)');
      if (decoration.shadows != null) _shade(decoration.shadows!, say);
      _shape(decoration.shape, say);
    }
  }

  void _letters(_Box box, RenderParagraph ro, void Function(String, String) say) {
    final InlineSpan span = ro.text;
    final TextStyle? style = _styleOf(span);
    final double size = ro.textScaler.scale(style?.fontSize ?? 14);
    say('font-size', _px(size));
    if (style?.color != null) say('color', _css(style!.color!));
    if (box.kind == 'svg') return;
    box.text = span.toPlainText(includePlaceholders: false, includeSemanticsLabels: false);
    say('font-weight', '${(style?.fontWeight ?? FontWeight.w400).value}');
    if (style?.fontStyle == FontStyle.italic) say('font-style', 'italic');
    if (style?.letterSpacing != null) say('letter-spacing', _px(style!.letterSpacing!));
    if (style?.fontFamily != null) say('font-family', '"${style!.fontFamily}", ${[...?style.fontFamilyFallback?.map((String f) => '"$f"'), 'Roboto', 'sans-serif'].join(', ')}');
    final double? height = style?.height;
    say('line-height', height == null || height == 0 ? 'normal' : _px(size * height));
    final TextDecoration? line = style?.decoration;
    if (line != null && line != TextDecoration.none) say('text-decoration-line', line == TextDecoration.lineThrough ? 'line-through' : 'underline');
    say('text-align', ro.textAlign.name);
    say('white-space', ro.softWrap ? 'pre-wrap' : 'pre');
    if (ro.overflow == TextOverflow.ellipsis) say('text-overflow', 'ellipsis');
  }

  TextStyle? _styleOf(InlineSpan span) {
    final TextStyle? style = span.style;
    return span is TextSpan && span.text == null && (span.children?.length ?? 0) == 1 ? (style ?? const TextStyle()).merge(_styleOf(span.children!.first)) : style;
  }

  String _round(BorderRadius r) => _four(r.topLeft.x, r.topRight.x, r.bottomRight.x, r.bottomLeft.x);

  void _shape(ShapeBorder shape, void Function(String, String) say) {
    if (shape is RoundedRectangleBorder) say('border-radius', _round(shape.borderRadius.resolve(TextDirection.ltr)));
    if (shape is StadiumBorder || shape is CircleBorder) say('border-radius', '9999px');
    if (shape is OutlinedBorder && shape.side.style != BorderStyle.none && shape.side.width > 0) say('border', '${_px(shape.side.width)} solid ${_css(shape.side.color)}');
  }

  void _lift(double elevation, void Function(String, String) say) {
    if (elevation > 0) say('box-shadow', '0 ${_px(elevation / 2)} ${_px(elevation)} rgba(0,0,0,0.3)');
  }

  void _shade(List<BoxShadow> shadows, void Function(String, String) say) {
    if (shadows.isEmpty) return;
    say('box-shadow', shadows.map((BoxShadow s) => '${_px(s.offset.dx)} ${_px(s.offset.dy)} ${_px(s.blurRadius)} ${_px(s.spreadRadius)} ${_css(s.color)}').join(', '));
  }

  // --- Words while they are written -----------------------------------------------------------------------------------------------

  RenderObjectElement? _paragraphOf(int key) {
    final Element? e = _boxes[key]?.element;
    return e is RenderObjectElement && e.mounted && e.renderObject is RenderParagraph ? e : null;
  }

  /// Other words in a paragraph, or its own again.
  void say(int key, String? text) {
    if (_paragraphOf(key) == null) return;
    if (text == null) {
      _unsay(key);
    } else {
      _said[key] = text;
      _write(key, text);
    }
  }

  void _write(int key, String text) {
    final RenderParagraph? ro = _paragraphOf(key)?.renderObject as RenderParagraph?;
    if (ro == null || ro.text.toPlainText() == text) return;
    ro.text = TextSpan(text: text, style: _styleOf(ro.text));
  }

  void _unsay(int key) {
    _said.remove(key);
    final RenderObjectElement? e = _paragraphOf(key);
    if (e != null) _restore(e);
  }

  /// How narrow and how wide a paragraph may be.
  String room(int key) {
    final BoxConstraints? c = (_paragraphOf(key)?.renderObject as RenderParagraph?)?.constraints;
    return jsonEncode([c?.minWidth ?? 0, c == null || !c.hasBoundedWidth ? null : c.maxWidth]);
  }

  // --- Looks that are tried on ----------------------------------------------------------------------------------------------------

  /// What the widget says that has made it.
  // ignore: invalid_use_of_protected_member
  void _restore(RenderObjectElement e) => (e.widget as RenderObjectWidget).updateRenderObject(e, e.renderObject);

  void wear(int key, String? look) {
    if (look == null) return _undress(key);
    final _Box? box = _boxes[key];
    if (box == null) return;
    final _Tried tried = _tried[key] ??= _Tried({...box.css}, [...box.parts]);
    for (final RenderObjectElement e in tried.parts) {
      if (e.mounted) _restore(e);
    }
    tried.look = jsonDecode(look) as Map<String, Object?>;
    _put(tried);
  }

  void _undress(int key) {
    for (final RenderObjectElement e in _tried.remove(key)?.parts ?? const <RenderObjectElement>[]) {
      if (e.mounted) _restore(e);
    }
  }

  void _put(_Tried tried) {
    final Map<String, Object?> left = {...tried.look};
    for (final RenderObjectElement e in tried.parts) {
      if (left.isEmpty) return;
      if (e.mounted) _putOn(e, left);
    }
  }

  /// Gives a part what it can have of a look, and takes that out of [left].
  void _putOn(RenderObjectElement e, Map<String, Object?> left) {
    double? size(String name) => (left.remove(name) as num?)?.toDouble();
    Color? color(String name) {
      final List<Object?>? c = left.remove(name) as List<Object?>?;
      return c == null ? null : Color.fromARGB((c[3]! as num).round(), (c[0]! as num).round(), (c[1]! as num).round(), (c[2]! as num).round());
    }

    bool has(List<String> names) => names.any(left.containsKey);
    BorderRadius round(BorderRadius was) => BorderRadius.only(
      topLeft: Radius.circular(size('border-top-left-radius') ?? was.topLeft.x),
      topRight: Radius.circular(size('border-top-right-radius') ?? was.topRight.x),
      bottomRight: Radius.circular(size('border-bottom-right-radius') ?? was.bottomRight.x),
      bottomLeft: Radius.circular(size('border-bottom-left-radius') ?? was.bottomLeft.x),
    );
    const List<String> rooms = ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'];
    const List<String> corners = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];
    final RenderObject ro = e.renderObject;
    switch (ro) {
      case RenderPadding():
        if (has(rooms)) ro.padding = _padded(ro.padding.resolve(ro.textDirection ?? TextDirection.ltr), size, e);
      case RenderSliverPadding():
        if (has(rooms)) ro.padding = _padded(ro.padding.resolve(ro.textDirection ?? TextDirection.ltr), size, e);
      case RenderFlex():
        final String? way = left.remove('flex-direction') as String?;
        if (way != null) ro.direction = way.startsWith('row') ? Axis.horizontal : Axis.vertical;
        final double? gap = size(ro.direction == Axis.horizontal ? 'column-gap' : 'row-gap');
        if (gap != null) ro.spacing = gap;
        final Object? justify = left.remove('justify-content');
        for (final MapEntry(:MainAxisAlignment key, :String value) in _justify.entries) {
          if (value == justify) ro.mainAxisAlignment = key;
        }
        final Object? items = left.remove('align-items');
        for (final MapEntry(:CrossAxisAlignment key, :String value) in _items.entries) {
          if (value == items && key != CrossAxisAlignment.baseline) ro.crossAxisAlignment = key;
        }
      case RenderWrap():
        final (double? x, double? y) = (size('column-gap'), size('row-gap'));
        final bool isAcross = ro.direction == Axis.horizontal;
        ro.spacing = (isAcross ? x : y) ?? ro.spacing;
        ro.runSpacing = (isAcross ? y : x) ?? ro.runSpacing;
      case RenderDecoratedBox():
        final Decoration d = ro.decoration;
        if (d is BoxDecoration && has(['background-color', ...corners])) {
          final Color? back = color('background-color');
          ro.decoration = d.copyWith(color: back, borderRadius: d.shape == BoxShape.circle ? null : round(d.borderRadius?.resolve(TextDirection.ltr) ?? BorderRadius.zero));
        }
      case RenderPhysicalModel():
        ro.color = color('background-color') ?? ro.color;
        if (has(corners)) ro.borderRadius = round(ro.borderRadius ?? BorderRadius.zero);
      case RenderPhysicalShape():
        ro.color = color('background-color') ?? ro.color;
        final CustomClipper<Path>? clipper = ro.clipper;
        if (has(corners) && clipper is ShapeBorderClipper) {
          final ShapeBorder shape = clipper.shape;
          final BorderRadius was = shape is RoundedRectangleBorder ? shape.borderRadius.resolve(TextDirection.ltr) : BorderRadius.circular(9999);
          ro.clipper = ShapeBorderClipper(shape: RoundedRectangleBorder(borderRadius: round(was)), textDirection: clipper.textDirection);
        }
      case RenderClipRRect():
        if (has(corners)) ro.borderRadius = round(ro.borderRadius.resolve(TextDirection.ltr));
      case RenderOpacity():
        ro.opacity = (size('opacity') ?? ro.opacity).clamp(0, 1);
      case RenderConstrainedBox():
        final BoxConstraints c = ro.additionalConstraints;
        final (double? w, double? h) = (size('width'), size('height'));
        ro.additionalConstraints = c.copyWith(
          minWidth: w ?? size('min-width'),
          maxWidth: w ?? size('max-width'),
          minHeight: h ?? size('min-height'),
          maxHeight: h ?? size('max-height'),
        );
      case RenderImage():
        ro.width = size('width') ?? ro.width;
        ro.height = size('height') ?? ro.height;
      case RenderParagraph():
        final TextStyle was = _styleOf(ro.text) ?? const TextStyle();
        final double letters = size('font-size') ?? was.fontSize ?? 14;
        final double? line = size('line-height');
        final double? weight = size('font-weight');
        final TextStyle now = was.copyWith(
          fontSize: letters,
          color: color('color'),
          fontWeight: weight == null ? null : FontWeight.values.firstWhere((FontWeight w) => w.value >= weight, orElse: () => FontWeight.w900),
          height: line == null ? null : line / letters,
          letterSpacing: size('letter-spacing'),
          fontStyle: switch (left.remove('font-style')) {
            'italic' => FontStyle.italic,
            'normal' => FontStyle.normal,
            _ => null,
          },
          decoration: switch (left.remove('text-decoration-line')) {
            'underline' => TextDecoration.underline,
            'line-through' => TextDecoration.lineThrough,
            'none' => TextDecoration.none,
            _ => null,
          },
        );
        final Object? align = left.remove('text-align');
        for (final TextAlign one in TextAlign.values) {
          if (one.name == align) ro.textAlign = one;
        }
        if (now != was) ro.text = _styled(ro.text, now);
      default:
        if (e.widget is ColoredBox) {
          final Color? back = color('background-color');
          if (back != null) (ro as dynamic).color = back;
        }
    }
  }

  /// The text of a widget may lie in others that have no words themselves.
  InlineSpan _styled(InlineSpan span, TextStyle style) {
    if (span is! TextSpan) return span;
    if (span.text == null && (span.children?.length ?? 0) == 1) return _styled(span.children!.first, style);
    return TextSpan(text: span.text, children: span.children, style: style, recognizer: span.recognizer, semanticsLabel: span.semanticsLabel);
  }

  /// The frame of a container is in its padding, and stays there.
  EdgeInsets _padded(EdgeInsets was, double? Function(String) size, RenderObjectElement e) {
    EdgeInsets frame = EdgeInsets.zero;
    e.visitAncestorElements((Element up) {
      if (up.widget case final Container box) frame = box.decoration?.padding.resolve(TextDirection.ltr) ?? frame;
      return up.widget is! Container && up is! ComponentElement;
    });
    double side(String name, double was, double frame) => switch (size(name)) {
      final double n => n + frame,
      _ => was,
    };
    return EdgeInsets.fromLTRB(side('padding-left', was.left, frame.left), side('padding-top', was.top, frame.top), side('padding-right', was.right, frame.right), side('padding-bottom', was.bottom, frame.bottom));
  }

  // --- Colours ---------------------------------------------------------------------------------------------------------------------

  /// The colours of the theme, by their names.
  void _paint(Widget theme) {
    _hasTheme = true;
    final dynamic scheme;
    try {
      scheme = (theme as dynamic).data.colorScheme;
    } catch (_) {
      return;
    }
    if (scheme == _theme) return;
    _theme = scheme;
    final Map<String, Color Function(dynamic)> roles = {
      'primary': (dynamic s) => s.primary as Color,
      'onPrimary': (dynamic s) => s.onPrimary as Color,
      'primaryContainer': (dynamic s) => s.primaryContainer as Color,
      'onPrimaryContainer': (dynamic s) => s.onPrimaryContainer as Color,
      'secondary': (dynamic s) => s.secondary as Color,
      'onSecondary': (dynamic s) => s.onSecondary as Color,
      'secondaryContainer': (dynamic s) => s.secondaryContainer as Color,
      'onSecondaryContainer': (dynamic s) => s.onSecondaryContainer as Color,
      'tertiary': (dynamic s) => s.tertiary as Color,
      'onTertiary': (dynamic s) => s.onTertiary as Color,
      'tertiaryContainer': (dynamic s) => s.tertiaryContainer as Color,
      'onTertiaryContainer': (dynamic s) => s.onTertiaryContainer as Color,
      'surface': (dynamic s) => s.surface as Color,
      'onSurface': (dynamic s) => s.onSurface as Color,
      'onSurfaceVariant': (dynamic s) => s.onSurfaceVariant as Color,
      'surfaceContainerLowest': (dynamic s) => s.surfaceContainerLowest as Color,
      'surfaceContainerLow': (dynamic s) => s.surfaceContainerLow as Color,
      'surfaceContainer': (dynamic s) => s.surfaceContainer as Color,
      'surfaceContainerHigh': (dynamic s) => s.surfaceContainerHigh as Color,
      'surfaceContainerHighest': (dynamic s) => s.surfaceContainerHighest as Color,
      'outline': (dynamic s) => s.outline as Color,
      'outlineVariant': (dynamic s) => s.outlineVariant as Color,
      'error': (dynamic s) => s.error as Color,
      'onError': (dynamic s) => s.onError as Color,
      'errorContainer': (dynamic s) => s.errorContainer as Color,
      'onErrorContainer': (dynamic s) => s.onErrorContainer as Color,
      'inverseSurface': (dynamic s) => s.inverseSurface as Color,
      'onInverseSurface': (dynamic s) => s.onInverseSurface as Color,
      'inversePrimary': (dynamic s) => s.inversePrimary as Color,
    };
    final Map<String, String> found = {};
    for (final MapEntry(key: String name, value: Color Function(dynamic) read) in roles.entries) {
      try {
        found[name] = _css(read(scheme));
      } catch (_) {
        // An older Flutter does not have it.
      }
    }
    _mirror?.theme(jsonEncode(found).toJS);
  }
}
