// Packages that call a library for processors by themselves, as `package:sqlite3` does: their code finds the functions in an engine of the page, and that one answers as the library does on a phone.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import bring from '@sqlite.org/sqlite-wasm'
import { machineOf, shapeOf } from '../src/flutter/app/native.js'
import { Shelf } from '../src/flutter/app/shelf.js'
import { begin } from '../src/flutter/app/sqlite.js'
import { ffiOf, isNative, shapesIn, structsOf, withNative } from '../src/flutter/ffi.js'

const linesOf = (code) => code.split('\n').length

test('функция, о которой Dart только сказано, находится в движке по имени', () => {
  const code = `import 'dart:ffi' as ffi;
import '' as self;

@ffi.Native<
  ffi.Int Function(ffi.Pointer<ffi.Char>, ffi.Int)
>(symbol: 'sqlite3_open')
external int open(
  ffi.Pointer<ffi.Char> name,
  int flags,
);

@ffi.Native<ffi.Void Function()>()
external void sqlite3_reset_all();

@ffi.Native<ffi.Pointer<ffi.Char>>()
external ffi.Pointer<ffi.Char> sqlite3_temp_directory;

const addresses = _Addresses();

class _Addresses {
  const _Addresses();
  ffi.Pointer<ffi.NativeFunction<ffi.Int Function(ffi.Pointer<ffi.Char>, ffi.Int)>> get open =>
      ffi.Native.addressOf(self.open);
  ffi.Pointer<ffi.NativeFunction<ffi.Void Function()>> get all => ffi.Native.addressOf<ffi.NativeFunction<ffi.Void Function()>>(self.sqlite3_reset_all);
}
`
  assert.equal(isNative(code), true)
  const next = withNative(code)
  assert.match(next, /^import 'package:tasweer_ffi\/ffi\.dart' as ffi;$/m)
  assert.match(next, /^final _open\$ = ffi\.tasweerFound<ffi\.Int Function\(ffi\.Pointer<ffi\.Char>, ffi\.Int\)>\('sqlite3_open'\); @ffi\.Native<$/m)
  assert.match(next, /^\) => _open\$\(\[name, flags\]\) as int;$/m)
  assert.match(next, /^void sqlite3_reset_all\(\) \{ _sqlite3_reset_all\$\(\[\]\); \}$/m)
  const place = "ffi.tasweerAt<ffi.Pointer<ffi.Char>>('sqlite3_temp_directory').value"
  assert.ok(next.includes(`ffi.Pointer<ffi.Char> get sqlite3_temp_directory => ${place}; set sqlite3_temp_directory(ffi.Pointer<ffi.Char> value) { ${place} = value; }`))
  // A place is asked for by the name that the library has for it.
  assert.match(next, /get open =>\n {6}ffi\.tasweerAt\('sqlite3_open'\);/)
  assert.match(next, /get all => ffi\.tasweerAt<ffi\.NativeFunction<ffi\.Void Function\(\)>>\('sqlite3_reset_all'\);/)
  // Dart is told where a widget stands by its line.
  assert.equal(linesOf(next), linesOf(code))
})

test('код, который сам ищет функции в библиотеке, получает их с теми же типами', () => {
  const code = `import 'dart:ffi' as ffi;

typedef _close_C = ffi.Int32 Function(ffi.Pointer<ffi.Void> db);
typedef _close_Dart = int Function(ffi.Pointer<ffi.Void> db);

class Bindings {
  Bindings(this._lookup);
  final ffi.Pointer<T> Function<T extends ffi.NativeType>(String symbolName) _lookup;

  late final _errPtr = _lookup<ffi.NativeFunction<ffi.Void Function(ffi.Pointer<ffi.Void>, ffi.Int)>>('sqlite3_err');
  late final _err = _errPtr
      .asFunction<void Function(ffi.Pointer<ffi.Void>, int)>();
}

final close = ffi.DynamicLibrary.open('libsqlite3.so')
    .lookupFunction<_close_C, _close_Dart>('sqlite3_close');
final other = pointer.asFunction<_close_Dart>();
final own = pointer.asFunction<Foreign>();

class Factory {
  int make(ffi.Pointer<ffi.Void> Object) => pointer.asFunction<int Function(ffi.Pointer<ffi.Void> Object)>()(Object);
}
`
  const next = withNative(code)
  // Whatever a function calls what it is told, `Object` too, is no type in there.
  assert.match(next, /make\(ffi\.Pointer<ffi\.Void> Object\) => pointer\.tasweerAs\(\(call\) => \(ffi\.Pointer<ffi\.Void> a0\) => call\(\[a0\]\) as int\)\(Object\);/)
  assert.match(next, /_errPtr\n {6}\.tasweerAs\(\(call\) => \(ffi\.Pointer<ffi\.Void> a0, int a1\) \{ call\(\[a0, a1\]\); \}\);/)
  assert.match(next, /\n {4}\.lookup<ffi\.NativeFunction<_close_C>>\('sqlite3_close'\)\.tasweerAs\(\(call\) => \(ffi\.Pointer<ffi\.Void> a0\) => call\(\[a0\]\) as int\);/)
  assert.match(next, /final other = pointer\.tasweerAs\(\(call\) => \(ffi\.Pointer<ffi\.Void> a0\) => call\(\[a0\]\) as int\);/)
  // What such a type says stands in another file, and there is nobody to ask.
  assert.match(next, /final own = pointer\.asFunction<Foreign>\(\);/)
  assert.equal(linesOf(next), linesOf(code))
})

test('типы Dart говорят движку, что ему дают и что от него ждут', () => {
  const said = (type) => {
    const { told, gives } = shapeOf(type)
    return [...told, gives].map(({ name, letter }) => `${name} ${letter}`)
  }
  assert.deepEqual(said('() => Void'), ['Void v'])
  assert.deepEqual(said('(Pointer<NativeFunction<(Pointer<Void>, Int) => Void>>, Int64, Bool) => Pointer<sqlite3_char>'), ['Pointer p', 'Int64 j', 'Bool i', 'Pointer p'])
  // As many as there are, one after another.
  assert.deepEqual(said('(Pointer<sqlite3>, Int, VarArgs<(Int, Pointer<Int>)>) => Double'), ['Pointer p', 'Int i', 'Int i', 'Pointer p', 'Double d'])
  assert.throws(() => shapeOf('(Handle) => Void'), /Handle/)
})

/** An engine with an empty shelf, and short ways to ask it as the package does. */
async function library(files = new Shelf()) {
  const machine = machineOf(await begin(files, async () => ({ default: bring })))
  const call = (name, type, ...told) => machine.run(machine.find(name), type, told)
  const place = (bytes) => {
    const at = call('malloc', '(IntPtr) => Pointer<Void>', bytes.length)
    new Uint8Array(machine.buffer).set(bytes, at)
    return at
  }
  const words = (text) => place(new TextEncoder().encode(`${text}\0`))
  const read = (at) => {
    const all = new Uint8Array(machine.buffer)
    return new TextDecoder().decode(all.slice(at, all.indexOf(0, at)))
  }
  const out = call('calloc', '(IntPtr, IntPtr) => Pointer<Void>', 1, 8)
  const open = (path, flags = 6) => {
    const code = call('sqlite3_open_v2', '(Pointer<sqlite3_char>, Pointer<Pointer<sqlite3>>, Int, Pointer<sqlite3_char>) => Int', words(path), out, flags, 0)
    return { code, db: machine.read('Pointer', out) }
  }
  const does = (db, sql) => call('sqlite3_exec', '(Pointer<sqlite3>, Pointer<sqlite3_char>, Pointer<Void>, Pointer<Void>, Pointer<Pointer<sqlite3_char>>) => Int', db, words(sql), 0, 0, 0)
  /** The first row of what this gives, as texts. */
  const row = (db, sql, fill = () => {}) => {
    const type = '(Pointer<sqlite3>, Pointer<sqlite3_char>, Int, UnsignedInt, Pointer<Pointer<sqlite3_stmt>>, Pointer<Pointer<sqlite3_char>>) => Int'
    assert.equal(call('sqlite3_prepare_v3', type, db, words(sql), -1, 0, out, 0), 0, sql)
    const line = machine.read('Pointer', out)
    fill(line)
    const step = call('sqlite3_step', '(Pointer<sqlite3_stmt>) => Int', line)
    const count = step === 100 ? call('sqlite3_column_count', '(Pointer<sqlite3_stmt>) => Int', line) : 0
    const said = Array.from({ length: count }, (_, i) => read(call('sqlite3_column_text', '(Pointer<sqlite3_stmt>, Int) => Pointer<sqlite3_char>', line, i)))
    call('sqlite3_finalize', '(Pointer<sqlite3_stmt>) => Int', line)
    return said
  }
  return { machine, call, place, words, read, out, open, does, row }
}

test('движок отвечает на вызовы так же, как библиотека на телефоне', async () => {
  const { machine, call, place, read, out, open, does, row, words } = await library()
  assert.deepEqual(['libsqlite3.so', 'sqlite3.framework/sqlite3', 'libsqlcipher.so', '', 'libisar.so'].map(machine.has), [true, true, true, true, false])
  assert.equal(machine.find('nothing_like_this'), 0)
  assert.equal(machine.find('sqlite3_step'), machine.find('sqlite3_step'))
  assert.match(read(call('sqlite3_libversion', '() => Pointer<sqlite3_char>')), /^3\.\d+/)

  const { code, db } = open(':memory:')
  assert.equal(code, 0)
  assert.equal(does(db, 'CREATE TABLE goods (name TEXT UNIQUE, count INTEGER)'), 0)
  assert.equal(does(db, "INSERT INTO goods VALUES ('Мёд 🍯', 9007199254740991)"), 0)
  assert.equal(does(db, "INSERT INTO goods VALUES ('Мёд 🍯', 1)"), 19)
  assert.equal(read(call('sqlite3_errmsg', '(Pointer<sqlite3>) => Pointer<sqlite3_char>', db)), 'UNIQUE constraint failed: goods.name')
  assert.equal(call('sqlite3_last_insert_rowid', '(Pointer<sqlite3>) => Int64', db), 1)
  // Bytes, with a size that Dart tells in 64 bits.
  const bytes = new TextEncoder().encode('Хлеб')
  const type = '(Pointer<sqlite3_stmt>, Int, Pointer<Void>, Uint64, Pointer<NativeFunction<(Pointer<Void>) => Void>>) => Int'
  assert.deepEqual(row(db, 'SELECT CAST(? AS TEXT), (SELECT count FROM goods)', (line) => call('sqlite3_bind_blob64', type, line, 1, place(bytes), bytes.length, 0xffffffff)), ['Хлеб', '9007199254740991'])
  // One that takes as much as it is given.
  const config = (what, value) => call('sqlite3_db_config', '(Pointer<sqlite3>, Int, VarArgs<(Int, Pointer<Int>)>) => Int', db, what, value, out)
  assert.deepEqual([config(1013, 1), machine.read('Int', out)], [0, 1])
  // A place of the library that everybody may write to.
  const folder = machine.find('sqlite3_temp_directory')
  assert.equal(machine.read('Pointer', folder), 0)
  const at = words('/phone/cache')
  machine.write('Pointer', folder, at)
  assert.equal(machine.read('Pointer', folder), at)
  assert.deepEqual(['Pointer', 'Pointer<Int>', 'Long', 'Int64', 'Bool'].map(machine.sizeOf), [4, 4, 4, 8, 1])
  // An app that keeps its database under a password looks whether the engine can do that.
  const { db: locked } = open('/phone/databases/locked.db')
  assert.deepEqual([row(locked, 'PRAGMA cipher_version').length, row(locked, 'PRAGMA cipher').length, row(locked, 'PRAGMA unheard_of').length], [1, 1, 0])
})

test('движок зовёт функции приложения', async () => {
  const { machine, call, open, row, words } = await library()
  const { db } = open(':memory:')
  const type = '(Pointer<sqlite3_context>, Int, Pointer<Pointer<sqlite3_value>>) => Void'
  assert.deepEqual([...machine.kindsOf(type)], ['Pointer', 'Int', 'Pointer', 'Void'])
  const twice = machine.put(type, ([context, count, values]) => {
    const value = call('sqlite3_value_int64', '(Pointer<sqlite3_value>) => Int64', machine.read('Pointer', values))
    call('sqlite3_result_int64', '(Pointer<sqlite3_context>, Int64) => Void', context, value * 2 * count)
  })
  const make = '(Pointer<sqlite3>, Pointer<sqlite3_char>, Int, Int, Pointer<Void>, Pointer<Void>, Pointer<Void>, Pointer<Void>, Pointer<Void>) => Int'
  assert.equal(call('sqlite3_create_function_v2', make, db, words('twice'), 1, 1, 0, twice, 0, 0, 0), 0)
  assert.deepEqual(row(db, 'SELECT twice(21)'), ['42'])
})

test('приложение начинается заново: базы на месте, а прежний движок их больше не трогает', async () => {
  const files = new Shelf()
  const before = await library(files)
  const { db } = before.open('/phone/databases/shop.db')
  before.does(db, 'CREATE TABLE goods (name TEXT)')
  before.does(db, "INSERT INTO goods VALUES ('Хлеб')")
  before.does(db, 'BEGIN IMMEDIATE')
  before.does(db, "INSERT INTO goods VALUES ('Не записан')")
  before.machine.end()
  const now = await library(files)
  const { db: again } = now.open('/phone/databases/shop.db')
  assert.deepEqual(now.row(again, 'SELECT group_concat(name) FROM goods'), ['Хлеб'])
  // What nobody has any more is given back at some later time, and by then the files belong to others.
  const shop = files.read('/phone/databases/shop.db')
  assert.equal(before.does(db, 'COMMIT'), 0)
  assert.deepEqual(files.read('/phone/databases/shop.db'), shop)
  assert.equal(now.does(again, "INSERT INTO goods VALUES ('Мёд')"), 0)
  assert.deepEqual(now.row(again, 'SELECT group_concat(name) FROM goods'), ['Хлеб,Мёд'])
})

test('библиотека Dart для таких вызовов: что в ней есть, идёт в движок, остальное говорит, что его нет', () => {
  const all = ffiOf(new Map([
    ['ffi.dart', "library;\nimport \"dart:_internal\" show Since;\npart \"abi.dart\";\n@Since('2.12')\nexternal int sizeOf<T extends NativeType>();\nfinal class Pointer<T extends NativeType> extends NativeType {\n  external factory Pointer.fromAddress(int ptr);\n  external int get address;\n  external Pointer<U> cast<U extends NativeType>();\n}\nextension Int8Pointer on Pointer<Int8> {\n  external int get value;\n  external void set value(int value);\n  external Pointer<Int8> operator +(int offset);\n  external Int8List asTypedList(int length, {Pointer<NativeFinalizerFunction>? finalizer, Pointer<Void>? token});\n}\nabstract final class Native<T> {\n  external static bool get isLeaf;\n}\n"],
    ['abi.dart', 'part of "dart:ffi";\n\nclass Abi {}\n'],
  ]), "part of 'ffi.dart';\n")
  const code = all.get('ffi.dart')
  assert.match(code, /^int sizeOf<T extends NativeType>\(\) => _sizeOf\(T\);$/m)
  assert.match(code, /^ {2}const Pointer\._\(this\._at\);\n {2}final int _at;$/m)
  assert.match(code, /^ {2}factory Pointer\.fromAddress\(int ptr\) => Pointer<T>\._\(ptr\);\n {2}int get address => _at;\n {2}Pointer<U> cast<U extends NativeType>\(\) => Pointer<U>\._\(_at\);$/m)
  assert.match(code, /^ {2}int get value => _read\('Int8', address\)! as int;\n {2}void set value\(int value\) \{ _write\('Int8', address, value\); \}$/m)
  assert.match(code, /asTypedList\(int length, \{[^}]*\}\) => finalizer == null \? Int8List\.view/)
  assert.match(code, /static bool get isLeaf => throw UnsupportedError\('dart:ffi'\);/)
  assert.match(code, /^part "abi\.dart";\npart 'native\.dart';$/m)
  assert.match(code, /^import 'dart:async';\nimport 'dart:js_interop';$/m)
  assert.deepEqual([...all.keys()], ['ffi.dart', 'abi.dart', 'native.dart'])
})

test('пакет, написанный до Dart 3, расширяет классы этой библиотеки и здесь', () => {
  const code = ffiOf(new Map([['ffi.dart', 'library;\n'], ['struct.dart', 'part of "dart:ffi";\n\nabstract base class Struct extends _Compound implements SizedNativeType {}\nfinal class Packed {}\nabstract interface class Finalizable {}\nabstract class Allocator {}\n']])).get('struct.dart')
  assert.deepEqual(code.match(/^.*class \w+/gm), ['abstract class Struct', 'class Packed', 'abstract class Finalizable', 'abstract class Allocator'])
})

test('структура лежит в памяти: её поля читаются и пишутся на своих местах', () => {
  const code = `import 'dart:ffi' as ffi;

/// A row of a table.
final class Row extends ffi.Struct {
  @ffi.Int64()
  external int id;

  external ffi.Pointer<ffi.Uint8> bytes;
  @Deprecated('Not for long')
  @ffi.Uint32()
  external int length, count;
  @ffi.Array.multi([4, 2])
  external ffi.Array<ffi.Array<ffi.Uint8>> key;
  @ffi.Array(3)
  external ffi.Array<Pair> pairs;
  external Pair first;
  @row_id()
  external int next;
}
typedef row_id = ffi.Uint64;

@ffi.Packed(1)
final class Pair extends ffi.Union {
  @ffi.Double()
  external double wide;
  @ffi.Bool()
  external bool isOpen;
}
final class Empty extends ffi.Opaque {}
`
  const next = withNative(code)
  // Each line stays where it is.
  assert.deepEqual(code.split('\n').flatMap((line, i) => (/^\s*(@|final class|\/\/\/)/.test(line) && next.split('\n')[i] !== line ? [line] : [])), [])
  assert.match(next, /^ {2}int get id => ffi\.tasweerGet<int>\(this, 0\); set id\(int value\) \{ ffi\.tasweerSet\(this, 0, value\); \}$/m)
  assert.match(next, /int get length => ffi\.tasweerGet<int>\(this, 2\);.* int get count => ffi\.tasweerGet<int>\(this, 3\);/)
  assert.equal(shapesIn(next), 'tasweerShapesOfRow')
  assert.ok(next.endsWith(`
final Map<Type, ffi.TasweerShape> tasweerShapesOfRow = <Type, ffi.TasweerShape>{\
Row: ffi.TasweerShape(() => Row.tasweer(), <Object>['Int64', 'Pointer', 'Uint32', 'Uint32', ffi.TasweerMany('Uint8', <int>[4, 2]), ffi.TasweerMany(Pair, <int>[3]), Pair, row_id]), \
Pair: ffi.TasweerShape(() => Pair.tasweer(), <Object>['Double', 'Bool'], isUnion: true, most: 1)};
`))
  assert.equal(shapesIn(withNative("import 'dart:ffi';\nexternal void open();\n")), null)
  assert.equal(structsOf([{ uri: 'package:store/src/rows.dart', name: 'tasweerShapesOfRow' }]), `import 'ffi.dart';
import 'package:store/src/rows.dart' as part0;

final Map<Type, TasweerShape> shapes = <Type, TasweerShape>{...part0.tasweerShapesOfRow};
`)
})

test('структура, которой по словам пакета отдельно не бывает, здесь всё равно делается', () => {
  const code = `import 'dart:ffi';

/// As package:win32 has them.
sealed class VARIANT_0 extends Union {
  @Int32()
  external int value;
}
@Packed(1)
sealed class VARIANT extends Struct {
  external VARIANT_0 Anonymous;
}
abstract base class Point extends Struct {
  @Double()
  external double x;
}
sealed class Shape {}
abstract class Place extends Struct {}
`
  const next = withNative(code)
  assert.equal(linesOf(next), linesOf(code) + 2)
  assert.deepEqual(next.match(/^.*class \w+/gm), ['base class VARIANT_0', 'base class VARIANT', 'base class Point', 'sealed class Shape', 'abstract class Place'])
  assert.match(next, /VARIANT_0: TasweerShape\(\(\) => VARIANT_0\.tasweer\(\), <Object>\['Int32'\], isUnion: true\)/)
})

test('у списка и у структуры в библиотеке одного значения нет, и пакет с ними всё равно собирается', () => {
  const code = `import 'dart:ffi' as ffi;
@ffi.Array.multi([32])
@ffi.Native<ffi.Array<ffi.Pointer<ffi.Void>>>(symbol: '_NSConcreteGlobalBlock')
external ffi.Array<ffi.Pointer<ffi.Void>> NSConcreteGlobalBlock;
@ffi.Native<Options>()
external Options options;
@ffi.Native<ffi.Pointer<ffi.Char>>()
external ffi.Pointer<ffi.Char> version;
@ffi.Native<ffi.UnsignedLongLong>()
external int count;
`
  const at = (name) => new RegExp(`get ${name} => (.*?); ?set`).exec(withNative(code))[1]
  assert.deepEqual(['NSConcreteGlobalBlock', 'options'].map(at), ["throw UnsupportedError('dart:ffi')", "throw UnsupportedError('dart:ffi')"])
  assert.deepEqual(['version', 'count'].map(at), ["ffi.tasweerAt<ffi.Pointer<ffi.Char>>('version').value", "ffi.tasweerAt<ffi.UnsignedLongLong>('count').value"])
})
