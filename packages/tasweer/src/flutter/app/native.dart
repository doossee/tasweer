// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// A part of what stands here in the place of `dart:ffi`. Its classes are in the files beside this one, and what they want of a library for processors comes from an engine of the page: see native.js.
part of 'ffi.dart';

@JS('tasweerPhone.machine')
external _Machine? get _own;

extension type _Machine._(JSObject _) implements JSObject {
  external bool has(String library);

  /// The place of what the library has by this name, or the number of a function. It is 0 when there is no such thing.
  external int find(String name);
  external int sizeOf(String type);
  external JSArrayBuffer get buffer;
  external JSAny? read(String type, int at);
  external void write(String type, int at, JSAny? value);
  external JSAny? run(int at, String type, JSArray<JSAny?> told);

  /// The kinds of values that a function of this type is told, and at the end the kind of what comes of it.
  external JSArray<JSString> kindsOf(String type);
  external int put(String type, JSFunction run);
  external void drop(int at);
}

_Machine get _machine => _own ?? (throw UnsupportedError('dart:ffi'));

int _placeOf(String name) {
  final int at = _machine.find(name);
  return at != 0 ? at : throw ArgumentError("Failed to lookup symbol '$name': undefined symbol: $name");
}

DynamicLibrary _opened(String path) {
  if (_own?.has(path) ?? false) return DynamicLibrary._(path);
  throw ArgumentError("Failed to load dynamic library '$path': dlopen failed: library \"$path\" not found");
}

/// What a value of Dart is for the engine, and the other way round.
JSAny? _out(Object? value) => switch (value) {
  final Pointer<NativeType> place => place._at.toJS,
  final bool isSo => isSo.toJS,
  final num number => number.toJS,
  _ => null,
};
Object? _in(JSAny? value, String kind) => kind == 'Pointer' ? Pointer<Never>._(value.dartify()! as int) : value.dartify();

Object? _read(String type, int at) => _machine.read(type, at).dartify();
void _write(String type, int at, Object? value) => _machine.write(type, at, _out(value));

/// A function of the library. It is told all in one list.
typedef TasweerCall = Object? Function(List<Object?> told);

TasweerCall _called(int at, String type) {
  final _Machine machine = _machine;
  final String gives = machine.kindsOf(type).toDart.last.toDart;
  return (List<Object?> told) => _in(machine.run(at, type, <JSAny?>[for (final Object? one in told) _out(one)].toJS), gives);
}

TasweerCall tasweerFound<F extends Function>(String name) => _called(_placeOf(name), '$F');
Pointer<T> tasweerAt<T extends NativeType>(String name) => Pointer<T>._(_placeOf(name));

extension TasweerFunction<F extends Function> on Pointer<NativeFunction<F>> {
  D tasweerAs<D extends Function>(D Function(TasweerCall call) make) => make(_called(_at, '$F'));
}

/// Lets the engine call a function of the app. What goes wrong in it is told as any other fault of the app is, and the engine hears [otherwise].
int _put(String type, Function run, Object? otherwise, {bool isLater = false}) {
  final _Machine machine = _machine;
  final List<String> kinds = <String>[for (final JSString kind in machine.kindsOf(type).toDart) kind.toDart];
  final Zone zone = Zone.current;
  JSAny? heard(JSArray<JSAny?> told) {
    final List<Object?> values = <Object?>[for (final (int i, JSAny? value) in told.toDart.indexed) _in(value, kinds[i])];
    if (isLater) {
      zone.scheduleMicrotask(() => Function.apply(run, values));
      return null;
    }
    try {
      return _out(Function.apply(run, values));
    } catch (error, stack) {
      zone.handleUncaughtError(error, stack);
      return _out(otherwise);
    }
  }

  return machine.put(type, heard.toJS);
}

/// The same function has one number, however often it is given.
int _given(String type, Function run, Object? otherwise) => _numbers[(type, run)] ??= _put(type, run, otherwise);
final Map<(String, Function), int> _numbers = <(String, Function), int>{};

final class _Callable<T extends Function> implements NativeCallable<T> {
  _Callable(Function run, Object? otherwise, {bool isLater = false}) : nativeFunction = Pointer<NativeFunction<T>>._(_put('$T', run, otherwise, isLater: isLater));

  @override
  final Pointer<NativeFunction<T>> nativeFunction;
  @override
  bool keepIsolateAlive = true;
  bool _isOpen = true;

  @override
  void close() {
    if (_isOpen) _machine.drop(nativeFunction._at);
    _isOpen = false;
  }
}

/// Gives back what belongs to a thing that nobody has any more.
final class _Finalizer implements NativeFinalizer {
  _Finalizer(this.callback);

  // ignore: annotate_overrides
  final Pointer<NativeFinalizerFunction> callback;
  late final TasweerCall _end = _called(callback._at, '(Pointer) => Void');
  late final Finalizer<int> _gone = Finalizer<int>((int token) => _end(<Object?>[Pointer<Void>._(token)]));

  @override
  void attach(Finalizable value, Pointer<Void> token, {Object? detach, int? externalSize}) => _gone.attach(value, token._at, detach: detach);
  @override
  void detach(Object detach) => _gone.detach(detach);
}
