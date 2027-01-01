// What a widget looks like takes longer to find out than all else that is known of it. Most steps of an edit ask that of one widget or two, so it is found out when somebody asks, and only once.

/** @type {WeakMap<object, Record<string, () => unknown>>} what is to be found out of an element, by names */
const ways = new WeakMap()
/** All elements share these, and the one that is asked looks itself up. */
const shared = new Map()
const asking = (name) => {
  if (!shared.has(name)) shared.set(name, { enumerable: true, configurable: true, get() { return ways.get(this)[name]() } })
  return shared.get(name)
}
const once = (find) => {
  let found
  return () => {
    if (find) {
      // One that fails fails each time.
      found = find()
      find = null
    }
    return found
  }
}

/**
 * Tells what of an element is found out later. To all others it looks as if it were there.
 * @param {object} element
 * @param {Record<string, () => unknown>} finds
 */
export function later(element, finds) {
  ways.set(element, Object.fromEntries(Object.entries(finds).map(([name, find]) => [name, once(find)])))
  for (const name of Object.keys(finds)) if (!Object.hasOwn(element, name)) Object.defineProperty(element, name, asking(name))
}

/** An element as it is in itself, in another place. What is not known of it yet is found out for both. */
export function copyWith(element, more) {
  const copy = {}
  const own = ways.get(element)
  for (const name of Object.keys(element)) {
    if (own && Object.hasOwn(own, name)) Object.defineProperty(copy, name, asking(name))
    else copy[name] = element[name]
  }
  if (own) ways.set(copy, own)
  return Object.assign(copy, more)
}
