// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// Threads. An app for phones gives long work to another one, and parts of it that are written for the phone call it back from there. A page has
// only one thread, so here that work is done in its turn, and what one thread says to another goes from hand to hand.
import 'dart:async';
import 'dart:isolate';
import 'dart:js_interop';
import 'dart:typed_data';
import 'dart:ui' as ui;

typedef Put = void Function(String library, String owner, Map<String, Object> all, {String how});

/// Does something when all that goes on now is done. See phone.js.
@JS('tasweerPhone.soon')
external void _soon(JSFunction run);

/// The libraries of the page ask for the thread that calls them, by its number.
@JS('tasweerPhone.threadNow')
external set _threadNow(JSFunction run);

/// A thing of a class that lets nobody make one. It can do only this. See phone.js.
@JS('tasweerPhone.handed')
external ExternalDartReference<Object> _makeHanded(JSFunction materialize);

void openThreads(Put put) {
  const String library = 'dart:isolate';
  put(library, 'Isolate', <String, Object>{'run': _run, 'spawn': _spawn, 'exit': _exit, 'resolvePackageUri': (Uri _) async => null, 'resolvePackageUriSync': (Uri _) => null});
  final Isolate main = Isolate(_Port(null).sendPort);
  _threadNow = (() => _Thread.now?._number ?? 0).toJS;
  put(library, 'Isolate', how: 'read', <String, Object>{'current': () => _Thread.now?.its ?? main, 'packageConfig': () async => null, 'packageConfigSync': () => null});
  put(library, 'Isolate', how: 'readOfEach', <String, Object>{'debugName': (Isolate it) => _threads[it] == null ? 'main' : _threads[it]!.name});
  put(library, 'Isolate', how: 'each', <String, Object>{
    'kill': (Isolate it, {int priority = Isolate.beforeNextEvent}) => _threads[it]?.end(),
    'addOnExitListener': (Isolate it, SendPort port, {Object? response}) => _threads[it]?.ends[port] = response,
    'removeOnExitListener': (Isolate it, SendPort port) => _threads[it]?.ends.remove(port),
    'addErrorListener': (Isolate it, SendPort port) => _threads[it]?.errors.add(port),
    'removeErrorListener': (Isolate it, SendPort port) => _threads[it]?.errors.remove(port),
    'ping': (Isolate it, SendPort port, {Object? response, int priority = Isolate.immediate}) => _threads[it]?.isOver ?? false ? null : port.send(response),
    'setErrorsFatal': (Isolate it, bool isSo) => _threads[it]?.endsAtErrors = isSo,
    '_pause': (Isolate _, Capability _) {},
    'resume': (Isolate it, Capability _) => _threads[it]?.begin(),
  });
  // What `ReceivePort()` stands for in the Dart of browsers.
  put(library, '_ReceivePort', <String, Object>{'new': ([String debugName = '']) => _Port(_Thread.now)});
  put(library, 'ReceivePort', <String, Object>{'fromRawReceivePort': (RawReceivePort port) => port is _RawPort ? port.port : _Port(_Thread.now)});
  put(library, 'RawReceivePort', <String, Object>{'new': ([Function? handler, String debugName = '']) => _RawPort()..handler = handler});
  put(library, 'Capability', <String, Object>{'new': _Token.new});
  put(library, 'TransferableTypedData', <String, Object>{'fromList': _handed});
  put('package:flutter/src/foundation/_isolates_web.dart', '', <String, Object>{'compute': _compute});

  final Map<String, dynamic> named = <String, dynamic>{};
  put('dart:ui', 'IsolateNameServer', <String, Object>{
    'lookupPortByName': (String name) => named[name],
    'registerPortWithName': (dynamic port, String name) {
      final bool isNew = !named.containsKey(name);
      named.putIfAbsent(name, () => port);
      return isNew;
    },
    'removePortNameMapping': (String name) => named.remove(name) != null,
  });
  // A part that is written for the phone gets a number for each function that it may call.
  final List<Function> functions = <Function>[];
  put('dart:ui', 'PluginUtilities', <String, Object>{
    'getCallbackHandle': (Function function) {
      if (!functions.contains(function)) functions.add(function);
      return ui.CallbackHandle.fromRawHandle(functions.indexOf(function) + 1);
    },
    'getCallbackFromHandle': (ui.CallbackHandle handle) => functions.elementAtOrNull(handle.toRawHandle() - 1),
  });
  final _Root root = _Root();
  put('dart:ui', 'RootIsolateToken', how: 'read', <String, Object>{'instance': () => root});
  put('package:flutter/src/services/_background_isolate_binary_messenger_web.dart', 'BackgroundIsolateBinaryMessenger', <String, Object>{'ensureInitialized': (ui.RootIsolateToken _) {}});
}

class _Token implements Capability {}

class _Root implements ui.RootIsolateToken {}

/// Thrown by a thread that ends itself.
class _End implements Exception {}

/// The threads that the app has begun.
final Expando<_Thread> _threads = Expando<_Thread>();

/// What may still call a thread: a line on which it listens, or a time that it has set for itself.
abstract interface class _Call {
  /// Nothing comes of it any more, and nobody is told.
  void stop();
}

/// One of them, with those who are told of its end and of its errors. It ends by itself when all is done and nothing calls it any more.
class _Thread {
  _Thread(this.name, this._does, {this.endsAtErrors = true}) {
    _threads[its] = this;
  }
  static int _last = 0;
  final int _number = ++_last;
  final String? name;
  final void Function() _does;
  bool endsAtErrors;
  final Isolate its = Isolate(_Port(null).sendPort, pauseCapability: _Token(), terminateCapability: _Token());

  /// The one in which something is done now, and null for that of the app itself.
  static _Thread? get now => Zone.current[_Thread] as _Thread?;

  final Map<SendPort, Object?> ends = <SendPort, Object?>{};
  final Set<SendPort> errors = <SendPort>{};
  final Set<_Call> _calls = <_Call>{};
  bool _hasBegun = false;
  bool _isDone = false;
  bool isOver = false;

  /// Does something in it. What goes wrong there and is not awaited is told to [fails].
  R? inside<R>(R Function() run, [void Function(Object error, StackTrace stack)? fails]) => runZoned(
    run,
    zoneValues: <Object?, Object?>{_Thread: this},
    zoneSpecification: ZoneSpecification(
      handleUncaughtError: fails == null ? null : (_, _, _, Object error, StackTrace stack) => fails(error, stack),
      createTimer: (_, ZoneDelegate parent, Zone zone, Duration after, void Function() run) => _Time(
        this,
        (_Time it) => parent.createTimer(zone, after, () {
          it.cancel();
          run();
        }),
      ),
      createPeriodicTimer: (_, ZoneDelegate parent, Zone zone, Duration every, void Function(Timer it) run) => _Time(this, (_Time it) => parent.createPeriodicTimer(zone, every, (_) => run(it))),
    ),
  );

  /// One that has been made to wait begins when it is let go.
  void begin() {
    if (_hasBegun) return;
    _hasBegun = true;
    inside(() => Timer.run(_work), _fail);
  }

  Future<void> _work() async {
    try {
      // What it does may take its time, though nobody was to wait for that.
      await (_does as dynamic Function())();
    } finally {
      _isDone = true;
      _look();
    }
  }

  void add(_Call call) => _calls.add(call);
  void drop(_Call call) {
    if (_calls.remove(call)) _look();
  }

  /// What has just come may still lead to something, so it is looked at once more when all that is done.
  void _look() {
    bool isIdle() => _isDone && _calls.isEmpty;
    if (isIdle()) _soon((() => isIdle() ? end() : null).toJS);
  }

  void end() {
    _hasBegun = isOver = true;
    for (final _Call call in _calls) {
      call.stop();
    }
    _calls.clear();
    ends
      ..forEach((SendPort port, Object? response) => port.send(response))
      ..clear();
  }

  void _fail(Object error, StackTrace stack) {
    if (error is _End) return end();
    if (errors.isEmpty) Zone.root.handleUncaughtError(error, stack);
    for (final SendPort port in errors) {
      port.send(<Object?>['$error', '$stack']);
    }
    if (endsAtErrors) end();
  }
}

/// A time that a thread has set for itself.
class _Time implements Timer, _Call {
  _Time(this._thread, Timer Function(_Time it) set) {
    _timer = set(this);
    _thread.add(this);
  }
  final _Thread _thread;
  late final Timer _timer;

  @override
  void stop() => _timer.cancel();
  @override
  void cancel() {
    stop();
    _thread.drop(this);
  }

  @override
  int get tick => _timer.tick;
  @override
  bool get isActive => _timer.isActive;
}

Future<R> _run<R>(FutureOr<R> Function() computation, {String? debugName}) async {
  final _Thread thread = _Thread(debugName, () {});
  try {
    return await thread.inside(computation) as R;
  } finally {
    thread.end();
  }
}

Future<R> _compute<M, R>(FutureOr<R> Function(M message) callback, M message, {String? debugLabel}) async {
  // What is on the screen by now is drawn before.
  await null;
  return _run(() => callback(message), debugName: debugLabel);
}

Never _exit([SendPort? port, Object? message]) {
  port?.send(message);
  throw _End();
}

Future<Isolate> _spawn<T>(void Function(T message) entryPoint, T message, {bool paused = false, bool errorsAreFatal = true, SendPort? onExit, SendPort? onError, String? debugName}) async {
  final _Thread thread = _Thread(debugName, () => entryPoint(message), endsAtErrors: errorsAreFatal);
  if (onExit != null) thread.ends[onExit] = null;
  if (onError != null) thread.errors.add(onError);
  if (!paused) thread.begin();
  return thread.its;
}

/// One end of a line between threads, and the other one is its [sendPort]. Who does not want to hear more of it has closed it by that.
class _Port extends Stream<dynamic> implements ReceivePort, _Call {
  _Port(this._thread) {
    _thread?.add(this);
  }
  final _Thread? _thread;
  late final StreamController<dynamic> _heard = StreamController<dynamic>(sync: true, onCancel: close);
  bool _isOpen = true;

  @override
  late final SendPort sendPort = _Mouth((Object? message) => _isOpen ? _heard.add(message) : null);
  @override
  void stop() => _isOpen = false;
  @override
  void close() {
    stop();
    unawaited(_heard.close());
    _thread?.drop(this);
  }

  @override
  StreamSubscription<dynamic> listen(void Function(dynamic message)? onData, {Function? onError, void Function()? onDone, bool? cancelOnError}) =>
      _heard.stream.listen(onData, onError: onError, onDone: onDone, cancelOnError: cancelOnError);
}

class _RawPort implements RawReceivePort {
  final _Port port = _Port(_Thread.now);
  Function? _handler;

  @override
  set handler(Function? next) {
    if (_handler == null && next != null) port.listen((dynamic message) => _handler?.call(message));
    _handler = next;
  }

  @override
  SendPort get sendPort => port.sendPort;
  @override
  void close() => port.close();
  @override
  bool get keepIsolateAlive => true;
  @override
  set keepIsolateAlive(bool value) {}
}

class _Mouth implements SendPort {
  _Mouth(this._say);
  final void Function(Object? message) _say;

  /// The other thread hears it when its turn has come.
  @override
  void send(Object? message) => _soon(Zone.current.bindCallbackGuarded(() => _say(message)).toJS);
}

/// Bytes that are handed from one thread to another. Only one of them can take them.
Object _handed(List<TypedData> parts) {
  final BytesBuilder all = BytesBuilder();
  for (final TypedData part in parts) {
    all.add(Uint8List.sublistView(part));
  }
  ByteBuffer? bytes = Uint8List.fromList(all.takeBytes()).buffer;
  JSArrayBuffer take() {
    final ByteBuffer? taken = bytes;
    if (taken == null) throw ArgumentError('Attempt to materialize object that was transferred already.');
    bytes = null;
    return taken.toJS;
  }

  return _makeHanded(take.toJS).toDartObject;
}
