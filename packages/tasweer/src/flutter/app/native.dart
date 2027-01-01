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

  /// So many bytes, all of them zero.
  external int alloc(int size);

  /// The number of a line that the library may speak over. What it says comes to [hear].
  external int port(JSFunction hear);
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

/// How a structure lies in the memory. The code of the packages has one of these for each of them, see ffi.js, and structs.dart has all.
final class TasweerShape {
  TasweerShape(this._make, this._parts, {this.isUnion = false, this.most});
  final _Compound Function() _make;

  /// The name of a kind of numbers, the class of another structure, or many of one of these.
  final List<Object> _parts;
  final bool isUnion;

  /// A place may have to be a multiple of something, and here of no more than this.
  final int? most;

  late final (List<int>, int, int) _laid = _lay();
  List<int> get places => _laid.$1;
  int get size => _laid.$2;
  int get step => _laid.$3;

  (List<int>, int, int) _lay() {
    final List<int> places = <int>[];
    int at = 0, end = 0, widest = 1;
    for (final Object part in _parts) {
      final (int size, int own) = _about(part);
      final int step = min(own, most ?? own);
      places.add(at = isUnion ? 0 : _up(at, step));
      at += size;
      end = max(end, at);
      widest = max(widest, step);
    }
    return (places, _up(end, widest), widest);
  }

  static int _up(int at, int step) => (at + step - 1) ~/ step * step;
}

/// So many of one kind, in rows when there are several numbers.
final class TasweerMany {
  TasweerMany(this.of, this.sizes);
  final Object of;
  final List<int> sizes;

  /// What is in the first row.
  Object get inner => sizes.length > 1 ? TasweerMany(of, sizes.sublist(1)) : of;
}

/// How much room something takes, and what its place has to be a multiple of.
(int size, int step) _about(Object part) {
  if (part is TasweerMany) {
    final (int size, int step) = _about(part.inner);
    return (size * part.sizes.first, step);
  }
  final TasweerShape? shape = own.shapes[part];
  if (shape != null) return (shape.size, shape.step);
  final int size = _machine.sizeOf('$part');
  return (size, size);
}

int _sizeOf(Type type) => _about(type).$1;

/// A structure is made without a word of its place, by a constructor that its class has got for that.
int _nextAt = 0;
TasweerShape? _nextShape;

Object? _valueAt(int at, Object part) {
  _nextAt = at;
  if (part is TasweerMany) return Array<Never>._at(part);
  if (own.shapes[part] case final TasweerShape shape) {
    _nextShape = shape;
    return shape._make();
  }
  final String kind = '$part'.split('<').first;
  return _in(_machine.read(kind, at), kind);
}

void _putAt(int at, Object part, Object? value) => value is _Compound ? _copy(value, at) : _write('$part', at, value);

T _structAt<T extends _Compound>(int at) => _valueAt(at, T)! as T;
void _copy(_Compound value, int to) {
  final Uint8List all = _machine.buffer.toDart.asUint8List();
  all.setRange(to, to + _about(value is Array ? value._many! : value.runtimeType).$1, all, value._offsetInBytes);
}

/// Memory of its own for a structure that the app makes by itself, with what is in [from].
int _room(int size, TypedData? from, int offset) {
  final int at = _machine.alloc(size);
  if (from != null) _machine.buffer.toDart.asUint8List().setRange(at, at + size, Uint8List.sublistView(from, offset));
  return at;
}

T tasweerGet<T>(_Compound it, int index) => _valueAt(it._offsetInBytes + it._shape!.places[index], it._shape!._parts[index]) as T;
void tasweerSet(_Compound it, int index, Object? value) => _putAt(it._offsetInBytes + it._shape!.places[index], it._shape!._parts[index], value);

T _item<T>(Array<NativeType> it, int index) => _valueAt(_itemAt(it, index), it._many!.inner) as T;
void _setItem(Array<NativeType> it, int index, Object? value) => _putAt(_itemAt(it, index), it._many!.inner, value);
int _itemAt(Array<NativeType> it, int index) {
  final TasweerMany many = it._many!;
  // Of the last one in a structure nobody may say how long it is.
  if (many.sizes.first > 0) RangeError.checkValidIndex(index, it, null, many.sizes.first);
  return it._offsetInBytes + index * _about(many.inner).$1;
}

/// The library knows the end of a line between threads by a number, and speaks to it by that.
final Expando<int> _ports = Expando<int>();
int _portOf(SendPort port) => _ports[port] ??= _machine.port(((JSAny? said) => port.send(said.dartify())).toJS);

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
