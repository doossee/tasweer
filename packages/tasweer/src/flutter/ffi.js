// Code for processors. A package may call a library that is written for them by itself, and Dart has `dart:ffi` for that, which no browser has. Here is one of the same shape, and what a package calls through
// it goes to an engine of the page, when there is one for that library: see app/native.js. Without an engine such code can still be read and built, and it fails only when it calls.
import { read } from '../dart/syntax.js'
import { children } from '../nodes.js'
import { patched } from './quiet.js'

/** The library of Dart for native code. */
const NATIVE = /^([ \t]*(?:import|export)\s+)(['"])dart:ffi\2/gm
export const FFI = 'tasweer_ffi'
export const isNative = (code) => code.search(NATIVE) >= 0 || (/^part of\b/m.test(code) && /\bexternal\b/.test(code) && /\b(Pointer|Native)</.test(code))
const GONE = "=> throw UnsupportedError('dart:ffi');"
/** A file that only asks for some names of it gets those as well that are put into its code. */
const SHOWN = /^[ \t]*import\s+(['"])package:tasweer_ffi\/ffi\.dart\1[^;]*?\bshow\s+/gm
const ADDED = 'TasweerFunction, TasweerMany, TasweerShape, tasweerAt, tasweerFound, tasweerGet, tasweerSet, '

const membersOf = (file) => file.list.flatMap((one) => (one.type === 'Class' ? one.list.map((made) => ({ made, home: one.name, of: one })) : [{ made: one, home: '' }]))
/** The code of a node in one line. */
const inOf = (code) => (node) => code.slice(node.start, node.end).replace(/\s*\n\s*/g, ' ')
/** All that comes after a change is to stay in its line. */
const asLong = (text, was) => text + '\n'.repeat(was.split('\n').length - 1)

/** What stands before the names of that library in a file: `ffi.` in `import 'dart:ffi' as ffi`. A part of a library has it from there, and it shows in how its functions are told of. */
function prefixOf(file, code) {
  const own = file.list.find(({ type, address }) => type === 'Import' && address.value.endsWith('/ffi.dart') && address.value.includes(FFI))
  return own ? (own.as ? `${own.as}.` : '') : (/@(\w+\.)Native\b/.exec(code)?.[1] ?? '')
}

/**
 * A function that is found by its name, as Dart code has it: `(P0 a0, P1 a1) => call([a0, a1]) as R`. Null for a type that is not written there.
 * What the list is of it does not say itself: where a function is told something by the name of `Object`, that is no type.
 */
function calls(type, file, textOf) {
  const { of: shape } = type.type === 'Type' ? file.list.find((one) => one.type === 'Alias' && one.name === type.name && !type.prefix) ?? {} : { of: type }
  if (shape?.type !== 'Shape' || shape.params.list.some(({ of, named }) => !of || named)) return null
  const kinds = shape.params.list.map(({ of }) => textOf(of))
  const told = `[${kinds.map((_, i) => `a${i}`).join(', ')}]`
  const gives = shape.returns ? textOf(shape.returns) : 'dynamic'
  return `(call) => (${kinds.map((kind, i) => `${kind} a${i}`).join(', ')}) ${gives === 'void' ? `{ call(${told}); }` : `=> call(${told}) as ${gives}`}`
}

/**
 * A function that Dart is only told of finds the one of the library with that name. @returns {{ body: string, before?: string } | null}
 * @param {object} made
 * @param {string} at what stands before the names of the library
 */
function foundBy({ notes = [], name, params, returns, words, type }, at, textOf) {
  const note = notes.find((one) => one.name === `${at}Native`)
  const kind = note?.types?.list[0]
  if (type !== 'NamedFunction' && type !== 'Method') return null
  if (!kind || params.list.some(({ named }) => named)) return null
  const symbol = symbolOf(note, textOf) ?? `'${name}'`
  const told = `_${name}\$([${params.list.map((one) => one.name).join(', ')}])`
  const gives = returns ? textOf(returns) : 'dynamic'
  return {
    before: `${words.has('static') ? 'static ' : ''}final _${name}\$ = ${at}tasweerFound<${textOf(kind)}>(${symbol}); `,
    body: gives === 'void' ? `{ ${told}; }` : `=> ${told} as ${gives};`,
  }
}
/** The name in the library, where it is told apart from the one in the code. */
const symbolOf = (note, textOf) => {
  const arg = note.args?.list.find(({ name }) => name === 'symbol')
  return arg && textOf(arg.value)
}

/** A structure, whose fields lie in the memory of the library one after another, or all at one place. */
const isShape = (one) => /^(Struct|Union)$/.test(one.parent?.name) && one.list.some(({ type, words }) => type === 'Field' && words.has('external'))
const last = (name) => name.split('.').at(-1)
/** What such a field has in it, as native.dart is told: the name of a kind of numbers, the class of another structure, or many of one of these. */
function partOf({ of, notes }, at, textOf) {
  const inOne = (type) => (NUMBER.test(type.name) || type.name === 'Pointer' ? `'${type.name}'` : textOf(type))
  if (/^(int|double|bool)$/.test(of.name)) {
    const { name } = notes.find((one) => NUMBER.test(last(one.name))) ?? notes.find((one) => last(one.name) !== 'Deprecated') ?? { name: "''" }
    // The code may have a name of its own for a kind of numbers, and then that is a type.
    return NUMBER.test(last(name)) ? `'${last(name)}'` : name
  }
  if (of.name !== 'Array') return inOne(of)
  let inner = of
  while (inner.name === 'Array' && inner.args) [inner] = inner.args.list
  const note = notes.find(({ name }) => /\bArray(\.\w+)?$/.test(name))
  const sizes = (note?.args?.list ?? []).filter(({ name }) => !name).map(({ value }) => textOf(value)).join(', ')
  return `${at}TasweerMany(${inOne(inner)}, <int>[${/\.variable/.test(note?.name) ? '0, ' : ''}${sizes.replace(/^(const )?(<int>)?\[|\]$/g, '')}])`
}
/** The list of its structures that a file has at its end. */
export const shapesIn = (code) => /^final Map<Type, (?:\w+\.)?TasweerShape> (\w+) = /m.exec(code)?.[1] ?? null

/**
 * Code that calls a library for processors, for a page.
 * @param {string} code
 * @param {Record<string, string>} [own] what some members do here, for the library that is for this itself: by their names and those of their classes
 */
export function withNative(code, own = {}) {
  const near = code.replace(NATIVE, `$1$2package:${FFI}/ffi.dart$2`).replace(SHOWN, `$&${ADDED}`)
  if (!/\bexternal\b|\basFunction\s*<|\blookupFunction\s*</.test(near) && !Object.keys(own).length) return near
  const { file } = read(near)
  const [textOf, at] = [inOf(near), prefixOf(file, near)]
  const pieces = []
  const symbols = new Map()
  const shapes = new Map(file.list.filter((one) => one.type === 'Class' && isShape(one)).map((one) => [one, []]))
  for (const { made, home, of: owner } of membersOf(file)) {
    const { type, words, notes = [], start, end, body, params, of, list, name } = made
    const told = own[`${home}.${type === 'Constructor' ? (name ?? '') : name}${type === 'Setter' ? '=' : ''}`]
    if (!words?.has('external')) {
      if (told) pieces.push({ start: body.start, end: body.end, text: told })
      continue
    }
    const from = notes.at(-1)?.end ?? start
    const [upTo, before] = /^([^]*?)\bexternal\s+/.exec(near.slice(from, end)) ?? []
    if (!upTo) continue
    const head = { start: from + before.length, end: from + upTo.length, text: '' }
    const note = notes.find((one) => one.name === `${at}Native`)
    for (const one of note ? list ?? [made] : []) symbols.set(one.name, symbolOf(note, textOf) ?? `'${one.name}'`)
    if (type === 'Field' && of && shapes.has(owner) && !words.has('static')) {
      const [kind, parts] = [textOf(of), shapes.get(owner)]
      pieces.push({ ...head, end, text: list.map((one) => `${kind} get ${one.name} => ${at}tasweerGet<${kind}>(this, ${parts.push(partOf(made, at, textOf)) - 1}); set ${one.name}(${kind} value) { ${at}tasweerSet(this, ${parts.length - 1}, value); }`).join(' ') })
    } else if (type === 'Field') {
      const kind = of ? `${textOf(of)} ` : ''
      const isStatic = words.has('static') ? 'static ' : ''
      const native = note?.types && textOf(note.types.list[0])
      const kept = native && of && isOne(native) && `${at}tasweerAt<${native}>(${symbols.get(list[0].name)}).value`
      pieces.push({
        ...head, end,
        text: list.map((one) => `${isStatic}${kind}get ${one.name} ${kept ? `=> ${kept};` : GONE} ${isStatic}set ${one.name}(${kind}${kept ? 'value' : '_'}) ${kept ? `{ ${kept} = value; }` : GONE}`).join(' '),
      })
    } else if (body?.type === 'NoBody') {
      const isPlain = type === 'Constructor' && !words.has('factory')
      const found = told ? null : foundBy(made, at, textOf)
      if (found) pieces.push({ start: made.start, end: made.start, text: found.before })
      pieces.push(head, ...(isPlain ? [] : [{ start: body.start, end: body.end, text: ` ${told ?? found?.body ?? GONE}` }]))
      // What may be left out has to say what it is then, now that there is a body.
      for (const { optional, value, of: kind } of params?.list ?? []) if (optional && !value && kind && !kind.maybe && kind.name !== 'dynamic') pieces.push({ start: kind.end, end: kind.end, text: '?' })
    }
  }
  const look = (node) => {
    const change = node.type === 'Call' && node.callee.type === 'Member' && calledBy(node)
    if (change) pieces.push({ ...change, text: asLong(change.text, near.slice(change.start, change.end)) })
    else for (const next of children(node)) look(next)
  }
  /** Where the code has a function made out of a place in a library, its types are needed as they are written. */
  function calledBy({ callee, types, args, end }) {
    const { name, value } = callee
    const start = callee.end - name.length
    if (name === 'asFunction' && types?.list.length === 1) {
      const make = calls(types.list[0], file, textOf)
      return make && { start, end, text: `tasweerAs(${make})` }
    }
    if (name === 'lookupFunction' && types?.list.length === 2) {
      const make = calls(types.list[1], file, textOf)
      return make && { start, end, text: `lookup<${at}NativeFunction<${textOf(types.list[0])}>>(${textOf(args.list[0])}).tasweerAs(${make})` }
    }
    if (name === 'addressOf' && textOf(value) === `${at}Native`) {
      const [{ value: of }] = args.list
      const [, last] = /(\w+)$/.exec(textOf(of)) ?? []
      return last && { start: value.start, end, text: `${at}tasweerAt${types ? textOf(types) : ''}(${symbols.get(last) ?? `'${last}'`})` }
    }
    return null
  }
  if (FROM_A_LIBRARY.test(near)) look(file)
  if (shapes.size) {
    const all = [...shapes].map(([{ name, parent, notes, start, end }, parts]) => {
      // By this one it is made, whatever others the class has. One that is only ever read where it lies, as those of `package:win32` are, may say that there is none of it.
      pieces.push({ start: end - 1, end: end - 1, text: ` ${name}.tasweer();` })
      const head = notes.at(-1)?.end ?? start
      const [words, before, kept] = HIDDEN.exec(near.slice(head, end)) ?? []
      if (words) pieces.push({ start: head + before.length, end: head + words.length, text: kept ?? 'base ' })
      const most = notes.find((one) => last(one.name) === 'Packed')
      return `${name}: ${at}TasweerShape(() => ${name}.tasweer(), <Object>[${parts.join(', ')}]${parent.name === 'Union' ? ', isUnion: true' : ''}${most ? `, most: ${textOf(most.args.list[0].value)}` : ''})`
    })
    pieces.push({ start: near.length, end: near.length, text: `\nfinal Map<Type, ${at}TasweerShape> tasweerShapesOf${[...shapes.keys()][0].name} = <Type, ${at}TasweerShape>{${all.join(', ')}};\n` })
  }
  return patched(near, pieces)
}
/** What a class says of which there can be nothing. */
const HIDDEN = /^(\s*)(?:sealed\s+|abstract\s+(base\s+)?)(?=class\b)/
const FROM_A_LIBRARY = /\b(asFunction|lookupFunction|addressOf)\b/
const NUMBER = /^(Bool|Float|Double|(Int|Uint)(8|16|32|64)|(Un)?[Ss]igned(Char|Short|Int|Long|LongLong)|Char|Short|Int|Long|LongLong|U?[Ii]ntPtr|Size|WChar)$/
/** Whether it can be read at its place as one value, which a list or a structure cannot. */
const isOne = (type) => /^(\w+\.)?Pointer\b/.test(type) || NUMBER.test(last(type))

/** The kinds of numbers that a place may have, and the list of Dart for many of them. */
const LISTS = { Int8: 'Int8List', Int16: 'Int16List', Int32: 'Int32List', Int64: 'Int64List', Uint8: 'Uint8List', Uint16: 'Uint16List', Uint32: 'Uint32List', Uint64: 'Uint64List', Float: 'Float32List', Double: 'Float64List' }
/** What members of that library do here. The rest of them says that there is nothing. */
const OWN = {
  '.sizeOf': '=> _sizeOf(T);',
  'Pointer.fromAddress': '=> Pointer<T>._(ptr);',
  'Pointer.fromFunction': "=> Pointer<NativeFunction<T>>._(_given('$T', f, exceptionalReturn));",
  'Pointer.address': '=> _at;',
  'Pointer.cast': '=> Pointer<U>._(_at);',
  'NativeCallable.isolateLocal': '=> _Callable<T>(callback, exceptionalReturn);',
  'NativeCallable.isolateGroupBound': '=> _Callable<T>(callback, exceptionalReturn);',
  'NativeCallable.listener': '=> _Callable<T>(callback, null, isLater: true);',
  'NativeFinalizer.': '=> _Finalizer(callback);',
  'AllocatorAlloc.call': '=> allocate<T>(sizeOf<T>() * count);',
  'Abi.current': '=> Abi.androidArm;',
  'DynamicLibrary.process': "=> const DynamicLibrary._('');",
  'DynamicLibrary.executable': "=> const DynamicLibrary._('');",
  'DynamicLibrary.codeAsset': '=> DynamicLibrary.open(assetId);',
  'DynamicLibrary.open': '=> _opened(path);',
  'DynamicLibrary.lookup': '=> Pointer<T>._(_placeOf(symbolName));',
  'DynamicLibrary.providesSymbol': '=> _machine.find(symbolName) != 0;',
  'DynamicLibrary.close': '{}',
  'DynamicLibrary.==': '=> other is DynamicLibrary && other._name == _name;',
  'DynamicLibrary.hashCode': '=> _name.hashCode;',
  ...Object.assign({}, ...Object.entries({ ...LISTS, Bool: null }).map(([kind, list]) => ({
    ...numbers(`${kind}Pointer`, `'${kind}'`, kind === 'Bool' ? 'bool' : kind in { Float: 0, Double: 0 } ? 'double' : 'int', 'address', `address + index * sizeOf<${kind}>()`),
    // A list that takes the place with it when it goes has to have its own. What is here is gone with the page.
    ...(list && { [`${kind}Pointer.asTypedList`]: `=> finalizer == null ? ${list}.view(_machine.buffer.toDart, address, length) : ${list}.fromList(${list}.view(_machine.buffer.toDart, address, length));` }),
  }))),
  ...numbers('AbiSpecificIntegerPointer', "'$T'", 'int', 'address', 'address + index * sizeOf<T>()'),
  ...steps('AbiSpecificIntegerPointer', 'T', 'sizeOf<T>()'),
  ...steps('PointerPointer', 'Pointer<T>', 'sizeOf<Pointer<T>>()'),
  'PointerPointer.value': "=> Pointer<T>._(_read('Pointer', address)! as int);",
  'PointerPointer.value=': "{ _write('Pointer', address, value); }",
  'PointerPointer.[]': "=> Pointer<T>._(_read('Pointer', address + index * sizeOf<Pointer<T>>())! as int);",
  'PointerPointer.[]=': "{ _write('Pointer', address + index * sizeOf<Pointer<T>>(), value); }",
  ...Object.assign({}, ...['Struct', 'Union'].map((kind) => ({
    [`${kind}.create`]: '=> _structAt(_room(sizeOf<T>(), typedData, offset ?? 0));',
    [`${kind}Pointer.ref`]: '=> _structAt(address);',
    [`${kind}Pointer.ref=`]: '{ _copy(value, address); }',
    [`${kind}Pointer.refWithFinalizer`]: '=> _structAt(address);',
    [`${kind}Pointer.[]`]: '=> _structAt(address + index * sizeOf<T>());',
    [`${kind}Pointer.[]=`]: '{ _copy(value, address + index * sizeOf<T>()); }',
    [`${kind}Address.address`]: '=> Pointer<T>._(_offsetInBytes);',
    ...steps(`${kind}Pointer`, 'T', 'sizeOf<T>()'),
  }))),
  // Many of one kind, right in a structure.
  ...Object.assign({}, ...Object.entries({ ...LISTS, Bool: null, AbiSpecificInteger: null, Pointer: null, Struct: null, Union: null, Array: null }).map(([kind, list]) => ({
    [`${kind}Array.[]`]: '=> _item(this, index);',
    [`${kind}Array.[]=`]: '{ _setItem(this, index, value); }',
    ...(list && { [`${kind}Array.elements`]: `=> ${list}.view(_machine.buffer.toDart, _offsetInBytes, _many!.sizes.first);` }),
  }))),
  'ArrayAddress.address': '=> Pointer<T>._(_offsetInBytes);',
  'NativePort.nativePort': '=> _portOf(this);',
  'NativeApi.majorVersion': '=> 2;',
  'NativeApi.minorVersion': '=> 5;',
  // A library gets these to speak over such a line by itself. The one here knows how.
  ...Object.fromEntries(['postCObject', 'newNativePort', 'closeNativePort', 'initializeApiDLData'].map((name) => [`NativeApi.${name}`, '=> Pointer._(0);'])),
}
function numbers(home, kind, type, first, one) {
  return {
    [`${home}.value`]: `=> _read(${kind}, ${first})! as ${type};`,
    [`${home}.value=`]: `{ _write(${kind}, ${first}, value); }`,
    [`${home}.[]`]: `=> _read(${kind}, ${one})! as ${type};`,
    [`${home}.[]=`]: `{ _write(${kind}, ${one}, value); }`,
  }
}
function steps(home, type, size) {
  const to = (sign, by) => `=> Pointer<${type}>._(address ${sign} ${by} * ${size});`
  return { [`${home}.elementAt`]: to('+', 'index'), [`${home}.+`]: to('+', 'offset'), [`${home}.-`]: to('-', 'offset') }
}
/** What some of its classes keep here. */
const KEPT = [
  [/^final class Pointer<[^{]*\{/m, '  const Pointer._(this._at);\n  final int _at;\n'],
  [/^final class DynamicLibrary \{/m, '  const DynamicLibrary._(this._name);\n  final String _name;\n'],
  [/^final class _Compound implements NativeType \{/m, '  final TasweerShape? _shape = _nextShape;\n'],
  [/^final class Array<[^{]*\{/m, '  Array._at(this._many) : super._();\n  final TasweerMany? _many;\n'],
]

/** Code from before Dart 3 may go on as if classes of Dart itself had none of these words: `class Utf8 extends Opaque {}`. Of classes of a package it may not. */
const CLOSED = /(?<=^(?:abstract )?)(?:base|final|interface) (?=class )/gm

/**
 * The file of that library that knows all structures of the packages. Nobody else can tell the class of one from a place in the memory.
 * @param {{ uri: string, name: string }[]} lists where they are, and by which names
 */
export const structsOf = (lists) => `import 'ffi.dart';
${lists.map(({ uri }, i) => `import '${uri}' as part${i};\n`).join('')}
final Map<Type, TasweerShape> shapes = <Type, TasweerShape>{${lists.map(({ name }, i) => `...part${i}.${name}`).join(', ')}};
`

/** The files of that library, out of those that Dart has for a phone. The first one gets another part, with what stands behind them here. */
export function ffiOf(files, part = '') {
  const all = new Map([...files].map(([name, code]) => [name, withNative(KEPT.reduce((text, [head, own]) => text.replace(head, (found) => `${found}\n${own}`), code)
    .replace(/^part of ["']dart:ffi["'];/m, "part of 'ffi.dart';")
    // These two are finished by the machine that runs Dart on a phone.
    .replace('external _Compound._();', '_Compound._() : _typedDataBase = 0, _offsetInBytes = _nextAt;')
    .replace(/^(final )?class _ArraySize<[^{]*\{/m, (head) => `${head}\n  @override\n  dynamic noSuchMethod(Invocation invocation) ${GONE}\n`)
    .replace(/^import ["']dart:_internal["'] show Since;\n/m, "import 'dart:async';\nimport 'dart:js_interop';\nimport 'dart:math';\nimport 'structs.dart' as own;\n")
    .replace(/^part ["']abi\.dart["'];$/m, (one) => `${one}\npart 'native.dart';`), OWN).replace(CLOSED, '')]))
  all.set('ffi.dart', `${all.get('ffi.dart')}\nclass Since {\n  const Since(String version);\n}\n`)
  return part ? all.set('native.dart', part) : all
}
