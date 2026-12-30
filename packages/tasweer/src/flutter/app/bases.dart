// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// The databases of a phone. Its plugins ask for them in words of their own, and those are heard in the page: see sqflite.js.
import 'dart:js_interop';

import 'package:flutter/services.dart';

@JS('tasweerPhone.askBase')
external JSPromise<_Answer> _ask(String channel, String name, JSAny? told);

extension type _Answer._(JSObject _) implements JSObject {
  external JSAny? get said;
  external _Failure? get failed;
}

extension type _Failure._(JSObject _) implements JSObject {
  external String get code;
  external String get message;
  external JSAny? get details;
}

Future<Object?> askBase(String channel, String name, Object? told) async {
  final _Answer answer = await _ask(channel, name, told.jsify()).toDart;
  if (answer.failed case final _Failure failed) throw PlatformException(code: failed.code, message: failed.message, details: failed.details.dartify());
  return answer.said.dartify();
}
