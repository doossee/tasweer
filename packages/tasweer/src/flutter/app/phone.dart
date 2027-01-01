// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// An app that is made for phones counts on what no browser has: it asks which phone it is on, keeps files there, and talks to parts of it that
// are written for iOS and Android. Here is something in the place of all that, for the app to begin and to show what it looks like. What it
// asks of other servers is in phone.js and line.dart, what it asks its phone in answers.dart, and what that shows in views.dart.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:js_interop';
import 'dart:math';
import 'dart:ui' as ui;
import 'dart:ui_web' as ui_web;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import 'answers.dart';
import 'known.dart';
import 'line.dart';
import 'longs.dart';
import 'threads.dart';
import 'views.dart';

@JS('tasweerPhone')
external _Page get _page;

extension type _Page._(JSObject _) implements JSObject {
  external JSPromise<JSAny?> get ready;
  external _Shelf get files;
  external bool get isOnline;
  external String get language;

  /// Puts a function of Dart in the place of one that only says that it is not for browsers. It is in a list, because a function by itself is
  /// not let through to a page. See phone.js for [how].
  external void stand(String library, String owner, String name, ExternalDartReference<List<Object>> run, String how);
  external void allow();
  external void openLongs();
  external void passFor(ExternalDartReference<Object> list, String kind);

  /// Gets a picture with the requests of the app itself.
  external set bring(JSFunction run);
}

extension type _Got._(JSObject _) implements JSObject {
  external factory _Got({int status, String kind, JSUint8Array bytes});
}

/// Where the files of the app are. They stay there when it starts anew, and when the page does. See shelf.js.
extension type _Shelf._(JSObject _) implements JSObject {
  /// Below zero when there is no such file.
  external int size(String path);
  external JSUint8Array? read(String path, [int from, int to]);
  external void write(String path, JSUint8Array bytes);
  external void put(String path, int at, JSUint8Array part);
  external void cut(String path, int size);
  external void move(String path, String to);
  external void drop(String path);
  external int since(String path);
  external JSArray<JSString> names();
}

/// Gives a message of the app to its plugins.
typedef Pass = Future<void> Function(String channel, ByteData? data, ui.PlatformMessageResponseCallback? answer);

/// Brings the files that the app has kept until now. It counts on them from its first line on.
Future<void> unpack() async {
  await _page.ready.toDart;
}

/// Comes before all else. [phone] is what the app is used on and [town] is where, and [pass] is there when some of its plugins have something for browsers.
/// One that is made [forBrowsers] too is to stop where it would stop there.
void standIn({required TargetPlatform phone, required Town town, bool isOnlyThere = false, bool forBrowsers = false, Pass? pass}) {
  // An app that is only for phones is on one, whatever it is shown on here.
  String system() => (isOnlyThere ? phone : defaultTargetPlatform).name.toLowerCase();
  void put(String library, String owner, Map<String, Object> all, {String how = ''}) {
    all.forEach((String name, Object run) => _page.stand(library, owner, name, <Object>[run].toExternalReference, how));
  }

  put('dart:io', 'Platform', how: 'read', <String, Object>{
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
  put('dart:io', 'InternetAddress', <String, Object>{'lookup': lookUp, 'tryParse': (String address) => Address.isOne(address) ? Address(address) : null, 'new': (String address, {InternetAddressType? type}) => Address(address)});
  put('dart:io', 'InternetAddress', how: 'read', <String, Object>{
    'loopbackIPv4': () => Address('127.0.0.1'),
    'loopbackIPv6': () => Address('::1'),
    'anyIPv4': () => Address('0.0.0.0'),
    'anyIPv6': () => Address('::'),
  });
  put('dart:io', '_ProcessUtils', <String, Object>{'_pid': (Object? _) => 4242});
  // What the code wants to know of its build is put in when that is made, where it says `const`. Without that word it asks as it runs, and a phone only knows what libraries it has.
  final RegExp ofBrowsers = RegExp(r'^dart\.library\.(js|html|web|svg|indexed)');
  bool has(String name) => name.startsWith('dart.library.') && !ofBrowsers.hasMatch(name);
  put('dart:core', 'bool', <String, Object>{'fromEnvironment': (String name, {bool defaultValue = false}) => has(name) || defaultValue, 'hasEnvironment': has});
  put('dart:core', 'int', <String, Object>{'fromEnvironment': (String name, {int defaultValue = 0}) => defaultValue});
  put('dart:core', 'String', <String, Object>{'fromEnvironment': (String name, {String defaultValue = ''}) => has(name) ? 'true' : defaultValue});
  openLines((String owner, Map<String, Object> all, {bool isRead = false}) => put('dart:io', owner, all, how: isRead ? 'read' : ''));
  if (!forBrowsers) {
    _page.openLongs();
    openLongs(put, (Object list, String kind) => _page.passFor(list.toExternalReference, kind));
  }
  openThreads(put);
  openViews(put);
  _page.allow();
  _page.bring = ((JSString address, JSArray<JSString> headers) => _bring(address.toDart, headers.toDart).toJS).toJS;
  IOOverrides.global = _Phone();
  final Answers answers = Answers(town);
  ui_web.setPluginHandler((String channel, ByteData? data, ui.PlatformMessageResponseCallback? answer) {
    void say(ByteData? said) => answer?.call(said);
    void reply(ByteData? said) => said == null ? answers.reply(channel, data, say) : say(said);
    pass == null ? reply(null) : unawaited(pass(channel, data, reply));
  });
}

/// Parts of plugins that are written in Dart for a phone. One that cannot begin here leaves its plugin without it.
void beginWith(List<void Function()> parts) {
  for (final void Function() part in parts) {
    try {
      part();
    } catch (error) {
      debugPrint('$error');
    }
  }
}

/// Null when the app does not get there either.
Future<_Got?> _bring(String address, List<JSString> headers) async {
  final HttpClient client = HttpClient();
  try {
    final HttpClientRequest asked = await client.getUrl(Uri.parse(address));
    for (int i = 0; i + 1 < headers.length; i += 2) {
      asked.headers.set(headers[i].toDart, headers[i + 1].toDart);
    }
    final HttpClientResponse said = await asked.close();
    final Uint8List bytes = await consolidateHttpClientResponseBytes(said);
    return _Got(status: said.statusCode, kind: said.headers.contentType?.mimeType ?? 'application/octet-stream', bytes: bytes.toJS);
  } catch (_) {
    return null;
  } finally {
    client.close();
  }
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
  Future<Socket> socketConnect(dynamic host, int port, {dynamic sourceAddress, int sourcePort = 0, Duration? timeout}) => Line.to(host, port).open(timeout);
  @override
  Future<ConnectionTask<Socket>> socketStartConnect(dynamic host, int port, {dynamic sourceAddress, int sourcePort = 0}) async => Line.to(host, port).begin();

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
  int get size => max(_page.files.size(_place), 0);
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

  Uint8List get _bytes => _page.files.read(_place)?.toDart ?? (throw _gone());
  PathNotFoundException _gone() => PathNotFoundException(path, _missing, 'Cannot open file');
  void _put(List<int> bytes) => _page.files.write(_place, Uint8List.fromList(bytes).toJS);
  static bool _isMore(FileMode mode) => mode == FileMode.append || mode == FileMode.writeOnlyAppend;

  @override
  File get absolute => _File(_place);
  @override
  bool existsSync() => _page.files.size(_place) >= 0;
  @override
  void createSync({bool recursive = false, bool exclusive = false}) {
    if (!existsSync()) _put(const <int>[]);
  }

  @override
  Future<File> create({bool recursive = false, bool exclusive = false}) async => this..createSync();
  @override
  void deleteSync({bool recursive = false}) {
    if (!existsSync()) throw _gone();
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
    if (!existsSync()) throw _gone();
    _page.files.move(_place, _whole(newPath));
    return _File(newPath);
  }

  @override
  Future<File> rename(String newPath) async => renameSync(newPath);
  @override
  int lengthSync() => existsSync() ? _page.files.size(_place) : throw _gone();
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
  void setLastModifiedSync(DateTime time) {}
  @override
  Future<void> setLastModified(DateTime time) async {}
  @override
  void setLastAccessedSync(DateTime time) {}
  @override
  Future<void> setLastAccessed(DateTime time) async {}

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
    final int size = min(end ?? lengthSync(), lengthSync());
    for (int at = start ?? 0; at < size; at += _step) {
      yield _page.files.read(_place, at, min(at + _step, size))!.toDart;
    }
  }

  /// A file comes in parts of this size.
  static const int _step = 65536;

  @override
  void writeAsBytesSync(List<int> bytes, {FileMode mode = FileMode.write, bool flush = false}) =>
      _isMore(mode) && existsSync() ? _page.files.put(_place, lengthSync(), Uint8List.fromList(bytes).toJS) : _put(bytes);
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
  RandomAccessFile openSync({FileMode mode = FileMode.read}) {
    if (mode == FileMode.write || mode == FileMode.writeOnly) {
      _put(const <int>[]);
    } else if (mode != FileMode.read) {
      createSync();
    } else if (!existsSync()) {
      throw _gone();
    }
    return _Open(this, _isMore(mode) ? lengthSync() : 0);
  }

  @override
  Future<RandomAccessFile> open({FileMode mode = FileMode.read}) async => openSync(mode: mode);

  @override
  String toString() => "File: '$path'";
}

/// A file that is read and written in parts, at any place of it.
class _Open implements RandomAccessFile {
  _Open(this._file, this._at);
  final _File _file;
  int _at;

  String get _place => _file._place;
  @override
  String get path => _file.path;

  @override
  Uint8List readSync(int count) {
    final Uint8List found = _page.files.read(_place, _at, _at + count)!.toDart;
    _at += found.length;
    return found;
  }

  @override
  int readByteSync() => readSync(1).firstOrNull ?? -1;
  @override
  int readIntoSync(List<int> buffer, [int start = 0, int? end]) {
    final Uint8List found = readSync((end ?? buffer.length) - start);
    buffer.setAll(start, found);
    return found.length;
  }

  @override
  void writeFromSync(List<int> buffer, [int start = 0, int? end]) {
    final Uint8List part = Uint8List.fromList(buffer.sublist(start, end));
    _page.files.put(_place, _at, part.toJS);
    _at += part.length;
  }

  @override
  int writeByteSync(int value) {
    writeFromSync(<int>[value]);
    return 1;
  }

  @override
  void writeStringSync(String string, {Encoding encoding = utf8}) => writeFromSync(encoding.encode(string));
  @override
  int positionSync() => _at;
  @override
  void setPositionSync(int position) => _at = position;
  @override
  void truncateSync(int length) => _page.files.cut(_place, length);
  @override
  int lengthSync() => _file.lengthSync();
  @override
  void flushSync() {}
  @override
  void lockSync([FileLock mode = FileLock.exclusive, int start = 0, int end = -1]) {}
  @override
  void unlockSync([int start = 0, int end = -1]) {}
  @override
  void closeSync() {}

  @override
  Future<Uint8List> read(int count) async => readSync(count);
  @override
  Future<int> readByte() async => readByteSync();
  @override
  Future<int> readInto(List<int> buffer, [int start = 0, int? end]) async => readIntoSync(buffer, start, end);
  @override
  Future<RandomAccessFile> writeFrom(List<int> buffer, [int start = 0, int? end]) async => this..writeFromSync(buffer, start, end);
  @override
  Future<RandomAccessFile> writeByte(int value) async => this..writeByteSync(value);
  @override
  Future<RandomAccessFile> writeString(String string, {Encoding encoding = utf8}) async => this..writeStringSync(string, encoding: encoding);
  @override
  Future<int> position() async => _at;
  @override
  Future<RandomAccessFile> setPosition(int position) async => this..setPositionSync(position);
  @override
  Future<RandomAccessFile> truncate(int length) async => this..truncateSync(length);
  @override
  Future<int> length() async => lengthSync();
  @override
  Future<RandomAccessFile> flush() async => this;
  @override
  Future<RandomAccessFile> lock([FileLock mode = FileLock.exclusive, int start = 0, int end = -1]) async => this;
  @override
  Future<RandomAccessFile> unlock([int start = 0, int end = -1]) async => this;
  @override
  Future<void> close() async {}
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
      _page.files.move(name, '${_whole(newPath)}${name.substring(_place.length)}');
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
