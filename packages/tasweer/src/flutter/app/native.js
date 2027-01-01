// A library for processors, for an app that calls it by itself and not through a plugin: `package:sqlite3` does, and all that stands on it. In the place of such a library is an engine of the page. It has a
// memory of its own and its functions have numbers, just as the package expects it of C. Dart asks it in the words of its `dart:ffi`, see native.dart.

/** What kinds of values there are: how the memory has them, how many bytes they take, and the letter of a function for them. */
const KINDS = {
  Bool: ['Uint8', 1, 'i'], Double: ['Float64', 8, 'd'], Float: ['Float32', 4, 'f'], Pointer: ['Uint32', 4, 'p'], Void: ['', 0, 'v'],
  Int8: ['Int8', 1, 'i'], Int16: ['Int16', 2, 'i'], Int32: ['Int32', 4, 'i'], Int64: ['BigInt64', 8, 'j'],
  Uint8: ['Uint8', 1, 'i'], Uint16: ['Uint16', 2, 'i'], Uint32: ['Uint32', 4, 'i'], Uint64: ['BigUint64', 8, 'j'],
}
const SAME = {
  Char: 'Int8', SignedChar: 'Int8', UnsignedChar: 'Uint8', Short: 'Int16', UnsignedShort: 'Uint16', Int: 'Int32', UnsignedInt: 'Uint32', Long: 'Int32', UnsignedLong: 'Uint32',
  LongLong: 'Int64', UnsignedLongLong: 'Uint64', Size: 'Uint32', IntPtr: 'Int32', UintPtr: 'Uint32', WChar: 'Int32',
}
const kindOf = (name) => {
  const kind = KINDS[SAME[name] ?? name]
  if (!kind) throw new Error(`Tasweer has no ${name} in the memory of a page.`)
  const [store, size, letter] = kind
  return { name, store, size, letter }
}

/** The parts of a list that begins with a bracket here, and what comes after it. A list may have others in it. */
function partsOf(text) {
  const parts = []
  let [depth, from] = [0, 1]
  for (let i = 0; i < text.length; i++) {
    const sign = text[i]
    if ('(<'.includes(sign)) depth++
    // An arrow is no bracket.
    else if (sign === ')' || (sign === '>' && text[i - 1] !== '=')) depth--
    if (depth > 1 || (depth === 1 && sign !== ',')) continue
    if (text.slice(from, i).trim()) parts.push(text.slice(from, i).trim())
    if (depth === 0) return { parts, rest: text.slice(i + 1) }
    from = i + 1
  }
  return { parts, rest: '' }
}
const nameOf = (type) => /\w+/.exec(type)[0]

/** What a function is told and what comes of it, out of its type as Dart writes it: `(Pointer<sqlite3>, Int) => Int`. */
export function shapeOf(type) {
  const { parts, rest } = partsOf(type)
  // In C such a function takes as much as it is given.
  const told = parts.flatMap((part) => (part.startsWith('VarArgs<') ? partsOf(part.slice(8)).parts : part))
  return { told: told.map((part) => kindOf(nameOf(part))), gives: kindOf(nameOf(rest.replace(/^\s*=>/, ''))) }
}

/** Names that such a library goes by, on Android and on iOS. The app itself has none, and all is in it. */
const NAMES = /sql(ite|cipher)|^$/i
/** The functions of libraries that are written for the page have their numbers from here on. The engine has far fewer. */
const OWN = 2 ** 30

/** What the engine does not have by these names. */
const more = ({ exports, alloc, heap8u }) => ({
  sqlite3_bind_blob64: ['ipipjp', (line, at, from, size, after) => exports.sqlite3_bind_blob(line, at, from, Number(size), after)],
  sqlite3_result_blob64: ['vppjp', (out, from, size, after) => exports.sqlite3_result_blob(out, from, Number(size), after)],
  // In C it is told as much as each of its questions needs.
  sqlite3_db_config: ['ipiip', (db, what, value, out) => exports.sqlite3__wasm_db_config_ip(db, what, value, out)],
  sqlite3_db_release_memory: ['ip', () => 0],
  calloc: ['ppp', (count, size) => {
    const at = alloc(count * size || 1)
    heap8u().fill(0, at, at + count * size)
    return at
  }],
})
/** Places that the engine has no names for, by their sizes. */
const PLACES = { sqlite3_temp_directory: 4 }

/**
 * What a library that is written for the page has to go on.
 * @typedef {object} Floor
 * @property {import('./shelf.js').Shelf} files those of the phone
 * @property {() => Uint8Array} bytes the memory, which is another list each time that it has grown
 * @property {() => DataView} view the same
 * @property {(size: number) => number} alloc the place of so many bytes, all of them zero
 * @property {(at: number) => void} free
 * @property {(line: number, said: unknown) => void} tell says something over a line to a thread of the app
 * @property {(line: number) => void} hangUp
 * @property {(at: number, ...told: number[]) => number} call asks a function of the app, by the number that the library has been given for it
 * @property {() => number} thread the number of the thread of the app that asks the library now
 */
/**
 * @typedef {object} Library
 * @property {RegExp} names that it goes by
 * @property {Record<string, (...told: any[]) => unknown>} functions they are told numbers and yes or no, and give the same. Nobody asks them of their letters
 * @property {() => void} [end] the app begins anew, and others have the files from now on
 */

/**
 * An engine as Dart takes it for a library of a phone.
 * @param {{ wasm: any }} engine see sqlite.js
 * @param {((floor: Floor) => Library)[]} [makers] libraries that are written for the page
 * @param {import('./shelf.js').Shelf} [files] for these to keep something in
 * @param {() => number} [thread] the one of the app that calls
 */
export function machineOf(engine, makers = [], files, thread = () => 0) {
  const { wasm } = engine
  const { exports } = wasm
  const own = more(wasm)
  const shapes = new Map()
  const shaped = (type) => {
    if (!shapes.has(type)) shapes.set(type, shapeOf(type))
    return shapes.get(type)
  }
  /** What has been found by its name already. */
  const found = new Map()
  const written = []
  /** The number of a function, or the place of something that is kept. */
  function lookFor(name) {
    const made = libraries.find(({ functions }) => Object.hasOwn(functions, name))
    if (made) return OWN + written.push(made.functions[name]) - 1
    if (own[name]) return wasm.installFunction(...own[name])
    if (typeof exports[name] === 'function') return wasm.installFunction(exports[name], '')
    return PLACES[name] ? alloc(PLACES[name]) : 0
  }
  function alloc(size) {
    const at = wasm.alloc(size || 1)
    wasm.heap8u().fill(0, at, at + size)
    return at
  }
  /** The memory moves when it grows. */
  let view = new DataView(new ArrayBuffer(0))
  const memory = () => {
    const { buffer } = wasm.heap8u()
    if (view.buffer !== buffer) view = new DataView(buffer)
    return view
  }
  const lines = new Map()
  let last = 0
  const libraries = makers.map((make) => make({ files, thread, bytes: () => wasm.heap8u(), view: memory, alloc, free: (at) => wasm.dealloc(at), tell: (line, said) => lines.get(line)?.(said), hangUp: (line) => lines.delete(line), call: (at, ...told) => wasm.functionEntry(at)(...told) }))
  let isOver = false
  /** What comes out of the engine, for Dart. */
  const plain = (value, { name, letter }) => {
    if (letter === 'j') return Number(value)
    if (name === 'Bool') return value !== 0
    return letter === 'p' || name.startsWith('U') || name === 'Size' ? value >>> 0 : value
  }

  return {
    has: (library) => NAMES.test(library) || libraries.some(({ names }) => names.test(library)),
    find(name) {
      if (!found.has(name)) found.set(name, lookFor(name))
      return found.get(name)
    },
    sizeOf: (type) => kindOf(nameOf(type)).size,
    get buffer() {
      return wasm.heap8u().buffer
    },
    read(type, at) {
      const kind = kindOf(nameOf(type))
      return plain(memory()[`get${kind.store}`](at, true), kind)
    },
    write(type, at, value) {
      const { store, letter } = kindOf(nameOf(type))
      memory()[`set${store}`](at, letter === 'j' ? BigInt(value) : Number(value), true)
    },
    /** Calls the function with this number. */
    run(at, type, told) {
      const { told: kinds, gives } = shaped(type)
      if (isOver) return plain(0, gives)
      if (at >= OWN) return written[at - OWN](...told)
      const run = wasm.functionEntry(at)
      return plain(run(...told.map((value, i) => (kinds[i].letter === 'j' ? BigInt(value) : value))), gives)
    },
    /** The names of the kinds of values that a function of this type is told, and of what comes of it. */
    kindsOf: (type) => [...shaped(type).told, shaped(type).gives].map(({ name }) => name),
    /** Lets the engine call a function of the app. @returns {number} its number */
    put(type, run) {
      const { told, gives } = shaped(type)
      const letters = [gives, ...told].map(({ letter }) => letter).join('')
      const back = gives.letter === 'j' ? (value) => BigInt(value ?? 0) : (value) => Number(value ?? 0)
      return wasm.installFunction((...values) => back(run(values.map((value, i) => plain(value, told[i])))), letters)
    },
    drop: (at) => void wasm.uninstallFunction(at),
    alloc,
    /** The number of a line to a thread of the app, for a library to speak over. */
    port(hear) {
      lines.set(++last, hear)
      return last
    },
    /** The app begins anew, with another engine. What is still left of the one before may not touch the files any more. */
    end() {
      isOver = true
      lines.clear()
      for (const { end } of libraries) end?.()
    },
  }
}
