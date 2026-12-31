// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// Lines to servers. An app opens them itself: for its requests, with a certificate that only it trusts, or for a protocol that no browser knows.
// A page has only web sockets, so each line is one of those to Tasweer, which holds the other end. See lines.js. Everything that Dart builds on
// such lines, requests and web sockets of its own among them, works here as it does on a phone.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:js_interop';
import 'dart:math';
import 'dart:typed_data';

import 'trust.dart';

@JS('location.host')
external String get _here;

@JS('WebSocket')
extension type _Wire._(JSObject _) implements JSObject {
  external _Wire(String address);
  external set binaryType(String type);
  external set onopen(JSFunction run);
  external set onmessage(JSFunction run);
  external set onclose(JSFunction run);
  external void send(JSAny data);
  external void close();
  external int get readyState;
  external int get bufferedAmount;

  /// Says it as long as somebody hears it.
  void _say(JSAny data) => readyState == 1 ? send(data) : null;
  void _tell(Map<String, Object?> what) => _say(jsonEncode(what).toJS);
}

extension type _News._(JSObject _) implements JSObject {
  external JSAny? get data;
}

@JS('tasweerFlate')
external _Packs get _packs;

extension type _Packs._(JSObject _) implements JSObject {
  external _Pack unpacker(bool isRaw, JSUint8Array? dictionary);
  external _Pack packer(bool isRaw, bool isGzip);
}

extension type _Pack._(JSObject _) implements JSObject {
  external void process(JSUint8Array data);
  external JSAny? processed(bool isFlush, bool isEnd);
}

typedef IsGood = bool Function(X509Certificate certificate);

/// All that goes out of an app by such a line, by the names that Dart has for it. [put] sets one in the place of another.
void openLines(void Function(String owner, Map<String, Object> all, {bool isRead}) put) {
  final Trust usual = Trust(withTrustedRoots: true);
  put('SecureSocket', <String, Object>{'connect': _connect, 'startConnect': _startConnect, 'secure': _secure});
  put('SecurityContext', <String, Object>{'new': ({bool withTrustedRoots = false}) => Trust(withTrustedRoots: withTrustedRoots)});
  put('SecurityContext', isRead: true, <String, Object>{'defaultContext': () => usual, 'alpnSupported': () => true});
  put('RawZLibFilter', <String, Object>{
    '_makeZLibInflateFilter': (bool gzip, int windowBits, List<int>? dictionary, bool raw) => _Filter(_packs.unpacker(raw, dictionary == null ? null : _bytes(dictionary).toJS)),
    '_makeZLibDeflateFilter': (bool gzip, int level, int windowBits, int memLevel, int strategy, List<int>? dictionary, bool raw) => _Filter(_packs.packer(raw, gzip)),
  });
  final Random dice = Random.secure();
  put('_IOCrypto', <String, Object>{'getRandomBytes': (int count) => Uint8List.fromList(List<int>.generate(count, (_) => dice.nextInt(256)))});
  put('RawSocketOption', <String, Object>{'_getOptionValue': (int key) => key});
}

Uint8List _bytes(List<int> list) => list is Uint8List ? list : Uint8List.fromList(list);

/// The same as [SecureSocket.connect].
Future<SecureSocket> _connect(dynamic host, int port, {SecurityContext? context, IsGood? onBadCertificate, void Function(String)? keyLog, List<String>? supportedProtocols, Duration? timeout}) =>
    Line.to(host, port, safe: _safe(host, context, supportedProtocols), isGood: onBadCertificate).open(timeout);

Future<ConnectionTask<SecureSocket>> _startConnect(dynamic host, int port, {SecurityContext? context, IsGood? onBadCertificate, void Function(String)? keyLog, List<String>? supportedProtocols}) async =>
    Line.to(host, port, safe: _safe(host, context, supportedProtocols), isGood: onBadCertificate).begin();

Future<SecureSocket> _secure(Socket socket, {dynamic host, SecurityContext? context, IsGood? onBadCertificate, void Function(String)? keyLog, List<String>? supportedProtocols}) async {
  final Line line = socket is Line ? socket : throw ArgumentError.value(socket, 'socket', 'is no line of the phone');
  return Line._safer(line, _safe(host ?? line._name, context, supportedProtocols), onBadCertificate).open();
}

Map<String, Object?> _safe(Object? host, SecurityContext? context, List<String>? protocols) => <String, Object?>{
      'name': _nameOf(host),
      'protocols': protocols ?? (context is Trust ? context.protocols : const <String>[]),
      if (context is Trust) ...context.told,
    };
String _nameOf(Object? host) => host is InternetAddress ? host.host : '$host';

/// What went wrong, the way that a phone says it. Its number too, because apps look at it: first that of Android, then that of iOS.
const Map<String, (String, int, int)> _troubles = <String, (String, int, int)>{
  'ECONNREFUSED': ('Connection refused', 111, 61),
  'ECONNRESET': ('Connection reset by peer', 104, 54),
  'ETIMEDOUT': ('Connection timed out', 110, 60),
  'ENETUNREACH': ('Network is unreachable', 101, 51),
  'EHOSTUNREACH': ('No route to host', 113, 65),
  'EPIPE': ('Broken pipe', 32, 32),
};
OSError _osError(String code, String said) {
  final (String words, int android, int ios) = _troubles[code] ?? (said, OSError.noErrorCode, OSError.noErrorCode);
  return OSError(words, Platform.isIOS ? ios : android);
}

SocketException _unknown(String host) =>
    SocketException("Failed host lookup: '$host'", osError: Platform.isIOS ? const OSError('nodename nor servname provided, or not known', 8) : const OSError('No address associated with hostname', 7));

_Wire _wireTo(void Function(_Wire wire) begin) {
  final _Wire wire = _Wire('ws://$_here/__tasweer/flutter/line');
  return wire
    ..binaryType = 'arraybuffer'
    ..onopen = (() => begin(wire)).toJS;
}

/// Where a server is, the same as [InternetAddress.lookup].
Future<List<InternetAddress>> lookUp(String host, {InternetAddressType type = InternetAddressType.any}) {
  if (Address.isOne(host)) return Future<List<InternetAddress>>.value(<InternetAddress>[Address(host, host)]);
  final Completer<List<InternetAddress>> found = Completer<List<InternetAddress>>();
  void end() => found.isCompleted ? null : found.completeError(_unknown(host));
  final _Wire wire = _wireTo((_Wire wire) => wire._tell(<String, Object?>{'find': host, 'family': type == InternetAddressType.IPv4 ? 4 : (type == InternetAddressType.IPv6 ? 6 : 0)}));
  wire
    ..onmessage = ((_News news) {
      if (jsonDecode((news.data! as JSString).toDart) case <String, dynamic>{'found': final List<dynamic> all}) {
        found.complete(<InternetAddress>[for (final dynamic address in all) Address(host, address as String)]);
      }
      end();
      wire.close();
    }).toJS
    ..onclose = end.toJS;
  return found.future;
}

class Line extends Stream<Uint8List> implements SecureSocket {
  /// Begins to open one. It stands when [open] or [begin] say so.
  Line.to(Object? host, int port, {Map<String, Object?>? safe, IsGood? isGood})
      : _name = _nameOf(host),
        _port = port,
        _isGood = isGood,
        _wire = _wireTo((_Wire wire) => wire._tell(<String, Object?>{'to': <String, Object>{'host': _nameOf(host), 'port': port}, if (safe != null) 'safe': safe})) {
    _hold();
  }

  /// The same line, from now on a safe one. Whoever has listened to [plain] hears nothing more.
  Line._safer(Line plain, Map<String, Object?> safe, this._isGood)
      : _name = plain._name,
        _port = plain._port,
        _wire = plain._wire {
    plain._isOver = true;
    _hold();
    _wire._tell(<String, Object?>{'safe': safe});
  }

  void _hold() {
    _wire
      ..onmessage = ((_News news) => _hear(news.data)).toJS
      ..onclose = _end.toJS;
  }

  final _Wire _wire;
  final String _name;
  final int _port;
  final IsGood? _isGood;
  final Completer<Line> _stands = Completer<Line>();
  final StreamController<Uint8List> _heard = StreamController<Uint8List>(sync: true);
  late final IOSink _pen = IOSink(_Mouth(this));
  bool _isOver = false;
  Address? _far;
  Address? _near;
  int _nearPort = 0;

  Future<Line> open([Duration? timeout]) => timeout == null
      ? _stands.future
      : _stands.future.timeout(timeout, onTimeout: () {
          destroy();
          throw SocketException('Connection timed out, host: $_name, port: $_port', osError: _osError('ETIMEDOUT', ''), address: Address(_name), port: _port);
        });
  ConnectionTask<Line> begin() => ConnectionTask.fromSocket(_stands.future, () {
        _fail(SocketException('Connection attempt cancelled, host: $_name, port: $_port'));
        destroy();
      });

  void _hear(JSAny? data) {
    if (!data.isA<JSString>()) {
      if (!_heard.isClosed) _heard.add((data! as JSArrayBuffer).toDart.asUint8List());
      return;
    }
    switch (jsonDecode((data! as JSString).toDart) as Map<String, dynamic>) {
      case {'open': final Map<String, dynamic> open}:
        _far = Address(open['address'] as String? ?? _name);
        if (open['from'] case <String, dynamic>{'address': final String address, 'port': final int port}) {
          _near = Address(address);
          _nearPort = port;
        }
        selectedProtocol = open['protocol'] as String?;
        if (open['certificate'] case final Map<String, dynamic> about) peerCertificate = _Certificate(about);
        if (!_stands.isCompleted) _stands.complete(this);
      case {'doubt': final Map<String, dynamic> about}:
        bool isGood = false;
        try {
          isGood = _isGood?.call(_Certificate(about)) ?? false;
        } catch (error) {
          _fail(error);
        }
        _wire._tell(<String, Object?>{'isGood': isGood});
      case {'failed': final String code, 'said': final String said}:
        _fail(switch (code) {
          'ENOTFOUND' || 'EAI_AGAIN' => _unknown(_name),
          // Dart says it with the names that its own part for safe lines has for it.
          'UNSAFE' => _stands.isCompleted ? TlsException('Read failed', OSError('\n\t$said', OSError.noErrorCode)) : HandshakeException('Handshake error in client', OSError('\n\t$said', OSError.noErrorCode)),
          _ => SocketException(_osError(code, said).message, osError: _osError(code, said), address: Address(_name), port: _port),
        });
      case {'ended': true}:
        if (!_heard.isClosed) unawaited(_heard.close());
    }
  }

  void _fail(Object error) {
    if (!_stands.isCompleted) return _stands.completeError(error);
    if (!_heard.isClosed) _heard.addError(error);
  }

  void _end() {
    if (!_stands.isCompleted) _fail(SocketException('Connection closed before it was open', address: Address(_name), port: _port));
    if (!_heard.isClosed) unawaited(_heard.close());
    _isOver = true;
  }

  @override
  StreamSubscription<Uint8List> listen(void Function(Uint8List)? onData, {Function? onError, void Function()? onDone, bool? cancelOnError}) =>
      _heard.stream.listen(onData, onError: onError, onDone: onDone, cancelOnError: cancelOnError);
  @override
  void destroy() {
    _wire.close();
    _end();
  }

  T _still<T>(T value) => _isOver ? throw const SocketException.closed() : value;
  @override
  int get port => _still(_nearPort);
  @override
  int get remotePort => _still(_port);
  @override
  InternetAddress get address => _still(_near ?? Address('127.0.0.1'));
  @override
  InternetAddress get remoteAddress => _still(_far ?? Address(_name));
  @override
  X509Certificate? peerCertificate;
  @override
  String? selectedProtocol;
  @override
  bool setOption(SocketOption option, bool enabled) => _still(true);
  @override
  Uint8List getRawOption(RawSocketOption option) => option.value;
  @override
  void setRawOption(RawSocketOption option) {}
  @override
  void renegotiate({bool useSessionCache = true, bool requestClientCertificate = false, bool requireClientCertificate = false}) {}

  @override
  Encoding get encoding => _pen.encoding;
  @override
  set encoding(Encoding next) => _pen.encoding = next;
  @override
  void add(List<int> data) => _pen.add(data);
  @override
  void addError(Object error, [StackTrace? stackTrace]) => _pen.addError(error, stackTrace);
  @override
  Future<void> addStream(Stream<List<int>> stream) => _pen.addStream(stream);
  @override
  void write(Object? object) => _pen.write(object);
  @override
  void writeAll(Iterable<Object?> objects, [String separator = '']) => _pen.writeAll(objects, separator);
  @override
  void writeCharCode(int charCode) => _pen.writeCharCode(charCode);
  @override
  void writeln([Object? object = '']) => _pen.writeln(object);
  @override
  Future<void> flush() => _pen.flush();
  @override
  Future<Socket> close() async {
    await _pen.close();
    return this;
  }

  @override
  Future<Socket> get done => _pen.done.then((_) => this);
}

/// What the app says into a line.
class _Mouth implements StreamConsumer<List<int>> {
  _Mouth(this.line);
  final Line line;

  @override
  Future<void> addStream(Stream<List<int>> stream) async {
    await for (final List<int> bytes in stream) {
      line._wire._say(_bytes(bytes).toJS);
      // A server takes a large file no faster than it can.
      while (line._wire.bufferedAmount > 1 << 20 && !line._isOver) {
        await Future<void>.delayed(const Duration(milliseconds: 5));
      }
    }
  }

  @override
  Future<void> close() async => line._wire._tell(<String, Object?>{'end': true});
}

/// An address on the net. Without a line to it nobody here knows its number.
class Address implements InternetAddress {
  Address(this.host, [String? address]) : address = address ?? (isOne(host) ? host : '192.0.2.1');

  static final RegExp _number = RegExp(r'^\d{1,3}(\.\d{1,3}){3}$');
  static bool isOne(String text) => _number.hasMatch(text) || (text.contains(':') && RegExp(r'^[\da-fA-F:.]+$').hasMatch(text));

  @override
  final String host;
  @override
  final String address;
  @override
  Uint8List get rawAddress => type == InternetAddressType.IPv6 ? Uint8List.fromList(Uri.parseIPv6Address(address)) : Uint8List.fromList(address.split('.').map(int.parse).toList());
  @override
  InternetAddressType get type => address.contains(':') ? InternetAddressType.IPv6 : InternetAddressType.IPv4;
  @override
  bool get isLoopback => address.startsWith('127.') || address == '::1';
  @override
  bool get isLinkLocal => address.startsWith('169.254.') || address.startsWith('fe80:');
  @override
  bool get isMulticast => false;
  @override
  Future<InternetAddress> reverse() async => this;
  @override
  bool operator ==(Object other) => other is InternetAddress && other.address == address;
  @override
  int get hashCode => address.hashCode;
  @override
  String toString() => "InternetAddress('$address', ${type.name})";
}

class _Certificate implements X509Certificate {
  _Certificate(Map<String, dynamic> about)
      : subject = about['subject'] as String,
        issuer = about['issuer'] as String,
        startValidity = DateTime.fromMillisecondsSinceEpoch(about['since'] as int, isUtc: true),
        endValidity = DateTime.fromMillisecondsSinceEpoch(about['until'] as int, isUtc: true),
        der = base64.decode(about['der'] as String),
        sha1 = _hex(about['sha1'] as String);

  static Uint8List _hex(String text) => Uint8List.fromList(<int>[for (int i = 0; i + 1 < text.length; i += 2) int.parse(text.substring(i, i + 2), radix: 16)]);

  @override
  final String subject;
  @override
  final String issuer;
  @override
  final DateTime startValidity;
  @override
  final DateTime endValidity;
  @override
  final Uint8List der;
  @override
  final Uint8List sha1;
  @override
  String get pem {
    final String text = base64.encode(der);
    return <String>['-----BEGIN CERTIFICATE-----', for (int i = 0; i < text.length; i += 64) text.substring(i, min(i + 64, text.length)), '-----END CERTIFICATE-----', ''].join('\n');
  }
}

/// Packs and unpacks. See flate.js.
class _Filter implements RawZLibFilter {
  _Filter(this._pack);
  final _Pack _pack;

  @override
  void process(List<int> data, int start, int end) => _pack.process(Uint8List.sublistView(_bytes(data), start, end).toJS);
  @override
  List<int>? processed({bool flush = true, bool end = false}) {
    final JSAny? out = _pack.processed(flush, end);
    if (out == null) return null;
    return out.isA<JSString>() ? throw FormatException('Filter error, ${(out as JSString).toDart}') : (out as JSUint8Array).toDart;
  }
}
