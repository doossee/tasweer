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

const membersOf = (file) => file.list.flatMap((one) => (one.type === 'Class' ? one.list.map((made) => ({ made, home: one.name })) : [{ made: one, home: '' }]))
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

/**
 * Code that calls a library for processors, for a page.
 * @param {string} code
 * @param {Record<string, string>} [own] what some members do here, for the library that is for this itself: by their names and those of their classes
 */
export function withNative(code, own = {}) {
  const near = code.replace(NATIVE, `$1$2package:${FFI}/ffi.dart$2`)
  if (!/\bexternal\b|\basFunction\s*<|\blookupFunction\s*</.test(near) && !Object.keys(own).length) return near
  const { file } = read(near)
  const [textOf, at] = [inOf(near), prefixOf(file, near)]
  const pieces = []
  const symbols = new Map()
  for (const { made, home } of membersOf(file)) {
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
    if (type === 'Field') {
      const kind = of ? `${textOf(of)} ` : ''
      const isStatic = words.has('static') ? 'static ' : ''
      const native = note?.types && textOf(note.types.list[0])
      const kept = native && of && ONE.test(native) && `${at}tasweerAt<${native}>(${symbols.get(list[0].name)}).value`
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
  return patched(near, pieces)
}
const FROM_A_LIBRARY = /\b(asFunction|lookupFunction|addressOf)\b/
/** What can be read at its place as one value, which a list or a structure cannot. */
const ONE = /^(\w+\.)?(Pointer\b.*|Bool|Float|Double|U?Int(8|16|32|64)|(Un)?[Ss]igned(Char|Short|Int|Long|LongLong)|Char|Short|Int|Long|LongLong|U?[Ii]ntPtr|Size|WChar)$/

/** The kinds of numbers that a place may have, and the list of Dart for many of them. */
const LISTS = { Int8: 'Int8List', Int16: 'Int16List', Int32: 'Int32List', Int64: 'Int64List', Uint8: 'Uint8List', Uint16: 'Uint16List', Uint32: 'Uint32List', Uint64: 'Uint64List', Float: 'Float32List', Double: 'Float64List' }
/** What members of that library do here. The rest of them says that there is nothing. */
const OWN = {
  '.sizeOf': "=> _machine.sizeOf('$T');",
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
]

/** Code from before Dart 3 may go on as if classes of Dart itself had none of these words: `class Utf8 extends Opaque {}`. Of classes of a package it may not. */
const CLOSED = /(?<=^(?:abstract )?)(?:base|final|interface) (?=class )/gm

/** The files of that library, out of those that Dart has for a phone. The first one gets another part, with what stands behind them here. */
export function ffiOf(files, part = '') {
  const all = new Map([...files].map(([name, code]) => [name, withNative(KEPT.reduce((text, [head, own]) => text.replace(head, (found) => `${found}\n${own}`), code)
    .replace(/^part of ["']dart:ffi["'];/m, "part of 'ffi.dart';")
    // These two are finished by the machine that runs Dart on a phone.
    .replace('external _Compound._();', '_Compound._() : _typedDataBase = 0, _offsetInBytes = 0;')
    .replace(/^(final )?class _ArraySize<[^{]*\{/m, (head) => `${head}\n  @override\n  dynamic noSuchMethod(Invocation invocation) ${GONE}\n`)
    .replace(/^import ["']dart:_internal["'] show Since;\n/m, "import 'dart:async';\nimport 'dart:js_interop';\n")
    .replace(/^part ["']abi\.dart["'];$/m, (one) => `${one}\npart 'native.dart';`), OWN).replace(CLOSED, '')]))
  all.set('ffi.dart', `${all.get('ffi.dart')}\nclass Since {\n  const Since(String version);\n}\n`)
  return part ? all.set('native.dart', part) : all
}
