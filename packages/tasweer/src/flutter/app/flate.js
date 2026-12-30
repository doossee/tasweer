// Packs and unpacks the way that zlib does, for an app that asks Dart for it. A phone has zlib, and a page has only streams that one has to wait for.
(() => {
  const WINDOW = 1 << 15
  /** Lengths and distances: from which number on a symbol counts, and how many bits follow it. */
  const [LENGTHS, DISTANCES] = [[29, 4, 3], [30, 2, 1]].map(([count, step, first]) => {
    const all = []
    for (let i = 0, from = first; i < count; i++) {
      const more = Math.max(0, Math.floor(i / step) - 1)
      all.push([from, more])
      from += 1 << more
    }
    return all
  })
  LENGTHS[28] = [258, 0]
  const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
  /** The rest of a block has not come yet. */
  const SHORT = Symbol('short')

  /** For every number that begins with a code, the symbol of it and how long the code is. */
  function tableOf(lengths) {
    const bits = Math.max(1, ...lengths)
    const counts = new Uint16Array(17)
    for (const length of lengths) if (length) counts[length]++
    const next = new Uint16Array(17)
    for (let length = 1; length <= bits; length++) next[length] = (next[length - 1] + counts[length - 1]) << 1
    const table = new Uint16Array(1 << bits)
    lengths.forEach((length, symbol) => {
      if (!length) return
      const code = next[length]++
      let turned = 0
      for (let i = 0; i < length; i++) turned = (turned << 1) | ((code >> i) & 1)
      for (let i = turned; i < table.length; i += 1 << length) table[i] = (symbol << 4) | length
    })
    return { table, bits }
  }
  const usual = [tableOf(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))), tableOf(Array(30).fill(5))]

  class Unpacker {
    constructor(isRaw, dictionary) {
      this.data = new Uint8Array(0)
      /** Where the next byte is, and the bits that are read already and not used. */
      this.at = this.hold = this.count = 0
      this.out = new Uint8Array(WINDOW * 4)
      this.size = this.given = 0
      this.isRaw = isRaw
      /** What comes next: the beginning, a block, or the end after the last one. */
      this.step = isRaw ? 'block' : 'head'
      if (dictionary) this.#put(dictionary), (this.given = this.size)
      this.#mark()
    }

    process(data) {
      this.#back()
      const rest = this.data.subarray(this.at)
      this.data = new Uint8Array(rest.length + data.length)
      this.data.set(rest)
      this.data.set(data, rest.length)
      this.at = 0
      this.#mark()
    }
    /** What has come out since the last time, or null. */
    processed(_, isEnd) {
      while (this.step !== 'over') {
        try {
          this.step = this[this.step]()
          this.#mark()
        } catch (error) {
          if (error !== SHORT) throw error
          // More may come, and then it goes on from here.
          ;[this.at, this.hold, this.count, this.size] = [this.atMark, this.holdMark, this.countMark, this.sizeMark]
          break
        }
      }
      if (this.size === this.given) {
        if (isEnd && this.step !== 'over' && !(this.step === 'head' && this.at === this.data.length) && !this.isRaw) throw new Error('unexpected end of data')
        return null
      }
      const found = this.out.slice(this.given, this.size)
      // Later words may point back to this many of those before.
      const kept = Math.max(0, this.size - WINDOW)
      this.out.copyWithin(0, kept, this.size)
      this.size = this.given = this.sizeMark = this.size - kept
      return found
    }

    /** All until here has been read for good. */
    #mark() {
      this.atMark = this.at
      this.holdMark = this.hold
      this.countMark = this.count
      this.sizeMark = this.size
    }
    /** Whole bytes among the bits that are not used yet are unread. */
    #back() {
      this.at -= this.count >> 3
      this.count &= 7
      this.hold &= (1 << this.count) - 1
    }
    /** What follows begins with a new byte. */
    #align() {
      this.#back()
      this.hold = this.count = 0
    }
    byte() {
      if (this.at >= this.data.length) throw SHORT
      return this.data[this.at++]
    }
    bits(count) {
      while (this.count < count) {
        this.hold |= this.byte() << this.count
        this.count += 8
      }
      const found = this.hold & ((1 << count) - 1)
      this.hold >>>= count
      this.count -= count
      return found
    }
    symbol({ table, bits }) {
      while (this.count < bits && this.at < this.data.length) {
        this.hold |= this.data[this.at++] << this.count
        this.count += 8
      }
      const found = table[this.hold & (table.length - 1)]
      const length = found & 15
      if (length > this.count || (!length && this.count < bits)) throw SHORT
      if (!length) throw new Error('bad data')
      this.hold >>>= length
      this.count -= length
      return found >> 4
    }
    #room(count) {
      if (this.size + count <= this.out.length) return
      const next = new Uint8Array(Math.max(this.out.length * 2, this.size + count))
      next.set(this.out.subarray(0, this.size))
      this.out = next
    }
    #put(bytes) {
      this.#room(bytes.length)
      this.out.set(bytes, this.size)
      this.size += bytes.length
    }

    head() {
      const [one, two] = [this.byte(), this.byte()]
      if (one !== 0x1f || two !== 0x8b) {
        if ((one & 15) !== 8 || ((one << 8) | two) % 31) throw new Error('bad data')
        this.isPlain = true
        return 'block'
      }
      const [, flags] = [this.byte(), this.byte()]
      for (let i = 0; i < 6; i++) this.byte()
      if (flags & 4) for (let left = this.byte() | (this.byte() << 8); left > 0; left--) this.byte()
      for (const flag of [8, 16]) if (flags & flag) while (this.byte());
      if (flags & 2) this.byte(), this.byte()
      return 'block'
    }
    block() {
      const isLast = this.bits(1)
      const kind = this.bits(2)
      if (kind === 3) throw new Error('bad data')
      if (kind === 0) this.#stored()
      else this.tables = kind === 1 ? usual : this.#tables()
      this.after = isLast ? (this.isRaw ? 'over' : 'tail') : 'block'
      return kind ? 'coded' : this.after
    }
    tail() {
      this.#align()
      for (let i = 0; i < (this.isPlain ? 4 : 8); i++) this.byte()
      // One pack may follow another.
      return this.isPlain ? 'over' : 'head'
    }
    #stored() {
      this.#align()
      const length = this.byte() | (this.byte() << 8)
      if ((length ^ 0xffff) !== (this.byte() | (this.byte() << 8))) throw new Error('bad data')
      if (this.at + length > this.data.length) throw SHORT
      this.#put(this.data.subarray(this.at, this.at + length))
      this.at += length
    }
    #tables() {
      const [words, places, codes] = [this.bits(5) + 257, this.bits(5) + 1, this.bits(4) + 4]
      const first = Array(19).fill(0)
      for (let i = 0; i < codes; i++) first[ORDER[i]] = this.bits(3)
      const table = tableOf(first)
      const lengths = []
      while (lengths.length < words + places) {
        const symbol = this.symbol(table)
        if (symbol < 16) lengths.push(symbol)
        else {
          const [last, times] = symbol === 16 ? [lengths.at(-1), 3 + this.bits(2)] : symbol === 17 ? [0, 3 + this.bits(3)] : [0, 11 + this.bits(7)]
          for (let i = 0; i < times; i++) lengths.push(last)
        }
      }
      return [tableOf(lengths.slice(0, words)), tableOf(lengths.slice(words, words + places))]
    }
    coded() {
      const [words, places] = this.tables
      for (;;) {
        this.#mark()
        const symbol = this.symbol(words)
        if (symbol === 256) return this.after
        this.#room(258)
        if (symbol < 256) {
          this.out[this.size++] = symbol
          continue
        }
        const [length, more] = LENGTHS[symbol - 257]
        const count = length + this.bits(more)
        const [distance, further] = DISTANCES[this.symbol(places)]
        const back = distance + this.bits(further)
        if (back > this.size) throw new Error('bad data')
        for (let i = 0; i < count; i++, this.size++) this.out[this.size] = this.out[this.size - back]
      }
    }
  }

  const CRC = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
    return n >>> 0
  })
  /** Puts what it gets into packs as it is. They are no smaller, but whoever unpacks them does not mind. */
  class Packer {
    constructor(isRaw, isGzip) {
      Object.assign(this, { isRaw, isGzip, out: isRaw ? [] : isGzip ? [[31, 139, 8, 0, 0, 0, 0, 0, 0, 255]] : [[120, 1]], isFlushed: true, isOver: false, size: 0, crc: ~0, a: 1, b: 0 })
    }
    #block(data, isLast) {
      const { length } = data
      this.out.push([isLast ? 1 : 0, length & 255, length >> 8, ~length & 255, (~length >> 8) & 255], data)
    }
    process(data) {
      if (!data.length) return
      this.isFlushed = false
      this.size += data.length
      if (this.isGzip) for (const byte of data) this.crc = CRC[(this.crc ^ byte) & 255] ^ (this.crc >>> 8)
      else if (!this.isRaw) for (const byte of data) this.b = (this.b + (this.a = (this.a + byte) % 65521)) % 65521
      for (let at = 0; at < data.length; at += 65535) this.#block(data.slice(at, at + 65535), false)
    }
    processed(isFlush, isEnd) {
      if (isEnd && !this.isOver) {
        this.isOver = true
        this.#block([], true)
        const [crc, size] = [~this.crc >>> 0, this.size >>> 0]
        if (this.isGzip) this.out.push([crc, crc >>> 8, crc >>> 16, crc >>> 24, size, size >>> 8, size >>> 16, size >>> 24])
        else if (!this.isRaw) this.out.push([this.b >> 8, this.b, this.a >> 8, this.a])
      } else if (isFlush && !this.isFlushed) this.#block([], false)
      this.isFlushed = this.isFlushed || isFlush
      if (!this.out.length || (!isFlush && !isEnd)) return null
      const found = new Uint8Array(this.out.reduce((sum, { length }) => sum + length, 0))
      let at = 0
      for (const part of this.out) found.set(part, at), (at += part.length)
      this.out = []
      return found
    }
  }

  /** What goes wrong is told in words, because Dart has a word of its own for it. */
  const told = (filter) => ({
    process: (data) => filter.process(data),
    processed(isFlush, isEnd) {
      try {
        return filter.processed(isFlush, isEnd)
      } catch (error) {
        return error.message
      }
    },
  })
  window.tasweerFlate = {
    unpacker: (isRaw, dictionary) => told(new Unpacker(isRaw, dictionary)),
    packer: (isRaw, isGzip) => told(new Packer(isRaw, isGzip)),
  }
})()
