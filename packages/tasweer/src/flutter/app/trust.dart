// @dart=2.19
// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// The words of this file are older than those of the others, because Dart has closed this class to newer ones.
import 'dart:convert';
import 'dart:io';

/// Whom an app trusts when it opens a safe line, and who it says it is itself.
class Trust implements SecurityContext {
  Trust({this.withTrustedRoots = false});

  /// Whether it also trusts all those that a phone does.
  final bool withTrustedRoots;
  final List<String> _trusted = <String>[];
  String? _chain;
  String? _key;
  String? _password;
  List<String> protocols = const <String>[];

  /// The same for the one who opens the line, see lines.js.
  Map<String, Object?> get told => <String, Object?>{
        'trusted': _trusted,
        'isOnly': !withTrustedRoots,
        if (_chain != null && _key != null) 'own': <String, Object?>{'chain': _chain, 'key': _key, 'password': _password},
      };

  /// A certificate is written in letters, or it is a pack of numbers that has the key in it too.
  static String _read(List<int> bytes) {
    final String text = latin1.decode(bytes);
    return text.contains('-----BEGIN') ? text : base64.encode(bytes);
  }

  static List<int> _open(String file) => File(file).readAsBytesSync();

  @override
  bool allowLegacyUnsafeRenegotiation = false;
  @override
  TlsProtocolVersion minimumTlsProtocolVersion = TlsProtocolVersion.tls1_2;
  @override
  void setTrustedCertificatesBytes(List<int> certBytes, {String? password}) => _trusted.add(_read(certBytes));
  @override
  void setTrustedCertificates(String file, {String? password}) => setTrustedCertificatesBytes(_open(file), password: password);
  @override
  void useCertificateChainBytes(List<int> chainBytes, {String? password}) {
    _chain = _read(chainBytes);
    _password = password ?? _password;
  }

  @override
  void useCertificateChain(String file, {String? password}) => useCertificateChainBytes(_open(file), password: password);
  @override
  void usePrivateKeyBytes(List<int> keyBytes, {String? password}) {
    _key = _read(keyBytes);
    _password = password ?? _password;
  }

  @override
  void usePrivateKey(String file, {String? password}) => usePrivateKeyBytes(_open(file), password: password);
  @override
  void setClientAuthorities(String file, {String? password}) {}
  @override
  void setClientAuthoritiesBytes(List<int> authCertBytes, {String? password}) {}
  @override
  void setAlpnProtocols(List<String> protocols, bool isServer) => this.protocols = protocols;
}
