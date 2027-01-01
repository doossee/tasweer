// Changes of a file one after another, and the pieces of it that go to other places on the way.
import MagicString from 'magic-string'
import { indentAt } from '../layout.js'
import { parseDart } from './module.js'
import { outdented, remove, rowOf } from './rows.js'
import { standing } from './standing.js'
import { argOf, bare, fixedBy } from './values.js'

/** Several changes, one after another: each of them finds the file as the one before has left it. Returns the file after all of them. */
export function inSteps(mod, ...changes) {
  let now = mod
  for (const change of changes) {
    const s = new MagicString(now.code)
    change(s, now)
    const code = s.toString()
    if (code !== now.code) now = parseDart(mod.file, code, true)
  }
  return now
}

/** A piece of the file with changes in it, its first line at the margin. */
export const pieceOf = (s, mod, start, end) => outdented(s.snip(start, end).toString(), indentAt(mod.code, start))

/** Whether a widget does not work without a key: one that says so itself, and any in a list whose things can be carried to another place. */
export const isKeyed = ({ told, listNode, holds }) => Boolean(told.find(({ name }) => name === 'key')?.required) || Boolean(listNode && holds?.tag === 'ReorderableListView')

/** The code of a widget that is going to stand beside itself: a name that tells it apart from others is not for two. */
export function copyOf(mod, item) {
  const s = new MagicString(mod.code)
  for (const el of mod.elements.values()) {
    if (el.node.start < item.start || el.node.end > item.end) continue
    const key = argOf(el.node, 'key')
    if (!key) continue
    // One made on the spot only has to differ from its neighbours, `key: ValueKey(id)`, and one with a name is there once in the whole app.
    const isNamed = bare(key.value).type !== 'Call'
    if (!isKeyed(standing(el))) {
      if (isNamed || [el.whole, el.top].includes(item)) remove(s, mod, rowOf(el.node.args), key)
    } else if (isNamed && !fixedBy(el.way)) s.overwrite(key.value.start, key.value.end, 'UniqueKey()')
  }
  return s
}
