import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';
import 'dart:ui' show Color, ColorFilter, ImageFilter;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart' show GestureRecognizer;
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

typedef _Any = ExternalDartReference<Object?>;

/// See told.js.
@JS('tasweerTold')
external _Fields? get _fields;

extension type _Fields._(JSObject _) implements JSObject {
  external void each(_Any thing, JSFunction tell);
}

/// Somebody asks for more than a block may have.
class _Much implements Exception {}

/// Tells what the widgets of a block have been told: the words, the colours, the things of the app, and the widgets in them. With that the editor can write such a block where nobody knows the data of this page.
/// What a value looks like there stands in dart/spell.js.
class Teller {
  Teller(this.root, {required this.placeOf, required this.placeOfPiece});

  /// So many things may be in one value, in all of them, and in one another.
  static const int _most = 300;
  static const int _all = 6000;
  static const int _deep = 6;

  /// Nobody writes longer words into the code of a page.
  static const int _long = 12000;
  static const Map<String, Object?> _other = {'is': 'other'};

  final Element root;

  /// Where the code of the project has made them, as the bridge says it.
  final String? Function(Widget widget) placeOf;
  final String? Function(InlineSpan piece) placeOfPiece;

  final Map<Widget, Element> _elements = Map<Widget, Element>.identity();
  int _count = 0;

  /// How much the value may still have that is told now.
  int _left = _most;
  bool _hasTheme = false;

  /// The widget that is told now: the ones in it, and whether a function of the app gives it others.
  Set<Widget> _inside = Set<Widget>.identity();
  bool _isMaker = false;

  /// Widgets that show what such a function has given. They are told after all else, as far as there is room for them.
  final List<(Map<String, Object?>, Element, Set<Widget>)> _makers = [];

  /// The [piece] of a text, or the widget of the [root] itself. Nothing when it is too much.
  String? tell([InlineSpan? piece]) {
    _find(root);
    final Object? told;
    try {
      told = piece == null ? _widget(root.widget) : _piece(piece, 0);
    } on _Much {
      return null;
    }
    for (int i = 0; i < _makers.length; i++) {
      final (Map<String, Object?> maker, Element e, Set<Widget> inside) = _makers[i];
      final int count = _count;
      final int makers = _makers.length;
      try {
        maker['built'] = [for (final Widget widget in _shownBy(e, inside)) _widget(widget)];
      } on _Much {
        maker.remove('built');
        _count = count;
        _makers.length = makers;
      }
    }
    return jsonEncode(told);
  }

  void _find(Element e) {
    _elements[e.widget] ??= e;
    e.visitChildren(_find);
  }

  /// The widgets of the project that come next in this one, but for those that it has been told.
  List<Widget> _shownBy(Element e, Set<Widget> inside) {
    final List<Widget> found = [];
    void look(Element child) {
      if (inside.contains(child.widget)) return;
      placeOf(child.widget) == null ? child.visitChildren(look) : found.add(child.widget);
    }

    e.visitChildren(look);
    return found;
  }

  Map<String, Object?> _widget(Widget widget) {
    final (int left, Set<Widget> inside, bool isMaker) = (_left, _inside, _isMaker);
    inside.add(widget);
    _inside = Set<Widget>.identity();
    _isMaker = false;
    try {
      final Map<String, Object?> told = {'is': 'widget', 'at': ?placeOf(widget), 'of': _nameOf(widget)};
      told['has'] = _has(widget, (Object? value) => _whole(value));
      if (_elements[widget] case final Element e when _isMaker) _makers.add((told, e, _inside));
      return told;
    } finally {
      _left = left;
      _inside = inside;
      _isMaker = isMaker;
    }
  }

  Map<String, Object?> _piece(InlineSpan span, int deep) => {
    'is': 'widget',
    'at': ?placeOfPiece(span),
    'of': _nameOf(span),
    'has': _has(span, (Object? value) => _told(value, deep + 1))..removeWhere((String name, Object? value) => name == 'semanticsIdentifier' && value is String && value.startsWith('tasweer:')),
  };

  /// All of a value, or nothing of it.
  Object? _whole(Object? value) {
    final int count = _count;
    final int makers = _makers.length;
    _left = _most;
    try {
      return _told(value, 1);
    } on _Much {
      if (_count > _all) rethrow;
      _count = count;
      _makers.length = makers;
      return value != null && _nameOf(value) == 'ThemeData' ? _theme(value) : _other;
    }
  }

  /// A theme is more than one value may be, and the code says of it only what is another there. One of a block is told for all that, and takes no room from the others.
  Object? _theme(Object theme) {
    if (_hasTheme) return _other;
    _hasTheme = true;
    final int count = _count;
    try {
      return {'is': 'thing', 'of': 'ThemeData', 'has': _has(theme, _whole)};
    } on _Much {
      return _other;
    } finally {
      _count = count;
    }
  }

  /// What a thing has in its fields, without those that have nothing.
  Map<String, Object?> _has(Object thing, Object? Function(Object? value) told) {
    final Map<String, Object?> values = {};
    void keep(String name, _Any value) => values[name] = value.toDartObject;
    _fields?.each(thing.toExternalReference, keep.toJS);
    return {
      for (final MapEntry<String, Object?>(:String key, :Object? value) in values.entries)
        if (value != null && key != 'key' && key != '_location') key: told(value),
    };
  }

  Object? _told(Object? value, int deep) {
    _count++;
    if (_left-- <= 0 || _count > _all) throw _Much();
    if (value == null || value is bool) return value;
    if (value is String) return value.length > _long ? _other : value;
    if (value is num) {
      return value.isFinite ? value : {'is': 'one', 'of': 'double', 'name': value.isNaN ? 'nan' : value > 0 ? 'infinity' : 'negativeInfinity'};
    }
    if (value is Widget) return _widget(value);
    if (deep > _deep) return _other;
    try {
      return _thing(value, deep);
    } on _Much {
      rethrow;
    } catch (_) {
      // It is the code of the app that answers here.
      return _other;
    }
  }

  Object? _thing(Object value, int deep) {
    Object? inner(Object? one) => _told(one, deep + 1);
    switch (value) {
      case InlineSpan():
        return _piece(value, deep);
      case Color():
        return {'is': 'color', 'of': value.toARGB32()};
      case ColorFilter():
        // A browser has a class of its own for that, with the same in it.
        return {'is': 'thing', 'of': 'ColorFilter', 'has': {for (final MapEntry<String, Object?>(:String key, :Object? value) in _has(value, inner).entries) '_$key': value}};
      case ImageFilter():
        return {'is': 'thing', 'of': 'ImageFilter', 'has': _has(value, inner)..removeWhere((String name, Object? _) => name.startsWith('_'))};
      case CustomPainter() || CustomClipper<Object?>():
        // Somebody may listen to them as well, but they are made anew each time and say what they draw.
        return {'is': 'thing', 'of': _nameOf(value), 'has': _has(value, inner)};
      case Enum():
        return {'is': 'one', 'of': _nameOf(value), 'name': value.name};
      case Duration():
        return {'is': 'time', 'of': value.inMicroseconds};
      case DateTime():
        return {'is': 'date', 'of': value.toIso8601String()};
      case Uri():
        return {'is': 'uri', 'of': '$value'};
      case Function():
        if (_gives(value)) _isMaker = true;
        return const {'is': 'act'};
      case WidgetStateProperty<Object?>():
        final Object? plain = value.resolve(const {});
        // A style or a border that has other looks as well stands where a plain one may stand.
        return value is TextStyle || value is BorderSide || value is ShapeBorder || value is MouseCursor ? inner(plain) : {'is': 'state', 'of': inner(plain)};
      case Listenable() || Stream<Object?>() || Future<Object?>() || Sink<Object?>() || State() || BuildContext() || RenderObject() || Timer() || GlobalKey() || GestureRecognizer():
        return {
          'is': 'live',
          'of': _nameOf(value),
          'has': {
            ..._has(value, (Object? one) => one is num || one is bool ? one : null)..removeWhere((String name, Object? one) => one == null || (name.startsWith('_') && name != '_index')),
            if (value is ValueListenable<Object?>) 'value': inner(value.value),
          },
        };
      case List<Object?>():
        return [for (final Object? one in value) inner(one)];
      case Set<Object?>():
        return {'is': 'set', 'of': [for (final Object? one in value) inner(one)]};
      case Map<Object?, Object?>():
        return {'is': 'map', 'of': [for (final MapEntry<Object?, Object?> one in value.entries) [inner(one.key), inner(one.value)]]};
      case Iterable<Object?>() || Record() || Type() || Symbol() || BigInt() || JSObject():
        return _other;
    }
    return {'is': 'thing', 'of': _nameOf(value), 'has': _has(value, inner)};
  }

  static String _nameOf(Object thing) => '${thing.runtimeType}'.split('<').first;

  /// Whether a function gives a widget, or several of them.
  static bool _gives(Function f) =>
      f is Widget? Function() ||
      f is Widget? Function(Never) ||
      f is Widget? Function(Never, Never) ||
      f is Widget? Function(Never, Never, Never) ||
      f is Widget? Function(Never, Never, Never, Never) ||
      f is Widget? Function(Never, Never, Never, Never, Never) ||
      f is Iterable<Widget>? Function() ||
      f is Iterable<Widget>? Function(Never) ||
      f is Iterable<Widget>? Function(Never, Never);
}
