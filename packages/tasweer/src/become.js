// Another tag in the place of one. Most components go by their names, and those of Angular by what they say of themselves: some by a tag of their
// own, `<app-card>`, and others by an attribute of one that the browser has, `<button appButton>`.
import { keyIn, tags, writtenAs } from './angularfile.js'
import { EditError } from './errors.js'
import { VOID } from './parse.js'

export function rename(s, { node: { openingElement: open, closingElement: close } }, name) {
  for (const tag of [open, close]) if (tag) s.overwrite(tag.name.start, tag.name.end, name)
}

/** The tag becomes one of a component of Angular, by the key of that. `given` are attributes that it is about to get. */
export function become(s, mod, element, key, given = []) {
  const { node, tag: was } = element
  const { openingElement: open, closingElement: close } = node
  const next = writtenAs(key, node.said)
  if (!next) throw new EditError(`${key.split('#').at(-1)} не поставить в шаблон: у него нет своего тега.`)
  // What the one from before was known by goes.
  const old = new Set(node.isComponent ? tags().waysOf(keyIn(mod, was)).flatMap((way) => way.attrs.map(([key]) => key)) : [])
  for (const attr of open.attributes) {
    const key = mod.code.slice(attr.name?.start ?? attr.start, attr.name?.end ?? attr.end).replace(/^[[(]+|[\])]+$/g, '')
    if (old.has(key) && !next.attrs.some(([own]) => own === key)) s.remove(attr.start - mod.code.slice(0, attr.start).match(/\s*$/)[0].length, attr.end)
  }
  if (next.tag !== node.said) rename(s, element, next.tag)
  const at = element.mark?.end ?? open.name.end
  for (const [key, value] of next.attrs) if (!given.includes(key) && !open.attributes.some((a) => mod.code.slice(a.start, a.end).replace(/^\[|[\]=].*$/gs, '') === key)) s.appendLeft(at, ` ${key}${value ? `="${value}"` : ''}`)
  // Only a tag that the browser does not know may end right away.
  if (open.selfClosing && !close && next.tag !== node.said && !next.tag.includes('-') && !VOID.has(next.tag)) s.overwrite(open.end - mod.code.slice(0, open.end).match(/\s*\/>$/)[0].length, open.end, `></${next.tag}>`)
}
