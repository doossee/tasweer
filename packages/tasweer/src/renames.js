// Files that somebody has given other names, or put into other folders. What the person has changed there goes along with them.
import fs from 'node:fs'
import path from 'node:path'
import { isDart } from './dart/module.js'
import { spaceAt } from './locales.js'

const { posix } = path
export const CODE = /\.([cm]?[jt]sx?|vue|svelte|astro)$/
const STYLES = /\.(css|scss|sass|less)$/
/**
 * What code takes from other files: `from './a'`, `import '@/a.css'`, `import('./a')`, `require('./a')`, in Angular `templateUrl: './a.html'`,
 * and in Dart also `export 'a.dart'`, `part 'a.g.dart'` and `import 'a.dart' if (dart.library.io) 'b.dart'`. In a patch it looks the same.
 */
const TAKEN = /(\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bnew URL\(\s*|\b(?:templateUrl|styleUrls?)\s*:\s*\[?\s*|^[ +-]?\s*(?:export|part(?:\s+of)?)\s+|\bif\s*\(dart\.[\w.]+(?:\s*==\s*(?:'[^'\n]*'|"[^"\n]*"))?\)\s*)(["'])([^"'\n]+)\2/gm

/** The file that something is in: an element by its id, a component by its key, or the file itself. */
export const fileOf = (at) => at.split('#')[0].replace(/:[^:]+:\d+$/, '')

/** A name without what a Mac does not look at: for it `card.tsx` and `Card.tsx` are one file, and for git they are two. */
export const loose = (name) => name.normalize().toLowerCase()
/** What the disk calls the thing that it finds by this name, or null when it finds nothing. */
export function nameOnDisk(root, file) {
  try {
    fs.lstatSync(path.join(root, file))
    let dir = root
    return file.split('/').map((name) => {
      const all = name === '..' ? [name] : fs.readdirSync(dir)
      dir = path.join(dir, name)
      return all.some((one) => one.normalize() === name.normalize()) ? name : (all.find((one) => loose(one) === loose(name)) ?? name)
    }).join('/')
  } catch {
    return null
  }
}
/** Whether something has this very name. */
export const isCalledSo = (root, file) => nameOnDisk(root, file) === file

/** How one file of the project names another one next to it. */
export function relativeImport(from, to) {
  const rel = posix.relative(posix.dirname(from), to).replace(/\.[jt]sx$/, '')
  return rel.startsWith('.') ? rel : `./${rel}`
}

const ASKED = /\b(require|import)(\(\s*)(["'`])(\.{1,2}\/[^"'`]+)\3/g
/**
 * A piece of code for another file: what it asks for right where it stands, `require('./tea.png')`, is called otherwise from there.
 * @param {Set<string>} sources what it does ask for. All else that looks like that is words
 */
export function rebased(text, sources, from, to) {
  const [old, next] = [from, to].map((file) => posix.dirname(file))
  if (old === next || !sources.size) return text
  return text.replace(ASKED, (all, word, open, quote, source) => (sources.has(source) ? `${word}${open}${quote}${relativeImport(to, posix.join(old, source))}${quote}` : all))
}

/** All that code may call a file by: with its ending, without it, or by the folder that it is the index of. */
const callsOf = (file) => {
  const stem = file.replace(CODE, '')
  return [file, stem, ...(stem.endsWith('/index') ? [stem.slice(0, -6)] : [])]
}
/** What code calls a file by its other name, when it has called it like this before. A file that has become the index of a folder is called by the folder. */
const calledSo = (old, i, file) => {
  const [was, now] = [old, file].map(callsOf)
  return (i === 1 && was.length < now.length ? now[2] : now[i]) ?? now[1]
}

/** Other files that code takes something from. */
export const takenBy = (code) => [...new Set([...code.matchAll(TAKEN)].map((m) => m[3]))]

/**
 * An address that begins with a name for a folder, `@/ui/card`, when that file is called otherwise by now. It only looks like that file: whether it is, the project knows.
 * @param {Map<string, string>} names files by their old names
 * @returns {{ old: string, file: string, source: string } | null}
 */
export function otherwise(source, names) {
  const [, at, rest] = source.match(/^([^?#]*)(.*)$/s)
  const steps = at.split('/')
  for (let n = 1; n < steps.length; n++) {
    const end = steps.slice(n).join('/')
    for (const [old, file] of names) {
      const i = callsOf(old).findIndex((call) => call === end || call.endsWith(`/${end}`))
      if (i < 0) continue
      const folder = callsOf(old)[i].slice(0, -end.length)
      if (file.startsWith(folder)) return { old, file, source: [...steps.slice(0, n), calledSo(old, i, file).slice(folder.length)].join('/') + rest }
    }
  }
  return null
}

/**
 * Files by their old names, and the other way round. `aliases` are addresses that do not begin at the file that has them.
 * @typedef {{ names: Map<string, string>, was: Map<string, string>, aliases: Map<string, string> }} Moved
 */
const turned = (all) => new Map([...all].map(([a, b]) => [b, a]))
/** @returns {Moved} */
export const moves = (names, aliases = new Map()) => ({ names, was: turned(names), aliases })
/** The way back. */
export const backwards = ({ was, aliases }) => moves(was, turned(aliases))

/** Whether an address begins at the file that has it. In Dart each one does that does not name its package, `package:shop/app.dart`, or begin at the top of it, `/app.dart`. */
const isNear = (source, from) => (isDart(from) ? isDart(source) && !/^(\w+:|\/)/.test(source) : /^\.\.?(\/|$)/.test(source))

/** What code takes from other files when it goes from one place to another, and they may have gone somewhere too. */
export function sourceAt(source, from, to, { names, aliases }) {
  if (!isNear(source, from)) return aliases.get(source) ?? source
  const [, way, rest] = source.match(/^([^?#]*)(.*)$/s)
  const leadsTo = (file) => posix.join(posix.dirname(file), way).replace(/\/$/, '')
  let file = leadsTo(from)
  for (const [old, next] of names) {
    const i = callsOf(old).indexOf(leadsTo(from))
    if (i >= 0) file = calledSo(old, i, next)
  }
  // The way it is written stays, as long as it leads to the right place.
  if (leadsTo(to) === file) return source
  const next = posix.relative(posix.dirname(to), file)
  return (next.startsWith('.') || isDart(from) ? next : `./${next}`) + rest
}

/** The same code, or a patch of it, in another place. */
export const codeAt = (code, from, to, moved) =>
  CODE.test(from) || STYLES.test(from) || isDart(from) ? code.replace(TAKEN, (all, before, quote, source) => before + quote + sourceAt(source, from, to, moved) + quote) : code

/** An id, a key or a name of a file under its other name. */
export const placeAt = (at, { names }) => {
  const file = fileOf(at)
  return names.has(file) ? names.get(file) + at.slice(file.length) : at
}

/** A set of edits for files that are called otherwise by now, with all that it remembers. `rev` tells one version of a file from another. */
export function editsAt({ edits, sources, past, future }, moved, rev) {
  const all = { ...sources }
  const revs = new Map()
  const now = (edit) => {
    const next = editAt(edit, moved)
    if (!edit.rev || !sources[edit.rev]) return next
    const key = `${edit.rev} ${edit.file}`
    if (!revs.has(key)) {
      const code = codeAt(sources[edit.rev], edit.file, next.file, moved)
      revs.set(key, rev(code))
      all[revs.get(key)] = code
    }
    return { ...next, rev: revs.get(key) }
  }
  const files = (all) => Object.fromEntries(Object.entries(all).map(([file, step]) => {
    const at = placeAt(file, moved)
    const text = (one) => (typeof one === 'string' ? codeAt(one, file, at, moved) : one)
    return [at, { ...step, before: text(step.before), after: text(step.after) }]
  }))
  const steps = (list) => list.map((step) => ({ ...step, edits: step.edits.map(now), ...(step.files && { files: files(step.files) }) }))
  return { edits: edits.map(now), sources: all, past: steps(past), future: steps(future) }
}

/** An edit of files that are called otherwise by now. */
export function editAt(edit, moved) {
  const next = { ...edit }
  const file = placeAt(edit.file, moved)
  /** The rest of an edit is what the person has said, whatever it looks like. */
  const at = (one, keys) => keys.forEach((key) => typeof one[key] === 'string' && (one[key] = placeAt(one[key], moved)))
  const taken = ({ importPath, resolved, ...need }) => ({
    ...need,
    ...(importPath !== undefined && { importPath: importPath && sourceAt(importPath, edit.file, file, moved) }),
    ...(resolved && { resolved: resolved.map((source) => sourceAt(source, edit.file, file, moved)) }),
  })
  at(next, ['file', 'id', 'last', 'target', 'cva', 'componentKey', 'from', 'to', 'of', 'sheet'])
  if (edit.type === 'dub' && edit.from && !edit.from.startsWith('?')) next.from = sourceAt(edit.from, edit.file, file, moved)
  Object.assign(next, taken({ importPath: edit.importPath, resolved: edit.resolved }))
  if (edit.place) at((next.place = { ...edit.place }), Object.keys(edit.place))
  if (edit.picture) at((next.picture = { ...edit.picture, ...(edit.picture.files && { files: edit.picture.files.map((one) => placeAt(one, moved)) }) }), ['file', 'was'])
  if (edit.needs) next.needs = edit.needs.map(taken)
  // Each part of a look brings the names of its own colours.
  if (edit.type === 'look') next.changes = Object.fromEntries(Object.entries(edit.changes).map(([key, change]) => [key, { ...change, ...(change.needs && { needs: change.needs.map(taken) }) }]))
  if (edit.brings) for (const one of (next.brings = edit.brings.map((one) => ({ ...one })))) at(one, ['key', 'by'])
  if (edit.patch) next.patch = codeAt(edit.patch, edit.file, file, moved)
  if (edit.space) next.space = spaceAt(edit.space, edit.file, file)
  if (edit.like) next.like = editAt(edit.like, moved)
  return next
}

/** The same for a talk with Claude about something in such a file, and for what has come of it. It may be going on right now, so it stays the one it was. */
export function talkGoesTo(task, moved) {
  for (const key of ['file', 'element']) if (task[key]) task[key] = placeAt(task[key], moved)
  for (const one of task.turns.flatMap(({ patches = [] }) => patches)) {
    const file = placeAt(one.file, moved)
    Object.assign(one, { file, patch: codeAt(one.patch, one.file, file, moved) })
  }
}
