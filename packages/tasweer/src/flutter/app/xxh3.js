// The sum that the database isar knows its tables by, and sorts by what is too long for that: XXH3 with 64 bits. See isarbase.js.

const ALL = (1n << 64n) - 1n
const LOW = (1n << 32n) - 1n
const cut = (sum) => sum & ALL
const SECRET = new DataView(Uint8Array.from(('b8fe6c3923a44bbe7c01812cf721ad1cded46de9839097db7240a4a4b7b3671fcb79e64eccc0e578825ad07dccff7221b8084674f743248ee03590e6813a264c'
  + '3c2852bb91c300cb88d0658b1b532ea371644897a20df94e3819ef46a9deacd8a8fa763fe39c343ff9dcbbc7c70b4f1d8a51e04bcdb45931c89f7ec9d9787364'
  + 'eac5ac8334d3ebc3c581a0fffa1363eb170ddd51b7f0da49d316552629d4689e2b16be587d47a1fc8ff8b8d17ad031ce45cb3a8f95160428afd7fbcabb4b407e').match(/../g), (one) => parseInt(one, 16)).buffer)
const [P32_1, P32_2, P32_3] = [0x9E3779B1n, 0x85EBCA77n, 0xC2B2AE3Dn]
const [P64_1, P64_2, P64_3, P64_4, P64_5] = [0x9E3779B185EBCA87n, 0xC2B2AE3D27D4EB4Fn, 0x165667B19E3779F9n, 0x85EBCA77C2B2AE63n, 0x27D4EB2F165667C5n]
const [MIX_1, MIX_2] = [0x165667919E3779F9n, 0x9FB21C651E98DF25n]

const long = (data, at) => data.getBigUint64(at, true)
const word = (data, at) => BigInt(data.getUint32(at, true))
const turn = (sum, by) => cut(sum << by) | (sum >> (64n - by))
/** The bytes of a number the other way round. */
const turned = (sum, count) => {
  let out = 0n
  for (let i = 0; i < count; i++) out = (out << 8n) | ((sum >> BigInt(i * 8)) & 255n)
  return out
}
const folded = (one, other) => {
  const whole = one * other
  return cut(whole) ^ (whole >> 64n)
}
function spread(sum) {
  let next = sum ^ (sum >> 37n)
  next = cut(next * MIX_1)
  return next ^ (next >> 32n)
}
function spreadAsBefore(sum) {
  let next = sum ^ (sum >> 33n)
  next = cut(next * P64_2)
  next ^= next >> 29n
  next = cut(next * P64_3)
  return next ^ (next >> 32n)
}

function short(data, count, seed) {
  const size = BigInt(count)
  if (!count) return spreadAsBefore(cut(seed ^ long(SECRET, 56) ^ long(SECRET, 64)))
  if (count < 4) {
    const all = (data.getUint8(0) << 16 | data.getUint8(count >> 1) << 24 | data.getUint8(count - 1) | count << 8) >>> 0
    return spreadAsBefore(BigInt(all) ^ cut((word(SECRET, 0) ^ word(SECRET, 4)) + seed))
  }
  if (count < 9) {
    const own = seed ^ (turned(seed & LOW, 4) << 32n)
    let sum = cut(word(data, count - 4) + (word(data, 0) << 32n)) ^ cut((long(SECRET, 8) ^ long(SECRET, 16)) - own)
    sum ^= turn(sum, 49n) ^ turn(sum, 24n)
    sum = cut(sum * MIX_2)
    sum ^= (sum >> 35n) + size
    sum = cut(sum * MIX_2)
    return sum ^ (sum >> 28n)
  }
  const low = long(data, 0) ^ cut((long(SECRET, 24) ^ long(SECRET, 32)) + seed)
  const high = long(data, count - 8) ^ cut((long(SECRET, 40) ^ long(SECRET, 48)) - seed)
  return spread(cut(size + turned(low, 8) + high + folded(low, high)))
}

function middle(data, count, seed) {
  const mix = (at, by) => folded(long(data, at) ^ cut(long(SECRET, by) + seed), long(data, at + 8) ^ cut(long(SECRET, by + 8) - seed))
  let sum = BigInt(count) * P64_1
  if (count <= 128) {
    for (let i = Math.ceil(count / 32) - 1; i >= 0; i--) sum += mix(i * 16, i * 32) + mix(count - 16 * (i + 1), i * 32 + 16)
    return spread(cut(sum))
  }
  const rounds = count >> 4
  for (let i = 0; i < 8; i++) sum += mix(i * 16, i * 16)
  sum = spread(cut(sum))
  for (let i = 8; i < rounds; i++) sum += mix(i * 16, (i - 8) * 16 + 3)
  return spread(cut(sum + mix(count - 16, 136 - 17)))
}

const [STRIPE, BLOCK] = [64, 1024]
function great(data, count, seed) {
  const secret = new DataView(new ArrayBuffer(192))
  for (let i = 0; i < 192; i += 16) {
    secret.setBigUint64(i, cut(long(SECRET, i) + seed), true)
    secret.setBigUint64(i + 8, cut(long(SECRET, i + 8) - seed), true)
  }
  const sums = [P32_3, P64_1, P64_2, P64_3, P64_4, P32_2, P64_5, P32_1]
  const take = (at, by) => {
    for (let i = 0; i < 8; i++) {
      const value = long(data, at + i * 8)
      const key = value ^ long(secret, by + i * 8)
      sums[i ^ 1] = cut(sums[i ^ 1] + value)
      sums[i] = cut(sums[i] + (key & LOW) * (key >> 32n))
    }
  }
  const last = Math.floor((count - 1) / BLOCK) * BLOCK
  for (let at = 0; at < last; at += BLOCK) {
    for (let i = 0; i < 16; i++) take(at + i * STRIPE, i * 8)
    for (let i = 0; i < 8; i++) sums[i] = cut((sums[i] ^ (sums[i] >> 47n) ^ long(secret, 128 + i * 8)) * P32_1)
  }
  for (let i = 0; i < Math.floor((count - 1 - last) / STRIPE); i++) take(last + i * STRIPE, i * 8)
  take(count - STRIPE, 192 - STRIPE - 7)
  let sum = BigInt(count) * P64_1
  for (let i = 0; i < 8; i += 2) sum += folded(sums[i] ^ long(secret, 11 + i * 8), sums[i + 1] ^ long(secret, 19 + i * 8))
  return spread(cut(sum))
}

/** @param {Uint8Array} bytes @param {bigint} [seed] @returns {bigint} 64 bits without a sign */
export function xxh3(bytes, seed = 0n) {
  const { buffer, byteOffset, length } = bytes
  const data = new DataView(buffer, byteOffset, length)
  return (length <= 16 ? short : length <= 240 ? middle : great)(data, length, seed)
}
