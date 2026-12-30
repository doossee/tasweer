// The part of sqflite that is written for phones, for an app that runs in a page. It is asked in the words of the package and answers in those that Android has for it: an app looks for
// `UNIQUE constraint failed` in them. See answers.dart for how it is asked.
import { openBase, whole } from './sqlite.js'

/** An app that has begun anew ends what it has left open this way, whoever has begun that. */
const ANYWAY = -1
const HOME = '/phone/databases'

/** What goes wrong, as a phone tells the app of it. */
class Wrong extends Error {
  constructor(message, details = null) {
    super(message)
    Object.assign(this, { code: 'sqlite_error', details })
  }
}

/** A database that is open. What is asked of it while a transaction goes on comes after that, unless it is a part of it. */
class Base {
  /** The transaction that goes on, by its number. */
  turn = null
  turns = 0
  depth = 0
  waiting = []
  /** Rows that are asked for a page at a time. */
  rest = new Map()
  cursors = 0

  constructor(engine, db, about) {
    Object.assign(this, about, { engine, db })
  }

  /** Does what one line of SQL says. @returns {{ columns: string[], rows: unknown[][] }} */
  #run({ sql, arguments: told }) {
    let line
    try {
      line = this.db.prepare(sql)
    } catch (error) {
      throw this.#wrong(error, `: , while compiling: ${sql}`)
    }
    try {
      told?.forEach((value, i) => line.bind(i + 1, Array.isArray(value) ? Uint8Array.from(value) : value))
      const columns = line.columnCount ? line.getColumnNames() : []
      const rows = []
      while (line.step()) rows.push(columns.map((_, i) => numbered(line.get(i))))
      return { columns, rows }
    } catch (error) {
      throw this.#wrong(error)
    } finally {
      line.finalize()
    }
  }
  #wrong(error, rest = '') {
    const { capi } = this.engine
    const code = error.resultCode && capi.sqlite3_extended_errcode(this.db)
    if (!code) return new Wrong(error.message)
    if ((code & 255) === capi.SQLITE_CANTOPEN) return new Wrong(`open_failed ${this.path}`)
    return new Wrong(`${capi.sqlite3_errmsg(this.db)} (code ${code} ${capi.sqlite3_js_rc_str(code)})${rest}`)
  }
  get #isInside() {
    return this.engine.capi.sqlite3_get_autocommit(this.db) === 0
  }
  /** Does a line that neither begins nor ends a transaction. */
  #plainly(told) {
    try {
      return this.#run(told)
    } catch (error) {
      const { sql, arguments: values = null } = told
      error.details = { sql, arguments: values }
      // Some of what goes wrong takes back all that has been done in the transaction, and that is over then.
      if (this.depth > 0 && !this.#isInside) {
        ;[this.depth, this.turn] = [0, null]
        error.details.transactionClosed = true
      }
      throw error
    }
  }

  /** What the app may ask of it. */
  does = {
    execute: (told) => {
      const { inTransaction: way = null } = told
      if (way === null) return void this.#plainly(told)
      // Newer versions of the package go by the number of a transaction, and ask for it as they begin one.
      const isAsked = way && 'transactionId' in told && told.transactionId === null
      if (isAsked) this.turn = ++this.turns
      try {
        this.#run(told)
      } catch (error) {
        const { sql, arguments: values = null } = told
        // The app takes it for over, whatever has come of it.
        if (!way) {
          this.depth = 0
          if (this.#isInside) this.db.exec('ROLLBACK')
        }
        if (isAsked || !way) this.turn = null
        throw Object.assign(error, { details: { sql, arguments: values } })
      }
      this.depth += way ? 1 : -1
      if (isAsked) return { transactionId: this.turn }
      if (!way) this.turn = null
    },
    insert: (told) => {
      this.#plainly(told)
      const { capi } = this.engine
      return told.noResult ? null : capi.sqlite3_changes(this.db) > 0 ? numbered(capi.sqlite3_last_insert_rowid(this.db)) : 0
    },
    update: (told) => {
      this.#plainly(told)
      return told.noResult ? null : this.engine.capi.sqlite3_changes(this.db)
    },
    query: (told) => {
      const { columns, rows } = this.#plainly(told)
      const id = ++this.cursors
      this.rest.set(id, { columns, rows, size: told.cursorPageSize ?? Infinity })
      return this.#page(id)
    },
    queryCursorNext: ({ cursorId, cancel }) => {
      if (cancel) return void this.rest.delete(cursorId)
      if (!this.rest.has(cursorId)) throw new Wrong(`Cursor ${cursorId} not found`)
      return this.#page(cursorId)
    },
  }
  #page(id) {
    const { columns, rows, size } = this.rest.get(id)
    const page = rows.splice(0, size)
    if (!rows.length) this.rest.delete(id)
    return { ...(page.length && { columns, rows: page }), ...(rows.length && { cursorId: id }) }
  }

  batch({ operations, noResult = false, continueOnError: goesOn }) {
    const all = []
    for (const one of operations) {
      if (!['execute', 'insert', 'query', 'update'].includes(one.method)) throw Object.assign(new Wrong(`Batch method '${one.method}' not supported`), { code: 'bad_param' })
      try {
        all.push({ result: this.does[one.method]({ ...one, noResult }) ?? null })
      } catch (error) {
        const { code, message, details: data } = error
        if (!goesOn || data?.transactionClosed) {
          this.#goOn()
          throw error
        }
        all.push({ error: { code, message, data } })
      }
    }
    return noResult ? null : all
  }

  /** @returns {unknown} what comes of it, or a promise of that when it has to wait */
  ask(name, told) {
    const run = () => this.does[name](told)
    if (this.turn === null) return run()
    if (told.transactionId !== this.turn && told.transactionId !== ANYWAY) return new Promise((done, failed) => this.waiting.push(() => new Promise((ran) => ran(run())).then(done, failed)))
    try {
      return run()
    } finally {
      this.#goOn()
    }
  }
  #goOn() {
    while (this.waiting.length && this.turn === null) this.waiting.shift()()
  }

  close() {
    this.db.close()
  }
}

/** A whole number may be longer than a page has them. */
const numbered = (value) => (typeof value === 'bigint' ? Number(value) : value)

export class Sqflite {
  #bases = new Map()
  #last = 0

  /**
   * @param {any} engine SQLite, with its databases among the files of the app
   * @param {import('./sqlite.js').Files} files
   */
  constructor(engine, files) {
    Object.assign(this, { engine, files })
  }

  #only(path) {
    return [...this.#bases.values()].find((one) => one.isOnly && one.path === path)
  }
  #close(base) {
    this.#bases.delete(base.id)
    base.close()
  }
  /** Makes the folder that a file is in. It is known by a name with a slash at the end. */
  #makeWay(path) {
    const folder = path.slice(0, path.lastIndexOf('/') + 1)
    if (![...this.files.kept.keys()].some((name) => name.startsWith(folder))) this.files.write(folder, new Uint8Array(0))
  }

  /** What the package asks of the phone and not of a database, by the names that it has for it. */
  #does = {
    getPlatformVersion: () => 'Android 15',
    getDatabasesPath: () => {
      this.#makeWay(`${HOME}/`)
      return HOME
    },
    databaseExists: ({ path }) => this.files.size(whole(path)) >= 0,
    openDatabase: ({ path = null, readOnly, singleInstance }) => {
      const isKept = path !== null && path !== ':memory:'
      const isOnly = isKept && singleInstance !== false
      const known = isOnly && this.#only(path)
      if (known) return { id: known.id, recovered: true, ...(known.depth > 0 && { recoveredInTransaction: true }) }
      if (isKept && !path.startsWith('file:')) this.#makeWay(whole(path))
      let db
      try {
        db = openBase(this.engine, isKept ? path : ':memory:', readOnly ? 'r' : 'c')
        // The engine looks into a file only when it is asked for something.
        db.selectValue('PRAGMA schema_version')
      } catch (error) {
        db?.close()
        const { capi } = this.engine
        const code = error.resultCode
        throw new Wrong((code & 255) === capi.SQLITE_CANTOPEN ? `open_failed ${path}` : `${error.message.replace(/^.*?sqlite3 result code \d+: /, '')} (code ${code} ${capi.sqlite3_js_rc_str(code)})`)
      }
      const id = ++this.#last
      this.#bases.set(id, new Base(this.engine, db, { id, path, isOnly }))
      return { id }
    },
    closeDatabase: ({ id }) => this.#close(this.#at(id)),
    deleteDatabase: ({ path }) => {
      const known = this.#only(path)
      if (known) this.#close(known)
      for (const rest of ['', '-journal', '-wal', '-shm']) this.files.drop(whole(path) + rest)
    },
    writeDatabaseBytes: ({ path, bytes }) => {
      this.#makeWay(whole(path))
      this.files.write(whole(path), bytes.slice())
    },
    readDatabaseBytes: ({ path }) => {
      const bytes = this.files.read(whole(path))
      if (!bytes) throw new Wrong(`open_failed ${path}`)
      return { bytes }
    },
    debug: ({ cmd }) => (cmd === 'get' && this.#bases.size ? { databases: Object.fromEntries([...this.#bases.values()].map(({ id, path, isOnly }) => [id, { path, singleInstance: isOnly }])) } : {}),
    batch: (told) => this.#at(told.id).batch(told),
  }
  #at(id) {
    if (!this.#bases.has(id)) throw new Wrong(`database_closed ${id}`)
    return this.#bases.get(id)
  }

  /** @returns {Promise<unknown>} what a phone answers. What goes wrong has a `code`, a `message` and `details` */
  async ask(name, told) {
    if (name in this.#does) return this.#does[name](told ?? {})
    if (['execute', 'insert', 'update', 'query', 'queryCursorNext'].includes(name)) return this.#at(told.id).ask(name, told)
    // How loud it is and in which order words come is all that is left.
    return null
  }
}
