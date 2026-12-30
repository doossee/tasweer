// SQLite, for an app that counts on the one that every phone has. It is the engine of its makers, and here it learns to keep databases among the files of the app: an app looks whether one is there,
// copies a first one out of what it brings along, and takes them away. See phone.js for those files.

/**
 * @typedef {{ bytes: Uint8Array, size: number, at: number }} Kept a file. `bytes` may be longer than it is
 * @typedef {{ kept: Map<string, Kept>, putIn: (file: Kept, at: number, part: Uint8Array) => void, cutOff: (file: Kept, size: number) => void }} Files
 */

/** How far a file is held. Several may read it. Who wants to write says so, waits for them to end, and is alone with it then. */
const [READS, MEANS_TO_WRITE, WAITS] = [1, 2, 3]
/** The same for one part of a table that several have together, and what is asked of it. */
const [SHARED, ALONE] = [1, 2]
const [LET_GO, , BE_ALONE] = [1, 4, 8]
/** What the engines that lock a database say of themselves. */
const CIPHERS = { cipher: 'chacha20', cipher_version: '4.6.1 community' }

/** The place of a file without turns on the way to it. */
export function whole(path) {
  const steps = []
  for (const step of path.split('/')) {
    if (step === '..') steps.pop()
    else if (step && step !== '.') steps.push(step)
  }
  return `/${steps.join('/')}`
}

/**
 * Lets databases be among these files. What has been open goes on being there for those who have it, also when its name is gone, as on a phone.
 * @param {any} sqlite3
 * @param {Files} files
 */
function keepAmong({ capi, wasm, vfs }, { kept, putIn, cutOff }) {
  const { SQLITE_BUSY: BUSY, SQLITE_CANTOPEN, SQLITE_IOERR_SHORT_READ, SQLITE_NOTFOUND } = capi
  /** What is open, by the numbers that the engine has for it. */
  const open = new Map()
  /** What those who have a file open together know of it. It lies in the memory of this engine. */
  const tables = new WeakMap()
  const others = (me) => [...open.values()].filter((one) => one !== me && one.file === me.file)
  const nameAt = (from) => wasm.cstrToJs(from)

  const io = new capi.sqlite3_io_methods()
  io.$iVersion = 2
  const does = {
    xClose(id) {
      open.delete(id)
      return 0
    },
    xRead(id, to, size, at) {
      const { bytes, size: end } = open.get(id).file
      const from = Math.min(Number(at), end)
      const part = bytes.subarray(from, Math.min(from + size, end))
      const heap = wasm.heap8u()
      heap.set(part, to)
      if (part.length === size) return 0
      heap.fill(0, to + part.length, to + size)
      return SQLITE_IOERR_SHORT_READ
    },
    xWrite(id, from, size, at) {
      putIn(open.get(id).file, Number(at), wasm.heap8u().subarray(from, from + size))
      return 0
    },
    xTruncate(id, size) {
      cutOff(open.get(id).file, Number(size))
      return 0
    },
    xSync: () => 0,
    xFileSize(id, out) {
      wasm.poke64(out, BigInt(open.get(id).file.size))
      return 0
    },
    xLock(id, level) {
      const me = open.get(id)
      if (me.holds >= level) return 0
      const most = Math.max(0, ...others(me).map(({ holds }) => holds))
      if (most >= (level === READS ? WAITS : MEANS_TO_WRITE)) return BUSY
      const isLater = level > WAITS && most > 0
      me.holds = isLater ? WAITS : level
      return isLater ? BUSY : 0
    },
    xUnlock(id, level) {
      const me = open.get(id)
      me.holds = Math.min(me.holds, level)
      return 0
    },
    xCheckReservedLock(id, out) {
      const me = open.get(id)
      wasm.poke32(out, [me, ...others(me)].some(({ holds }) => holds >= MEANS_TO_WRITE) ? 1 : 0)
      return 0
    },
    // An app that keeps its database under a lock looks first whether the engine can do that. Here is nobody to lock it away from.
    xFileControl(_, what, about) {
      const name = what === capi.SQLITE_FCNTL_PRAGMA ? nameAt(wasm.peekPtr(about + wasm.ptr.size)).toLowerCase() : ''
      if (!CIPHERS[name] || wasm.peekPtr(about + 2 * wasm.ptr.size)) return SQLITE_NOTFOUND
      const words = new TextEncoder().encode(`${CIPHERS[name]}\0`)
      const at = capi.sqlite3_malloc(words.length)
      wasm.heap8u().set(words, at)
      wasm.pokePtr(about, at)
      return 0
    },
    xSectorSize: () => 4096,
    xDeviceCharacteristics: () => 0,
    // Changes may go into a file of their own first. Those who read and write then have a table together that says what is where.
    xShmMap(id, index, size, isMore, out) {
      const me = open.get(id)
      if (!tables.has(me.file)) tables.set(me.file, { parts: [], users: new Set() })
      const table = tables.get(me.file)
      table.users.add(me)
      if (!table.parts[index] && isMore) {
        table.parts[index] = wasm.alloc(size)
        wasm.heap8u().fill(0, table.parts[index], table.parts[index] + size)
      }
      wasm.pokePtr(out, table.parts[index] ?? 0)
      return 0
    },
    xShmLock(id, first, count, asked) {
      const me = open.get(id)
      const spots = Array.from({ length: count }, (_, i) => first + i)
      if (!(asked & LET_GO)) {
        const rest = [...tables.get(me.file).users].filter((one) => one !== me)
        if (spots.some((spot) => rest.some(({ spots: held }) => held[spot] >= (asked & BE_ALONE ? SHARED : ALONE)))) return BUSY
      }
      for (const spot of spots) me.spots[spot] = asked & LET_GO ? 0 : asked & BE_ALONE ? ALONE : SHARED
      return 0
    },
    xShmBarrier() {},
    xShmUnmap(id) {
      const me = open.get(id)
      const table = tables.get(me.file)
      table?.users.delete(me)
      me.spots = []
      if (table?.users.size === 0) {
        for (const part of table.parts) wasm.dealloc(part)
        tables.delete(me.file)
      }
      return 0
    },
  }

  const store = new capi.sqlite3_vfs()
  const usual = new capi.sqlite3_vfs(capi.sqlite3_vfs_find(null))
  Object.assign(store, { $iVersion: 2, $szOsFile: capi.sqlite3_file.structInfo.sizeof, $mxPathname: 1024, $xRandomness: usual.$xRandomness, $xSleep: usual.$xSleep })
  usual.dispose()
  vfs.installVfs({
    io: { struct: io, methods: does },
    vfs: {
      struct: store, name: 'phone', asDefault: true,
      methods: {
        xOpen(_, at, id, flags, out) {
          const name = at ? nameAt(at) : null
          let file = name && kept.get(name)
          if (!file) {
            if (name && !(flags & capi.SQLITE_OPEN_CREATE)) return SQLITE_CANTOPEN
            file = { bytes: new Uint8Array(0), size: 0, at: Date.now() }
            // One that the engine only works with has no name.
            if (name) kept.set(name, file)
          }
          open.set(id, { file, holds: 0, spots: [] })
          const one = new capi.sqlite3_file(id)
          one.$pMethods = io.pointer
          one.dispose()
          if (out) wasm.poke32(out, flags)
          return 0
        },
        xDelete(_, at) {
          kept.delete(nameAt(at))
          return 0
        },
        xAccess(_, at, flags, out) {
          const file = kept.get(nameAt(at))
          wasm.poke32(out, file && (file.size > 0 || flags !== capi.SQLITE_ACCESS_EXISTS) ? 1 : 0)
          return 0
        },
        xFullPathname(_, at, size, out) {
          const name = whole(nameAt(at))
          return wasm.jstrcpy(name, wasm.heap8u(), out, size) > wasm.jstrlen(name) ? 0 : SQLITE_CANTOPEN
        },
        xCurrentTime(_, out) {
          wasm.poke(out, 2440587.5 + Date.now() / 86_400_000, 'double')
          return 0
        },
        xCurrentTimeInt64(_, out) {
          wasm.poke64(out, BigInt(210_866_760_000_000 + Date.now()))
          return 0
        },
        xGetLastError: () => 0,
      },
    },
  })
}

/** Its own ways to keep databases in a browser are not for this one, and it would only say why some of them do not go here. */
const QUIET = { warn: () => {}, disable: { vfs: Object.fromEntries(['kvvfs', 'opfs', 'opfs-vfs', 'opfs-sahpool', 'opfs-wl'].map((name) => [name, true])) } }

/**
 * Brings the engine.
 * @param {Files} files
 * @param {() => Promise<{ default: () => Promise<any> }>} bring
 */
export async function begin(files, bring = () => import('./sqlite/index.mjs')) {
  globalThis.sqlite3ApiConfig = QUIET
  const engine = await (await bring()).default()
  keepAmong(engine, files)
  return engine
}

/**
 * Opens a database, as a phone has them.
 * @param {any} sqlite3
 * @param {string} path
 * @param {'c' | 'w' | 'r'} how whether it is made when it is not there, is only one that is there, or is only read
 */
export function openBase({ oo1, capi }, path, how = 'c') {
  const db = new oo1.DB(path, how)
  // Words in double quotes are a text when no column has such a name.
  for (const where of [capi.SQLITE_DBCONFIG_DQS_DML, capi.SQLITE_DBCONFIG_DQS_DDL]) capi.sqlite3_db_config(db, where, 1, 0)
  return db
}
