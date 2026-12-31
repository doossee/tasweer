// Moves a draft to a newer version of its file, when the code it points at is still there.
import { diffLines } from 'diff'

/** Old line number -> new line number, for lines that did not change. */
export function lineMap(before, after) {
  const map = new Map()
  let a = 1
  let b = 1
  for (const part of diffLines(before, after)) {
    if (part.added) b += part.count
    else if (part.removed) a += part.count
    else for (let i = 0; i < part.count; i++) map.set(a++, b++)
  }
  return map
}

/** How many ways there are to pick from. */
const shapeOf = (mod, id) => String(mod.elements.get(id)?.className?.parts?.flatMap((part) => part.ways?.length ?? []))
const textOf = (mod, edit) => mod.elements.get(edit.id)?.texts.find((t) => t.index === edit.index)?.value

/**
 * @param {object[]} edits
 * @returns {(object | null)[]} each edit with new addresses, or null when its place is gone
 */
export function rebase(edits, before, after) {
  const lines = lineMap(before.code, after.code)
  const move = (id) => {
    const was = before.elements.get(id)
    if (!was) return id // Made by another draft: its id does not depend on the file.
    const next = id.replace(/:(\d+):(\d+)$/, (_, line, column) => `:${lines.get(Number(line)) ?? 0}:${column}`)
    return after.elements.get(next)?.tag === was.tag ? next : null
  }
  return edits.map((edit) => {
    const next = { ...edit, rev: after.rev }
    // A patch finds its place by the code around it, a thing of a list by its own code, and a colour by the name that it stands under.
    if (edit.type === 'patch' || edit.type === 'list' || (edit.type === 'paint' && !edit.id)) return next
    if (edit.cva) return [...after.cvas.values()].some((c) => c.id === edit.cva) ? next : null
    for (const key of ['id', 'last', 'target']) {
      if (edit[key] && !(key === 'target' && edit.target.includes('#'))) next[key] = move(edit[key])
      if (next[key] === null) return null
    }
    if (edit.place) {
      next.place = Object.fromEntries(Object.entries(edit.place).map(([k, v]) => [k, typeof v === 'string' ? move(v) : v]))
      if (Object.values(next.place).includes(null)) return null
    }
    if (edit.picked && shapeOf(before, edit.target) !== shapeOf(after, next.target)) return null
    // Text rewritten in the code meanwhile must not be overwritten silently. One that stood elsewhere by the time of the edit is looked for by its words.
    if (edit.type === 'text' && [undefined, textOf(before, edit)].includes(edit.was) && textOf(before, edit) !== textOf(after, next)) return null
    return next
  })
}
