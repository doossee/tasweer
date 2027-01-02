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
import 'package:flutter/services.dart' show FontLoader;
import 'package:flutter/widgets.dart';

import 'place.dart';
import 'samples.dart';
import 'shell.dart';
import 'told.dart';

@JS('tasweerMirror')
external _Mirror? get _mirror;

extension type _Mirror._(JSObject _) implements JSObject {
  external void show(JSString boxes, JSNumber version);
  external void theme(JSString colors);
  external void address(JSString path);
  external void fault(JSString? message);
  external void failed(String text, String stack, bool isEnd);
  external void said(String line);
  external void sampled(JSString news);
  external set app(JSObject app);
  external bool? get isDark;
}

/// The theme that an app shows, out of all that there are for that. What it says itself is for as long as the panel with all of its colours is not open.
T tasweerMode<T>(T own, List<T> all) => switch (_mirror?.isDark) {
  null => own,
  final bool isDark => all[isDark ? 2 : 1],
};

@JSExport()
class _App {
  void go(String path) => _address.open(path);
  void scroll(int key, double left, double top) => _look.scroll(key, left, top);
  void say(int key, String? text) => _look.say(key, text);
  void wear(int key, String? look) => _look.wear(key, look);
  void draw(int key, String? glyph) => _look.draw(key, glyph);
  String room(int key) => _look.room(key);
  String? told(int key, String made) => _look.told(key, made);
  String leave(int key) => _look.leave(key).name;
  void close(int key) => _look.close(key);
  void forget() => _look.forget();
  void turn() => _look.turn();
  void sample(String? wanted) => _look.samples.show(wanted);
  String seen() => _look.seen();

  /// Letters that have come since the app began. It asks only then which ones there are.
  void letters(String family, JSArray<JSArrayBuffer> files) {
    final FontLoader loader = FontLoader(family);
    for (final JSArrayBuffer file in files.toDart) {
      loader.addFont(Future<ByteData>.value(file.toDart.asByteData()));
    }
    unawaited(loader.load());
  }
}

/// What becomes of a menu when a person goes on beside it.
enum _Left { nothing, closed, pressed }

final _look = _Look();
final _address = _Address();

/// How to read the colours and styles that an app adds to its theme, by the names of the classes.
typedef Added = Map<String, Map<String, Object? Function(dynamic)>>;

/// How to get those of them that the app does not keep in the theme of Flutter: `Palette.of(context)`.
typedef Given = Map<String, Object? Function(BuildContext)>;

/// Makes the widget of a drawing anew, with the one at another address.
typedef Drawn = Widget Function(dynamic was, String address);

/// Makes what Material has around a field to write in: all of it anew with another decoration, or a form with such corners and such a line. `all` is what
/// the theme says of every field.
typedef Fielded = ({Widget Function(dynamic was, dynamic decoration, dynamic style, dynamic align) made, Object Function(dynamic round, dynamic side) form, Object Function(BuildContext context) all});

/// Begins before the app does. [version] tells which code runs, [home] is the folder that it is in, and [phone] is what the app is used on.
/// An app may count its sizes in something that grows with the screen, and [units] tell how many pixels one of each is. What it adds to its theme is read by [added], and [given] is there for
/// what it keeps beside that. [sampled] is what the code for the samples of a component has.
/// Drawings of lines come with a package, and [drawn] is there when the app has that. So is [fielded] when it has fields of Material.
void begin(int Function() version, String home, {required TargetPlatform phone, bool isOnlyThere = false, required Made Function() sampled, Map<String, num Function()> units = const {}, Added Function()? added, Given Function()? given, Drawn? drawn, Fielded? fielded}) {
  _look
    ..version = version
    ..home = home
    ..samples = Samples(sampled, version)
    ..units = units
    ..added = added
    ..given = given
    ..drawn = drawn
    ..fielded = fielded;
  WidgetsApp.debugAllowBannerOverride = false;
  // An app that has an opinion about its addresses goes on with that.
  ui_web.debugDefaultUrlStrategyOverride = _address;
  _mirror?.app = createJSInteropWrapper(_App());
  final FlutterExceptionHandler? before = FlutterError.onError;
  FlutterError.onError = (FlutterErrorDetails details) {
    if (_look.samples.owns(details)) return;
    _look.failed(details);
    before?.call(details);
  };
  final _Hand hand = _Hand(phone, isOnlyThere)..look();
  // The app makes its own binding, and it may take its time before that.
  Timer.periodic(const Duration(milliseconds: 20), (Timer timer) {
    final SchedulerBinding binding;
    try {
      binding = SchedulerBinding.instance;
    } catch (_) {
      return;
    }
    timer.cancel();
    WidgetsBinding.instance.addObserver(hand);
    binding.addPersistentFrameCallback((_) {
      _look
        ..arrive()
        ..later();
    });
    _look.later();
  });
}

/// Runs the app. Until there is something of it to see, the page hears of what it stumbles over and what it writes down: many an app keeps its errors to itself.
void run(dynamic Function() main) {
  final _Mirror? page = _mirror;
  void tell(Object error, StackTrace stack, {bool isEnd = false}) {
    String said;
    try {
      said = '$error';
    } catch (_) {
      said = '${error.runtimeType}';
    }
    page?.failed(said, '$stack', isEnd);
  }

  runZoned<void>(
    () {
      try {
        final dynamic done = main();
        if (done is! Future) return;
        done.then<void>((_) {}, onError: (Object error, StackTrace stack) {
          tell(error, stack, isEnd: true);
          Error.throwWithStackTrace(error, stack);
        });
      } catch (error, stack) {
        tell(error, stack, isEnd: true);
        rethrow;
      }
    },
    zoneSpecification: ZoneSpecification(
      fork: (Zone self, ZoneDelegate parent, Zone zone, ZoneSpecification? how, Map<Object?, Object?>? values) {
        final HandleUncaughtErrorHandler? keeps = how?.handleUncaughtError;
        if (keeps == null) return parent.fork(zone, how, values);
        return parent.fork(
          zone,
          ZoneSpecification.from(
            how!,
            handleUncaughtError: (Zone self, ZoneDelegate parent, Zone zone, Object error, StackTrace stack) {
              tell(error, stack);
              keeps(self, parent, zone, error, stack);
            },
          ),
          values,
        );
      },
      print: (Zone self, ZoneDelegate parent, Zone zone, String line) {
        page?.said(line);
        parent.print(zone, line);
      },
    ),
  );
}

/// What is as narrow as a phone or a tablet shows the app the way it is there: larger buttons, no scrollbars, other ways from page to page.
class _Hand with WidgetsBindingObserver {
  _Hand(this.phone, this.isOnlyThere);
  final TargetPlatform phone;
  final bool isOnlyThere;
  static const double _most = 900;

  bool look() {
    final ui.FlutterView? view = ui.PlatformDispatcher.instance.implicitView;
    final double width = view == null ? 0 : view.physicalSize.width / view.devicePixelRatio;
    // An app that has decided this for itself knows better.
    final TargetPlatform? own = debugDefaultTargetPlatformOverride;
    if (width == 0 || (own != null && own != _last)) return false;
    final TargetPlatform? next = isOnlyThere || width < _most ? phone : null;
    if (next == own) return false;
    debugDefaultTargetPlatformOverride = _last = next;
    return true;
  }

  TargetPlatform? _last;

  @override
  void didChangeMetrics() {
    if (look()) WidgetsBinding.instance.reassembleApplication();
  }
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
  _Box(this.key, this.parent, this.kind, this.rect, this.element, this.outer);
  final int key;
  final int parent;
  String kind;
  Rect rect;

  /// What it is seen by: its words, or the first thing that is drawn of it.
  Element element;

  /// The outermost thing that is drawn of it. That one stands among the others.
  final RenderObjectElement? outer;
  final List<String> made = [];
  Map<String, String> css = {};

  /// What draws it, the outer ones first.
  final List<RenderObjectElement> parts = [];

  /// The container that it is, if it is one.
  Element? container;

  /// Nothing of it can be seen so far, so what comes next in it is what it looks like.
  bool isBare = false;
  String? text;

  /// Which letter an icon is, and of which font: `59470 MaterialIcons`.
  String? glyph;

  /// Where the app has a picture from, `/assets/assets/images/honey.png`, and the widget that shows it.
  String? picture;
  Element? shown;
  List<num>? scroll;

  /// The room outside of it, and what keeps that.
  EdgeInsets? margin;
  RenderObjectElement? keeper;

  /// What keeps the room inside of it.
  RenderObjectElement? room;

  /// What the words and the icons in it have their look from when they are told none: `DefaultTextStyle` and `IconTheme`.
  Element? letters;
  Element? icons;

  /// The look that such words have.
  Map<String, String> around = const {};

  /// A field to write in: what is around it, what paints its ground and its frame, and what is written there.
  Element? field;
  RenderObjectElement? ground;
  RenderObjectElement? written;

  /// The window over the page that it is in, or 0. The code that has opened that is not asked again.
  int over = 0;

  /// The way to a piece of a text from the outermost one, `[0, 2]`, and the lines that it goes over.
  List<int>? way;
  List<Rect> lines = const [];

  Container? get _container => container?.widget as Container?;

  /// Whether it has another width, or another height, when it asks for that. Something around it may have decided already.
  int get _fixed {
    final RenderObject? ro = outer?.renderObject;
    if (ro is! RenderBox || !ro.hasSize) return 3;
    final BoxConstraints around = _shells[ro]?.around ?? ro.constraints;
    return (around.hasTightWidth ? 1 : 0) + (around.hasTightHeight ? 2 : 0);
  }

  List<Object?> toJson() => [
    key,
    parent,
    kind,
    [for (final double n in [rect.left, rect.top, rect.width, rect.height]) _short(n)],
    made,
    {...around, ...css}.entries.map((MapEntry<String, String> e) => '${e.key}:${e.value}').join(';'),
    text,
    scroll,
    if (margin case final EdgeInsets m) [_short(m.top), _short(m.right), _short(m.bottom), _short(m.left)] else null,
    _fixed,
    over,
    glyph,
    picture,
    if (way != null) [for (final Rect line in lines) [for (final double n in [line.left, line.top, line.width, line.height]) _short(n)]] else null,
  ];
}

/// Where the walk is.
class _Way {
  const _Way({this.box, this.render, this.matrix, this.waiting = const [], this.holder, this.keeper, this.isField = false, this.isIcon = false, this.picture, this.shown, this.isVeil = false, this.over = 0, this.isAlone = false, this.container});
  final _Box? box;
  final RenderObject? render;
  final Matrix4? matrix;

  /// Widgets of the project that have drawn nothing themselves so far, and the first of them.
  final List<String> waiting;
  final Element? holder;

  /// What keeps the margin of the box that comes next.
  final RenderObjectElement? keeper;
  final bool isField;
  final bool isIcon;

  /// The address of a picture that a package draws in a way of its own, or nothing when it has none.
  final String? picture;

  /// The widget of a picture that this is in.
  final Element? shown;

  /// What a window over the page darkens it with. A press there is not one on the page.
  final bool isVeil;

  /// The window, the menu or the message over the page that this is in, or 0.
  final int over;

  /// Since the box began, everything has held only one thing.
  final bool isAlone;
  final Element? container;

  _Way at(RenderObject render, Matrix4? matrix, {RenderObjectElement? keeper}) => _Way(
    box: box,
    render: render,
    matrix: matrix,
    waiting: waiting,
    holder: holder,
    keeper: keeper ?? this.keeper,
    isField: isField,
    isIcon: isIcon,
    picture: picture,
    shown: shown,
    isVeil: isVeil,
    over: over,
    isAlone: isAlone && _holdsOne(render),
    container: waiting.isEmpty ? null : container,
  );
  _Way into(_Box box, RenderObject? render, Matrix4? matrix) => _Way(box: box, render: render, matrix: matrix, isField: isField, shown: shown, over: over, isAlone: render != null && _holdsOne(render));
  _Way with_({String? place, Element? holder, bool? isField, bool? isIcon, String? picture, Element? shown, bool? isVeil, int? over, Element? container}) => _Way(
    box: box,
    render: render,
    matrix: matrix,
    waiting: place == null ? waiting : [...waiting, place],
    holder: this.holder ?? holder,
    keeper: keeper,
    isField: isField ?? this.isField,
    isIcon: isIcon ?? this.isIcon,
    picture: picture ?? this.picture,
    shown: shown ?? this.shown,
    isVeil: isVeil ?? this.isVeil,
    over: over ?? this.over,
    isAlone: isAlone,
    container: container ?? this.container,
  );

  /// The box that all of this is in, side by side with nothing.
  _Box? get whole => isAlone && waiting.isEmpty ? box : null;

  static bool _holdsOne(RenderObject ro) => ro is RenderObjectWithChildMixin<RenderObject>;
}

/// A look that is tried on, and what the box was like before.
class _Tried {
  _Tried(_Box box)
    : css = {...box.css},
      margin = box.margin,
      picture = box.picture,
      parts = [...box.parts],
      outer = box.outer,
      keeper = box.keeper,
      room = box.room,
      container = box.container,
      shown = box.shown,
      letters = _Double.of(box.letters),
      icons = _Double.of(box.icons),
      field = _Double.of(box.field),
      ground = box.ground,
      written = box.written,
      around = box.around,
      element = box.element,
      way = box.way,
      isIcon = box.kind == 'svg';
  final Map<String, String> css;
  final EdgeInsets? margin;
  final String? picture;
  final List<RenderObjectElement> parts;
  final RenderObjectElement? outer;
  final RenderObjectElement? keeper;
  final RenderObjectElement? room;
  final Element? container;
  final Element? shown;
  final _Double? letters;
  final _Double? icons;
  final _Double? field;
  final RenderObjectElement? ground;
  final RenderObjectElement? written;
  final Map<String, String> around;
  final Element element;
  final List<int>? way;
  final bool isIcon;
  Map<String, Object?> look = const {};

  /// The container as the code has it, and the one that stands there for it now.
  Container? own;
  Container? worn;

  /// The same for the widget of a picture, with the address of the one that it shows for now.
  Widget? ownPicture;
  Widget? wornPicture;
  String? address;

  /// A box around it that the code does not have yet.
  Shell? shell;

  /// What stands among the others. A container is another one inside with every look.
  Element? get top => container ?? outer;

  /// What is going to have a share of a row: that, or something around it that is a part of the same block.
  Element? sharer;
}

/// The boxes that are only tried on, by the render boxes that answer for them.
final Expando<Shell> _shells = Expando('tasweer');

/// A widget of the app, and another one that stands there for it while a look is tried on.
class _Double {
  _Double._(this.element);
  static _Double? of(Element? element) => element == null ? null : _Double._(element);
  final Element element;
  Widget? own;
  Widget? worn;
}

/// Paints the frame of a shape that is tried on.
class _Edge extends CustomPainter {
  _Edge(this.shape, this.direction);
  final ShapeBorder shape;
  final TextDirection? direction;

  @override
  void paint(Canvas canvas, Size size) => shape.paint(canvas, Offset.zero & size, textDirection: direction);

  @override
  bool shouldRepaint(_Edge before) => before.shape != shape || before.direction != direction;
}

/// What is taken out of a look, piece by piece.
class _Rest {
  _Rest(Map<String, Object?> look) : _left = {...look};
  final Map<String, Object?> _left;

  bool get isEmpty => _left.isEmpty;
  bool has(Iterable<String> names) => names.any(_left.containsKey);
  double? size(String name) => _left[name] is num ? (_left.remove(name)! as num).toDouble() : null;
  String? word(String name) => _left.remove(name)?.toString();

  /// `url("/a.png")`
  String? url(String name) => RegExp(r'url\("((?:[^"\\]|\\.)*)"\)').firstMatch(word(name) ?? '')?[1]?.replaceAllMapped(RegExp(r'\\(.)'), (Match m) => m[1]!);

  /// Where a picture is held, or where something stands, `50% 20%`.
  Alignment? spot(String name) {
    final List<double> at = [for (final RegExpMatch m in RegExp(r'(-?[\d.]+)%').allMatches(word(name) ?? '')) double.parse(m[1]!)];
    return at.length == 2 ? Alignment(at[0] / 50 - 1, at[1] / 50 - 1) : null;
  }

  Color? color(String name) => _colorOf(_left.remove(name));

  /// The four sides of something, each of them with what it was.
  EdgeInsets sides(String name, EdgeInsets was) => EdgeInsets.fromLTRB(size('$name-left') ?? was.left, size('$name-top') ?? was.top, size('$name-right') ?? was.right, size('$name-bottom') ?? was.bottom);
  BorderRadius corners(BorderRadius was, [List<String> names = _corners]) => BorderRadius.only(
    topLeft: Radius.circular(size(names[0]) ?? was.topLeft.x),
    topRight: Radius.circular(size(names[1]) ?? was.topRight.x),
    bottomRight: Radius.circular(size(names[2]) ?? was.bottomRight.x),
    bottomLeft: Radius.circular(size(names[3]) ?? was.bottomLeft.x),
  );
  BoxConstraints room(BoxConstraints was) {
    final (double? w, double? h) = (size('width'), size('height'));
    return BoxConstraints(
      minWidth: w ?? size('min-width') ?? was.minWidth,
      maxWidth: w ?? size('max-width') ?? was.maxWidth,
      minHeight: h ?? size('min-height') ?? was.minHeight,
      maxHeight: h ?? size('max-height') ?? was.maxHeight,
    );
  }

  /// `rgba(0, 0, 0, 0.2) 0px 2px 1px -1px, …`
  List<BoxShadow>? shadows() {
    final String? said = word('box-shadow');
    if (said == null) return null;
    return [
      for (final RegExpMatch m in RegExp(r'rgba?\(([^)]+)\) (-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px (-?[\d.]+)px').allMatches(said))
        BoxShadow(
          color: _colorOf([for (final (int i, String n) in m[1]!.split(',').indexed) i < 3 ? num.parse(n) : num.parse(n) * 255, if (m[1]!.split(',').length < 4) 255])!,
          offset: Offset(double.parse(m[2]!), double.parse(m[3]!)),
          blurRadius: double.parse(m[4]!),
          spreadRadius: double.parse(m[5]!),
        ),
    ];
  }

  static Color? _colorOf(Object? c) => c is List<Object?> ? Color.fromARGB((c[3]! as num).round(), (c[0]! as num).round(), (c[1]! as num).round(), (c[2]! as num).round()) : null;
}

const List<String> _ofLetters = ['font-size', 'color', 'font-family', 'font-weight', 'line-height', 'letter-spacing', 'font-style', 'text-decoration-line', 'text-align'];
const List<String> _corners = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];
const List<String> _cuts = ['clip-top-left-radius', 'clip-top-right-radius', 'clip-bottom-right-radius', 'clip-bottom-left-radius'];
List<String> _sidesOf(String name) => ['$name-top', '$name-right', '$name-bottom', '$name-left'];

double _short(double n) => (n * 100).round() / 100;
String _px(double n) => '${_short(n)}px';
String _css(Color c) => 'rgba(${(c.r * 255).round()}, ${(c.g * 255).round()}, ${(c.b * 255).round()}, ${(c.a * 1000).round() / 1000})';
String _four(double top, double right, double bottom, double left) => '${_px(top)} ${_px(right)} ${_px(bottom)} ${_px(left)}';

class _Look {
  late int Function() version;
  late String home;
  late Samples samples;
  Map<String, num Function()> units = const {};
  Added Function()? added;
  Given Function()? given;
  Drawn? drawn;
  Fielded? fielded;
  String _measured = '{}';
  Timer? _resized;

  final Expando<int> _keys = Expando('tasweer');
  final Expando<String> _made = Expando('tasweer');
  final Map<String, String?> _files = {};
  final Map<Type, String> _names = {};
  final Map<int, _Tried> _tried = {};
  final Map<int, String> _said = {};
  final Map<int, String> _drawn = {};
  final Stopwatch _clock = Stopwatch()..start();
  Map<int, _Box> _boxes = {};
  int _count = 0;

  /// What Material paints for others, on its own ground: `Ink`, and the waves of a press.
  final List<RenderObject> _inks = [];

  /// What lies under an open menu, and how many boxes are under it. A menu that hangs on a button has a panel instead.
  (Element, int)? _menu;
  Element? _panel;

  /// What is open over the page, by the keys that the page knows it by.
  final Map<int, Element> _over = {};
  int _code = -1;
  Timer? _timer;
  int _rest = 0;
  bool _hasTheme = false;

  /// The page that is seen, and its first widget of the project: it knows all that the app keeps for its pages.
  bool _isPaged = false;
  Element? _page;
  List<Object?> _asked = const [];
  int _askedAt = 0;
  Object? _theme;
  Map<String, String>? _beside;
  Map<Object?, Object?> _parts = const {};
  int _painted = 0;
  String? _saidOfTheme;
  String? _saidOfPlain;
  String? _saidOfPage;
  Object? _letterTheme;
  String? _fault;
  String? _told;
  /// The number of the code that the fault is of, and of the first that this page has shown.
  int? _faultIn;
  int? _begun;

  /// Buttons, cards and themes go from one look to another little by little. After an edit that would show the old look once more, and a person has chosen the new one already.
  void arrive() {
    final int now = version();
    if (now != _arrived) {
      _leftToEnd = _arrived == null ? 0 : 3;
      _arrived = now;
    }
    if (_leftToEnd == 0) return;
    // The app may draw a frame of its own before the one that brings the new code.
    _leftToEnd--;
    SchedulerBinding.instance.addPostFrameCallback((_) => _end(WidgetsBinding.instance.rootElement!));
  }

  int? _arrived;
  int _leftToEnd = 0;

  void _end(Element e) {
    if (e is StatefulElement && e.state is ImplicitlyAnimatedWidgetState) {
      // ignore: invalid_use_of_protected_member
      final AnimationController way = (e.state as ImplicitlyAnimatedWidgetState).controller;
      if (way.isAnimating) way.value = way.upperBound;
    }
    if (e is RenderObjectElement) _still(e.renderObject);
    e.visitChildElements(_end);
  }

  /// The frame of a field has a way of its own from one form to another.
  static void _still(RenderObject ro) {
    final CustomPainter? painter = ro is RenderCustomPaint ? ro.foregroundPainter : null;
    if (painter.runtimeType.toString() != '_InputBorderPainter') return;
    final Object way = ((painter as dynamic).borderAnimation as CurvedAnimation).parent;
    if (way is AnimationController && way.isAnimating) way.value = way.upperBound;
  }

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
      _begun ??= code;
      // The new code may have failed already when it was drawn for the first time.
      if (_faultIn != code) _fault = null;
      // What was tried on is in the code now, or it is nowhere. Of words the page knows.
      if (_tried.isNotEmpty || _drawn.isNotEmpty) {
        [..._tried.keys].forEach(_undress);
        [..._drawn.keys].forEach(_undraw);
        return SchedulerBinding.instance.ensureVisualUpdate();
      }
    }
    // A widget that was made anew in the meantime has its own look back.
    _tried.values.forEach(_put);
    _said.forEach(_write);
    _drawn.forEach(_redraw);
    final Map<int, _Box> last = _boxes;
    _boxes = {};
    _hasTheme = _isPaged = false;
    _page = null;
    _menu = _panel = null;
    _over.clear();
    _inks.clear();
    try {
      samples.settle(root);
      _visit(root, const _Way());
      _askPage();
      _followInk(last);
      _said.removeWhere((int key, String text) => !_boxes.containsKey(key));
      page.show(jsonEncode([..._boxes.values]).toJS, code.toJS);
      if (samples.news() case final String news) page.sampled(news.toJS);
    } catch (error, stack) {
      // The app is in the middle of something, and the next frame tells the rest.
      _boxes = last;
      debugPrint('Tasweer: $error\n$stack');
    }
    if (_fault != _told) page.fault((_told = _fault)?.toJS);
    _measure(page);
    final int now = _clock.elapsedMilliseconds;
    _rest = now + math.max(40, (now - from) * 4);
  }

  /// Flutter paints the ink again where something has been scrolled. When a picture has come and moved all that is under it, the ink stays where that was.
  void _followInk(Map<int, _Box> last) {
    final bool hasMoved = _boxes.values.any((_Box box) => last[box.key] != null && last[box.key]!.rect != box.rect);
    if (!hasMoved) return;
    for (final RenderObject ro in _inks) {
      if (ro.attached) ro.markNeedsPaint();
    }
  }

  /// Another screen makes other sizes of the same numbers.
  void _measure(_Mirror page) {
    final Map<String, String> found = {};
    for (final MapEntry(key: String name, value: num Function() read) in units.entries) {
      try {
        final double n = read().toDouble();
        if (n.isFinite && n > 0) found['--tasweer-unit-$name'] = '${(n * 100000).round() / 100000}';
      } catch (_) {
        // The app has not said yet which screen it was drawn for.
      }
    }
    final String said = jsonEncode(found);
    if (said == _measured) return;
    // What was built for another screen still has the sizes of that one.
    if (_measured != '{}') {
      _resized?.cancel();
      _resized = Timer(const Duration(milliseconds: 200), WidgetsBinding.instance.reassembleApplication);
    }
    page.theme((_measured = said).toJS);
  }

  /// Something has failed while the app was drawn. What sticks out by some pixels is only a flaw, and other errors do not harm the page.
  void failed(FlutterErrorDetails details) {
    final String said = details.exceptionAsString();
    if (said.contains('overflowed by')) return;
    // An assertion says first where it stands, then what it asks for, and why in the end.
    final List<String> lines = said.trim().split('\n');
    final String line = lines.first.startsWith('Assertion failed') ? lines.map((String line) => line.trim()).join(' ') : lines.first;
    final int code = version();
    final bool isNew = (_failures[line] ??= code) == code && _begun != null && _begun != code;
    final String from = details.library ?? '';
    // What an app does beside its drawing may have failed all the time. Only when it did not before an edit has that to do with the page.
    if (!RegExp(r'^(widgets|rendering) library$').hasMatch(from) && !(isNew && RegExp(r'^(scheduler|animation|foundation) library$').hasMatch(from))) return;
    if (_faultIn != code) _fault = null;
    _faultIn = code;
    _fault ??= line;
  }

  /// Everything that has failed, with the number of the code that it has failed in first.
  final Map<String, int> _failures = {};

  int _keyOf(Object thing) => _keys[thing] ??= ++_count;

  /// What stands around the samples is nothing of the project.
  static const String _around = '/tasweer_bridge/samples.dart';

  /// Where the code of the project has made this widget: `pages/home.dart:12:7`, with the number of the code and its name.
  String? _placeOf(Widget widget) {
    final String? known = _made[widget];
    if (known != null) return known.isEmpty ? null : known;
    final (String, int, int)? at = placeOf(widget);
    final String? file = at == null ? null : _files.putIfAbsent(at.$1, () => at.$1.startsWith(home) && !at.$1.endsWith(_around) ? at.$1.substring(home.length + 1) : null);
    final String place = file == null ? '' : '${version()} $file:${at!.$2}:${at.$3} ${widget.runtimeType}';
    _made[widget] = place;
    return file == null ? null : place;
  }

  /// What the app tells of a block that somebody copies. [made] says which of the widgets that make this box it is, whatever code has made that.
  String? told(int key, String made) {
    final _Box? box = _boxes[key];
    if (box == null || !box.element.mounted) return null;
    String whereOf(String place) => place.substring(place.indexOf(' '));
    bool isIt(String? place) => place != null && whereOf(place) == whereOf(made);
    String? tell(Element e, [InlineSpan? piece]) => Teller(e, placeOf: _placeOf, placeOfPiece: _placeOfPiece).tell(piece);
    final InlineSpan? text = box.way == null ? null : _piecesOf(box.element);
    if (text != null) {
      final InlineSpan piece = _spanAt(text, box.way!);
      if (isIt(_placeOfPiece(piece))) return tell(box.element, piece);
    }
    Element? found;
    bool look(Element e) {
      if (isIt(_placeOf(e.widget))) found = e;
      return found == null;
    }

    if (look(box.element)) box.element.visitAncestorElements(look);
    return found == null ? null : tell(found!);
  }

  void _visit(Element e, _Way way) {
    final Widget widget = e.widget;
    if (_isHidden(e) || widget is SampleNote || (e is RenderObjectElement && _isLost(e.renderObject))) return;
    final String? place = switch (widget) {
      SampleSheet() => 'sheet',
      SampleCell() => 'cell ${widget.id}',
      _ => _placeOf(widget),
    };
    _Way next = way;
    if (place != null) next = next.with_(place: place, holder: e);
    if (place != null && _isPaged) _page ??= e;
    if (widget is Container) next = next.with_(container: e);
    if (widget is Icon) next = next.with_(isIcon: true);
    if (widget is Image) next = next.with_(shown: e);
    if (widget is ModalBarrier) {
      if (widget.color != null) next = next.with_(isVeil: true);
      _menu = widget.dismissible && widget.color == null ? (e, _boxes.length) : null;
    }
    // A drawer that is open has a veil of its own under it.
    if (widget is BlockSemantics && widget.blocking && !_isMadeBy<ModalBarrier>(e)) next = next.with_(isVeil: true);
    if (e is RenderObjectElement) next = _draw(e, next);
    if (widget is EditableText) next = next.with_(isField: true);
    if (widget is ErrorWidget) _fault ??= widget.message.split('\n').first;
    if (e is StatefulElement && e.state is ScrollableState && !next.isField) next = _scrolled(e, e.state as ScrollableState, next) ?? next;
    // None of them is a part of Flutter that this can name: an app may do without Material.
    final String name = _names[widget.runtimeType] ??= widget.runtimeType.toString();
    if (name.startsWith('_ModalScope<')) _isPaged = true;
    if (name == 'SnackBar' || (name.startsWith('_ModalScope<') && (widget as dynamic).route is PopupRoute)) {
      final int key = _keyOf(e);
      _over[key] = e;
      next = next.with_(over: key);
    }
    if (!_hasTheme && name == 'Theme') _paint(widget);
    if (!_hasTheme && name == 'CupertinoTheme') _paintPlain(widget);
    if (widget is DefaultTextStyle) _surround(next.whole, e, widget);
    if (widget is IconTheme) next.whole?.icons = e;
    if (name == 'InputDecorator') next.whole?.field = e;
    if (name == '_Decorator' || name == '_BorderContainer') _field(next.box, e, name);
    if (name == '_InkFeatures' && e is RenderObjectElement) _inks.add(e.renderObject);
    if (name == 'SvgPicture') next = next.with_(picture: _addressOf((widget as dynamic).bytesLoader) ?? '', shown: e);
    if (name == 'VectorGraphic') next = next.with_(picture: next.picture ?? _addressOf((widget as dynamic).loader) ?? '');
    if (name == '_MenuPanel') _panel = e;
    if (widget is RichText && identical(next.box?.element, e) && next.box!.kind == 'span' && _isInPieces(widget.text)) return _visitPieces(e as RenderObjectElement, next);
    _asFarAs(() => e.debugVisitOnstageChildren((Element child) => _asFarAs(() => _visit(child, next))));
  }

  /// What the app has failed to lay out cannot say where it is, and all else on the page can. Without a failure the app is only in the middle of something.
  void _asFarAs(void Function() goes) {
    try {
      goes();
    } catch (_) {
      if (_fault == null) rethrow;
    }
  }

  bool _isMadeBy<T extends Widget>(Element e) {
    bool isMade = false;
    e.visitAncestorElements((Element up) {
      isMade = up.widget is T;
      return false;
    });
    return isMade;
  }

  /// What cannot be seen at all is not on the page: the hint of a field under its label, or the other side of two that fade into each other.
  bool _isHidden(Element e) {
    if (e.widget case Visibility(visible: false, maintainState: true)) return true;
    return switch (e is RenderObjectElement ? e.renderObject : null) {
      RenderOpacity(:final double opacity) || RenderSliverOpacity(:final double opacity) => opacity == 0,
      RenderAnimatedOpacityMixin(:final Animation<double> opacity) => opacity.value == 0,
      _ => false,
    };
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
    RenderBox(hasSize: true) => _shells[ro]?.frame ?? Offset.zero & ro.size,
    RenderSliver(geometry: != null) => ro.paintBounds,
    _ => null,
  };

  /// A widget that draws something. The first one after a widget of the project is what that one looks like.
  _Way _draw(RenderObjectElement e, _Way way) {
    final RenderObject ro = e.renderObject;
    final Matrix4? matrix = _matrixOf(ro, way);
    final Rect? room = _roomOf(ro);
    if (matrix == null || room == null) return way.at(ro, matrix);
    final Rect rect = MatrixUtils.transformRect(matrix, room);
    final bool isText = ro is RenderParagraph || ro is RenderEditable;
    final _Box? last = way.box;
    if (ro is RenderEditable && last != null) _writeIn(last, e, ro);
    if (way.waiting.isEmpty && last != null && way.isAlone && last.isBare && (ro is RenderParagraph || ro is RenderImage || _isGround(e, ro))) {
      if (ro is RenderImage) last.shown = way.shown;
      _settle(last, e, ro, rect);
      return way.at(ro, matrix);
    }
    final bool isRoom = way.waiting.isEmpty && _isRoom(ro, last);
    if (way.waiting.isEmpty && (!isText || last?.kind == 'svg') && ro is! RenderImage && !way.isVeil && !isRoom) {
      if (last != null) _dress(last, e, ro, isOwn: false);
      return way.at(ro, matrix);
    }
    // The first padding of a box with a margin is that margin, and the box itself comes after it.
    if (way.keeper == null && ro is RenderPadding && e.widget is Padding && way.container?.widget is Container) {
      if (identical((way.container!.widget as Container).margin, (e.widget as Padding).padding)) return way.at(ro, matrix, keeper: e);
    }
    final String? picture = way.picture;
    final _Box box = _Box(_freeKey(way.holder ?? e, e), last?.key ?? 0, way.isIcon ? 'svg' : (picture != null ? 'img' : _kindOf(ro)), _isGap(ro) ? _across(ro as RenderBox, rect) : rect, e, way.keeper ?? e)
      ..made.addAll(way.waiting)
      ..container = way.container
      ..over = way.over
      ..picture = picture == '' ? null : picture
      ..shown = picture != null || ro is RenderImage ? way.shown : null
      ..isBare = !way.isIcon && picture == null && !isText && _placeOf(e.widget) == null;
    if (way.keeper?.renderObject case final RenderPadding keeper) {
      box
        ..margin = keeper.padding.resolve(keeper.textDirection ?? TextDirection.ltr)
        ..keeper = way.keeper;
    }
    if (_isGround(e, ro) || isRoom) box.isBare = false;
    _boxes[box.key] = box;
    _dress(box, e, ro, isOwn: true);
    if (isRoom) box.css['--tasweer-room'] = '1';
    return way.into(box, ro, matrix);
  }

  /// Whether Flutter could not find a size for it. Then it has no place on the page, and neither has anything in it.
  static bool _isLost(RenderObject ro) => switch (ro) {
    RenderBox() => !ro.hasSize,
    RenderSliver() => ro.geometry == null,
    _ => false,
  };

  /// The same widget has the same key for as long as it is there, whatever draws it.
  int _freeKey(Object holder, Object other) => _boxes.containsKey(_keyOf(holder)) ? _keyOf(other) : _keyOf(holder);

  /// An empty box, that of the package `gap` too.
  static bool _isEmpty(RenderObject ro) => ro is RenderConstrainedBox ? ro.child == null : ro.runtimeType.toString() == 'RenderGap';

  /// `SizedBox(height: 16)` between two others of a column is as wide as nothing, and a hand could not find it.
  bool _isGap(RenderObject ro) => ro is RenderBox && ro.parent is RenderFlex && (ro.size.width == 0 || ro.size.height == 0) && ro.size != Size.zero && _isEmpty(ro);

  /// An empty box that a package has made between the widgets of a row: `16.verticalSpace`. All others say themselves where they come from.
  bool _isRoom(RenderObject ro, _Box? row) {
    if (row == null || ro is! RenderConstrainedBox || ro.child != null) return false;
    // What scrolls makes everything in it as wide as itself.
    return row.scroll != null ? !ro.size.isEmpty : ro.size != Size.zero && ro.parent is RenderFlex && identical(ro.parent, row.element.renderObject);
  }
  Rect _across(RenderBox ro, Rect rect) {
    final RenderFlex row = ro.parent! as RenderFlex;
    final Rect all = MatrixUtils.transformRect(row.getTransformTo(null), Offset.zero & row.size);
    return row.direction == Axis.vertical ? Rect.fromLTRB(all.left, rect.top, all.right, rect.bottom) : Rect.fromLTRB(rect.left, all.top, rect.right, all.bottom);
  }

  /// Whether something can be seen of it all over its place.
  bool _isGround(RenderObjectElement e, RenderObject ro) => switch (ro) {
    RenderDecoratedBox(decoration: BoxDecoration(:final Color? color, :final DecorationImage? image, :final Gradient? gradient, :final BoxBorder? border, :final List<BoxShadow>? boxShadow)) => (color?.a ?? 0) > 0 || image != null || gradient != null || border != null || (boxShadow?.isNotEmpty ?? false),
    RenderDecoratedBox() => true,
    RenderPhysicalModel(:final Color color) || RenderPhysicalShape(:final Color color) => color.a > 0,
    _ => e.widget is ColoredBox && (e.widget as ColoredBox).color.a > 0,
  };

  /// What a widget is seen by takes the place of its box. The room around a card is its margin, and that around a dialog the rest of the window.
  void _settle(_Box box, RenderObjectElement e, RenderObject ro, Rect rect) {
    if (box.room?.renderObject case final RenderPadding padding when box.keeper == null) {
      final EdgeInsets room = padding.padding.resolve(padding.textDirection ?? TextDirection.ltr);
      final Rect inner = room.deflateRect(box.rect);
      if ((inner.topLeft - rect.topLeft).distance < 1 && (inner.bottomRight - rect.bottomRight).distance < 1) {
        box
          ..margin = room
          ..keeper = box.room;
      }
      box
        ..parts.remove(box.room)
        ..room = null
        ..css.remove('padding');
    }
    box
      ..rect = rect
      ..isBare = false;
    if (ro is RenderParagraph || ro is RenderImage) {
      box
        ..kind = _kindOf(ro)
        ..element = e;
    }
    _dress(box, e, ro, isOwn: false);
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
    final _Box box = _Box(_freeKey(way.holder ?? state, state), way.box?.key ?? 0, 'div', rect, e, _firstOf(e))
      ..made.addAll(way.waiting)
      ..container = way.container
      ..over = way.over
      ..css.addAll({'display': 'flex', 'flex-direction': isAcross ? 'row' : 'column'})
      ..scroll = [if (isAcross) ...[at, 0, extent, 0] else ...[0, at, 0, extent]];
    _boxes[box.key] = box;
    _stand(box);
    return way.into(box, way.render, way.matrix);
  }

  /// What draws the outside of a widget.
  RenderObjectElement? _firstOf(Element e) {
    Element? at = e;
    while (at != null && at is! RenderObjectElement) {
      Element? next;
      at.visitChildElements((Element child) => next ??= child);
      at = next;
    }
    return at as RenderObjectElement?;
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
    if (!isOwn && (box.field != null || _isOfAnother(box, ro))) return;
    final Map<String, String> css = box.css;
    void say(String name, String value) => css.putIfAbsent(name, () => value);
    box.parts.add(e);
    if (isOwn) _stand(box);
    switch (ro) {
      case RenderConstrainedBox(additionalConstraints: final BoxConstraints c):
        // Something around it may have the last word.
        bool isMet(double least, double most, double size) => least < size + 0.5 && most > size - 0.5;
        if (!c.hasTightWidth && isMet(c.minWidth, c.maxWidth, box.rect.width)) {
          if (c.minWidth > 0) say('min-width', _px(c.minWidth));
          if (c.hasBoundedWidth) say('max-width', _px(c.maxWidth));
        }
        if (!c.hasTightHeight && isMet(c.minHeight, c.maxHeight, box.rect.height)) {
          if (c.minHeight > 0) say('min-height', _px(c.minHeight));
          if (c.hasBoundedHeight) say('max-height', _px(c.maxHeight));
        }
      case RenderSliverGrid():
        final SliverGridDelegate grid = ro.gridDelegate;
        if (grid is! SliverGridDelegateWithFixedCrossAxisCount) break;
        css['display'] = 'grid';
        say('grid-template-columns', 'repeat(${grid.crossAxisCount}, minmax(0, 1fr))');
        say('column-gap', _px(grid.crossAxisSpacing));
        say('row-gap', _px(grid.mainAxisSpacing));
      case RenderPadding() || RenderSliverPadding():
        final EdgeInsets p = _paddingOf(box, ro);
        // Ready widgets have several of them, and most of those are only there in case.
        if (box.room != null || (p == EdgeInsets.zero && !isOwn)) break;
        box.room = e;
        css['padding'] = _four(p.top, p.right, p.bottom, p.left);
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
        if (!isOwn) break;
        say('--tasweer-place', 'relative');
        say('offset-anchor', _spotOf(ro.alignment.resolve(ro.textDirection ?? TextDirection.ltr)));
      case RenderAligningShiftedBox():
        // Where the words stand in a button is a matter of the button.
        if (!isOwn && !(e.widget is Align && identical((e.widget as Align).alignment, box._container?.alignment))) break;
        say('offset-anchor', _spotOf(ro.alignment.resolve(ro.textDirection ?? TextDirection.ltr)));
      case RenderImage():
        say('object-fit', _fitOf(ro.fit));
        say('object-position', _spotOf(ro.alignment.resolve(ro.textDirection ?? TextDirection.ltr)));
        if (ro.color case final Color color) say('color', _css(color));
        if (box.shown?.widget case Image(:final ImageProvider image)) box.picture ??= _addressOf(image);
      case RenderFittedBox() when box.kind == 'img':
        say('object-fit', _fitOf(ro.fit));
        say('object-position', _spotOf(ro.alignment.resolve(ro.textDirection ?? TextDirection.ltr)));
      case RenderParagraph():
        _letters(box, e, ro, say);
      default:
        if (e.widget case ColoredBox(:final Color color)) say('background-color', _css(color));
        if (box.kind == 'img' && _inkOf(ro) != null) say('color', _css(_inkOf(ro)!));
    }
    // Its own look comes back as soon as the other one is off.
    if (_tried[box.key] case final _Tried tried) {
      box
        ..css = {...tried.css}
        ..margin = tried.margin
        ..picture = tried.picture;
    }
  }

  static const Map<String, BoxFit> _fits = {'cover': BoxFit.cover, 'contain': BoxFit.contain, 'fill': BoxFit.fill, 'none': BoxFit.none, 'scale-down': BoxFit.scaleDown};
  static String _fitOf(BoxFit? fit) => switch (fit) {
    BoxFit.cover => 'cover',
    BoxFit.fill => 'fill',
    BoxFit.none => 'none',
    BoxFit.scaleDown || null => 'scale-down',
    _ => 'contain',
  };

  /// The one colour that a drawing is painted in. What draws it comes from a package, and a filter only tells its colour in words.
  static Color? _inkOf(RenderObject ro) {
    try {
      final RegExpMatch? said = RegExp(r'^ColorFilter\.mode\(Color\(alpha: ([\d.]+), red: ([\d.]+), green: ([\d.]+), blue: ([\d.]+)').firstMatch('${(ro as dynamic).colorFilter}');
      final List<double>? of = said?.groups(const [1, 2, 3, 4]).map((String? n) => double.parse(n!)).toList();
      return of == null ? null : Color.from(alpha: of[0], red: of[1], green: of[2], blue: of[3]);
    } catch (_) {
      return null;
    }
  }

  /// Where a picture is held, or where something stands in a box, in shares of the room that is left.
  static String _spotOf(Alignment at) => '${_short((at.x + 1) * 50)}% ${_short((at.y + 1) * 50)}%';

  /// The address of a picture for the page. What only the app has got in its memory has none.
  String? _addressOf(Object? from) {
    if (from is ResizeImage) return _addressOf(from.imageProvider);
    if (from is AssetImage) return _assetAt(from.keyName);
    if (from is ExactAssetImage) return _assetAt(from.keyName);
    if (from is NetworkImage) return from.url;
    // Packages have classes of their own for this, and most of them use the same words.
    String? ask(Object? Function(dynamic it) read) {
      try {
        return read(from)?.toString();
      } catch (_) {
        return null;
      }
    }

    final String? asset = ask((dynamic it) => it.assetName);
    if (asset == null) return ask((dynamic it) => it.url);
    final String? home = ask((dynamic it) => it.packageName);
    return _assetAt(home == null ? asset : 'packages/$home/$asset');
  }

  static String _assetAt(String key) => '/assets/${Uri.encodeFull(key).replaceAll('#', '%23').replaceAll('?', '%3F')}';

  /// How it stands among the others: with a share of the room that is left, or over them.
  void _stand(_Box box) {
    final Object? data = box.outer?.renderObject.parentData;
    if (data is FlexParentData && (data.flex ?? 0) > 0) box.css['flex'] = '${data.flex} 1 ${data.fit == FlexFit.loose ? 'auto' : '0%'}';
    if (data is StackParentData && data.isPositioned) box.css['--tasweer-place'] = 'absolute';
  }

  /// What is drawn inside of a box, but not all over it, is a look of its own: the switch in a row of settings.
  bool _isOfAnother(_Box box, RenderObject ro) {
    // The lines of a drawing are laid out in its own size, whatever that comes to in the end.
    if (ro is RenderPadding || ro is RenderParagraph || ro is! RenderBox || !ro.hasSize || box.kind == 'img') return false;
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

  EdgeInsets _frameOf(_Box box) => box._container?.decoration?.padding.resolve(TextDirection.ltr) ?? EdgeInsets.zero;

  void _decorate(Decoration decoration, void Function(String, String) say) {
    if (decoration is BoxDecoration) {
      if (decoration.color != null) say('background-color', _css(decoration.color!));
      _back(decoration.image, decoration.gradient, say);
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
      _back(decoration.image, decoration.gradient, say);
      if (decoration.shadows != null) _shade(decoration.shadows!, say);
      _shape(decoration.shape, say);
    }
  }

  /// What is painted behind the things in a box. A picture lies over the colours that go into each other.
  void _back(DecorationImage? image, Gradient? gradient, void Function(String, String) say) {
    final String? address = image == null ? null : _addressOf(image.image);
    if (address != null) {
      say('background-image', 'url("${address.replaceAll(r'\', '%5C').replaceAll('"', '%22')}")');
      say('background-size', switch (image!.fit ?? (image.centerSlice == null ? BoxFit.scaleDown : BoxFit.fill)) {
        BoxFit.cover => 'cover',
        BoxFit.contain => 'contain',
        BoxFit.fill => '100% 100%',
        BoxFit.fitWidth => '100% auto',
        BoxFit.fitHeight => 'auto 100%',
        _ => 'auto',
      });
      say('background-position', _spotOf(image.alignment.resolve(TextDirection.ltr)));
      if (image.repeat == ImageRepeat.noRepeat) say('background-repeat', 'no-repeat');
    } else if (image != null || gradient != null) {
      say('background-image', 'linear-gradient(#0000,#0000)');
    }
  }

  void _letters(_Box box, RenderObjectElement e, RenderParagraph ro, void Function(String, String) say) {
    final InlineSpan span = ro.text;
    final TextStyle? style = _styleOf(span);
    final double size = ro.textScaler.scale(style?.fontSize ?? 14);
    // Others may stand over its own words for now, or another letter over that of an icon.
    final InlineSpan own = e.widget is RichText ? (e.widget as RichText).text : span;
    if (box.kind == 'svg') {
      say('font-size', _px(size));
      if (style?.color != null) say('color', _css(style!.color!));
      box.glyph = _glyphOf(own) ?? box.glyph;
      // Its box may be larger than the icon: a field gives 48 pixels to the one before its words.
      say('--tasweer-icon', _px(size));
      return;
    }
    box.text = _isInPieces(own) ? _wordsAt(own, _ownIn(own)) : own.toPlainText(includePlaceholders: false, includeSemanticsLabels: false);
    _tell(style, size, say);
    _underline(style, say);
    say('text-align', ro.textAlign.name);
    say('white-space', ro.softWrap ? 'pre-wrap' : 'pre');
    if (ro.overflow == TextOverflow.ellipsis) say('text-overflow', 'ellipsis');
  }

  void _underline(TextStyle? style, void Function(String, String) say) {
    final TextDecoration? line = style?.decoration;
    if (line != null && line != TextDecoration.none) say('text-decoration-line', line == TextDecoration.lineThrough ? 'line-through' : 'underline');
  }

  /// All that a page would otherwise take from what is around the words.
  void _tell(TextStyle? style, double size, void Function(String, String) say) {
    say('font-size', _px(size));
    if (style?.color != null) say('color', _css(style!.color!));
    say('font-weight', '${(style?.fontWeight ?? FontWeight.w400).value}');
    say('font-style', style?.fontStyle == FontStyle.italic ? 'italic' : 'normal');
    say('letter-spacing', style?.letterSpacing == null ? 'normal' : _px(style!.letterSpacing!));
    if (style?.fontFamily != null) say('font-family', _familyOf(style!));
    final double? height = style?.height;
    say('line-height', height == null || height == 0 ? 'normal' : _px(size * height));
  }

  /// The words in a button are told its look, and not the button itself. While another one is tried on, it still says its own.
  void _surround(_Box? box, Element e, DefaultTextStyle widget) {
    if (box == null) return;
    box.letters = e;
    final _Double? double = _tried[box.key]?.letters;
    final TextStyle style = double != null && identical(widget, double.worn) ? (double.own! as DefaultTextStyle).style : widget.style;
    final TextScaler scaler = e.getInheritedWidgetOfExactType<MediaQuery>()?.data.textScaler ?? TextScaler.noScaling;
    final Map<String, String> css = {};
    _tell(style, scaler.scale(style.fontSize ?? 14), (String name, String value) => css[name] = value);
    box.around = css;
  }

  /// Material paints the ground of a field and its frame out of what it is decorated with, and only the parts of it know what that comes to with the theme.
  void _field(_Box? box, Element e, String name) {
    if (box?.field == null) return;
    if (name == '_BorderContainer') box!.ground = _firstOf(e);
    if (_tried.containsKey(box!.key)) return;
    final Map<String, String> css = box.css;
    final dynamic part = e.widget;
    try {
      if (name == '_Decorator') {
        final EdgeInsets room = (part.decoration.contentPadding as EdgeInsetsGeometry).resolve(TextDirection.ltr);
        css['padding'] = _four(room.top, room.right, room.bottom, room.left);
        // An icon at an end of a field has its own room there, and that of the field does not count.
        final List<String> taken = [if (part.decoration.prefixIcon != null) 'pl', if (part.decoration.suffixIcon != null) 'pr'];
        if (taken.isNotEmpty) css['--taken'] = taken.join(' ');
        return;
      }
      if ((part.fillColor as Color).a > 0) css['background-color'] = _css(part.fillColor as Color);
      final (BorderSide line, bool isOutline) = (part.border.borderSide as BorderSide, part.border.isOutline as bool);
      if (line.style != BorderStyle.none && line.width > 0 && line.color.a > 0) css[isOutline ? 'border' : 'border-bottom'] = '${_px(line.width)} solid ${_css(line.color)}';
      css['border-radius'] = _round((part.border.borderRadius as BorderRadiusGeometry).resolve(TextDirection.ltr));
    } catch (_) {
      // A form of the app itself, or one without corners.
    }
  }

  /// The words in a field have a look that the field is told.
  void _writeIn(_Box box, RenderObjectElement e, RenderEditable ro) {
    box.written = e;
    if (box.letters != null) return;
    if (_tried[box.key] case final _Tried tried) {
      box.around = tried.around;
      return;
    }
    final TextStyle? style = ro.text?.style;
    final Map<String, String> css = {'text-align': ro.textAlign.name};
    _tell(style, ro.textScaler.scale(style?.fontSize ?? 14), (String name, String value) => css[name] = value);
    box.around = css;
  }

  String _familyOf(TextStyle style) => [for (final String name in [?style.fontFamily, ...?style.fontFamilyFallback]) '"$name"', 'Roboto', 'sans-serif'].join(', ');

  /// `500 22px/1.27 "Roboto"`
  String? _fontOf(TextStyle? style) {
    if (style?.fontSize == null) return null;
    return '${style!.fontStyle == FontStyle.italic ? 'italic ' : ''}${(style.fontWeight ?? FontWeight.w400).value} ${_px(style.fontSize!)}/${style.height ?? 'normal'} ${_familyOf(style)}';
  }

  TextStyle? _styleOf(InlineSpan span) => _styleAt(span, _ownIn(span) ?? const []);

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

  /// A person has gone on at some box, or beside all of them.
  _Left leave(int key) {
    final Element? on = _boxes[key]?.element;
    if (_menu case (final Element e, final int under) when e.mounted) {
      if (on != null && _boxes.keys.toList().indexOf(key) >= under) return _Left.nothing;
      final ModalBarrier barrier = e.widget as ModalBarrier;
      barrier.onDismiss != null ? barrier.onDismiss!() : Navigator.maybePop(e);
      return _Left.closed;
    }
    final Element? panel = _panel;
    if (panel == null || !panel.mounted) return _Left.nothing;
    bool isIn = false;
    on?.visitAncestorElements((Element up) => !(isIn = identical(up, panel)));
    return isIn ? _Left.nothing : _Left.pressed;
  }

  /// Closes a window the way that a step back does.
  void close(int key) {
    final Element? e = _over[key];
    if (e == null || !e.mounted || e.widget.runtimeType.toString() == 'SnackBar') return;
    final Object? route = (e.widget as dynamic).route;
    if (route is PopupRoute && route.isCurrent) route.navigator?.pop();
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
    final RenderObjectElement? e = _paragraphOf(key);
    if (e == null) return;
    final RenderParagraph ro = e.renderObject as RenderParagraph;
    if (_piecesOf(e) case final InlineSpan own) {
      final List<int>? way = _boxes[key]!.way ?? _ownIn(own);
      if (way != null && _wordsAt(ro.text, way) != text) ro.text = _changed(ro.text, way, text: text);
    } else if (ro.text.toPlainText() != text) {
      ro.text = TextSpan(text: text, style: _styleOf(ro.text));
    }
  }

  void _unsay(int key) {
    _said.remove(key);
    final RenderObjectElement? e = _paragraphOf(key);
    if (e == null) return;
    _restore(e);
    _putBack(e);
  }

  /// How narrow and how wide a paragraph may be.
  String room(int key) {
    final BoxConstraints? c = (_paragraphOf(key)?.renderObject as RenderParagraph?)?.constraints;
    return jsonEncode([c?.minWidth ?? 0, c == null || !c.hasBoundedWidth ? null : c.maxWidth]);
  }

  // --- Icons that are tried on ----------------------------------------------------------------------------------------------------

  String? _glyphOf(InlineSpan span) {
    final Runes letters = span.toPlainText(includeSemanticsLabels: false).runes;
    final String? family = _styleOf(span)?.fontFamily;
    return letters.length == 1 && family != null ? '${letters.first} $family' : null;
  }

  /// What an icon is painted by. One of two colours is two letters, the main one over the other.
  List<RenderObjectElement> _lettersOf(int key) => [
    for (final RenderObjectElement e in _boxes[key]?.parts ?? const []) if (e.mounted && e.renderObject is RenderParagraph) e,
  ];

  /// Another icon in the place of one, or its own again.
  void draw(int key, String? glyph) {
    if (glyph == null) return _undraw(key);
    _drawn[key] = glyph;
    _redraw(key, glyph);
  }

  void _redraw(int key, String glyph) {
    final [String code, ...List<String> family] = glyph.split(' ');
    final List<RenderObjectElement> all = _lettersOf(key);
    for (final (int i, RenderObjectElement e) in all.indexed) {
      final RenderParagraph ro = e.renderObject as RenderParagraph;
      final TextStyle was = _styleOf(ro.text) ?? const TextStyle();
      final TextSpan next = TextSpan(
        text: i < all.length - 1 ? '' : String.fromCharCode(int.parse(code)),
        // A copy of the style would put the name of the package before that of the font once more.
        style: TextStyle(inherit: false, color: was.color, foreground: was.foreground, fontSize: was.fontSize, height: was.height, leadingDistribution: was.leadingDistribution, shadows: was.shadows, fontFamily: family.join(' ')),
      );
      if (ro.text != next) ro.text = next;
    }
  }

  void _undraw(int key) {
    if (_drawn.remove(key) != null) _lettersOf(key).forEach(_restore);
  }

  // --- Looks that are tried on ----------------------------------------------------------------------------------------------------

  /// What the widget says that has made it.
  // ignore: invalid_use_of_protected_member
  void _restore(RenderObjectElement e) => (e.widget as RenderObjectWidget).updateRenderObject(e, e.renderObject);

  /// The same for how a thing stands among others: `Expanded` and `Positioned` say that from outside.
  void _replace(Element e) {
    final RenderObject ro = e.renderObject!;
    switch (ro.parentData) {
      case final FlexParentData data:
        data
          ..flex = null
          ..fit = null;
      case final StackParentData data:
        data
          ..top = null
          ..right = null
          ..bottom = null
          ..left = null
          ..width = null
          ..height = null;
      default:
        return;
    }
    e.visitAncestorElements((Element up) {
      // ignore: invalid_use_of_protected_member
      if (up.widget case final ParentDataWidget<ParentData> widget) widget.applyParentData(ro);
      return up is! RenderObjectElement;
    });
    ro.parent?.markNeedsLayout();
  }

  void wear(int key, String? look) {
    if (look == null) return _undress(key);
    final _Box? box = _boxes[key];
    if (box == null) return;
    final _Tried tried = _tried[key] ??= _Tried(box);
    _takeOff(tried);
    tried.sharer = null;
    tried.look = _filled(tried, jsonDecode(look) as Map<String, Object?>);
    // The letter that an icon is grows with its box.
    if (tried.look['width'] case final num size when tried.isIcon && size.isFinite) tried.look['font-size'] ??= size;
    _put(tried);
    _putBack(tried.element);
  }

  /// What takes all the room that there is has no size of its own, and neither will it have one in the code. Among others in a row that is a share of what
  /// they leave, and where the room has no end nothing can take all of it.
  Map<String, Object?> _filled(_Tried tried, Map<String, Object?> look) {
    final Map<String, Object?> next = {};
    for (final MapEntry(:String key, :Object? value) in look.entries) {
      if (value == '100%') {
        final Element? e = tried.top;
        if (e == null || !e.mounted || e.renderObject is! RenderBox) continue;
        final Axis axis = key.endsWith('width') ? Axis.horizontal : Axis.vertical;
        final Element? sharer = _sharerOf(e, axis);
        if (sharer == null) {
          if (_hasEnd((e.renderObject! as RenderBox).constraints, axis)) next[key] = double.infinity;
        } else if (_hasEnd((sharer.renderObject!.parent! as RenderBox).constraints, axis)) {
          tried.sharer = sharer;
          next.addAll(const {'flex-grow': 1, 'flex-basis': '0%'});
        }
      } else {
        next[key] = value;
      }
    }
    return next;
  }

  /// The outermost of what is right around a widget in a row, when the row leaves it as large as it wants. Null where something else says how large it is.
  Element? _sharerOf(Element e, Axis axis) {
    Element at = e;
    Element? found;
    e.visitAncestorElements((Element up) {
      if (up is! RenderObjectElement) return true;
      final RenderObject ro = up.renderObject;
      if (ro is RenderFlex && ro.direction == axis && ((at.renderObject!.parentData! as FlexParentData).flex ?? 0) == 0) found = at;
      at = up;
      return up is SingleChildRenderObjectElement && !(ro is RenderConstrainedBox && _hasEnd(ro.additionalConstraints, axis)) && ro is! RenderLimitedBox;
    });
    return found;
  }

  static bool _hasEnd(BoxConstraints room, Axis axis) => axis == Axis.horizontal ? room.hasBoundedWidth : room.hasBoundedHeight;

  void _undress(int key) {
    final _Tried? tried = _tried.remove(key);
    if (tried == null) return;
    _takeOff(tried);
    final Element? c = tried.container;
    if (c != null && c.mounted && identical(c.widget, tried.worn)) _swap(c, tried.own!);
    for (final _Double double in [?tried.letters, ?tried.icons, ?tried.field]) {
      if (double.element.mounted && identical(double.element.widget, double.worn)) _swap(double.element, double.own!);
    }
    if (tried.field != null) _repaint(tried);
    _showOwn(tried);
    _shelter(tried, _Rest(const {}));
    _putBack(tried.element);
  }

  void _showOwn(_Tried tried) {
    final Element? e = tried.shown;
    if (e != null && e.mounted && identical(e.widget, tried.wornPicture)) _swap(e, tried.ownPicture!);
    tried.wornPicture = null;
  }

  /// Everything as the widgets say it. A container stays as it is, for another look to take the place of this one.
  void _takeOff(_Tried tried) {
    for (final RenderObjectElement e in [...tried.parts, ?tried.keeper, ?tried.written, if (tried.way != null) tried.element as RenderObjectElement]) {
      if (e.mounted) _restore(e);
    }
    if (tried.sharer ?? tried.top case final Element e when e.mounted && tried.look.keys.any(_isPlace)) _replace(e);
    // The app may have let go of it in the meantime, and then there is nothing to ask.
    final Element? c = tried.container;
    if (c == null || !c.mounted || !identical(c.widget, tried.worn)) tried.worn = null;
  }

  static bool _isPlace(String name) => name.startsWith('flex-') || const ['top', 'right', 'bottom', 'left'].contains(name);

  void _put(_Tried tried) {
    final _Rest around = _Rest({for (final MapEntry(:String key, :Object? value) in tried.look.entries) if (key.startsWith('+')) key.substring(1): value});
    final _Rest left = _Rest({for (final MapEntry(:String key, :Object? value) in tried.look.entries) if (!key.startsWith('+')) key: value});
    if (tried.way case final List<int> way) return _putOnPiece(tried.element, way, left);
    final Element? c = tried.container;
    if (c != null && c.mounted && c.widget.runtimeType == Container) {
      final Container now = c.widget as Container;
      // The app has made it anew in the meantime.
      if (!identical(now, tried.worn)) tried.own = now;
      final RenderObject? ro = c.renderObject;
      final Container next = _remade(tried.own!, left, ro is RenderBox ? ro.constraints : const BoxConstraints());
      if (!_isAlike(now, next)) _swap(c, tried.worn = next);
    }
    _shelter(tried, around);
    if (tried.shown case final Element e when e.mounted) {
      final String? address = left.url('content');
      if (address == null) {
        _showOwn(tried);
      } else if (!identical(e.widget, tried.wornPicture) || tried.address != address) {
        if (!identical(e.widget, tried.wornPicture)) tried.ownPicture = e.widget;
        final Widget? next = _picturedBy(tried.ownPicture!, address);
        if (next != null) {
          tried.address = address;
          _made[next] = _made[tried.ownPicture!];
          _swap(e, tried.wornPicture = next);
        }
      }
    }
    if (tried.written != null) _putField(tried, left);
    if (tried.sharer ?? tried.top case final Element e when e.mounted && e.renderObject != null) _place(e.renderObject!, left);
    if (tried.keeper case final RenderObjectElement e when e.mounted && left.has(_sidesOf('margin'))) {
      final RenderPadding ro = e.renderObject as RenderPadding;
      ro.padding = left.sides('margin', ro.padding.resolve(ro.textDirection ?? TextDirection.ltr));
    }
    for (final RenderObjectElement e in tried.parts) {
      if (left.isEmpty) break;
      // Of several paddings only one is what the widget has been told.
      final bool isOther = tried.room != null && !identical(e, tried.room) && (e.renderObject is RenderPadding || e.renderObject is RenderSliverPadding);
      if (e.mounted && !isOther) _putOn(e, left);
    }
    _putAround(tried, left);
  }

  /// What the code has no widget for yet. It is going to get one around this one, and until then this one answers for both.
  void _shelter(_Tried tried, _Rest left) {
    final Element? e = tried.top;
    final RenderObject? ro = e != null && e.mounted ? e.renderObject : null;
    if (tried.shell case final Shell shell when left.isEmpty || !identical(shell.box, ro)) {
      shell.leave();
      _shells[shell.box] = null;
      tried.shell = null;
    }
    if (left.isEmpty || ro is! RenderBox) return;
    final Shell? shell = tried.shell ??= _shells[ro] = Shell.of(ro);
    if (shell == null) return;
    final double opacity = left.size('opacity') ?? 1;
    final Alignment? spot = left.spot('offset-anchor');
    final BorderRadius? corners = left.has(_cuts) ? left.corners(BorderRadius.zero, _cuts) : null;
    final Container box = _remade(_nothing, left, const BoxConstraints());
    shell.wear(ShellLook(
      margin: (box.margin ?? EdgeInsets.zero) as EdgeInsets,
      padding: (box.padding ?? EdgeInsets.zero) as EdgeInsets,
      size: box.constraints,
      ground: box.decoration ?? (box.color == null ? null : BoxDecoration(color: box.color)),
      spot: spot,
      corners: corners,
      opacity: opacity,
    ));
  }

  static final Container _nothing = Container();

  /// What is left of a look is for the words in it. A button has one colour for them and for its icons, unless it is told another one for those.
  void _putAround(_Tried tried, _Rest left) {
    final Color? had = switch (tried.letters) {
      final _Double letters when letters.element.mounted => (_ownOf(letters) as DefaultTextStyle).style.color,
      _ => null,
    };
    Color? ink;
    _double(tried.letters, !left.has(_ofLetters) ? null : (Widget own) {
      final DefaultTextStyle was = own as DefaultTextStyle;
      final TextStyle now = _lettered(was.style, left);
      ink = now.color;
      return DefaultTextStyle(
        key: was.key,
        style: now,
        textAlign: TextAlign.values.asNameMap()[left.word('text-align')] ?? was.textAlign,
        softWrap: was.softWrap,
        overflow: was.overflow,
        maxLines: was.maxLines,
        textWidthBasis: was.textWidthBasis,
        textHeightBehavior: was.textHeightBehavior,
        child: was.child,
      );
    }, (Widget a, Widget b) => (a as DefaultTextStyle).style == (b as DefaultTextStyle).style && a.textAlign == b.textAlign);
    _double(tried.icons, ink == null || ink == had ? null : (Widget own) {
      final IconTheme was = own as IconTheme;
      return was.data.color == had ? IconTheme(key: was.key, data: was.data.copyWith(color: ink), child: was.child) : was;
    }, (Widget a, Widget b) => (a as IconTheme).data == (b as IconTheme).data);
  }

  Widget _ownOf(_Double double) => identical(double.element.widget, double.worn) ? double.own! : double.element.widget;

  /// Puts another widget in the place of one, or that one back when there is no other.
  void _double(_Double? double, Widget Function(Widget own)? make, bool Function(Widget a, Widget b) isAlike) {
    if (double == null || !double.element.mounted) return;
    final Element e = double.element;
    // The app may have made it anew in the meantime.
    double.own = _ownOf(double);
    final Widget next = make == null ? double.own! : make(double.own!);
    if (isAlike(e.widget, next)) return;
    double.worn = identical(next, double.own) ? null : next;
    _made[next] = _made[double.own!];
    _swap(e, next);
  }

  // --- Fields ---------------------------------------------------------------------------------------------------------------------

  /// A field gets the decoration that the code will tell it, and its words get their letters.
  void _putField(_Tried tried, _Rest left) {
    final RenderObjectElement e = tried.written!;
    TextStyle? was;
    TextStyle? now;
    TextAlign? align;
    if (e.mounted && left.has(_ofLetters)) {
      final RenderEditable ro = e.renderObject as RenderEditable;
      was = ((e.widget as dynamic).inlineSpan as InlineSpan).style ?? const TextStyle();
      now = _lettered(was, left);
      align = TextAlign.values.asNameMap()[left.word('text-align')];
      if (ro.text case final InlineSpan own when own.style != now) {
        ro
          ..text = _changed(own, _ownIn(own) ?? const [], style: now)
          ..strutStyle = StrutStyle.fromTextStyle(now, forceStrutHeight: true);
      }
      ro.textAlign = align ?? ro.textAlign;
    }
    final bool isDressed = left.has(['background-color', ..._sidesOf('padding'), ..._corners, for (final String side in _sidesOf('border')) ...['$side-width', '$side-color']]);
    _double(tried.field, fielded == null || (now == null && !isDressed) ? null : (Widget own) {
      final dynamic field = own;
      final dynamic dress = _decorated(field.decoration, left, tried.css);
      final TextStyle? style = field.baseStyle as TextStyle?;
      if (now == null) return fielded!.made(field, dress, style, field.textAlign);
      final dynamic all = fielded!.all(tried.field!.element);
      // What stands there until somebody writes goes along where it has letters of its own, but a whole style is only about what is written.
      final bool isWhole = tried.look.containsKey('font-family');
      TextStyle? beside(dynamic said, dynamic usual, {bool isLabel = false}) => isWhole || said == null || identical(said, usual) ? null : _along(said as TextStyle, was!, now!, isBeside: true, isLabel: isLabel);
      final TextStyle? hint = beside(dress.hintStyle, all.hintStyle);
      final TextStyle? label = beside(dress.labelStyle ?? (dress.labelText != null || dress.label != null ? const TextStyle() : null), all.labelStyle, isLabel: true);
      return fielded!.made(field, dress.copyWith(hintStyle: hint, labelStyle: label), _along(style ?? const TextStyle(), was!, now), align ?? field.textAlign);
    }, (Widget a, Widget b) => a == b || _isSameField(a, b));
    if (isDressed) _repaint(tried);
  }

  static bool _isSameField(dynamic a, dynamic b) =>
      a.decoration == b.decoration && a.baseStyle == b.baseStyle && a.textAlign == b.textAlign && identical(a.child, b.child) && a.isEmpty == b.isEmpty && a.isFocused == b.isFocused && a.isHovering == b.isHovering && a.expands == b.expands;

  /// Material does not paint a field again when only its ground is another one.
  void _repaint(_Tried tried) {
    if (tried.ground case final RenderObjectElement e when e.mounted) {
      _still(e.renderObject);
      e.renderObject.markNeedsPaint();
    }
  }

  /// What has changed from one style to the next, in another one. What stands [isBeside] the words keeps its colour, and a hint is like them by itself where it
  /// says nothing.
  static TextStyle _along(TextStyle style, TextStyle was, TextStyle now, {bool isBeside = false, bool isLabel = false}) {
    T? next<T>(T? from, T? to, T? own) => from == to || (isBeside && !isLabel && own == null) ? null : to;
    return style.copyWith(
      fontSize: next(was.fontSize, now.fontSize, style.fontSize),
      color: isBeside ? null : next(was.color, now.color, style.color),
      fontFamily: isBeside ? null : next(was.fontFamily, now.fontFamily, style.fontFamily),
      fontWeight: next(was.fontWeight, now.fontWeight, style.fontWeight),
      height: next(was.height, now.height, style.height),
      letterSpacing: next(was.letterSpacing, now.letterSpacing, style.letterSpacing),
      fontStyle: next(was.fontStyle, now.fontStyle, style.fontStyle),
      decoration: next(was.decoration, now.decoration, style.decoration),
    );
  }

  /// What a field is decorated with, with another look. [css] is how it looks now.
  dynamic _decorated(dynamic was, _Rest left, Map<String, String> css) {
    dynamic next = was;
    final Color? ground = left.color('background-color');
    if (ground != null) next = next.copyWith(filled: true, fillColor: ground);
    if (left.has(_sidesOf('padding'))) {
      final List<double> all = [for (final RegExpMatch m in RegExp(r'-?[\d.]+').allMatches(css['padding'] ?? '')) double.parse(m[0]!)];
      next = next.copyWith(contentPadding: left.sides('padding', all.length == 4 ? EdgeInsets.fromLTRB(all[3], all[0], all[1], all[2]) : EdgeInsets.zero));
    }
    /// The form that is seen, and the one that all states have without one of their own.
    dynamic form() => next.enabledBorder ?? next.border;
    bool hasForm() => form() != null && form().runtimeType.toString() != '_NoInputBorder';
    if (left.has(_corners)) {
      final dynamic other = hasForm()
          ? form().copyWith(borderRadius: left.corners(form().borderRadius as BorderRadius))
          : fielded!.form(left.corners(BorderRadius.zero), form() != null || next.filled == true ? BorderSide.none : const BorderSide());
      next = next.enabledBorder == null ? next.copyWith(border: other) : next.copyWith(enabledBorder: other);
    }
    final BorderSide told = hasForm() && next.enabledBorder != null ? form().borderSide as BorderSide : BorderSide.none;
    // Only the form for the state itself has a colour of its own, and where nobody says that one, the editor writes that of outlines.
    final BorderSide line = told.style != BorderStyle.none && told.color.a > 0 ? told : BorderSide(color: _outline ?? const Color(0xFF000000));
    if (_border(Border.fromBorderSide(line), left) case final Border frame) {
      next = next.copyWith(enabledBorder: (hasForm() ? form() : fielded!.form(BorderRadius.circular(4), BorderSide.none)).copyWith(borderSide: frame.top));
    }
    return next;
  }

  // --- Pictures that are tried on -------------------------------------------------------------------------------------------------

  /// The widget of a picture with another one in it. Null when this one cannot show it: a drawing of lines is another widget than a photo.
  Widget? _picturedBy(Widget was, String address) {
    final bool isDrawing = RegExp(r'\.svg(\?|$)', caseSensitive: false).hasMatch(address);
    if (was is! Image) return isDrawing ? drawn?.call(was, address) : null;
    if (isDrawing) return null;
    return Image(
      key: was.key,
      image: NetworkImage(address),
      frameBuilder: was.frameBuilder,
      loadingBuilder: was.loadingBuilder,
      errorBuilder: was.errorBuilder,
      semanticLabel: was.semanticLabel,
      excludeFromSemantics: was.excludeFromSemantics,
      width: was.width,
      height: was.height,
      color: was.color,
      opacity: was.opacity,
      colorBlendMode: was.colorBlendMode,
      fit: was.fit,
      alignment: was.alignment,
      repeat: was.repeat,
      centerSlice: was.centerSlice,
      matchTextDirection: was.matchTextDirection,
      // The one before stays until this one has come.
      gaplessPlayback: true,
      isAntiAlias: was.isAntiAlias,
      filterQuality: was.filterQuality,
    );
  }

  /// Another picture behind the things in a box, held the way the one before was.
  DecorationImage? _behind(DecorationImage? was, _Rest left) {
    if (was == null || !left.has(const ['background-image', 'background-size', 'background-position'])) return was;
    final String? address = left.url('background-image');
    final ImageProvider? next = address == null || address.endsWith('.svg') ? null : _loaded(address);
    final String? size = left.word('background-size');
    return DecorationImage(
      image: next ?? was.image,
      onError: was.onError,
      colorFilter: was.colorFilter,
      fit: _fits[size] ?? was.fit,
      alignment: left.spot('background-position') ?? was.alignment,
      centerSlice: was.centerSlice,
      repeat: was.repeat,
      matchTextDirection: was.matchTextDirection,
      scale: was.scale,
      opacity: was.opacity,
      filterQuality: was.filterQuality,
      invertColors: was.invertColors,
      isAntiAlias: was.isAntiAlias,
    );
  }

  final Map<String, ImageProvider?> _pictures = {};

  /// A picture once it has come, and null until then: with one that is still on its way there would be nothing behind the box.
  ImageProvider? _loaded(String address) {
    if (_pictures.containsKey(address)) return _pictures[address];
    _pictures[address] = null;
    final NetworkImage next = NetworkImage(address);
    final ImageStream stream = next.resolve(ImageConfiguration.empty);
    late final ImageStreamListener listener;
    listener = ImageStreamListener((ImageInfo info, bool _) {
      info.dispose();
      stream.removeListener(listener);
      _pictures[address] = next;
      SchedulerBinding.instance.ensureVisualUpdate();
    }, onError: (Object _, StackTrace? _) => stream.removeListener(listener));
    stream.addListener(listener);
    return null;
  }

  /// Files have something else in them by now, and the app would go on with what it has.
  void forget() {
    imageCache
      ..clear()
      ..clearLiveImages();
    WidgetsBinding.instance.reassembleApplication();
  }

  /// Asks the app once more which of its themes it shows. It says so to the widget that has all of the app in it, where it makes that.
  void turn() {
    void look(Element e) {
      if (!'${e.widget.runtimeType}'.endsWith('MaterialApp')) return e.visitChildElements(look);
      e.visitAncestorElements((Element up) {
        if (up is! ComponentElement) return true;
        up.markNeedsBuild();
        return false;
      });
    }

    WidgetsBinding.instance.rootElement?.visitChildElements(look);
  }

  /// Others that wait to be made anew are made with it, so all of them have to be inside of what is given here.
  void _swap(Element e, Widget widget) {
    Element top = e;
    e.visitAncestorElements((Element up) {
      if (!identical(up.buildScope, e.buildScope)) return false;
      top = up;
      return true;
    });
    WidgetsBinding.instance.buildOwner!.buildScope(top, () => e.update(widget));
    SchedulerBinding.instance.ensureVisualUpdate();
  }

  /// A container has only those parts that it needs, so with another look it is another one: the same that the code will make.
  Container _remade(Container was, _Rest left, BoxConstraints around) {
    final Decoration? painted = was.decoration;
    final BoxDecoration? plain = painted is BoxDecoration ? painted : null;
    Color? color = was.color;
    Decoration? decoration = painted;
    if (painted == null || plain != null) {
      final BoxDecoration before = plain ?? BoxDecoration(color: color);
      final Color? back = left.color('background-color') ?? before.color;
      final BorderRadius? round = left.has(_corners) ? left.corners(before.borderRadius?.resolve(TextDirection.ltr) ?? BorderRadius.zero) : null;
      final BoxBorder? border = _border(before.border, left);
      final DecorationImage? image = _behind(before.image, left);
      final List<BoxShadow>? shadows = left.shadows();
      if (plain != null || round != null || border != null || shadows != null) {
        color = null;
        decoration = BoxDecoration(
          color: back,
          image: image,
          border: border ?? before.border,
          borderRadius: before.shape == BoxShape.circle ? null : round ?? before.borderRadius,
          boxShadow: shadows ?? before.boxShadow,
          gradient: before.gradient,
          backgroundBlendMode: before.backgroundBlendMode,
          shape: before.shape,
        );
      } else {
        color = back;
      }
    }
    final bool hasRoom = left.has(const ['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height']);
    final BoxConstraints? asked = hasRoom ? left.room(was.constraints ?? const BoxConstraints()) : was.constraints;
    final Alignment? spot = left.spot('offset-anchor');
    // One that is as large as what is in it would take all the room that there is, and the code does not let it do so.
    final BoxConstraints room = asked?.enforce(around) ?? around;
    bool isLoose(double least, double most) => spot != null && was.alignment == null && most.isFinite && least < most;
    final (bool x, bool y) = (isLoose(room.minWidth, room.maxWidth), isLoose(room.minHeight, room.maxHeight));
    final Container next = Container(
      key: was.key,
      alignment: x || y ? null : spot ?? was.alignment,
      padding: left.has(_sidesOf('padding')) ? left.sides('padding', was.padding?.resolve(TextDirection.ltr) ?? EdgeInsets.zero) : was.padding,
      color: color,
      decoration: decoration,
      foregroundDecoration: was.foregroundDecoration,
      constraints: asked,
      margin: left.has(_sidesOf('margin')) ? left.sides('margin', was.margin?.resolve(TextDirection.ltr) ?? EdgeInsets.zero) : was.margin,
      transform: was.transform,
      transformAlignment: was.transformAlignment,
      clipBehavior: was.clipBehavior,
      child: x || y ? Align(alignment: spot!, widthFactor: x ? 1 : null, heightFactor: y ? 1 : null, child: was.child) : was.child,
    );
    // It is still the widget that the code has made there.
    _made[next] = _made[was];
    return next;
  }

  /// Whether they hold the same. What has been put between for a look is made anew each time.
  static bool _isSame(Widget? a, Widget? b) =>
      identical(a, b) || (a is Align && b is Align && a.alignment == b.alignment && a.widthFactor == b.widthFactor && a.heightFactor == b.heightFactor && a.child != null && identical(a.child, b.child));

  bool _isAlike(Container a, Container b) =>
      a.padding == b.padding && a.margin == b.margin && a.color == b.color && a.decoration == b.decoration && a.constraints == b.constraints && _isSame(a.child, b.child) && a.alignment == b.alignment && a.clipBehavior == b.clipBehavior;

  /// A frame around a box. Where nobody says its colour, the editor writes that of lines.
  BoxBorder? _border(BoxBorder? was, _Rest left) {
    const List<String> sides = ['top', 'right', 'bottom', 'left'];
    if (!left.has([for (final String side in sides) ...['border-$side-width', 'border-$side-color']])) return null;
    final Border before = was is Border ? was : const Border();
    final List<BorderSide> all = [before.top, before.right, before.bottom, before.left];
    final Color line = all.where((BorderSide s) => s.style != BorderStyle.none).firstOrNull?.color ?? _lines ?? const Color(0xFF000000);
    final bool isColored = left.has([for (final String side in sides) 'border-$side-color']);
    final List<BorderSide> next = [
      for (final (int i, String side) in sides.indexed)
        switch ((all[i].style == BorderStyle.none ? null : all[i].width, left.size('border-$side-width'), left.color('border-$side-color'))) {
          (final double? had, final double? width, final Color? color) => switch (width ?? had ?? (isColored && all.every((BorderSide s) => s.style == BorderStyle.none) ? 1.0 : 0.0)) {
            0 => BorderSide.none,
            final double w => (had == null ? const BorderSide() : all[i]).copyWith(color: color ?? (had == null ? line : null), width: w),
          },
        },
    ];
    return Border(top: next[0], right: next[1], bottom: next[2], left: next[3]);
  }

  /// The outline of a button or of a card, with other corners or another frame. Its frame goes all around, so one side says it.
  ShapeBorder _shaped(ShapeBorder was, _Rest left) {
    ShapeBorder next = was;
    if (left.has(_corners)) {
      next = RoundedRectangleBorder(
        borderRadius: left.corners(was is RoundedRectangleBorder ? was.borderRadius.resolve(TextDirection.ltr) : BorderRadius.circular(9999)),
        side: was is OutlinedBorder ? was.side : BorderSide.none,
      );
    }
    if (next is! OutlinedBorder) return next;
    final BoxBorder? frame = _border(Border.fromBorderSide(next.side.width > 0 ? next.side : BorderSide.none), left);
    return frame is Border ? next.copyWith(side: frame.top) : next;
  }

  static bool _isEdge(CustomPainter? painter) => painter is _Edge || painter.runtimeType.toString() == '_ShapeBorderPainter';

  Color? get _lines => _role((dynamic scheme) => scheme.outlineVariant);
  Color? get _outline => _role((dynamic scheme) => scheme.outline);

  /// An app may do without the colours of Material, and an older one does not have all of them.
  Color? _role(Object? Function(dynamic scheme) read) {
    try {
      return read(_theme) as Color?;
    } catch (_) {
      return null;
    }
  }

  /// A share of the room that is left in a row, or the way from an edge.
  void _place(RenderObject ro, _Rest left) {
    switch (ro.parentData) {
      case final FlexParentData data when left.has(const ['flex-grow', 'flex-basis']):
        final double? share = left.size('flex-grow');
        final bool isLoose = left.word('flex-basis') == 'auto';
        left.word('flex-shrink');
        data
          ..flex = (share ?? 0) > 0 ? share!.round() : null
          ..fit = isLoose ? FlexFit.loose : FlexFit.tight;
        ro.parent?.markNeedsLayout();
      case final StackParentData data when left.has(const ['top', 'right', 'bottom', 'left']):
        data
          ..top = left.size('top') ?? data.top
          ..right = left.size('right') ?? data.right
          ..bottom = left.size('bottom') ?? data.bottom
          ..left = left.size('left') ?? data.left;
        ro.parent?.markNeedsLayout();
      default:
    }
  }

  /// Heights of the shadows that Material has, by how far the widest of the three is spread.
  static const Map<int, double> _heights = {3: 1, 5: 2, 8: 3, 10: 4, 18: 6, 14: 8, 16: 9, 22: 12, 30: 16, 46: 24};

  /// Gives a part what it can have of a look, and takes that out of [left].
  void _putOn(RenderObjectElement e, _Rest left) {
    double? height() => left.has(const ['box-shadow']) ? _heights[left.shadows()?.lastOrNull?.blurRadius.round()] ?? 0 : null;
    final RenderObject ro = e.renderObject;
    switch (ro) {
      case RenderPadding():
        if (left.has(_sidesOf('padding'))) ro.padding = left.sides('padding', ro.padding.resolve(ro.textDirection ?? TextDirection.ltr));
      case RenderSliverPadding():
        if (left.has(_sidesOf('padding'))) ro.padding = left.sides('padding', ro.padding.resolve(ro.textDirection ?? TextDirection.ltr));
      case RenderFlex():
        final String? way = left.word('flex-direction');
        if (way != null) ro.direction = way.startsWith('row') ? Axis.horizontal : Axis.vertical;
        ro.spacing = left.size(ro.direction == Axis.horizontal ? 'column-gap' : 'row-gap') ?? ro.spacing;
        final String? justify = left.word('justify-content');
        for (final MapEntry(:MainAxisAlignment key, :String value) in _justify.entries) {
          if (value == justify) ro.mainAxisAlignment = key;
        }
        final String? items = left.word('align-items');
        for (final MapEntry(:CrossAxisAlignment key, :String value) in _items.entries) {
          if (value == items && key != CrossAxisAlignment.baseline) ro.crossAxisAlignment = key;
        }
      case RenderWrap():
        final (double? x, double? y) = (left.size('column-gap'), left.size('row-gap'));
        final bool isAcross = ro.direction == Axis.horizontal;
        ro.spacing = (isAcross ? x : y) ?? ro.spacing;
        ro.runSpacing = (isAcross ? y : x) ?? ro.runSpacing;
        final String? justify = left.word('justify-content');
        for (final MapEntry(:MainAxisAlignment key, :String value) in _justify.entries) {
          if (value == justify) ro.alignment = WrapAlignment.values.byName(key.name);
        }
      case RenderSliverGrid(gridDelegate: final SliverGridDelegateWithFixedCrossAxisCount grid):
        if (!left.has(const ['grid-template-columns', 'column-gap', 'row-gap'])) break;
        final String? columns = left.word('grid-template-columns');
        ro.gridDelegate = SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: columns == null ? grid.crossAxisCount : int.tryParse(RegExp(r'repeat\((\d+)').firstMatch(columns)?[1] ?? '') ?? columns.split(' ').length,
          mainAxisSpacing: left.size('row-gap') ?? grid.mainAxisSpacing,
          crossAxisSpacing: left.size('column-gap') ?? grid.crossAxisSpacing,
          childAspectRatio: grid.childAspectRatio,
          mainAxisExtent: grid.mainAxisExtent,
        );
      case RenderDecoratedBox(decoration: final BoxDecoration d):
        if (!left.has(['background-color', 'background-image', 'background-size', 'background-position', 'box-shadow', ..._corners, for (final String side in _sidesOf('border')) ...['$side-width', '$side-color']])) break;
        ro.decoration = d.copyWith(
          color: left.color('background-color'),
          image: _behind(d.image, left),
          borderRadius: d.shape == BoxShape.circle || !left.has(_corners) ? null : left.corners(d.borderRadius?.resolve(TextDirection.ltr) ?? BorderRadius.zero),
          border: _border(d.border, left),
          boxShadow: left.shadows(),
        );
      case RenderPhysicalModel():
        ro.color = left.color('background-color') ?? ro.color;
        ro.elevation = height() ?? ro.elevation;
        if (left.has(_corners)) ro.borderRadius = left.corners(ro.borderRadius ?? BorderRadius.zero);
      case RenderPhysicalShape():
        ro.color = left.color('background-color') ?? ro.color;
        ro.elevation = height() ?? ro.elevation;
        final CustomClipper<Path>? clipper = ro.clipper;
        if (clipper is! ShapeBorderClipper) break;
        final ShapeBorder next = _shaped(clipper.shape, left);
        if (identical(next, clipper.shape)) break;
        ro.clipper = ShapeBorderClipper(shape: next, textDirection: clipper.textDirection);
        // Material paints the frame of a shape apart from the shape, over what is in it.
        final RenderBox? inner = ro.child;
        if (inner is! RenderCustomPaint) break;
        final _Edge edge = _Edge(next, clipper.textDirection);
        if (_isEdge(inner.foregroundPainter)) inner.foregroundPainter = edge;
        if (_isEdge(inner.painter)) inner.painter = edge;
      case RenderClipRRect():
        if (left.has(_corners)) ro.borderRadius = left.corners(ro.borderRadius.resolve(TextDirection.ltr));
      case RenderOpacity():
        ro.opacity = (left.size('opacity') ?? ro.opacity).clamp(0, 1);
      case RenderStack():
        ro.alignment = left.spot('offset-anchor') ?? ro.alignment;
      case RenderAligningShiftedBox():
        ro.alignment = left.spot('offset-anchor') ?? ro.alignment;
      case RenderConstrainedBox():
        ro.additionalConstraints = left.room(ro.additionalConstraints);
      case RenderImage():
        ro.width = left.size('width') ?? ro.width;
        ro.height = left.size('height') ?? ro.height;
        ro.fit = _fits[left.word('object-fit')] ?? ro.fit;
        ro.alignment = left.spot('object-position') ?? ro.alignment;
        ro.color = left.color('color') ?? ro.color;
      case RenderFittedBox() when left.has(const ['object-fit', 'object-position']):
        ro.fit = _fits[left.word('object-fit')] ?? ro.fit;
        ro.alignment = left.spot('object-position') ?? ro.alignment;
      case RenderParagraph():
        final TextStyle was = _styleOf(ro.text) ?? const TextStyle();
        final TextStyle now = _lettered(was, left);
        ro.textAlign = TextAlign.values.asNameMap()[left.word('text-align')] ?? ro.textAlign;
        // The text of a widget may lie in others that have no words themselves.
        if (now != was) ro.text = _changed(ro.text, _ownIn(ro.text) ?? const [], style: now);
      default:
        if (e.widget is ColoredBox) {
          final Color? back = left.color('background-color');
          if (back != null) (ro as dynamic).color = back;
        }
        // Such a box knows only how long it is in its row.
        if (_isEmpty(ro)) (ro as dynamic).mainAxisExtent = left.size('height') ?? left.size('width') ?? (ro as dynamic).mainAxisExtent;
        if (_isDrawing(ro)) {
          final Color? ink = left.color('color');
          if (ink != null) (ro as dynamic).colorFilter = ColorFilter.mode(ink, BlendMode.srcIn);
        }
    }
  }

  /// A style of words with what a look says about them. What it does not say itself of their size they have from [around].
  static TextStyle _lettered(TextStyle was, _Rest left, [TextStyle? around]) {
    final double? size = left.size('font-size');
    final double letters = size ?? was.fontSize ?? around?.fontSize ?? 14;
    final double? line = left.size('line-height');
    final double? weight = left.size('font-weight');
    // `"Roboto Slab", serif`
    final String? family = left.word('font-family')?.split(',').first.replaceAll('"', '').trim();
    return was.copyWith(
      fontSize: size,
      color: left.color('color'),
      fontFamily: family,
      fontWeight: weight == null ? null : FontWeight.values.firstWhere((FontWeight w) => w.value >= weight, orElse: () => FontWeight.w900),
      height: line == null ? null : line / letters,
      letterSpacing: left.size('letter-spacing'),
      fontStyle: switch (left.word('font-style')) {
        'italic' => FontStyle.italic,
        'normal' => FontStyle.normal,
        _ => null,
      },
      decoration: switch (left.word('text-decoration-line')) {
        'underline' => TextDecoration.underline,
        'line-through' => TextDecoration.lineThrough,
        'none' => TextDecoration.none,
        _ => null,
      },
    );
  }

  /// Whether it is painted from the lines of a file, in one colour or in its own ones.
  static bool _isDrawing(RenderObject ro) => ro.runtimeType.toString().endsWith('VectorGraphic');

  // --- Texts of several pieces ----------------------------------------------------------------------------------------------------

  /// Flutter does not know where the code has made a piece of a text, so each of them says that itself: `TextSpan(semanticsIdentifier: 'tasweer:home.dart:12:7', …)`. See shadow.js.
  static const String _sign = 'tasweer:';

  /// More of them nobody has written by hand: the words of a listing, each in its colour.
  static const int _manyPieces = 400;
  final Expando<bool> _inPieces = Expando('tasweer');
  final Expando<Map<String, int>> _pieceKeys = Expando('tasweer');
  final Expando<Map<String, List<Rect>>> _laid = Expando('tasweer');

  String? _placeOfPiece(InlineSpan span) {
    final String? known = _made[span];
    if (known != null) return known.isEmpty ? null : known;
    final String? said = span is TextSpan ? span.semanticsIdentifier : null;
    final String place = said != null && said.startsWith(_sign) ? '${version()} ${said.substring(_sign.length)} TextSpan' : '';
    _made[span] = place;
    return place.isEmpty ? null : place;
  }

  /// Whether the code of the project has made some of these words apart from the others.
  bool _isInPieces(InlineSpan text) => _inPieces[text] ??= () {
    int count = 0;
    bool isOurs = false;
    void look(InlineSpan span) {
      count++;
      isOurs = isOurs || _placeOfPiece(span) != null;
      if (span is TextSpan) span.children?.forEach(look);
    }

    look(text);
    return isOurs && count < _manyPieces;
  }();

  /// What a paragraph says by itself, when there are such pieces in it.
  InlineSpan? _piecesOf(Element e) => e.widget is RichText && _isInPieces((e.widget as RichText).text) ? (e.widget as RichText).text : null;

  /// The way to the words that are the own ones of a text, and lie in others that have none: `Text.rich` puts all into one more. Nothing when the whole of it is a piece:
  /// `RichText(text: isNew ? TextSpan(…) : TextSpan(…))`.
  List<int>? _ownIn(InlineSpan text) {
    if (_placeOfPiece(text) != null) return null;
    final List<int> way = [];
    InlineSpan span = text;
    while (span is TextSpan && span.text == null && span.children?.length == 1 && _placeOfPiece(span.children!.first) == null) {
      span = span.children!.first;
      way.add(0);
    }
    return way;
  }

  static InlineSpan _spanAt(InlineSpan text, List<int> way) => way.fold(text, (InlineSpan span, int i) => (span as TextSpan).children![i]);

  static String _wordsAt(InlineSpan text, List<int>? way) {
    final InlineSpan? span = way == null ? null : _spanAt(text, way);
    return span is TextSpan ? span.text ?? '' : '';
  }

  /// The look that the words there have, with all that is said around them. Of a style that does not want to have anything from others the letters have it all the same.
  static TextStyle? _styleAt(InlineSpan text, List<int> way) {
    TextStyle? style = text.style;
    InlineSpan span = text;
    for (final int i in way) {
      span = (span as TextSpan).children![i];
      final TextStyle? own = span.style;
      style = style == null || own == null ? style ?? own : style.merge(own.inherit ? own : own.copyWith(inherit: true));
    }
    return style;
  }

  /// The same text with other words there, or with another style.
  static InlineSpan _changed(InlineSpan span, List<int> way, {String? text, TextStyle? style}) {
    if (span is! TextSpan) return span;
    final List<InlineSpan>? children = way.isEmpty
        ? span.children
        : [for (final (int i, InlineSpan child) in span.children!.indexed) i == way.first ? _changed(child, way.sublist(1), text: text, style: style) : child];
    return TextSpan(
      text: way.isEmpty ? text ?? span.text : span.text,
      children: children,
      style: way.isEmpty ? style ?? span.style : span.style,
      recognizer: span.recognizer,
      mouseCursor: span.mouseCursor,
      onEnter: span.onEnter,
      onExit: span.onExit,
      semanticsLabel: text == null || way.isNotEmpty ? span.semanticsLabel : null,
      semanticsIdentifier: span.semanticsIdentifier,
      locale: span.locale,
      spellOut: span.spellOut,
    );
  }

  /// The pieces of a text are no widgets, and Flutter paints all of them at once. They get their boxes one by one, and a widget that stands between them comes in its turn.
  void _visitPieces(RenderObjectElement e, _Way way) {
    final RenderParagraph ro = e.renderObject as RenderParagraph;
    final InlineSpan own = (e.widget as RichText).text;
    final int depth = _ownIn(own)?.length ?? -1;
    final List<Element> held = [];
    e.debugVisitOnstageChildren(held.add);
    // While the words wait for their places, those of the last picture are right.
    final Map<String, List<Rect>> lines = ro.debugNeedsLayout ? _laid[e] ?? {} : _laid[e] = {};
    int at = 0;
    int nth = 0;
    void look(InlineSpan own, InlineSpan shown, List<int> steps, _Way way) {
      if (own is! TextSpan || shown is! TextSpan) {
        at++;
        if (nth < held.length) _visit(held[nth++], way);
        return;
      }
      _Way next = way;
      if (steps.length > depth) {
        final String name = steps.join('.');
        final int end = at + shown.toPlainText(includeSemanticsLabels: false).length;
        if (!ro.debugNeedsLayout) lines[name] = _linesOf(ro, at, end);
        // There is nothing in it, or it has no room in the lines that the text may have.
        if (lines[name]?.isEmpty ?? true) {
          at = end;
          nth += _widgetsIn(own);
          return;
        }
        final _Box box = _pieceOf(e, own, steps, way, lines[name]!);
        _boxes[box.key] = box;
        next = way.into(box, ro, way.matrix);
      }
      at += shown.text?.length ?? 0;
      for (final (int i, InlineSpan child) in (own.children ?? const <InlineSpan>[]).indexed) {
        look(child, shown.children![i], [...steps, i], next);
      }
    }

    look(own, ro.text, const [], way);
  }

  static int _widgetsIn(InlineSpan span) => span is TextSpan ? (span.children ?? const <InlineSpan>[]).fold(0, (int sum, InlineSpan child) => sum + _widgetsIn(child)) : 1;

  _Box _pieceOf(RenderObjectElement e, TextSpan span, List<int> steps, _Way way, List<Rect> lines) {
    final RenderParagraph ro = e.renderObject as RenderParagraph;
    final List<Rect> rects = [for (final Rect line in lines) MatrixUtils.transformRect(way.matrix!, line)];
    final int key = (_pieceKeys[e] ??= {})[steps.join('.')] ??= ++_count;
    final _Box box = _Box(key, way.box!.key, 'span', rects.reduce((Rect all, Rect line) => all.expandToInclude(line)), e, null)
      ..made.addAll([?_placeOfPiece(span)])
      ..over = way.over
      ..text = span.text ?? ''
      ..way = steps
      ..lines = rects;
    if (_tried[key] case final _Tried tried) return box..css = {...tried.css};
    void say(String name, String value) => box.css[name] = value;
    final TextStyle? style = _styleAt(ro.text, steps);
    _tell(style, ro.textScaler.scale(style?.fontSize ?? 14), say);
    _underline(style, say);
    return box;
  }

  /// Where a part of a text is, line by line.
  static List<Rect> _linesOf(RenderParagraph ro, int from, int to) {
    final List<Rect> lines = [];
    for (final ui.TextBox box in ro.getBoxesForSelection(TextSelection(baseOffset: from, extentOffset: to), boxHeightStyle: ui.BoxHeightStyle.max)) {
      final Rect rect = box.toRect();
      if (lines.isNotEmpty && (lines.last.top - rect.top).abs() < 1) {
        lines.last = lines.last.expandToInclude(rect);
      } else {
        lines.add(rect);
      }
    }
    return lines;
  }

  void _putOnPiece(Element e, List<int> way, _Rest left) {
    final InlineSpan? own = e.mounted ? _piecesOf(e) : null;
    if (own == null) return;
    final RenderParagraph ro = (e as RenderObjectElement).renderObject as RenderParagraph;
    final TextStyle was = _spanAt(ro.text, way).style ?? const TextStyle();
    final TextStyle now = _lettered(was, left, _styleAt(ro.text, way));
    if (now != was) ro.text = _changed(ro.text, way, style: now);
  }

  /// A paragraph that says its own again has forgotten all that was tried on its pieces.
  void _putBack(Element e) {
    if (!e.mounted || _piecesOf(e) == null) return;
    for (final _Tried tried in _tried.values) {
      if (identical(tried.element, e)) _put(tried);
    }
    for (final MapEntry(:int key, value: String text) in _said.entries) {
      if (identical(_boxes[key]?.element, e)) _write(key, text);
    }
  }

  // --- The theme --------------------------------------------------------------------------------------------------------------------

  /// The colours of the theme and its styles of text, by their names.
  void _paint(Widget theme) {
    _hasTheme = true;
    final dynamic data;
    final dynamic scheme;
    final dynamic letters;
    final Map<Object?, Object?> parts;
    try {
      data = (theme as dynamic).data;
      // How large the letters are depends on the script, and the theme itself only says what is special about them.
      (scheme, letters, parts) = (data.colorScheme, data.typography.englishLike.merge(data.textTheme), data.extensions as Map<Object?, Object?>);
    } catch (_) {
      return;
    }
    final Map<String, Color Function(dynamic)> beside = {
      'primaryColor': (dynamic d) => d.primaryColor as Color,
      'primaryColorLight': (dynamic d) => d.primaryColorLight as Color,
      'primaryColorDark': (dynamic d) => d.primaryColorDark as Color,
      'scaffoldBackgroundColor': (dynamic d) => d.scaffoldBackgroundColor as Color,
      'cardColor': (dynamic d) => d.cardColor as Color,
      'canvasColor': (dynamic d) => d.canvasColor as Color,
      'dividerColor': (dynamic d) => d.dividerColor as Color,
      'hintColor': (dynamic d) => d.hintColor as Color,
      'disabledColor': (dynamic d) => d.disabledColor as Color,
      'unselectedWidgetColor': (dynamic d) => d.unselectedWidgetColor as Color,
      'secondaryHeaderColor': (dynamic d) => d.secondaryHeaderColor as Color,
      'shadowColor': (dynamic d) => d.shadowColor as Color,
      'focusColor': (dynamic d) => d.focusColor as Color,
      'hoverColor': (dynamic d) => d.hoverColor as Color,
      'highlightColor': (dynamic d) => d.highlightColor as Color,
      'splashColor': (dynamic d) => d.splashColor as Color,
    };
    final Map<String, String> found = {};
    _tellOf(found, '--tasweer-brightness', () => (data.brightness as ui.Brightness).name);
    for (final MapEntry(key: String name, value: Color Function(dynamic) read) in beside.entries) {
      _tellOf(found, '--color-$name', () => _css(read(data)));
    }
    final int now = version();
    if (scheme == _theme && letters == _letterTheme && mapEquals(found, _beside) && (parts.isEmpty || (now == _painted && mapEquals(parts, _parts)))) return;
    _beside = Map<String, String>.of(found);
    _theme = scheme;
    _letterTheme = letters;
    _parts = parts;
    _painted = now;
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
      'background': (dynamic s) => s.background as Color,
      'onBackground': (dynamic s) => s.onBackground as Color,
      'surfaceVariant': (dynamic s) => s.surfaceVariant as Color,
      'surfaceBright': (dynamic s) => s.surfaceBright as Color,
      'surfaceDim': (dynamic s) => s.surfaceDim as Color,
      'surfaceTint': (dynamic s) => s.surfaceTint as Color,
      'shadow': (dynamic s) => s.shadow as Color,
      'scrim': (dynamic s) => s.scrim as Color,
      'primaryFixed': (dynamic s) => s.primaryFixed as Color,
      'primaryFixedDim': (dynamic s) => s.primaryFixedDim as Color,
      'onPrimaryFixed': (dynamic s) => s.onPrimaryFixed as Color,
      'onPrimaryFixedVariant': (dynamic s) => s.onPrimaryFixedVariant as Color,
      'secondaryFixed': (dynamic s) => s.secondaryFixed as Color,
      'secondaryFixedDim': (dynamic s) => s.secondaryFixedDim as Color,
      'onSecondaryFixed': (dynamic s) => s.onSecondaryFixed as Color,
      'onSecondaryFixedVariant': (dynamic s) => s.onSecondaryFixedVariant as Color,
      'tertiaryFixed': (dynamic s) => s.tertiaryFixed as Color,
      'tertiaryFixedDim': (dynamic s) => s.tertiaryFixedDim as Color,
      'onTertiaryFixed': (dynamic s) => s.onTertiaryFixed as Color,
      'onTertiaryFixedVariant': (dynamic s) => s.onTertiaryFixedVariant as Color,
    };
    final Map<String, TextStyle? Function(dynamic)> styles = {
      'displayLarge': (dynamic t) => t.displayLarge as TextStyle?,
      'displayMedium': (dynamic t) => t.displayMedium as TextStyle?,
      'displaySmall': (dynamic t) => t.displaySmall as TextStyle?,
      'headlineLarge': (dynamic t) => t.headlineLarge as TextStyle?,
      'headlineMedium': (dynamic t) => t.headlineMedium as TextStyle?,
      'headlineSmall': (dynamic t) => t.headlineSmall as TextStyle?,
      'titleLarge': (dynamic t) => t.titleLarge as TextStyle?,
      'titleMedium': (dynamic t) => t.titleMedium as TextStyle?,
      'titleSmall': (dynamic t) => t.titleSmall as TextStyle?,
      'bodyLarge': (dynamic t) => t.bodyLarge as TextStyle?,
      'bodyMedium': (dynamic t) => t.bodyMedium as TextStyle?,
      'bodySmall': (dynamic t) => t.bodySmall as TextStyle?,
      'labelLarge': (dynamic t) => t.labelLarge as TextStyle?,
      'labelMedium': (dynamic t) => t.labelMedium as TextStyle?,
      'labelSmall': (dynamic t) => t.labelSmall as TextStyle?,
    };
    for (final MapEntry(key: String name, value: Color Function(dynamic) read) in roles.entries) {
      _tellOf(found, '--color-$name', () => _css(read(scheme)));
    }
    for (final MapEntry(key: String name, value: TextStyle? Function(dynamic) read) in styles.entries) {
      _tellType(found, name, () => read(letters));
    }
    final Added ways = parts.isEmpty ? const {} : (added?.call() ?? const {});
    for (final Object? part in parts.values) {
      _tellPart(found, '${part.runtimeType}', part, ways);
    }
    final String said = jsonEncode(found);
    if (said != _saidOfTheme) _mirror?.theme((_saidOfTheme = said).toJS);
  }

  /// An app in the look of an iPhone has these alone. In one of Material its theme goes around them.
  void _paintPlain(Widget theme) {
    final Map<String, Color Function(dynamic)> colors = {
      'primaryColor': (dynamic d) => d.primaryColor as Color,
      'primaryContrastingColor': (dynamic d) => d.primaryContrastingColor as Color,
      'barBackgroundColor': (dynamic d) => d.barBackgroundColor as Color,
      'scaffoldBackgroundColor': (dynamic d) => d.scaffoldBackgroundColor as Color,
    };
    final Map<String, String> found = {};
    _tellOf(found, '--tasweer-brightness', () => ((theme as dynamic).data.brightness as ui.Brightness? ?? WidgetsBinding.instance.platformDispatcher.platformBrightness).name);
    for (final MapEntry(key: String name, value: Color Function(dynamic) read) in colors.entries) {
      _tellOf(found, '--color-$name', () => _css(read((theme as dynamic).data)));
    }
    final String said = jsonEncode(found);
    if (said != _saidOfPlain) _mirror?.theme((_saidOfPlain = said).toJS);
  }

  /// All colours that are on the page now, whoever has painted them: grounds, words with icons, and lines. A bar, a chip or a switch of Flutter itself has no element there. And all fonts that words there have.
  String seen() {
    final ({Set<String> grounds, Set<String> inks, Set<String> lines, Set<String> fonts}) found = (grounds: {}, inks: {}, lines: {}, fonts: {});
    void add(Iterable<Set<String>> kinds, Object? color) {
      if (color is! Color || color.a == 0) return;
      for (final Set<String> kind in kinds) {
        kind.add(_css(color));
      }
    }

    void line(BorderSide side) => side.style == BorderStyle.none || side.width == 0 ? null : add([found.lines], side.color);
    void form(Object? shape) {
      if (shape == null) return;
      if (shape is OutlinedBorder) return line(shape.side);
      if (shape is Border) return [shape.top, shape.right, shape.bottom, shape.left].forEach(line);
      // The frame of a field, and the line under a tab.
      if (_ask(() => (shape as dynamic).borderSide) case final BorderSide side) line(side);
    }

    void ground(Object? decoration) {
      if (decoration is! BoxDecoration && decoration is! ShapeDecoration) return form(decoration);
      add([found.grounds], (decoration as dynamic).color);
      form(decoration is ShapeDecoration ? decoration.shape : (decoration as BoxDecoration).border);
    }

    void paint(CustomPainter? painter) {
      if (painter == null) return;
      form(_ask(() => (painter as dynamic).border));
      ground(_ask(() => (painter as dynamic).indicator));
      final bool? isOn = painter is ToggleablePainter ? painter.position.value > 0.5 : null;
      for (final String name in _paintsOf[painter.runtimeType] ??= [..._paints.keys.where((String name) => _ask(() => _paints[name]!(painter)) is Color?)]) {
        if (isOn == null || !name.startsWith(isOn ? 'inactive' : 'active')) add([found.grounds, found.inks], _ask(() => _paints[name]!(painter)));
      }
    }

    void write(InlineSpan? span, TextStyle? around) {
      if (span is! TextSpan) return;
      final TextStyle? style = around?.merge(span.style) ?? span.style;
      if (span.text?.isNotEmpty ?? false) {
        add([found.inks], style?.color);
        if (_fontOf(style) case final String font) found.fonts.add(font);
      }
      for (final InlineSpan inner in span.children ?? const []) {
        write(inner, style);
      }
    }

    void look(Element e) {
      if (_isHidden(e) || (e is RenderObjectElement && _isLost(e.renderObject))) return;
      final Widget widget = e.widget;
      switch (e is RenderObjectElement ? e.renderObject : null) {
        case RenderParagraph(:final InlineSpan? text) || RenderEditable(:final InlineSpan? text):
          write(text, null);
        case RenderDecoratedBox(:final Decoration decoration):
          ground(decoration);
        case RenderPhysicalModel(:final Color color) || RenderPhysicalShape(:final Color color):
          add([found.grounds], color);
        case RenderCustomPaint(:final CustomPainter? painter, :final CustomPainter? foregroundPainter):
          paint(painter);
          paint(foregroundPainter);
        default:
      }
      if (widget is ColoredBox) add([found.grounds], widget.color);
      switch (_names[widget.runtimeType] ??= widget.runtimeType.toString()) {
        case 'Ink':
          ground((widget as dynamic).decoration);
        case '_BorderContainer':
          add([found.grounds], (widget as dynamic).fillColor);
          form((widget as dynamic).border);
        case '_SliderRenderObjectWidget':
          for (final Object? Function(dynamic) read in [(dynamic all) => all.activeTrackColor, (dynamic all) => all.inactiveTrackColor, (dynamic all) => all.thumbColor]) {
            add([found.grounds, found.inks], _ask(() => read((widget as dynamic).sliderTheme)));
          }
      }
      e.debugVisitOnstageChildren(look);
    }

    WidgetsBinding.instance.rootElement?.visitChildElements(look);
    return jsonEncode({'grounds': [...found.grounds], 'inks': [...found.inks], 'lines': [...found.lines], 'fonts': [...found.fonts]});
  }

  /// What the painters of Flutter call the colours that they are told. A switch has some for each of its two ends.
  static final Map<String, Object? Function(dynamic)> _paints = {
    'color': (dynamic one) => one.color,
    'valueColor': (dynamic one) => one.valueColor,
    'trackColor': (dynamic one) => one.trackColor,
    'dividerColor': (dynamic one) => one.dividerColor,
    'activeColor': (dynamic one) => one.activeColor,
    'activeTrackColor': (dynamic one) => one.activeTrackColor,
    'checkColor': (dynamic one) => one.checkColor,
    'inactiveColor': (dynamic one) => one.inactiveColor,
    'inactiveTrackColor': (dynamic one) => one.inactiveTrackColor,
  };
  final Map<Type, List<String>> _paintsOf = {};

  static Object? _ask(Object? Function() read) {
    try {
      return read();
    } catch (_) {
      return null;
    }
  }

  /// An older Flutter does not have all of them, and what the app keeps may not be there yet.
  void _tellOf(Map<String, String> found, String name, String? Function() read) {
    try {
      if (read() case final String value) found[name] = value;
    } catch (_) {}
  }

  /// What a thing of the app has, by the ways to it: `primary`, or `colors.primary`.
  void _tellPart(Map<String, String> found, String home, Object? part, Added ways) {
    for (final MapEntry(key: String way, value: Object? Function(dynamic) read) in (ways[home] ?? const {}).entries) {
      final String name = '$home-${way.replaceAll('.', '-')}';
      _tellOf(found, '--color-$name', () => read(part) is Color ? _css(read(part)! as Color) : null);
      _tellType(found, name, () => read(part) is TextStyle ? read(part)! as TextStyle : null);
    }
  }

  /// A style of text. How far apart its letters are is no part of a font, and goes beside it.
  void _tellType(Map<String, String> found, String name, TextStyle? Function() read) {
    _tellOf(found, '--type-$name', () => _fontOf(read()));
    _tellOf(found, '--tracking-$name', () => read()?.letterSpacing == null ? null : _px(read()!.letterSpacing!));
  }

  /// What the app keeps for its pages beside the theme of Flutter. Its classes are asked the way that its pages do it.
  void _askPage() {
    final Element? page = _page;
    final Given ways = page == null ? const {} : (given?.call() ?? const {});
    if (ways.isEmpty) return;
    final List<Object?> got = [];
    for (final Object? Function(BuildContext) get in ways.values) {
      Object? part;
      try {
        part = get(page!);
      } catch (_) {}
      got.add(part);
    }
    // Some make a new one each time that they are asked.
    final List<Object?> now = [version(), _theme, page, for (final Object? part in got) part.runtimeType];
    final bool isKnown = listEquals(now, _asked.take(now.length).toList());
    if (isKnown && (listEquals(got, _asked.skip(now.length).toList()) || _clock.elapsedMilliseconds - _askedAt < 500)) return;
    _asked = [...now, ...got];
    _askedAt = _clock.elapsedMilliseconds;
    final Map<String, String> found = {};
    final Added all = added?.call() ?? const {};
    for (final (int i, String home) in ways.keys.indexed) {
      _tellPart(found, home, got[i], all);
    }
    final String said = jsonEncode(found);
    if (said != _saidOfPage) _mirror?.theme((_saidOfPage = said).toJS);
  }
}
