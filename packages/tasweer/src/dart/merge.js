// Joins what two sides have made of a file of Dart where its outline alone does not tell how: the look of a widget, which may be
// written in several ways and places, the lines of imports, and `const`.
import MagicString from 'magic-string'
import { classKey, tokens } from '../classes.js'
import { fold, output } from '../draft.js'
import { unmarked } from '../ids.js'
import { children } from '../nodes.js'
import { outline } from '../outline.js'
import { pairs } from '../pairs.js'
import { addImports, dropImports, isUsedInside, putLine, takeLine, uriOf } from './imports.js'
import { markOf } from './lex.js'
import { isBoxed } from './look.js'
import { librariesNow, parseDart } from './module.js'
import { freeNames } from './names.js'
import { canBeConst, constAt, saysConst, takesConst } from './values.js'

/** How a widget stands among others, those around it say, and they are joined by themselves. */
const BESIDE = /^\/(stretch|position|top|right|bottom|left)$/
/** Empty boxes that keep the blocks of a row apart are widgets, and what has become of each of them is told there. */
const isElement = (key, { look }) => key === '/gap' && isBoxed(look)
const lookOf = ({ element }) => element?.className && new Map(tokens(element.className.classes).map((cls) => [classKey(cls) ?? cls, cls]).filter(([key]) => !BESIDE.test(key) && !isElement(key, element)))
const changesTo = (now, was) => new Map([...new Set([...was.keys(), ...now.keys()])].filter((key) => now.get(key) !== was.get(key)).map((key) => [key, now.get(key) ?? null]))

/** The code after changes of looks, by the ids of the widgets. Null when one of them cannot be made. */
function dressed(mod, looks) {
  const edits = [...looks].map(([id, changes]) => ({ type: 'class', uid: id, file: mod.file, target: id, was: mod.elements.get(id).className?.classes ?? '', changes: Object.fromEntries(changes) }))
  const { draft, failed } = fold(mod, edits)
  return failed.size ? null : output(mod, draft)
}

/**
 * Looks that both sides have changed. The code of the others stays, and what the person's side has done is done to it anew, property by property:
 * `EdgeInsets.all(20)` and `EdgeInsets.only(left: 8)` are one thing written in two ways, and a size and a colour are two things in one style.
 * @param {string} file
 * @param {import('../tree.js').Unit} base the outline of the file before both of them
 */
export function looksOf(file, base) {
  const brought = new Map()
  /** Whether a change is made outside of the widget: a usual value of its component, or what a name stands for. The two sides are joined there. */
  const isElsewhere = (b, change) => {
    const own = base.mod.code.slice(b.start, b.end)
    const code = dressed(base.mod, [[b.element.id, new Map([change])]])
    return code !== null && code.split(own).length === base.mod.code.split(own).length
  }
  return {
    /** What the three versions of a widget look like, and `skip`, what it is told about that. Null where only its code can tell. */
    between(b, m, t) {
      const looks = [b, m, t].map(lookOf)
      if (looks.some((look) => !look)) return null
      const [was, mine, now] = looks
      for (const change of changesTo(mine, was)) if (isElsewhere(b, change)) looks.forEach((look) => look.delete(change[0]))
      const changes = changesTo(mine, was)
      if (!changes.size || !changesTo(now, was).size) return null
      // The code may say more than this, and then nothing of it may be lost.
      const code = dressed(base.mod, [[b.element.id, changes]])
      const there = code && pairs(base, outline(file, code)).to.get(b)
      if (!there) return null
      const [old, own, next] = [b, m, there].map((u) => new Map(u.rows[0].units.filter((arg) => !arg.isContent).map((arg) => [arg.key, arg.sum])))
      const skip = new Set([...old.keys(), ...next.keys()].filter((key) => old.get(key) !== next.get(key)))
      return [...skip].every((key) => own.get(key) === next.get(key)) ? { skip, was, mine, now } : null
    },
    /** Notes down what a widget gets. The first piece of its code comes back with a mark to find it by. */
    note(head, changes) {
      const id = `look${brought.size}`
      brought.set(id, changes)
      return head.replace(/\($/, `${markOf(id)}(`)
    },
    /** Puts all of that on. Null when it does not fit there. */
    put(text) {
      if (!brought.size) return text
      const mod = parseDart(file, text)
      const looks = [...brought].filter(([id]) => mod.elements.has(id))
      return looks.length ? dressed(mod, looks) : unmarked(text)
    },
  }
}

const inOneLine = (text) => text.replace(/\s+/g, ' ')
/** A line of imports as it says itself. */
const lineOf = ({ code }, { start, end }) => inOneLine(code.slice(start, end)).replaceAll('"', "'")
/** Names that a file uses and that nothing in it makes or brings. */
const loose = (mod) => new Set(freeNames(mod.ast).filter((name) => !librariesNow().libraries.find(mod.unit, name)))
/** The line of imports that brings a name. */
function bringing(mod, name) {
  const { libraries } = librariesNow()
  const { path, imports } = mod.unit
  const at = imports.findIndex((line) => line.as === name || libraries.gives({ path, imports: [line] }, name))
  return at < 0 ? null : { component: name, importPath: uriOf(mod.importNodes[at]), isPrefix: imports[at].as === name }
}

/** Lines of imports that the person's side has brought or dropped, while the code is that of both. */
function joinImports(s, mod, base, mine) {
  const { libraries } = librariesNow()
  const [was, own, now] = [base, mine, mod].map((one) => new Set(one.importNodes.map((node) => lineOf(one, node))))
  const isThere = (node) => mod.importNodes.some((one) => uriOf(one) === uriOf(node) && one.as === node.as)
  const fresh = mine.importNodes.filter((node) => !was.has(lineOf(mine, node)) && !now.has(lineOf(mine, node)) && !isThere(node))
  const gone = mod.importNodes.filter((node) => was.has(lineOf(mod, node)) && !own.has(lineOf(mod, node)))
  for (const node of fresh) putLine(s, mod, uriOf(node), mine.code.slice(node.start, node.end))
  if (!gone.length) return
  // The others may still need what the person's side does not.
  const lineFor = (one, node) => one.unit.imports[one.importNodes.indexOf(node)]
  const left = { path: mod.unit.path, imports: [...mod.importNodes.filter((node) => !gone.includes(node)).map((node) => lineFor(mod, node)), ...fresh.map((node) => lineFor(mine, node))] }
  const names = freeNames(mod.ast).filter((name) => !libraries.gives(left, name))
  for (const node of gone) {
    const line = lineFor(mod, node)
    const isNeeded = names.some((name) => name === line.as || libraries.gives({ path: mod.unit.path, imports: [line] }, name)) || isUsedInside(libraries, line, libraries.fileOf(line, mod.unit.path), mod)
    if (!isNeeded) takeLine(s, mod, node)
  }
}

/** Takes `const` away where something in it is not the same for the whole app any more. What was written so by one of the sides is right. */
function loosen(s, mod, sides) {
  const { libraries } = librariesNow()
  const at = { code: mod.code, scope: mod.unit, libraries, way: [] }
  const known = sides.map((side) => inOneLine(side.code))
  const isKnown = (node) => ((text) => known.some((code) => code.includes(text)))(inOneLine(mod.code.slice(node.start, node.end)))
  /** The parts of it that still are the same say so themselves. */
  const divide = (node) => {
    for (const child of children(node)) {
      if (takesConst(child) && canBeConst(child, at)) s.appendRight(child.start, 'const ')
      else if (!saysConst(child)) divide(child)
      else visit(child)
    }
  }
  const visit = (node) => {
    if (!saysConst(node)) {
      for (const child of children(node)) visit(child)
    } else if (!isKnown(node) && !canBeConst(node, at)) {
      s.remove(node.start, node.start + constAt(mod.code, node).length)
      divide(node)
    }
  }
  visit(mod.ast)
}

/**
 * The lines of imports follow from what the code uses, and `const` from what stands in it.
 * @param {string} text the file as it has been put together, with the imports of the others
 * @param {ReturnType<typeof parseDart>[]} versions the one before both sides, that of the person and that of the others
 * @returns {{ text: string, missing: string[] }} `missing` are names that nobody makes any more
 */
export function mendDart(file, text, [base, mine, theirs]) {
  let mod = parseDart(file, text)
  const step = (change) => {
    const s = new MagicString(mod.code)
    change(s)
    const code = s.toString()
    if (code !== mod.code) mod = parseDart(file, code)
  }
  const wanted = [mine, theirs].map(loose)
  const missing = () => [...loose(mod)].filter((name) => wanted.every((names) => !names.has(name)))
  // A file that is a part of another one has no imports of its own.
  if (!mod.unit.of) {
    step((s) => joinImports(s, mod, base, mine))
    step((s) => addImports(s, mod, missing().flatMap((name) => [mine, theirs, base].map((one) => bringing(one, name)).find(Boolean) ?? [])))
    step((s) => dropImports(s, mod, theirs))
  }
  step((s) => loosen(s, mod, [mine, theirs]))
  return { text: mod.code, missing: missing() }
}
