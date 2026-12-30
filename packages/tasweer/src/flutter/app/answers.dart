// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// How a phone answers an app. The parts of plugins that are written for iOS and Android are not here, and most of them are only told to begin. But an app goes by the answers of some, and it gets
// those of known.dart.
import 'dart:async';

import 'package:flutter/services.dart';

import 'known.dart';
import 'views.dart';

typedef Reply = void Function(ByteData? said);

class Answers {
  Answers(Town town) : _known = Known(town).all;
  final Map<String, Map<String, Answer>> _known;

  static final RegExp _map = RegExp(r'^plugins\.flutter\.io/google_maps_(\d+)$');
  static final RegExp _family = RegExp('^google_mlkit(?=_)');
  static final RegExp _question = RegExp(r'(?:^|[^A-Za-z])(?:is|has|can|are)[A-Z]\w*$');
  static final RegExp _permission = RegExp(r'(?:^|[^A-Za-z])(?:request|check|has)\w*(?:Permission|Authorization|Access)s?$');

  /// [data] is what an app says to a part of it that is written for a phone, and [then] gets what that answers.
  void reply(String channel, ByteData? data, Reply then) {
    // Code that Pigeon writes has a channel for each function, and gets what that gives in a list.
    if (channel.startsWith('dev.flutter.pigeon.')) return then(const StandardMessageCodec().encodeMessage(<Object?>[null]));
    final (MethodCodec, String, Object?)? asked = _read(data);
    if (asked == null) return then(null);
    final (MethodCodec codec, String name, Object? told) = asked;
    void fail(Object error) => then(error is PlatformException ? codec.encodeErrorEnvelope(code: error.code, message: error.message, details: error.details) : codec.encodeErrorEnvelope(code: 'error', message: '$error'));
    final String? map = _map.firstMatch(channel)?[1];
    final Answer? answer = (map == null ? _known[channel] ?? _known[_family.firstMatch(channel)?[0]] : mapAnswers(int.parse(map)))?[name];
    try {
      final FutureOr<Object?> said = answer != null ? answer(told) : (_permission.hasMatch(name) ? true : (_question.hasMatch(name) ? false : null));
      if (said is Future<Object?>) {
        unawaited(said.then((Object? one) => then(codec.encodeSuccessEnvelope(one)), onError: fail));
      } else {
        then(codec.encodeSuccessEnvelope(said));
      }
    } catch (error) {
      fail(error);
    }
  }

  /// What is asked in either of the two ways that Flutter has for that. Null for other messages.
  static (MethodCodec, String, Object?)? _read(ByteData? data) {
    if (data == null || data.lengthInBytes == 0) return null;
    final int first = data.getUint8(0);
    try {
      if (first == 0x7b) {
        final MethodCall call = const JSONMethodCodec().decodeMethodCall(data);
        return (const JSONMethodCodec(), call.method, call.arguments);
      }
      final ReadBuffer buffer = ReadBuffer(data);
      final Object? name = const StandardMessageCodec().readValue(buffer);
      return name is String ? (const StandardMethodCodec(), name, buffer.hasRemaining ? _Partly().readValue(buffer) : null) : null;
    } catch (_) {
      return null;
    }
  }
}

/// Some plugins send things of their own kinds, which only they can read. This reads what is before the first of those.
class _Partly extends StandardMessageCodec {
  bool _isOver = false;

  @override
  Object? readValueOfType(int type, ReadBuffer buffer) {
    // A list and a map, see [StandardMessageCodec].
    if (type != 12 && type != 13) {
      try {
        return super.readValueOfType(type, buffer);
      } on FormatException {
        _isOver = true;
        return null;
      }
    }
    final int size = readSize(buffer);
    final List<Object?> list = <Object?>[];
    final Map<Object?, Object?> map = <Object?, Object?>{};
    for (int i = 0; i < size && !_isOver; i++) {
      final Object? one = readValue(buffer);
      if (type == 12) {
        list.add(one);
      } else if (!_isOver) {
        map[one] = readValue(buffer);
      }
    }
    return type == 12 ? list : map;
  }
}
