// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// Lists of whole numbers of eight bytes, `Int64List` and `Uint64List`. The Dart of browsers has them only by their names. See longs.js for the numbers themselves.
import 'dart:collection';
import 'dart:typed_data';

typedef Put = void Function(String library, String owner, Map<String, Object> all, {String how});

/// Dart lets nobody make another list of these kinds. So [passFor] has to make it take the ones here for such ones.
void openLongs(Put put, void Function(Object list, String kind) passFor) {
  _open(put, passFor, 'Int64List', _Signed.new);
  _open(put, passFor, 'Uint64List', _Unsigned.new);
}

void _open(Put put, void Function(Object list, String kind) passFor, String kind, _Longs Function(ByteBuffer buffer, int offsetInBytes, int length, {bool isFixed}) make) {
  _Longs room(int length) => make(Uint8List(length * 8).buffer, 0, length);
  passFor(room(0), kind);
  put('dart:typed_data', kind, <String, Object>{'new': room, 'fromList': (List<int> from) => room(from.length)..setAll(0, from)});
  // All other ways to such a list begin with the bytes that it lies over.
  put('', 'ArrayBuffer', how: 'native', <String, Object>{'as$kind': (ByteBuffer bytes, [int at = 0, int? length]) => make(bytes, at, length ?? (bytes.lengthInBytes - at) ~/ 8)});
}

abstract class _Longs extends ListBase<int> {
  _Longs(this.buffer, this.offsetInBytes, this.length, {this.isFixed = false}) : _data = ByteData.view(buffer, offsetInBytes, length * 8) {
    if (offsetInBytes % 8 != 0) throw RangeError('Offset ($offsetInBytes) must be a multiple of bytesPerElement (8)');
  }

  final ByteBuffer buffer;
  final int offsetInBytes;
  final ByteData _data;
  final bool isFixed;
  @override
  final int length;
  @override
  set length(int value) => throw UnsupportedError('Cannot change the length of a fixed-length list');

  int get elementSizeInBytes => 8;
  int get lengthInBytes => length * 8;
  int _at(int index) => RangeError.checkValidIndex(index, this, null, length) * 8;
  @override
  int operator [](int index) => _data.getInt64(_at(index), Endian.host);
  @override
  void operator []=(int index, int value) => isFixed ? throw UnsupportedError('Cannot modify an unmodifiable list') : _write(_at(index), value);
  void _write(int at, int value) => _data.setInt64(at, value, Endian.host);
  _Longs asUnmodifiableView();
}

class _Signed extends _Longs {
  _Signed(super.buffer, super.offsetInBytes, super.length, {super.isFixed});
  @override
  Int64List sublist(int start, [int? end]) => Int64List.fromList(super.sublist(start, end));
  @override
  _Signed asUnmodifiableView() => _Signed(buffer, offsetInBytes, length, isFixed: true);
}

class _Unsigned extends _Longs {
  _Unsigned(super.buffer, super.offsetInBytes, super.length, {super.isFixed});
  @override
  void _write(int at, int value) => _data.setUint64(at, value, Endian.host);
  @override
  Uint64List sublist(int start, [int? end]) => Uint64List.fromList(super.sublist(start, end));
  @override
  _Unsigned asUnmodifiableView() => _Unsigned(buffer, offsetInBytes, length, isFixed: true);
}
