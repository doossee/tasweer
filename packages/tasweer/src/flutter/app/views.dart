// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// Parts of the screen that a phone draws itself: a map, a page of the web, what its camera sees. Here is a drawing of the same size in the
// place of each, so that everything around it is where it is on a phone.
import 'dart:async';
import 'dart:js_interop';
import 'dart:math';
import 'dart:ui' as ui;
import 'dart:ui_web' as ui_web;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'known.dart';

enum _Kind {
  map('Карта'),
  page('Веб-страница'),
  sheet('Документ PDF'),
  ad('Реклама'),
  pay('Pay'),
  camera('Камера'),
  video('Видео'),
  other('Видно на телефоне');

  const _Kind(this.words);
  final String words;

  /// By the name that a plugin has given to its view.
  static _Kind of(String name) {
    const Map<String, _Kind> all = <String, _Kind>{
      'ad_widget|admob|banner|native_?ad': ad, 'map|[2d]gis': map, 'pdf': sheet, 'apple_?pay|google_?pay': pay, 'video|player|youtube': video, 'web|browser': page, 'camera|scanner|qr|barcode|agora|rtc': camera, //
    };
    return all.entries.where((MapEntry<String, _Kind> one) => RegExp(one.key).hasMatch(name.toLowerCase())).firstOrNull?.value ?? other;
  }
}

/// Pictures of a camera go by this number and those after it, among all pictures that come from the phone by themselves.
const int camera = 7001;

@JS('document.createElement')
external JSObject _element(String name);

@JS('tasweerPhone.sayBriefly')
external void _sayBriefly(String? words, String ground, String color, double size, String place, double seconds, bool isRound);

String _css(int argb) => 'rgb(${argb >> 16 & 255} ${argb >> 8 & 255} ${argb & 255} / ${(argb >> 24 & 255) / 255})';

/// Words that a phone shows over an app for a moment. Null takes them away.
bool sayBriefly(Map<Object?, Object?>? told) {
  String color(String name, String otherwise) => told?[name] is int ? _css(told![name]! as int) : otherwise;
  double number(String name, double otherwise) => (told?[name] as num? ?? otherwise).toDouble();
  final bool isRound = defaultTargetPlatform != TargetPlatform.iOS;
  final double seconds = isRound ? (told?['length'] == 'long' ? 3.5 : 2) : number('time', 1).clamp(1, 10);
  _sayBriefly(told?['msg'] as String?, color('bgcolor', 'rgb(0 0 0 / .8)'), color('textcolor', '#fff'), number('fontSize', 16), '${told?['gravity']}', seconds, isRound);
  return true;
}

/// [put] sets a function in the place of one of Flutter that nothing on a page answers.
void openViews(void Function(String library, String owner, Map<String, Object> all, {String how}) put) {
  const String library = 'package:flutter/src/widgets/platform_view.dart';
  for (final String name in <String>['UiKitView', 'AppKitView', 'AndroidView', 'AndroidViewSurface']) {
    put(library, name, how: 'each', <String, Object>{'createState': (StatefulWidget _) => _View()});
  }
  // This one asks the phone for its view and then shows it by one of those above.
  final Set<String> known = <String>{};
  put(library, 'PlatformViewLink', how: 'before', <String, Object>{
    'createState': (PlatformViewLink link) {
      if (known.add(link.viewType)) ui_web.platformViewRegistry.registerViewFactory(link.viewType, (int _) => _element('div'));
    },
  });
  put('package:flutter/src/widgets/texture.dart', 'Texture', how: 'each', <String, Object>{
    'createRenderObject': (Texture it, BuildContext _) => _Picture(textureId: it.textureId, freeze: it.freeze, filterQuality: it.filterQuality),
  });
}

class _View extends State<StatefulWidget> {
  final int _id = platformViewsRegistry.getNextPlatformViewId();
  late final _Kind _kind;
  _Map? _map;
  String _address = '';

  @override
  void initState() {
    super.initState();
    // Views of all kinds have these, but nothing that says so.
    final dynamic view = widget;
    if (view is AndroidViewSurface) {
      _kind = _Kind.of(context.findAncestorWidgetOfExactType<PlatformViewLink>()?.viewType ?? '');
      return;
    }
    _kind = _Kind.of(view.viewType as String);
    final Object? told = view.creationParams;
    if (_kind == _Kind.map) _map = _Map.all[_id] = _Map(told);
    if (told case {'initialUrl': final String address} || {'initialUrlRequest': {'url': final String address}}) _address = address;
    final void Function(int)? tell = view.onPlatformViewCreated as void Function(int)?;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      tell?.call(_id);
      if (view.viewType == _inApp) _bring();
    });
  }

  static const String _inApp = 'com.pichillilorenzo/flutter_inappwebview';

  /// The page of this plugin has come.
  void _bring() {
    void say(String name, String key, Object told) => callApp('${_inApp}_$_id', name, <String, Object>{key: told});
    say('onLoadStart', 'url', _address);
    say('onProgressChanged', 'progress', 100);
    say('onLoadStop', 'url', _address);
  }

  @override
  void dispose() {
    _Map.all.remove(_id);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _kind == _Kind.page ? pageOf(_address) : CustomPaint(painter: _Painter(_kind, _map), child: const SizedBox.expand());
}

/// The same for a page of the web that has this address.
Widget pageOf(String address) => CustomPaint(painter: _Painter(_Kind.page, null, Uri.tryParse(address)?.host ?? ''), child: const SizedBox.expand());

class _Painter extends CustomPainter {
  _Painter(this.kind, this.map, [this.name = '']) : super(repaint: map);
  final _Kind kind;
  final _Map? map;
  final String name;

  @override
  void paint(Canvas canvas, Size size) => _draw(canvas, size, kind, map: map, name: name);
  @override
  bool shouldRepaint(_Painter was) => was.kind != kind || was.map != map || was.name != name;
}

/// A picture that a phone would put on the screen by itself, see [Texture].
class _Picture extends TextureBox {
  _Picture({required super.textureId, super.freeze, super.filterQuality});

  /// It is as large as the picture that it stands for, and shown at another size. The words on it are to be of theirs.
  @override
  void paint(PaintingContext context, Offset offset) {
    final double by = max((localToGlobal(const Offset(1, 0)) - localToGlobal(Offset.zero)).distance, 1e-3);
    context.canvas
      ..save()
      ..translate(offset.dx, offset.dy)
      ..scale(1 / by);
    _draw(context.canvas, size * by, textureId >= camera ? _Kind.camera : _Kind.video);
    context.canvas.restore();
  }
}

/// What the camera has taken. It has more pixels than a screen, so all that is drawn on it is larger too.
Future<ui.Image> photo(Size size) {
  final ui.PictureRecorder recorder = ui.PictureRecorder();
  final double by = size.shortestSide / 390;
  _draw(Canvas(recorder)..scale(by), size / by, _Kind.camera);
  return recorder.endRecording().toImage(size.width.round(), size.height.round());
}

Paint _of(int color, [double line = 0]) => Paint()
  ..color = Color(color)
  ..style = line == 0 ? PaintingStyle.fill : PaintingStyle.stroke
  ..strokeWidth = line
  ..strokeCap = StrokeCap.round
  ..strokeJoin = StrokeJoin.round;

void _draw(Canvas canvas, Size size, _Kind kind, {_Map? map, String name = ''}) {
  if (size.isEmpty) return;
  canvas
    ..save()
    ..clipRect(Offset.zero & size);
  final bool isDark = kind == _Kind.camera || kind == _Kind.video;
  canvas.drawRRect(
    RRect.fromRectAndRadius(Offset.zero & size, Radius.circular(kind == _Kind.pay ? 8 : 0)),
    _of(switch (kind) { _Kind.map => 0xFFF1F3F4, _Kind.page || _Kind.sheet => 0xFFFFFFFF, _Kind.ad => 0xFFFEF6D8, _Kind.pay => 0xFF000000, _ => isDark ? 0xFF1F2937 : 0xFFE5E7EB }),
  );
  switch (kind) {
    case _Kind.map:
      _drawTown(canvas, size);
      map?._drawPins(canvas, size);
    case _Kind.page || _Kind.sheet:
      for (double top = 24; top < size.height; top += 22) {
        final double part = <double>[0.9, 0.8, 0.86, 0.5][(top - 24) ~/ 22 % 4];
        canvas.drawRRect(RRect.fromLTRBR(20, top, 20 + (size.width - 40) * part, top + 8, const Radius.circular(4)), _of(0xFFEEF0F3));
      }
    default:
      break;
  }
  _drawWords(canvas, size, kind, name.isEmpty ? kind.words : '${kind.words} $name', isDark: isDark);
  canvas.restore();
}

/// Streets around the middle, the same again and again for a view of any size.
void _drawTown(Canvas canvas, Size size) {
  const double step = 260;
  final Offset middle = size.center(Offset.zero);
  for (double x = middle.dx - (middle.dx / step).ceil() * step; x < size.width; x += step) {
    for (double y = middle.dy - (middle.dy / step).ceil() * step; y < size.height; y += step) {
      canvas
        ..drawRect(Rect.fromLTWH(x + 20, y + 150, 90, 80), _of(0xFFCFE8D2))
        ..drawLine(Offset(x, y), Offset(x + step, y), _of(0xFFFFFFFF, 12))
        ..drawLine(Offset(x, y), Offset(x, y + step), _of(0xFFFFFFFF, 12));
      for (final double at in <double>[65, 130, 195]) {
        canvas
          ..drawLine(Offset(x + at, y), Offset(x + at, y + (at == 65 ? 140 : step)), _of(0xFFFFFFFF, 5))
          ..drawLine(Offset(x + (at == 195 ? 120 : 0), y + at), Offset(x + step, y + at), _of(0xFFFFFFFF, 5));
      }
    }
  }
  final Path river = Path()
    ..moveTo(-20, size.height * 0.2)
    ..cubicTo(size.width * 0.35, size.height * 0.1, size.width * 0.3, size.height * 0.4, size.width + 20, size.height * 0.28);
  canvas.drawPath(river, _of(0xFFAFD9F5, 22));
}

/// The name of what is here. It is small, and in the corner of what an app puts other things on.
void _drawWords(Canvas canvas, Size size, _Kind kind, String said, {required bool isDark}) {
  final TextPainter words = TextPainter(
    text: TextSpan(text: said, style: TextStyle(fontSize: kind == _Kind.pay ? 18 : 12, height: 1.2, fontWeight: FontWeight.w500, color: Color(kind == _Kind.pay ? 0xFFFFFFFF : (isDark ? 0xFFD1D5DB : 0xFF6B7280)))),
    textDirection: TextDirection.ltr,
  )..layout();
  if (words.width + 24 > size.width || words.height + 8 > size.height) return;
  final Offset at = kind == _Kind.map ? Offset(12, size.height - words.height - 12) : size.center(Offset(-words.width / 2, -words.height / 2 + (isDark && size.height > 120 ? 28 : 0)));
  if (kind == _Kind.map || kind == _Kind.page || kind == _Kind.sheet) canvas.drawRRect(RRect.fromRectAndRadius(const EdgeInsets.symmetric(horizontal: 8, vertical: 4).inflateRect(at & words.size), const Radius.circular(8)), _of(0xE6FFFFFF));
  words.paint(canvas, at);
  if (!isDark || size.height <= 120) return;
  // A camera, and the sign that something plays.
  final Offset sign = size.center(const Offset(0, -10));
  final Paint line = _of(0xFFD1D5DB, 2);
  if (kind == _Kind.video) {
    canvas.drawPath(Path()..addPolygon(<Offset>[sign + const Offset(-9, -12), sign + const Offset(13, 0), sign + const Offset(-9, 12)], true), _of(0xFFD1D5DB));
  } else {
    canvas
      ..drawRRect(RRect.fromRectAndRadius(Rect.fromCenter(center: sign, width: 40, height: 28), const Radius.circular(6)), line)
      ..drawCircle(sign, 7, line)
      ..drawLine(sign + const Offset(-7, -18), sign + const Offset(7, -18), line);
  }
}

/// A map is told where to look and which places are to be marked, see the plugin `google_maps_flutter`.
class _Map extends ChangeNotifier {
  _Map(Object? told) {
    if (told is! Map<Object?, Object?>) return;
    if (told['initialCameraPosition'] case final Map<Object?, Object?> at) _look(at);
    _mark(told);
  }

  /// By the numbers of their views.
  static final Map<int, _Map> all = <int, _Map>{};

  (double, double) _middle = (0, 0);
  double _zoom = 12;
  Size _size = const Size(400, 400);
  final Map<Object?, (double, double)> _pins = <Object?, (double, double)>{};

  static (double, double)? _placeIn(Object? told) => switch (told) {
    <Object?>[final num latitude, final num longitude] => (latitude.toDouble(), longitude.toDouble()),
    _ => null,
  };

  void _look(Map<Object?, Object?> at) {
    _middle = _placeIn(at['target']) ?? _middle;
    _zoom = (at['zoom'] as num?)?.toDouble() ?? _zoom;
  }

  void _mark(Object? told) {
    if (told is! Map<Object?, Object?>) return;
    for (final String name in <String>['markersToAdd', 'markersToChange']) {
      for (final Object? one in told[name] as List<Object?>? ?? const <Object?>[]) {
        if (one case final Map<Object?, Object?> pin) {
          final (double, double)? place = _placeIn(pin['position']);
          if (place != null && pin['visible'] != false) _pins[pin['markerId']] = place;
        }
      }
    }
    (told['markerIdsToRemove'] as List<Object?>?)?.forEach(_pins.remove);
    notifyListeners();
  }

  void _go(Object? told) {
    final Object? how = told is Map<Object?, Object?> ? told['cameraUpdate'] : null;
    switch (how) {
      case <Object?>['newCameraPosition', final Map<Object?, Object?> at]:
        _look(at);
      case <Object?>['newLatLng', final Object at]:
        _middle = _placeIn(at) ?? _middle;
      case <Object?>['newLatLngZoom', final Object at, final num zoom]:
        _middle = _placeIn(at) ?? _middle;
        _zoom = zoom.toDouble();
      case <Object?>['newLatLngBounds', <Object?>[final Object one, final Object other], final num padding]:
        _show(_placeIn(one), _placeIn(other), padding.toDouble());
      case <Object?>['zoomIn']:
        _zoom++;
      case <Object?>['zoomOut']:
        _zoom--;
      case <Object?>['zoomTo', final num zoom]:
        _zoom = zoom.toDouble();
      case <Object?>['zoomBy', final num by, ...]:
        _zoom += by;
      default:
        return;
    }
    notifyListeners();
  }

  void _show((double, double)? one, (double, double)? other, double padding) {
    if (one == null || other == null) return;
    final (Offset from, Offset to) = (_flat(one), _flat(other));
    _middle = _round((from + to) / 2);
    final Offset wide = Offset(max((from - to).dx.abs(), 1e-9), max((from - to).dy.abs(), 1e-9));
    double fit(double room, double part) => log(max(room - 2 * padding, 1) / 256 / part) / ln2;
    _zoom = min(fit(_size.width, wide.dx), fit(_size.height, wide.dy)).clamp(2, 20);
  }

  /// A place on the flat map of the whole world, which is one wide and one high.
  static Offset _flat((double, double) place) {
    final double angle = place.$1.clamp(-85.05, 85.05) * pi / 180;
    return Offset((place.$2 + 180) / 360, (1 - log(tan(angle) + 1 / cos(angle)) / pi) / 2);
  }

  static (double, double) _round(Offset at) => (atan((exp(pi * (1 - 2 * at.dy)) - exp(-pi * (1 - 2 * at.dy))) / 2) * 180 / pi, at.dx * 360 - 180);

  double get _scale => 256 * pow(2, _zoom).toDouble();
  Offset _onView((double, double) place) => (_flat(place) - _flat(_middle)) * _scale + _size.center(Offset.zero);
  (double, double) _onEarth(Offset at) => _round(_flat(_middle) + (at - _size.center(Offset.zero)) / _scale);

  void _drawPins(Canvas canvas, Size size) {
    _size = size;
    for (final (double, double) place in _pins.values) {
      final Offset at = _onView(place);
      final Path pin = Path()
        ..moveTo(at.dx, at.dy)
        ..cubicTo(at.dx - 2, at.dy - 12, at.dx - 12, at.dy - 16, at.dx - 12, at.dy - 26)
        ..arcToPoint(Offset(at.dx + 12, at.dy - 26), radius: const Radius.circular(12))
        ..cubicTo(at.dx + 12, at.dy - 16, at.dx + 2, at.dy - 12, at.dx, at.dy);
      canvas
        ..drawPath(pin, _of(0xFFE5483D))
        ..drawCircle(at + const Offset(0, -26), 4.5, _of(0xFFFFFFFF));
    }
  }
}

/// What the map with this number says to an app.
Map<String, FutureOr<Object?> Function(dynamic told)> mapAnswers(int id) {
  final _Map? map = _Map.all[id];
  if (map == null) return const <String, FutureOr<Object?> Function(dynamic)>{};
  List<double> said((double, double) place) => <double>[place.$1, place.$2];
  return <String, FutureOr<Object?> Function(dynamic)>{
    'markers#update': (dynamic told) => map._mark(told),
    'markers#isInfoWindowShown': (_) => false,
    for (final String name in <String>['camera#move', 'camera#animate']) name: (dynamic told) => map._go(told),
    'map#setStyle': (_) => <Object?>[true, null],
    'map#getZoomLevel': (_) => map._zoom,
    'map#getVisibleRegion': (_) => <String, Object>{'southwest': said(map._onEarth(map._size.bottomLeft(Offset.zero))), 'northeast': said(map._onEarth(map._size.topRight(Offset.zero)))},
    'map#getScreenCoordinate': (dynamic told) {
      final Offset at = map._onView(_Map._placeIn(told) ?? map._middle);
      return <String, int>{'x': at.dx.round(), 'y': at.dy.round()};
    },
    'map#getLatLng': (dynamic told) => said(map._onEarth(Offset((told['x'] as num).toDouble(), (told['y'] as num).toDouble()))),
  };
}
