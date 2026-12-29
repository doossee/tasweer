// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// An app that is made for phones counts on what no browser has: it asks which phone it is on, keeps files there, and talks to parts of it that
// are written for iOS and Android. Here is something in the place of all that, for the app to begin and to show what it looks like. What it
// asks of other servers is in phone.js.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:js_interop';
import 'dart:ui' as ui;
import 'dart:ui_web' as ui_web;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

@JS('tasweerPhone')
external _Page get _page;

extension type _Page._(JSObject _) implements JSObject {
  external _Shelf get files;
  external bool get isOnline;
  external String get language;

  /// Puts a function of Dart in the place of one that only says that it is not for browsers. It is in a list, because a function by itself is
  /// not let through to a page. [isRead] is a name that is read, and not called.
  external void stand(String library, String owner, String name, ExternalDartReference<List<Object>> run, bool isRead);
  external void allow();
}

/// Where the files of the app are. They stay there when it starts anew.
extension type _Shelf._(JSObject _) implements JSObject {
  external JSUint8Array? read(String path);
  external void write(String path, JSUint8Array bytes);
  external void drop(String path);
  external int since(String path);
  external JSArray<JSString> names();
}

/// Gives a message of the app to its plugins.
typedef Pass = Future<void> Function(String channel, ByteData? data, ui.PlatformMessageResponseCallback? answer);

/// Comes before all else. [phone] is what the app is used on, and [pass] is there when some of its plugins have something for browsers.
void standIn({required TargetPlatform phone, bool isOnlyThere = false, Pass? pass}) {
  // An app that is only for phones is on one, whatever it is shown on here.
  String system() => (isOnlyThere ? phone : defaultTargetPlatform).name.toLowerCase();
  void put(String library, String owner, Map<String, Object> all, {bool isRead = false}) {
    all.forEach((String name, Object run) => _page.stand(library, owner, name, <Object>[run].toExternalReference, isRead));
  }

  put('dart:io', 'Platform', isRead: true, <String, Object>{
    'operatingSystem': system,
    for (final String name in <String>['Android', 'IOS', 'MacOS', 'Windows', 'Linux', 'Fuchsia']) 'is$name': () => system() == name.toLowerCase(),
    'operatingSystemVersion': () => system() == 'ios' ? 'Version 18.2 (Build 22C150)' : '15',
    'localeName': () => _page.language.replaceAll('-', '_'),
    'pathSeparator': () => '/',
    'numberOfProcessors': () => 6,
    'localHostname': () => 'localhost',
    'version': () => '3.10.0 (stable)',
    'environment': () => const <String, String>{},
    'executable': () => '',
    'resolvedExecutable': () => '',
    'executableArguments': () => const <String>[],
    'packageConfig': () => null,
    'script': () => Uri.parse('file:///main.dart'),
  });
  put('dart:io', 'InternetAddress', <String, Object>{'lookup': _Address.lookup, 'tryParse': _Address.tryParse, 'new': _Address.of});
  put('dart:isolate', 'Isolate', <String, Object>{'run': _run});
  _page.allow();
  IOOverrides.global = _Phone();
  ui_web.setPluginHandler((String channel, ByteData? data, ui.PlatformMessageResponseCallback? answer) {
    void reply(ByteData? said) => answer?.call(said ?? _instead(channel, data));
    pass == null ? reply(null) : unawaited(pass(channel, data, reply));
  });
}

/// A browser has only one thread for the code of a page.
Future<R> _run<R>(FutureOr<R> Function() computation, {String? debugName}) async => computation();

/// What a part of the app that is written for iOS and Android might say. Most of them are only told to begin.
ByteData? _instead(String channel, ByteData? data) {
  if (channel.startsWith('dev.flutter.pigeon.')) return const StandardMessageCodec().encodeMessage(<Object?>[null]);
  const StandardMethodCodec codec = StandardMethodCodec();
  final String name;
  try {
    name = codec.decodeMethodCall(data).method;
  } catch (_) {
    return null;
  }
  return codec.encodeSuccessEnvelope(channel.endsWith('/path_provider') ? _folderFor(name) : (RegExp('^(is|has|can|are)[A-Z]').hasMatch(name) ? false : null));
}

Object? _folderFor(String name) {
  final String? folder = switch (name) {
    'getTemporaryDirectory' || 'getApplicationCacheDirectory' || 'getExternalCacheDirectories' => 'cache',
    'getApplicationSupportDirectory' => 'support',
    'getApplicationDocumentsDirectory' => 'documents',
    'getLibraryDirectory' => 'library',
    'getStorageDirectory' || 'getExternalStorageDirectories' => 'storage',
    'getDownloadsDirectory' => 'downloads',
    _ => null,
  };
  if (folder == null) return null;
  final String path = '/phone/$folder';
  Directory(path).createSync(recursive: true);
  return name.endsWith('Directories') ? <String>[path] : path;
}

/// An address on the net. Nobody can tell the number of one here, and an app only asks to know whether there is a net at all.
class _Address implements InternetAddress {
  _Address(this.host);

  static InternetAddress of(String address, {InternetAddressType? type}) => _Address(address);
  static InternetAddress? tryParse(String address) => _number.hasMatch(address) ? _Address(address) : null;
  static Future<List<InternetAddress>> lookup(String host, {InternetAddressType type = InternetAddressType.any}) async {
    if (!_page.isOnline) throw SocketException("Failed host lookup: '$host'", osError: const OSError('No address associated with hostname', 7));
    return <InternetAddress>[_Address(host)];
  }

  static final RegExp _number = RegExp(r'^\d{1,3}(\.\d{1,3}){3}$');

  @override
  final String host;
  @override
  String get address => _number.hasMatch(host) ? host : '192.0.2.1';
  @override
  Uint8List get rawAddress => Uint8List.fromList(address.split('.').map(int.parse).toList());
  @override
  InternetAddressType get type => InternetAddressType.IPv4;
  @override
  bool get isLoopback => address.startsWith('127.');
  @override
  bool get isLinkLocal => address.startsWith('169.254.');
  @override
  bool get isMulticast => false;
  @override
  Future<InternetAddress> reverse() async => this;
}

/// A line to a server. Some apps open one only to see that it can be opened.
class _Line extends Stream<Uint8List> implements Socket {
  @override
  StreamSubscription<Uint8List> listen(void Function(Uint8List)? onData, {Function? onError, void Function()? onDone, bool? cancelOnError}) => const Stream<Uint8List>.empty().listen(onData, onDone: onDone);
  @override
  void destroy() {}
  @override
  Future<void> close() async {}
  @override
  Future<void> flush() async {}
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// What an app writes for the one who runs it from a terminal.
class _Paper implements Stdout {
  @override
  bool get hasTerminal => false;
  @override
  bool get supportsAnsiEscapes => false;
  @override
  void write(Object? what) => debugPrint('$what');
  @override
  void writeln([Object? what = '']) => debugPrint('$what');
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// The files of the phone and its lines to servers.
final class _Phone extends IOOverrides {
  String _at = '/';

  @override
  File createFile(String path) => _File(path);
  @override
  Directory createDirectory(String path) => _Folder(path);
  @override
  Directory getCurrentDirectory() => _Folder(_at);
  @override
  void setCurrentDirectory(String path) => _at = path;
  @override
  Directory getSystemTempDirectory() => _Folder('/phone/cache');
  @override
  Future<FileStat> stat(String path) async => statSync(path);
  @override
  FileStat statSync(String path) => _About(path);
  @override
  Future<bool> fseIdentical(String one, String other) async => fseIdenticalSync(one, other);
  @override
  bool fseIdenticalSync(String one, String other) => _whole(one) == _whole(other);
  @override
  Future<FileSystemEntityType> fseGetType(String path, bool followLinks) async => fseGetTypeSync(path, followLinks);
  @override
  FileSystemEntityType fseGetTypeSync(String path, bool followLinks) => _typeOf(_whole(path));
  @override
  bool fsWatchIsSupported() => false;
  @override
  Stream<FileSystemEvent> fsWatch(String path, int events, bool recursive) => const Stream<FileSystemEvent>.empty();
  @override
  Future<Socket> socketConnect(dynamic host, int port, {dynamic sourceAddress, int sourcePort = 0, Duration? timeout}) async {
    if (!_page.isOnline) throw const SocketException('Network is unreachable');
    return _Line();
  }

  @override
  Stdout get stdout => _Paper();
  @override
  Stdout get stderr => _Paper();
}

/// The place of a file without turns on the way to it.
String _whole(String path) {
  final List<String> steps = <String>[];
  for (final String step in path.split('/')) {
    if (step == '..' && steps.isNotEmpty) steps.removeLast();
    if (step != '..' && step != '.' && step.isNotEmpty) steps.add(step);
  }
  return '/${steps.join('/')}';
}

/// A folder is known by a name with a slash at its end.
FileSystemEntityType _typeOf(String place) {
  final Iterable<String> all = _page.files.names().toDart.map((JSString name) => name.toDart);
  if (all.contains(place)) return FileSystemEntityType.file;
  return all.any((String name) => name.startsWith(place == '/' ? '/' : '$place/')) ? FileSystemEntityType.directory : FileSystemEntityType.notFound;
}

const OSError _missing = OSError('No such file or directory', 2);

class _About implements FileStat {
  _About(String path) : _place = _whole(path);
  final String _place;

  @override
  FileSystemEntityType get type => _typeOf(_place);
  @override
  int get size => _page.files.read(_place)?.toDart.length ?? 0;
  @override
  DateTime get modified => DateTime.fromMillisecondsSinceEpoch(_page.files.since(_place));
  @override
  DateTime get changed => modified;
  @override
  DateTime get accessed => modified;
  @override
  int get mode => 420;
  @override
  String modeString() => 'rw-r--r--';
}

/// A file or a folder.
abstract class _Thing implements FileSystemEntity {
  _Thing(this.path) : _place = _whole(path);
  @override
  final String path;
  final String _place;

  @override
  Uri get uri => Uri.file(path);
  @override
  bool get isAbsolute => path.startsWith('/');
  @override
  Directory get parent => _Folder(FileSystemEntity.parentOf(path));
  @override
  Future<bool> exists() async => existsSync();
  @override
  Future<FileStat> stat() async => statSync();
  @override
  FileStat statSync() => _About(path);
  @override
  Future<String> resolveSymbolicLinks() async => _place;
  @override
  String resolveSymbolicLinksSync() => _place;
  @override
  Stream<FileSystemEvent> watch({int events = FileSystemEvent.all, bool recursive = false}) => const Stream<FileSystemEvent>.empty();
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _File extends _Thing implements File {
  _File(super.path);

  Uint8List get _bytes => _page.files.read(_place)?.toDart ?? (throw PathNotFoundException(path, _missing, 'Cannot open file'));
  void _put(List<int> bytes) => _page.files.write(_place, Uint8List.fromList(bytes).toJS);

  @override
  File get absolute => _File(_place);
  @override
  bool existsSync() => _page.files.read(_place) != null;
  @override
  void createSync({bool recursive = false, bool exclusive = false}) {
    if (!existsSync()) _put(const <int>[]);
  }

  @override
  Future<File> create({bool recursive = false, bool exclusive = false}) async => this..createSync();
  @override
  void deleteSync({bool recursive = false}) {
    _bytes;
    _page.files.drop(_place);
  }

  @override
  Future<FileSystemEntity> delete({bool recursive = false}) async => this..deleteSync();
  @override
  File copySync(String newPath) => _File(newPath).._put(_bytes);
  @override
  Future<File> copy(String newPath) async => copySync(newPath);
  @override
  File renameSync(String newPath) {
    final File next = copySync(newPath);
    deleteSync();
    return next;
  }

  @override
  Future<File> rename(String newPath) async => renameSync(newPath);
  @override
  int lengthSync() => _bytes.length;
  @override
  Future<int> length() async => lengthSync();
  @override
  DateTime lastModifiedSync() => statSync().modified;
  @override
  Future<DateTime> lastModified() async => lastModifiedSync();
  @override
  DateTime lastAccessedSync() => lastModifiedSync();
  @override
  Future<DateTime> lastAccessed() async => lastModifiedSync();

  @override
  Uint8List readAsBytesSync() => _bytes;
  @override
  Future<Uint8List> readAsBytes() async => _bytes;
  @override
  String readAsStringSync({Encoding encoding = utf8}) => encoding.decode(_bytes);
  @override
  Future<String> readAsString({Encoding encoding = utf8}) async => readAsStringSync(encoding: encoding);
  @override
  List<String> readAsLinesSync({Encoding encoding = utf8}) => const LineSplitter().convert(readAsStringSync(encoding: encoding));
  @override
  Future<List<String>> readAsLines({Encoding encoding = utf8}) async => readAsLinesSync(encoding: encoding);
  @override
  Stream<List<int>> openRead([int? start, int? end]) async* {
    yield _bytes.sublist(start ?? 0, end);
  }

  @override
  void writeAsBytesSync(List<int> bytes, {FileMode mode = FileMode.write, bool flush = false}) =>
      _put(<int>[if ((mode == FileMode.append || mode == FileMode.writeOnlyAppend) && existsSync()) ..._bytes, ...bytes]);
  @override
  Future<File> writeAsBytes(List<int> bytes, {FileMode mode = FileMode.write, bool flush = false}) async => this..writeAsBytesSync(bytes, mode: mode);
  @override
  void writeAsStringSync(String contents, {FileMode mode = FileMode.write, Encoding encoding = utf8, bool flush = false}) => writeAsBytesSync(encoding.encode(contents), mode: mode);
  @override
  Future<File> writeAsString(String contents, {FileMode mode = FileMode.write, Encoding encoding = utf8, bool flush = false}) async => this..writeAsStringSync(contents, mode: mode, encoding: encoding);
  @override
  IOSink openWrite({FileMode mode = FileMode.write, Encoding encoding = utf8}) {
    writeAsBytesSync(const <int>[], mode: mode);
    return IOSink(_Pen(this), encoding: encoding);
  }

  @override
  String toString() => "File: '$path'";
}

class _Pen implements StreamConsumer<List<int>> {
  _Pen(this.file);
  final File file;

  @override
  Future<void> addStream(Stream<List<int>> stream) => stream.forEach((List<int> bytes) => file.writeAsBytesSync(bytes, mode: FileMode.append));
  @override
  Future<void> close() async {}
}

class _Folder extends _Thing implements Directory {
  _Folder(super.path);

  /// All that is in it, by whole names.
  Iterable<String> get _names => _page.files.names().toDart.map((JSString name) => name.toDart).where((String name) => name.startsWith(_place == '/' ? '/' : '$_place/')).toList();

  @override
  Directory get absolute => _Folder(_place);
  @override
  bool existsSync() => _typeOf(_place) == FileSystemEntityType.directory;
  @override
  void createSync({bool recursive = false}) {
    if (!existsSync()) _page.files.write('$_place/', Uint8List(0).toJS);
  }

  @override
  Future<Directory> create({bool recursive = false}) async => this..createSync();
  @override
  Directory createTempSync([String? prefix]) => _Folder('$path/${prefix ?? ''}${DateTime.now().microsecondsSinceEpoch}')..createSync();
  @override
  Future<Directory> createTemp([String? prefix]) async => createTempSync(prefix);
  @override
  void deleteSync({bool recursive = false}) {
    for (final String name in _names) {
      _page.files.drop(name);
    }
  }

  @override
  Future<FileSystemEntity> delete({bool recursive = false}) async => this..deleteSync();
  @override
  Directory renameSync(String newPath) {
    for (final String name in _names) {
      _page.files.write('${_whole(newPath)}${name.substring(_place.length)}', _page.files.read(name)!);
      _page.files.drop(name);
    }
    return _Folder(newPath);
  }

  @override
  Future<Directory> rename(String newPath) async => renameSync(newPath);
  @override
  List<FileSystemEntity> listSync({bool recursive = false, bool followLinks = true}) {
    final Map<String, FileSystemEntity> found = <String, FileSystemEntity>{};
    for (final String name in _names) {
      final List<String> steps = name.substring(_place == '/' ? 1 : _place.length + 1).split('/');
      String at = path.endsWith('/') ? path.substring(0, path.length - 1) : path;
      for (int i = 0; i < steps.length && steps[i].isNotEmpty && (recursive || i == 0); i++) {
        at = '$at/${steps[i]}';
        found[at] ??= i < steps.length - 1 ? _Folder(at) : _File(at);
      }
    }
    return found.values.toList();
  }

  @override
  Stream<FileSystemEntity> list({bool recursive = false, bool followLinks = true}) => Stream<FileSystemEntity>.fromIterable(listSync(recursive: recursive));
  @override
  String toString() => "Directory: '$path'";
}
