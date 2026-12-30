// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// Threads. An app for phones gives long work to another one, and parts of it that are written for the phone call it back from there. A page has
// only one thread, so here that work is done in its turn, and what one thread says to another goes from hand to hand.
import 'dart:async';
import 'dart:isolate';
import 'dart:ui' as ui;

typedef Put = void Function(String library, String owner, Map<String, Object> all, {String how});

void openThreads(Put put) {
  const String library = 'dart:isolate';
  put(library, 'Isolate', <String, Object>{'run': _run, 'spawn': _spawn, 'exit': _exit, 'resolvePackageUri': (Uri _) async => null, 'resolvePackageUriSync': (Uri _) => null});
  final Isolate main = Isolate(_Port().sendPort);
  put(library, 'Isolate', how: 'read', <String, Object>{'current': () => Zone.current[_Thread] ?? main, 'packageConfig': () async => null, 'packageConfigSync': () => null});
  put(library, 'Isolate', how: 'readOfEach', <String, Object>{'debugName': (Isolate it) => _threads[it] == null ? 'main' : _threads[it]!.name});
  put(library, 'Isolate', how: 'each', <String, Object>{
    'kill': (Isolate it, {int priority = Isolate.beforeNextEvent}) => _threads[it]?.end(),
    'addOnExitListener': (Isolate it, SendPort port, {Object? response}) => _threads[it]?.ends[port] = response,
    'removeOnExitListener': (Isolate it, SendPort port) => _threads[it]?.ends.remove(port),
    'addErrorListener': (Isolate it, SendPort port) => _threads[it]?.errors.add(port),
    'removeErrorListener': (Isolate it, SendPort port) => _threads[it]?.errors.remove(port),
    'ping': (Isolate _, SendPort port, {Object? response, int priority = Isolate.immediate}) => port.send(response),
    'setErrorsFatal': (Isolate it, bool isSo) => _threads[it]?.endsAtErrors = isSo,
    '_pause': (Isolate _, Capability _) {},
    'resume': (Isolate it, Capability _) => _threads[it]?.begin(),
  });
  // What `ReceivePort()` stands for in the Dart of browsers.
  put(library, '_ReceivePort', <String, Object>{'new': ([String debugName = '']) => _Port()});
  put(library, 'ReceivePort', <String, Object>{'fromRawReceivePort': (RawReceivePort port) => port is _RawPort ? port.port : _Port()});
  put(library, 'RawReceivePort', <String, Object>{'new': ([Function? handler, String debugName = '']) => _RawPort()..handler = handler});
  put(library, 'Capability', <String, Object>{'new': _Token.new});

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

/// One of them, with those who are told of its end and of its errors.
class _Thread {
  _Thread(this.name, this._does, {required this.endsAtErrors});
  final String? name;
  final void Function() _does;
  bool endsAtErrors;
  late final Isolate its;
  final Map<SendPort, Object?> ends = <SendPort, Object?>{};
  final Set<SendPort> errors = <SendPort>{};
  bool _hasBegun = false;

  /// One that has been made to wait begins when it is let go.
  void begin() {
    if (_hasBegun) return;
    _hasBegun = true;
    runZonedGuarded(() => Timer.run(_does), _fail, zoneValues: <Object?, Object?>{_Thread: its});
  }

  void end() {
    _hasBegun = true;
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

Future<R> _run<R>(FutureOr<R> Function() computation, {String? debugName}) async => computation();

Never _exit([SendPort? port, Object? message]) {
  port?.send(message);
  throw _End();
}

Future<Isolate> _spawn<T>(void Function(T message) entryPoint, T message, {bool paused = false, bool errorsAreFatal = true, SendPort? onExit, SendPort? onError, String? debugName}) async {
  final Isolate made = Isolate(_Port().sendPort, pauseCapability: _Token(), terminateCapability: _Token());
  final _Thread thread = _threads[made] = _Thread(debugName, () => entryPoint(message), endsAtErrors: errorsAreFatal)..its = made;
  if (onExit != null) thread.ends[onExit] = null;
  if (onError != null) thread.errors.add(onError);
  if (!paused) thread.begin();
  return made;
}

/// One end of a line between threads, and the other one is its [sendPort].
class _Port extends Stream<dynamic> implements ReceivePort {
  final StreamController<dynamic> _heard = StreamController<dynamic>();

  @override
  late final SendPort sendPort = _Mouth((Object? message) => _heard.isClosed ? null : _heard.add(message));
  @override
  void close() => unawaited(_heard.close());
  @override
  StreamSubscription<dynamic> listen(void Function(dynamic message)? onData, {Function? onError, void Function()? onDone, bool? cancelOnError}) =>
      _heard.stream.listen(onData, onError: onError, onDone: onDone, cancelOnError: cancelOnError);
}

class _RawPort implements RawReceivePort {
  final _Port port = _Port();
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
  void send(Object? message) => Timer.run(() => _say(message));
}
