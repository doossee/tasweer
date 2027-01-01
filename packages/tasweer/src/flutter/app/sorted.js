// A table whose lines lie in an order, for the databases isar and objectbox: see isarbase.js and boxbase.js. Whoever reads goes on seeing it as it was when they began, whatever is written meanwhile. So nothing that somebody else may look at
// is ever changed: who writes takes a copy of the table, which costs little, and of those parts of it that the writing comes to.

/** So many lines lie together at most. */
const MANY = 256

/** @template Line */
export class Sorted {
  /** @type {{ lines: Line[], owner: Sorted<Line> }[]} */
  #parts = []
  #compare
  size = 0

  /** @param {(one: Line, other: Line) => number} compare says which comes first. Two that are equal to it are the same one */
  constructor(compare) {
    this.#compare = compare
  }

  /** @template Line @param {(one: Line, other: Line) => number} compare @param {Line[]} lines in their order, none of them twice */
  static of(compare, lines) {
    const made = new Sorted(compare)
    made.size = lines.length
    for (let i = 0; i < lines.length; i += MANY) made.#parts.push({ lines: lines.slice(i, i + MANY), owner: made })
    return made
  }
  /** One to write into. Nobody writes into this one from then on. @returns {Sorted<Line>} */
  copy() {
    const next = new Sorted(this.#compare)
    next.#parts = [...this.#parts]
    next.size = this.size
    return next
  }

  /** The place of the first line that does not come before something: which part, and where in it. */
  #spot(isBefore) {
    let [from, to] = [0, this.#parts.length]
    while (from < to) {
      const middle = (from + to) >> 1
      if (isBefore(this.#parts[middle].lines.at(-1))) from = middle + 1
      else to = middle
    }
    const part = from
    if (part === this.#parts.length) return [part, 0]
    const { lines } = this.#parts[part]
    ;[from, to] = [0, lines.length - 1]
    while (from < to) {
      const middle = (from + to) >> 1
      if (isBefore(lines[middle])) from = middle + 1
      else to = middle
    }
    return [part, from]
  }
  #find(line) {
    const [part, i] = this.#spot((one) => this.#compare(one, line) < 0)
    const there = this.#parts[part]?.lines[i]
    return { part, i, there: there !== undefined && this.#compare(there, line) === 0 ? there : undefined }
  }
  /** The lines of a part, to be changed. */
  #own(part) {
    if (this.#parts[part].owner !== this) this.#parts[part] = { lines: [...this.#parts[part].lines], owner: this }
    return this.#parts[part].lines
  }

  /** The line that is equal to this one. */
  get(line) {
    return this.#find(line).there
  }
  last() {
    return this.#parts.at(-1)?.lines.at(-1)
  }
  /** Puts a line where it belongs, in the place of one that is equal to it. */
  put(line) {
    const { part, i, there } = this.#find(line)
    if (there !== undefined) return void (this.#own(part)[i] = line)
    this.size++
    // What comes after all others goes to the end of the last part. When that is full it stays so, as most lines come in their order.
    const isLast = part === this.#parts.length
    if (isLast && (!part || this.#parts[part - 1].lines.length >= MANY)) return void this.#parts.push({ lines: [line], owner: this })
    const lines = this.#own(isLast ? part - 1 : part)
    lines.splice(isLast ? lines.length : i, 0, line)
    if (lines.length > MANY) this.#parts.splice(part + 1, 0, { lines: lines.splice(MANY / 2), owner: this })
  }
  /** Whether there was such a line. */
  drop(line) {
    const { part, i, there } = this.#find(line)
    if (there === undefined) return false
    this.size--
    const lines = this.#own(part)
    lines.splice(i, 1)
    if (!lines.length) this.#parts.splice(part, 1)
    return true
  }
  clear() {
    this.#parts = []
    this.size = 0
  }

  /**
   * Hands the lines over from the first one that does not come before something, until that says no. The table must not be changed meanwhile.
   * @param {(line: Line) => boolean} isBefore
   * @param {(line: Line) => boolean} take
   */
  forward(isBefore, take) {
    let [part, i] = this.#spot(isBefore)
    for (; part < this.#parts.length; part++, i = 0) {
      const { lines } = this.#parts[part]
      for (; i < lines.length; i++) if (!take(lines[i])) return
    }
  }
  /** The same backwards: from the last line that comes before something. */
  backward(isBefore, take) {
    let [part, i] = this.#spot(isBefore)
    for (i--; part >= 0; part--, i = this.#parts[part]?.lines.length - 1) {
      const lines = this.#parts[part]?.lines ?? []
      for (; i >= 0; i--) if (!take(lines[i])) return
    }
  }
  *[Symbol.iterator]() {
    for (const { lines } of this.#parts) yield* lines
  }
}
