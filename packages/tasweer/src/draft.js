// Drafts: a list of edits played over the file on disk, one after another.
// Ids stay with their elements all the way, whatever moves around them, because every element
// carries its id as an attribute while it is a draft.
import { applyPatch } from 'diff'
import { isAngular } from './angularfile.js'
import { mark } from './attrs.js'
import { applyDart } from './dart/change.js'
import { dropImports as dropDartImports, partsOf } from './dart/imports.js'
import { dressed } from './dart/module.js'
import { withLetters } from './flutter/assets.js'
import { openGate } from './gate.js'
import { setHead } from './head.js'
import { changeIconIn } from './icons.js'
import { bornId, bornIn } from './ids.js'
import { tidied } from './imports.js'
import { sameEnds } from './layout.js'
import { libraryPuts } from './library.js'
import { changeText } from './lists.js'
import { setPhrase } from './locales.js'
import { changePaint } from './paints.js'
import { createHash } from 'node:crypto'
import { MARK, parseModule } from './parse.js'
import { penFor } from './pen.js'
import { lineMap } from './rebase.js'
import { apply, EditError, unmarked } from './render.js'
import { hasStyles, putAll, setRule, signsFor } from './sheets.js'
import { setValue } from './skin.js'
import { isSince } from './sveltefile.js'
import { giveUses, ownAsks } from './uses.js'

export { bornId }

/** Reads a file with what the drafts have brought into its templates, which its classes may not have taken yet. */
const read = (file, code, brought = [], isDraft = false) => Object.assign(parseModule(file, code, isDraft, brought.map(({ key }) => key)), brought.length > 0 && { brought })

/** Give every element its id. `uid` names the edit that made the elements without one. */
function marked(mod, uid) {
  const s = penFor(mod)
  const next = bornIn(mod, uid)
  let changed = false
  for (const el of mod.elements.values()) {
    if (el.mark) continue
    mark(s, el, uid ? next() : el.id)
    changed = true
  }
  return changed ? read(mod.file, s.toString(), mod.brought) : mod
}

/** The file that edits begin with. A draft is one already. */
const start = (mod) => (mod.disk ? mod : (mod.start ??= Object.assign(marked(mod), { disk: mod })))

const patched = (code, patch) => {
  const next = applyPatch(code, patch, { fuzzFactor: 1 })
  if (next === false) throw new EditError('Код вокруг этой правки уже другой.')
  return next
}

/** The code that a patch is for. It was made of what goes into the file, and from there the imports are gone that nothing needs any more. */
function baseFor(draft, patch) {
  const fits = (mod) => applyPatch(mod.code, patch) !== false
  const plain = read(draft.file, unmarked(draft.code), draft.brought)
  const next = fits(plain) || !draft.disk ? plain : read(draft.file, output(draft.disk, draft), draft.brought)
  return fits(next) ? next : plain
}

/**
 * Code rewritten as a whole, by Claude for one. Elements on untouched lines keep their ids; on
 * rewritten lines an element with the same tag in the same order counts as the same one.
 */
function rewrite(draft, edit) {
  const before = baseFor(draft, edit.patch)
  const after = read(draft.file, patched(before.code, edit.patch), broughtBy(draft, edit))
  const ids = [...draft.elements.keys()]
  const old = [...before.elements.values()].map((el, i) => ({ id: ids[i], tag: el.tag, line: el.node.loc.start.line, column: el.node.loc.start.column }))
  const lines = new Map([...lineMap(before.code, after.code)].map(([a, b]) => [b, a]))
  const kept = new Map()
  const taken = new Set()
  const keep = (el, was) => {
    kept.set(el, was.id)
    taken.add(was)
  }
  for (const el of after.elements.values()) {
    const { line, column } = el.node.loc.start
    const was = old.find((o) => o.line === lines.get(line) && o.column === column && o.tag === el.tag)
    if (was) keep(el, was)
  }
  let from = 0
  for (const el of after.elements.values()) {
    if (kept.has(el)) from = old.findIndex((o) => o.id === kept.get(el)) + 1
    else {
      const next = old.slice(from).find((o) => !lines.has(el.node.loc.start.line) && o.tag === el.tag && !taken.has(o))
      if (next) keep(el, next)
    }
  }
  const s = penFor(after)
  for (const [el, id] of kept) mark(s, el, id)
  return s.toString()
}

/** What the last edit has made of each draft. An edit is tried first, and then it goes to the list of the others. */
const played = new WeakMap()
/** What Svelte and Angular say of a tag that HTML ends early: where a `<div>` begins, a `<p>` is over. */
const ENDED = /`<\/([\w-]+)>` attempted to close|Unexpected closing tag "([\w-]+)"/

const broughtBy = (draft, edit) => [...(draft.brought ?? []), ...(edit.brings ?? [])]

/** One edit over a draft. Throws EditError and changes nothing when it does not fit. */
export function play(draft, edit, json = JSON.stringify(edit)) {
  // A change of Dart may take several steps, and each of them looks for its blocks anew.
  const from = draft.dart ? start(draft) : draft
  const last = played.get(from)
  if (last?.json === json) return last.next === from ? draft : last.next
  let next
  try {
    const made = from.dart && edit.type !== 'patch' ? applyDart(from, edit) : null
    const code = made ? made.code : edit.type === 'patch' ? rewrite(draft, edit) : apply(from, edit)
    next = code === draft.code || code === from.code ? from : Object.assign(marked(made ?? read(draft.file, code, broughtBy(draft, edit), true), edit.uid), { disk: from.disk })
    if (next.dart) dressed(next)
  } catch (error) {
    if (error instanceof EditError) throw error
    const [, ...tags] = (edit.type !== 'patch' && String(error.message).match(ENDED)) || []
    const tag = tags.find(Boolean)
    throw new EditError(tag ? `Внутрь <${tag}> такой блок не положить: для браузера <${tag}> на нём кончается.` : 'С этой правкой код уже не прочитать, поэтому она не сделана.', { cause: error })
  }
  played.set(from, { json, next })
  return next === from ? draft : next
}

/**
 * @param {ReturnType<typeof parseModule>} mod the file on disk
 * @param {object[]} edits in the order they were made
 * @returns the draft as a module, how it was after each of them, and the edits that no longer fit
 */
export function fold(mod, edits) {
  // Most calls repeat the previous list with one more edit at the end.
  const steps = (mod.steps ??= [])
  let draft = start(mod)
  const failed = new Set()
  const drafts = []
  edits.forEach((edit, i) => {
    const json = JSON.stringify(edit)
    if (steps[i]?.json !== json) {
      steps.length = i
      try {
        steps.push({ json, draft: play(draft, edit, json) })
      } catch (error) {
        if (!(error instanceof EditError)) throw error
        steps.push({ json, draft, error })
      }
    }
    draft = steps[i].draft
    drafts.push(draft)
    if (steps[i].error) failed.add(edit)
  })
  return { draft, drafts, failed }
}

/** What each file was asked for last. Most calls repeat it, and to read the code anew takes time. */
const asked = new Map()
/** So much text is not kept: a file of translations may be long, and there is one for each edit. */
const HEAVY = 4e6

/** Drafts of a file that is not a component: styles, translations, plain code. `codes` are what it was after each edit. */
export function foldText(file, before, edits) {
  const json = JSON.stringify(edits)
  const last = asked.get(file)
  if (last?.before !== before || last.json !== json) {
    const { failed, ...found } = foldAnew(file, before, edits)
    const known = { before, json, found, failed: edits.map((edit) => failed.has(edit)) }
    if ((before?.length ?? 0) * edits.length < HEAVY) asked.set(file, known)
    else asked.delete(file)
    return { ...found, failed }
  }
  return { ...last.found, failed: new Set(edits.filter((_, i) => last.failed[i])) }
}
function foldAnew(file, before, edits) {
  const failed = new Set()
  const codes = []
  let code = before
  for (const edit of edits) {
    try {
      const next = edit.type === 'locale' ? setPhrase(file, code, edit) : edit.type === 'font' ? withLetters(code, edit) : edit.type === 'list' ? changeText(file, code, edit) : edit.type === 'paint' ? changeText(file, code, edit, changePaint) : edit.type === 'icon' ? changeIconIn(file, code, edit) : edit.type === 'token' ? setValue(file, code, edit) : edit.type === 'rule' ? setRule(file, code, edit) : edit.type === 'library' ? putAll(code, libraryPuts(file, code, edit)) : edit.type === 'head' ? setHead(code, edit) : patched(code, edit.patch)
      if (next === null) throw new EditError('Для этого текста нет места в файле перевода.')
      code = next
    } catch (error) {
      // Somebody may be in the middle of changing the code, and then it cannot be read.
      if (!(error instanceof EditError || error instanceof SyntaxError)) throw error
      failed.add(edit)
    }
    codes.push(sameEnds(code, before))
  }
  return { code: sameEnds(code, before), codes, failed }
}

const outputs = new WeakMap()
/** What goes into the file. */
export function output(mod, draft) {
  const known = outputs.get(draft)
  // A file of Dart may have parts, and which of its imports are needed depends on them too.
  const parts = mod.dart ? partsOf(mod).map(({ code }) => code) : []
  if (known?.mod === mod && known.parts.join() === parts.join()) return known.code
  const code = written(mod, draft)
  outputs.set(draft, { mod, parts, code })
  return code
}

const EMPTY_SCRIPT = {
  vue: /^<script setup( lang="ts")?>\s*<\/script>\n\n/,
  svelte: /^<script( lang="ts")?>\s*<\/script>\n\n|\n\n<script( lang="ts")?>\s*<\/script>/,
  astro: /^\uFEFF?---\s*---\n\n/,
}
function written(mod, draft) {
  const plain = read(mod.file, unmarked(draft.code), draft.brought)
  const s = penFor(plain)
  const asks = ownAsks(plain, mod)
  if (mod.dart) dropDartImports(s, plain, mod)
  else giveUses(s, plain, asks)
  const next = mod.dart ? s.toString() : asks.length ? tidied(mod, s.toString()) : tidied(mod, plain.code, plain)
  // A script that came for a block goes with it.
  const code = mod.sfc && !mod.sfc.setup && EMPTY_SCRIPT[mod.sfc.lang] ? next.replace(EMPTY_SCRIPT[mod.sfc.lang], '') : next
  return sameEnds(code, mod.code)
}

/**
 * Vue gives whatever a component is told to the root of it, where it takes the place of what is there by the same name. So the tag
 * of a component has its id under a name that no other has.
 */
const markOf = (id) => `${MARK}-${createHash('sha1').update(id).digest('hex').slice(0, 10)}`

/** Values among words, as a file shows them. */
const VALUE = { vue: /^\{\{/, svelte: /^\{[^@#]/, astro: /^\{/, angular: /^\{\{/ }
/** Words and a value next to them come to a page of Vue, Svelte, Astro and Angular as one text, in which nobody can tell what is written in the code. A comment keeps them apart. */
function partTexts(s, { sfc, code }, { tag, node: { children, isComponent, unmarked } }) {
  if (!sfc || /^(textarea|title|option)$/.test(tag)) return
  const isSvelte = sfc.lang === 'svelte'
  const isValue = (c) => c?.type === 'JSXExpressionContainer' && VALUE[sfc.lang].test(code.slice(c.start, c.start + 2)) && c.expression.type !== 'JSXEmptyExpression'
  const isText = (c) => c?.type === 'JSXText' && /\S/.test(code.slice(c.start, c.end))
  // Astro leaves out a comment that a component is given, but not one that somebody has made.
  const part = isSvelte ? "{@html ''}" : sfc.lang === 'astro' && (isComponent || unmarked) ? `<Fragment set:html={'<!---->'} />` : '<!---->'
  children.forEach((c, i) => {
    const next = children[i + 1]
    if ((isText(c) && isValue(next)) || (isValue(c) && isText(next))) s.appendRight(next.start, part)
  })
  // Where there was nothing to say yet, Svelte before 5.3 looks for the place of a value and may find the end of the tag instead.
  const [before, last] = children.filter((c) => (c.type === 'JSXText' ? isText(c) : c.expression?.type !== 'JSXEmptyExpression')).slice(-2)
  if (isSvelte && isText(before) && isValue(last) && !isSince(3)) s.appendLeft(last.end, part)
}
/** What stands around a component of Svelte on the page: it is given nothing but what it asks for, so its tag cannot carry an id. */
const shellOf = ({ id, tag }) => [`{@html '<!--tsv:${id.replace(/[%\\'>\s-]/g, (sign) => encodeURIComponent(sign).replace(/^[^%]$/, (one) => `%${one.charCodeAt(0).toString(16)}`))} ${tag}-->'}`, "{@html '<!--/tsv-->'}"]

/**
 * What the browser runs: the module with ids on everything that can carry one, and with the place where a component may stand alone.
 * @param {(s: import('magic-string').default) => void} [alter] what else is to be another in it
 */
export function preview(mod, gate = null, alter = () => {}) {
  const s = penFor(mod)
  openGate(s, mod, gate)
  alter(s)
  if (isAngular(mod.file, mod.code) && hasStyles(mod.file, mod.code)) for (const { start, text } of signsFor(mod.file, mod.code)) s.appendLeft(start, text)
  // Its templates need it on the page as well.
  if (mod.disk) giveUses(s, mod, ownAsks(mod, mod.disk).filter(({ add }) => add.length).map((ask) => ({ ...ask, drop: [] })))
  for (const el of mod.elements.values()) {
    partTexts(s, mod, el)
    if (el.marked && el.node.isComponent && mod.sfc.lang === 'svelte') {
      if (el.mark) s.remove(el.mark.start - 1, el.mark.end)
      if (el.node.slot) continue
      const [head, tail] = shellOf(el)
      s.appendRight(el.node.start, head).prependLeft(el.node.end, tail)
      continue
    }
    if (el.marked && el.node.isComponent && !/^(astro|angular)$/.test(mod.sfc?.lang)) {
      if (el.mark) s.overwrite(el.mark.start, el.mark.end, `${markOf(el.id)}="${el.id}"`)
      else mark(s, el, el.id, markOf(el.id))
      continue
    }
    if (!el.mark && el.marked) mark(s, el, el.id)
    if (el.mark && !el.marked) s.remove(el.mark.start - 1, el.mark.end)
  }
  return { code: s.toString(), map: s.generateMap({ source: mod.file, hires: 'boundary', includeContent: true }) }
}
