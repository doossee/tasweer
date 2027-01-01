// The look of a block of the code on a site without Tailwind. The stylesheets of the project say how it looks there: one rule is about this block alone, and another one about all that have the same class.
import { useMemo, useState } from "react"
import { classKey, propertyOf, splitClass, tokens } from "tasweer/classes"

import { addressOf, type Changes, type EditInput, type ElementInfo, type IconLook, type Model, type NewIcon, type Place as At, type SheetRule, type Way, type Wish } from "@/lib/api"
import { isStronger, isTurned, posed, roundOf, saidIn, split, STATES, stepsOf, weigh, windowsIn, type But, type PageRule, type Said, type Step, type Turn, type Windows } from "@/lib/cascade"
import { inWords, useHeld, useHeldAll, wordsIn } from "@/lib/design"
import { sideBeside } from "@/lib/icons"
import { PLACING, quickOf, usualOf, wearerOf } from "@/lib/kinds"
import { isLetter } from "@/lib/letters"
import { gathered, isMeantHere, LAID, linesOn, linesTo, type Lines } from "@/lib/lines"
import { nativeOn, nativeWearer } from "@/lib/native"
import { hexIn, readPiece } from "@/lib/pieces"
import { without, type Look } from "@/lib/preview"
import { chainTo, COMPUTER, given, splitKey } from "@/lib/properties"
import { restated, sidesOf } from "@/lib/sides"
import { blockOf, lookOf, type Tree, type TreeNode } from "@/lib/tree"
import { nameOf, timesSeen } from "@/lib/words"
import { asInCode, canGo, classesIn, hasRoom, isByName, isForState, marked, markIn, nameFrom, place, SENDS, strongest, type Place, type Written } from "@/lib/written"

/** Tags that components of frameworks put on the page. */
const PUTS: Record<string, string> = { link: "a", navlink: "a", routerlink: "a", "router-link": "a", nuxtlink: "a", "nuxt-link": "a", image: "img", nuxtimg: "img", "nuxt-img": "img", form: "form", script: "script" }
/** What shows a page of the site where it stands. */
const OUTLETS = /^(router-?(outlet|view)|outlet|nuxt-?(page|layout)|slot|ng-content)$/i
/** Such ones only hold others, and there may be nothing of them on the page. */
const isClear = ({ tag, component }: ElementInfo) => component !== null || /^[A-Z]|-/.test(tag) || /^(template|slot)$/.test(tag)
/** The tag that a block has on the page. Null where only that knows it. */
const tagOf = ({ tag, component }: ElementInfo): string | null => {
  // `motion.div` is a tag like any other.
  const name = tag.replace(/^[a-z]\w*\./, "")
  return component ? null : (PUTS[name.toLowerCase()] ?? (/^[a-z]/.test(name) ? name.toLowerCase() : null))
}
/** What a class goes by here: in every CSS module the same name is another one. */
type Home = Pick<SheetRule, "file" | "isByName">
const keyOf = (home: Home, name: string) => (isByName(home) ? `${home.file}#${name}` : name)

const busy = new WeakMap<PageRule[], string[] | true>()
/** Words that the styles of the page have rules about wherever they stand, `.nav` and `.row` of Bootstrap: a new class that is called so would get that look. */
function busyOn(doc: Document, rules: PageRule[]): string[] | true {
  if (!busy.has(rules)) {
    const isShut = (sheet: CSSStyleSheet) => { try { return !sheet.cssRules } catch { return true } }
    const names = () => rules.flatMap(({ each }) => each.flatMap(({ text }) => text.split(/[\s>+~]+/).flatMap((part) => (markIn(part) ? [] : classesIn(part).filter((name) => /^[a-z][a-z\d]*$/.test(name))))))
    busy.set(rules, [...doc.styleSheets].some(isShut) || [...new Set(names())])
  }
  return busy.get(rules)!
}

const add = <K, V>(all: Map<K, V[]>, key: K, one: V) => void (all.has(key) ? all.get(key)!.push(one) : all.set(key, [one]))
const codes = new WeakMap<Model["elements"], ReturnType<typeof readCode>>()
const codeOf = (model: Pick<Model, "elements" | "components">) => {
  if (!codes.has(model.elements)) codes.set(model.elements, readCode(model))
  return codes.get(model.elements)!
}
/** The blocks of the code for whoever asks which of them a rule may be about, on whatever page they stand. Where that cannot be known, it may. */
function readCode({ elements, components }: Pick<Model, "elements" | "components">) {
  const all = Object.values(elements)
  const [byClass, byTag, byOwner] = [new Map<string, ElementInfo[]>(), new Map<string, ElementInfo[]>(), new Map<string | null, ElementInfo[]>()]
  /** Classes that stand in no tag of a component may come to any of those where the code decides about them. */
  const loose = new Map(Object.values(components).map(({ key, cva, byName = [] }) => [key, [...byName, ...[cva?.base, ...Object.values(cva?.groups ?? {}).flatMap((values) => Object.values(values))].flatMap(wordsIn)]] as const))
  const names = new Map<string, Set<string>>()
  const ids = new Set<string>()
  for (const el of all) {
    const own = new Set([
      ...wordsIn(el.className), ...Object.entries(el.props).flatMap(([prop, value]) => (/class/i.test(prop) ? (tokens(String(value)) as string[]) : [])),
      ...(el.byName ?? []).map((name) => name.replace(/\?$/, "")), ...(el.hasClassName ? (loose.get(el.owner ?? "") ?? []) : []),
    ])
    names.set(el.id, own)
    for (const name of own) add(byClass, name, el)
    const tag = tagOf(el)
    if (tag) add(byTag, tag, el)
    add(byOwner, el.owner, el)
    if (el.props.id !== undefined) ids.add(String(el.props.id))
  }
  const hosts = new Set(Object.values(components).flatMap(({ host }) => host ?? []))
  const parentOf = (el: ElementInfo) => elements[el.parent ?? ""] as ElementInfo | undefined
  const usagesOf = (owner: string | null) => (components[owner ?? ""]?.usages ?? []).flatMap((id) => elements[id] ?? [])
  /** What may stand around a page: a layout is used by no tag of the code. */
  const frames = (() => {
    const outer = new Set(Object.values(components).flatMap(({ key, takesChildren, usages }) => (takesChildren && !usages.length ? [key] : [])))
    for (const el of all) if (OUTLETS.test(el.tag) && el.owner) outer.add(el.owner)
    return [...outer].flatMap((key) => byOwner.get(key) ?? [])
  })()
  const known = new Map<string | null, ElementInfo[]>()
  /** All that the first blocks of a component may stand in. */
  const beyond = (owner: string | null): ElementInfo[] => {
    if (!known.has(owner)) {
      // One that stands in itself asks for this once more.
      known.set(owner, [])
      const usages = usagesOf(owner)
      known.set(owner, [...new Set(usages.length ? usages.flatMap((one) => [one, ...around(one)]) : frames)])
    }
    return known.get(owner)!
  }
  /** All that a block may stand in. A component has blocks of its own around what is put into it. */
  const around = (el: ElementInfo): ElementInfo[] => {
    const found: ElementInfo[] = []
    for (let at = parentOf(el); at; at = parentOf(at)) found.push(at, ...(at.component ? (byOwner.get(at.component) ?? []) : []))
    return [...found, ...beyond(el.owner)]
  }
  /** What it may stand in right away. */
  const parents = (el: ElementInfo, seen = new Set<string>()): ElementInfo[] => {
    if (seen.has(el.id)) return []
    seen.add(el.id)
    const at = parentOf(el)
    if (at) return isClear(at) ? [at, ...(at.component ? (byOwner.get(at.component) ?? []) : []), ...parents(at, seen)] : [at]
    const usages = usagesOf(el.owner)
    return usages.length ? usages.flatMap((one) => parents(one, seen)) : frames
  }

  const wears = (el: ElementInfo, name: string) => {
    const own = names.get(el.id)!
    return own.has(name) || own.has(name.replace(/#.*$/, "#*"))
  }
  const wearers = (name: string) => [...(byClass.get(name) ?? []), ...(name.includes("#") ? (byClass.get(name.replace(/#.*$/, "#*")) ?? []) : [])]
  const fits = (el: ElementInfo, step: Step, home: Home) => {
    const tag = tagOf(el)
    const isNamed = step.classes.length > 0 || step.ids.length > 0
    if (step.tag !== null && step.tag !== tag && (tag !== null || !isNamed)) return false
    return (!step.isHost || hosts.has(el.id)) && step.ids.every((id) => el.props.id === id || el.dynamic.includes("id")) && step.classes.every((name) => wears(el, keyOf(home, name)))
  }
  /** Something that no block of the code is: a script or a library may put it anywhere around, `.dark`. */
  const isBeyond = ({ tag, ids: wanted, classes, isHost }: Step, home: Home) =>
    /^(html|body)$/.test(tag ?? "") || (!tag && !wanted.length && !classes.length && !isHost) || wanted.some((id) => !ids.has(id)) || classes.some((name) => !wearers(keyOf(home, name)).length)

  /** The blocks that a selector may be about. `scope` are the files or the keys of the components that it goes for, where those are not all. */
  const about = (selector: string, home: Home, scope: string[] | null): ElementInfo[] => {
    const steps = stepsOf(selector)
    const last = steps.at(-1)
    if (!last) return []
    const known = new Map<string, boolean>()
    /** Whether what is around a block fits all that the selector asks for before a step. */
    const stands = (el: ElementInfo, i: number): boolean => {
      if (i < 0) return true
      const key = `${i} ${el.id}`
      if (!known.has(key)) {
        known.set(key, false)
        // Of what stands beside it only that is asked which is around them both.
        const isSkipped = /[+~]/.test(steps[i + 1].by) || isBeyond(steps[i], home)
        known.set(key, isSkipped ? stands(el, i - 1) : (steps[i + 1].by === ">" ? parents(el) : around(el)).some((one) => fits(one, steps[i], home) && stands(one, i - 1)))
      }
      return known.get(key)!
    }
    const some = last.classes.length ? wearers(keyOf(home, last.classes[0])) : last.tag ? (byTag.get(last.tag) ?? []) : all
    return some.filter((el) => (!scope || scope.includes(el.file) || scope.includes(el.owner ?? "")) && fits(el, last, home) && stands(el, steps.length - 2))
  }
  /** Whether the code says in words that a block may have such a class, and not only that some name of a CSS module comes there: `styles[tone]`. */
  const isSure = ({ id }: ElementInfo, classes: string[], home: Home) => classes.every((name) => names.get(id)!.has(keyOf(home, name)))
  return { about, wearers, isSure, hasId: (id: string) => ids.has(id), inFile: (file: string) => all.filter((el) => el.file === file).flatMap((el) => [...names.get(el.id)!]) }
}

/** What stands for the mark of a component that the page does not have yet: it weighs as much. */
const MARK = "[data-v]"
/** Tailwind has such names for one thing each, and a site may write some of them by hand: `text-center`. */
const isWord = (name: string) => Boolean(propertyOf(splitClass(name).util))
const ONE_CLASS = /^\.(?:\\.|[\w-]|[^\x00-\x7f])+$/u
/** What a selector goes by that can be said twice, which means the same and weighs more. */
const AGAIN = /[.#](?:\\.|[\w-]|[^\x00-\x7f])+/gu

/** Phones are hardly narrower. What a site says of smaller windows alone does not reach all of them. */
const PHONE = 479
/** Where narrow screens end for a site that says nothing of them: phones, and then tablets. */
const USUAL: Turn[] = [{ to: 767, from: 768 }, { to: 1023, from: 1024 }]
/** Up to which width a change goes that is made on a screen narrower than a computer: these blocks look different from there on, or the site does. Null on a computer. */
function limitOn({ cascade, doc, turns }: Written, doms: Element[]): Turn | null {
  const width = doc.defaultView!.innerWidth
  if (width >= COMPUTER) return null
  const next = (some: Turn[]) => some.filter(({ to }) => to >= Math.max(width, PHONE) && to <= COMPUTER).sort((a, b) => a.to - b.to)[0]
  return next(doms.flatMap((dom) => cascade.turnsOf(dom))) ?? next(turns) ?? next(USUAL)
}
/** What narrow screens alone have is a class for this one here, `max-narrow:p-4`. */
const NARROW = "narrow"

/** What stands on the page for a block of the code. */
export type DomsOf = (id: string) => Element[]
export const domsIn = (tree: Pick<Tree, "byId"> | undefined): DomsOf => (id) => tree?.byId.get(id)?.flatMap(({ doms }) => doms) ?? []
/** A block of the code as it stands on this page: `dom` is the copy that is looked at, and `doms` are all of them. */
export type Block = { el: ElementInfo; dom: HTMLElement; doms: Element[] }
export type Own = ReturnType<typeof ownOn> & {
  /** What whoever uses a component says of this copy of it, next to what the component says: whether all of these properties are of that kind, and how they are taken off wherever they are said. */
  isGiven?(properties: string[]): boolean
  likeOthers?(properties: string[]): Extract<EditInput, { type: "piece" }>[]
  /** What the tag of a copy says itself, line by line, and what it takes for another one to look the same. With `isApart` nothing of the component's own look is left on it. */
  toldHere?(): ToldHere
  likeCopy?(told: ToldHere, lines: Lines, words: string, isOther: boolean): { changes: Record<string, Wish>; missed: { state: string; property: string }[] }
  /** The names of colours that can be written where another look of it goes: in an app the colours of a theme are there only for its components. */
  colorsFor?(isAll: boolean): string[]
}
export type ToldHere = { lines: Record<string, string>; isApart: boolean }
/**
 * Which rules of the project are about a block alone and which about others as well, and where another look of it is written: for this one, or for all that go by the same.
 * Those that are changed `together` with it are as one block here, and what is only about them is their own.
 */
export function ownOn(written: Written, model: Model, block: Block, domsOf: DomsOf, together: Block[] = [block]) {
  const { el, dom, doms } = block
  const { cascade, sourceOf, isSigned, takes, rooms } = written
  /** A rule that says one thing of everybody with its only class, and for other screens nothing else either. */
  const isSmall = (source: SheetRule) => ONE_CLASS.test(source.selector) && written.saysOf(source).size === 1
  const code = codeOf(model)
  const width = written.doc.defaultView!.innerWidth
  const limit = limitOn(written, together.map(({ dom }) => dom))
  const copies = new Set(together.flatMap(({ doms }) => doms))
  const ids = new Set(together.map(({ el }) => el.id))
  /** Whether a block may have such classes. Where the code does not say them in words, `styles[tone]`, the page knows whether it has. */
  const mayWear = (one: ElementInfo, classes: string[], home: Home, isSeen: (dom: Element) => boolean) => {
    const doms = ids.has(one.id) || code.isSure(one, classes, home) ? [] : domsOf(one.id)
    return !doms.length || doms.some(isSeen)
  }
  /** Whether a rule is about something on the page, in whatever state that is. */
  const isOn = (dom: Element, { each }: PageRule) =>
    each.some(({ text }) => {
      try {
        return dom.matches(STATES.reduce(posed, text).replaceAll(":not(*)", ":where(*)"))
      } catch {
        return false
      }
    })
  /** Whom a rule of the project may be about. Null for one about everything of a kind on all of the site, `h1`, which is no look of single blocks. */
  const whom = (source: SheetRule, rule: PageRule): Set<string> | null => {
    const mark = markIn(rule.selector)
    const plain = asInCode(source.selector)
    // What goes beyond the component by a word of its own is not only about that.
    const scope = mark !== null && plain === source.selector ? written.holdersOf(source) : null
    const all = split(plain)
    const isWide = (one: string) => {
      const steps = stepsOf(one)
      const { tag, ids, classes, isHost } = steps.at(-1)!
      if (/^(html|body)$/.test(tag ?? "")) return tag !== el.tag
      if (tag === null && !ids.length && !classes.length && !isHost) return true
      return !scope && !steps.some((step) => step.isHost || step.ids.some(code.hasId) || step.classes.some((name) => code.wearers(keyOf(source, name)).length))
    }
    return all.some(isWide) ? null : new Set(all.flatMap((one) => code.about(one, source, scope).flatMap((its) => (mayWear(its, stepsOf(one).at(-1)!.classes, source, (dom) => isOn(dom, rule)) ? its.id : []))))
  }
  /** The page shows more than what the code has a block for: an article, or what a library makes. */
  const isElsewhere = ({ each }: PageRule) =>
    each.some(({ text }) => {
      try {
        return [...written.doc.querySelectorAll(STATES.reduce(posed, text).replaceAll(":not(*)", ":where(*)"))].some((one) => !copies.has(one))
      } catch {
        return false
      }
    })

  type Kind = { source: SheetRule; whom: Set<string>; isMine: boolean }
  const kinds = new Map<PageRule, Kind>()
  for (const state of ["", ...STATES])
    for (const [rule] of cascade.about(dom, state)) {
      const source = kinds.has(rule) ? null : sourceOf(rule)
      const all = source && whom(source, rule)
      if (all && !(isSmall(source) && isWord(classesIn(source.selector)[0]))) kinds.set(rule, { source, whom: all, isMine: all.has(el.id) && [...all].every((id) => ids.has(id)) && !isElsewhere(rule) })
    }
  // A class for one thing beside others, `.muted`, says nothing of what the block is.
  const others = [...kinds].filter(([, { isMine }]) => !isMine)
  const isAlone = others.every(([, { source }]) => isSmall(source))
  for (const [rule, { source }] of others) if (isSmall(source) && (!isAlone || others.length > 1 || [...kinds.values()].some(({ isMine }) => isMine))) kinds.delete(rule)

  /** Those that are easier to read and say more go first. */
  const ranked = (list: Kind[]) => {
    const long = ({ source }: Kind) => Math.min(...split(source.selector).map((one) => stepsOf(one).length))
    return list.toSorted((a, b) => Number(a.source.at.length > 0) - Number(b.source.at.length > 0) || long(a) - long(b) || b.source.says.length - a.source.says.length)
  }
  const mine = [...kinds].filter(([, { isMine }]) => isMine)
  /** What its tag says of its look in plain words. */
  const inTag = (() => {
    if (!el.inline) return null
    const { style } = dom.ownerDocument.createElement("div")
    for (const [name, value] of Object.entries(el.inline)) if (value !== null) style.setProperty(name, value)
    return style
  })()
  /** Code may have put something else there since. */
  const saysItself = (name: string) => {
    const said = inTag && saidIn(inTag, name, dom)
    return said !== null && said.value === saidIn(dom.style, name, dom)?.value
  }
  /** All that is about the block alone. */
  const apart: But = [...mine.map(([rule]) => rule), ...(el.inline === undefined ? [] : [null])]
  const shared = ranked([...kinds.values()].filter(({ isMine, source }) => !isMine && !/:(hover|active|focus|disabled)/.test(source.selector)))
  const main = shared[0] ?? null
  /** What another look goes to: rules about the block alone, or about some of all that look the same. One that is about more than those, `.muted` on a note, is for neither. */
  const isIts = (rule: PageRule | null | undefined, isAll: boolean) => {
    const kind = rule && kinds.get(rule)
    return Boolean(kind) && kind!.isMine === !isAll && (!isAll || [...kind!.whom].every((id) => main!.whom.has(id) || ids.has(id)))
  }

  /** Classes that it has at all times and nobody else has, those first that something is said about already. */
  const names = (() => {
    const isOnly = (key: string) => {
      const [file, name] = key.split("#")
      const worn = name ? [...dom.classList].filter((cls) => nameFrom(cls, [name]) === name) : []
      return code.wearers(key).every((one) => ids.has(one.id) || (worn.length > 0 && !mayWear(one, [name], { file, isByName: true }, (its) => worn.some((cls) => its.classList.contains(cls)))))
    }
    const plain = (tokens(el.className?.classes ?? "") as string[]).filter((name) => !isWord(name) && !/^js-/.test(name) && [...written.doc.querySelectorAll(`.${CSS.escape(name)}`)].every((one) => copies.has(one)))
    const own = [...plain.map((name) => ({ name, key: name, file: null as string | null })), ...(el.byName ?? []).filter((one) => !/[*?]$/.test(one)).map((key) => ({ name: key.slice(key.indexOf("#") + 1), key, file: key.slice(0, key.indexOf("#")) }))].filter(({ key }) => isOnly(key))
    // Styles that this page does not have change nothing here.
    const about = (one: (typeof own)[number]) => written.rules.filter((rule) => (one.file === null ? !isByName(rule) : isByName(rule) && rule.file === one.file) && classesIn(rule.selector).includes(one.name) && written.endOf(rule.file) >= 0)
    const orderOf = (rule: SheetRule) => written.placeAfter(rule)?.order ?? -1
    return own.map((one) => ({ ...one, last: about(one).toSorted((a, b) => orderOf(a) - orderOf(b)).at(-1) ?? null })).toSorted((a, b) => Number(b.last !== null) - Number(a.last !== null))
  })()

  /** Where a rule about the block alone may go, the best place first. */
  const homes = (): Place[] => {
    const { file, owner } = el
    const at = (one: string, sheet?: number): Place => ({ file: one, ...(sheet && { sheet }), order: written.endOf(one) })
    if (/\.(vue|svelte|astro)$/.test(file)) {
      const room = rooms[file]
      if (room && "isNone" in room) return []
      return [{ ...at(file, room?.sheet), mark: room?.isOpen || room?.isByName ? null : (written.markOf({ file }) ?? MARK) }]
    }
    const common = written.homes.map((one) => at(one))
    if (isSigned) return [...(takes[owner ?? ""] ?? []).map((one) => { const [, name, sheet] = one.match(/^(.*?)(?:\?(\d+))?$/)!; return { ...at(name, Number(sheet ?? 0)), mark: MARK } }), ...common]
    const its = takes[file] ?? []
    // Code that brings no styles along has them from a sheet that others bring.
    const words = new Set(code.inFile(file))
    const counts = new Map<string, number>()
    for (const rule of written.rules) if (classesIn(rule.selector).some((name) => words.has(keyOf(rule, name)))) counts.set(rule.file, (counts.get(rule.file) ?? 0) + 1)
    const often = (list: string[]) => list.toSorted((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))
    const near = often([...counts.keys()].filter((sheet) => written.isThere({ file: sheet }, { home: owner, file })))
    return [...new Set([...often(its.filter(isByName)), ...often(its.filter((sheet) => !isByName(sheet))), ...near, ...written.homes])].map((one) => at(one))
  }

  /** Whether the code asks by name for the classes of a place. */
  const isNamed = ({ file = "", sheet = 0 }: Place) => { const room = rooms[file]; return isByName(file) || Boolean(room && "isByName" in room && room.sheet === sheet) }
  /** Words for a rule about a class, the simplest first. `rival` is what it has to win over, and what that names around the block may help. */
  function* wordings(base: string, at: Place, rival: Said | null, isAll: boolean) {
    yield base
    if (isAll) {
      // Everybody that goes by it has to go by the new one too.
      const last = [...base.matchAll(AGAIN)].at(-1)
      if (last) for (const times of [2, 3, 4, 5]) yield base.slice(0, last.index) + last[0].repeat(times) + base.slice(last.index + last[0].length)
      return
    }
    yield dom.localName + base
    yield base + base
    const source = rival && sourceOf(rival.rule)
    if (source && (isNamed(at) ? isByName(source) && source.file === at.file : !isByName(source))) {
      const outer = split(asInCode(split(source.selector)[0]), " >+~").slice(0, -1)
      for (const one of [...outer.filter((one) => one.includes("#")), ...outer.slice(-1)]) yield `${one} ${base}`
      if (outer.length > 1) yield `${outer.join(" ")} ${base}`
    }
    for (const times of [3, 4, 5]) yield base.repeat(times)
    // In a sheet whose rules weigh nothing, so that others win over them.
    if (rival?.rule && !rival.by.weight) yield `:where(${base})`
  }

  /** All on the page that go by a rule. */
  const goingBy = (rule: PageRule, state = "") => [...written.doc.querySelectorAll<HTMLElement>(rule.each.map(({ text }) => posed(text, state)).join())]

  const isAt = (selector: string) => {
    try {
      return dom.matches(selector)
    } catch {
      return false
    }
  }
  /** Whether a first class on the block would switch other styles: `p:not([class])` is about tags without any, and `ul[class]` about all that have one. */
  const isBare = !dom.hasAttribute("class") && cascade.every.some(({ each }) => each.some(({ text }) => {
    if (!text.includes("[class]")) return false
    const posing = STATES.reduce(posed, text)
    let end = 0
    return split(posing, " >+~").some((step) => {
      const before = posing.slice(0, posing.indexOf(step, end))
      end = before.length + step.length
      return step.includes("[class]") && isAt(before + step) !== isAt(before + step.replaceAll("[class]", ":where(*)"))
    })
  }))

  /** Lines that are to be another, for a state and for all who go by the same rules or for the block alone. */
  type About = { names: string[]; state: string; but: But; /** On a narrow screen: where such ones end. */ limit: Turn | null }
  /** Whether a line that is as strong as `one` changes nothing in a window of another width, or only what it changes here too. */
  const isStill = (one: Said, { names, state, but, limit }: About, at: number) =>
    (one.rule !== null && !cascade.isOnAt(one.rule, at)) ||
    names.every((name) => {
      const there = cascade.saidOn(dom, name, state, but, at)
      if (there && there.rule !== one.rule && !isStronger({ ...one, name }, there)) return true
      return !(limit && at >= limit.from) && there?.rule === cascade.saidOn(dom, name, state, but)?.rule
    })
  /** Other widths at which it is not. */
  const lostAt = (one: Said, about: About) => {
    const turns = [...cascade.turnsOf(dom, about.state), ...(about.limit ? [about.limit] : [])]
    return { below: turns.filter(({ to }) => to < width && !isStill(one, about, to)), above: turns.filter(({ from }) => from > width && !isStill(one, about, from)) }
  }
  /** Whether it may be said for all windows that the rule is for which has it. */
  const isApt = (one: Said, about: About) => { const { below, above } = lostAt(one, about); return !below.length && !above.length }
  /** The windows around this one that it may be for. */
  const windowsFor = (one: Said, about: About): Windows => {
    const { below, above } = lostAt(one, about)
    return { from: below.length ? Math.max(...below.map(({ from }) => from)) : null, to: above.length ? Math.min(...above.map(({ to }) => to)) : null }
  }

  /** Whether others that go by a rule too keep what rules of their own say of it: `.btn-main` is blue, however all of `.btn` look. */
  const isFair = ({ rule, important }: Said, { names, state, but }: About) => {
    const now = new Map(names.map((name) => [name, cascade.saidOn(dom, name, state, but)?.rule]))
    return goingBy(rule!, state).every((one) => {
      const by = copies.has(one) ? undefined : cascade.about(one, state).find(([its]) => its === rule)?.[1]
      return !by || names.every((name) => {
        const there = cascade.saidOn(one, name, state)
        return !there || there.rule === rule || there.rule === now.get(name) || !isStronger({ dom: one, rule, by, name, value: "", important }, there)
      })
    })
  }

  /** Whether the code of a component works out what wins, `color: v-bind(tone)`. */
  const isBound = (line: Said | null, state: string) => line !== null && isForState(line, state) && Boolean(sourceOf(line.rule)?.says.some(([name, value]) => name === line.name && /\bv-bind\(/.test(value)))

  /** What a rule weighs that is still to be written, and how far down the page it will be. */
  const weights = new WeakMap<Way, { weight: number; order: number; layer?: number[]; important: boolean }>()
  /** A line as it is once it stands in such a place. */
  const lineAt = (way: Way, name: string): Said | null => {
    const its = weights.get(way)
    const [rule, by] = (way.to === "rule" && cascade.about(dom).find(([one]) => { const source = kinds.get(one)?.source; return source?.file === way.file && source.selector === way.selector && source.nth === (way.nth ?? 0) && String(source.at) === String(way.at ?? []) })) || []
    return rule ? { dom, rule, by: by!, name, value: "", important: way.to === "rule" && Boolean(way.isImportant) } : its ? { ...written.coming(dom, { ...way, ...its }, its.weight), name, important: its.important } : null
  }
  /**
   * The places for another look, the best one first. With `isAll` it is one of all that go by the same rule, and otherwise of this block alone.
   * `over` are lines that come with it, and that a look for a state has to win over as well.
   * On a narrow screen it is only for such ones, and nowhere is anything taken away that windows of other widths have by rules of their own.
   */
  const waysTo = (isAll: boolean, { names: lines, state, want, isWide = false, isInStates, over = [] }: Pick<Parameters<Written["waysTo"]>[0], "names" | "state" | "want" | "isWide"> & { isInStates?: boolean; over?: (Said | null)[] }): Way[] => {
    const but = isAll ? apart : []
    const about: About = { names: lines, state, but, limit: isWide || state ? null : limit }
    const rival = strongest([...lines.map((name) => cascade.saidOn(dom, name, state, but)), ...over])
    // What stands in the tag itself wins over everything, but it says nothing of states.
    if (rival && !rival.rule) return !state && !about.limit && lines.every((name) => !saidIn(dom.style, name, dom) || saysItself(name)) ? [{ to: "style" }] : []
    const now = rival && isIts(rival.rule, isAll) && isForState(rival, state) && isApt(rival, about) ? sourceOf(rival.rule) : null
    if (want && "gone" in want) return now ? [place(now)] : []
    // What the code of a component works out is no matter of its styles.
    if (isBound(rival, state)) return []
    /** Only another one of its kind wins over an important line. */
    const important = Boolean(rival?.important) && !now
    const forced = important && { isImportant: true as const }
    const like = cascade.about(dom, state).flatMap(([rule, by]) => {
      const kind = kinds.get(rule)
      const line = { dom, rule, by, name: lines[0], value: "", important }
      if (!kind || kind.source === now || !isIts(rule, isAll) || !rule.at.every(windowsIn) || !isForState(line, state) || (rival && !isStronger(line, rival)) || !isApt(line, about) || !isFair(line, about)) return []
      // It is there in all windows that the look is to be for.
      const { from, to } = windowsFor({ ...line, rule: { ...rule, widths: [] } }, about)
      return cascade.isOnAt(rule, from ?? 0) && cascade.isOnAt(rule, to ?? 1e5) ? [kind] : []
    })
    const end = state && `:${state}`
    /** What the site says of it for a state, in the dark or on paper, and that wins over all it says the rest of the time. */
    const elsewhere = new Map(lines.map((name) => {
      const now = cascade.saidOn(dom, name, state, but)
      const inStates = STATES.flatMap((one) => { const line = one === state ? null : cascade.saidOn(dom, name, one, but); return line?.rule && line.rule !== now?.rule && isForState(line, one) ? [line] : [] })
      return [name, [...inStates, ...(state ? [] : cascade.saidElse(dom, name))].filter((line) => !now || isStronger(line, now))]
    }))
    const leavesRest = (line: Said) => lines.every((name) => elsewhere.get(name)!.every((there) => !isStronger({ ...line, name }, there)))
    const isGentle = (way: Way) => {
      const line = way.to === "style" ? { dom, rule: null, by: { text: "", weight: Infinity }, name: "", value: "", important } : lineAt(way, lines[0])
      return !line || leavesRest(line)
    }
    /** Those go first that leave all of this as it is. */
    const gentle = (ways: Way[]) => { const soft = new Set(ways.filter(isGentle)); return [...soft, ...ways.filter((way) => !soft.has(way))] }
    const weightOf = (selector: string, at: Place) => Math.min(...split(selector).map((one) => weigh(marked(at, one.replaceAll("&", ".a")))))
    /** All of a list in the same way. */
    const fresh = (bases: string[], at: Place): string | null => {
      const [some, ...others] = bases.map((base) => [...wordings(base, at, rival, isAll)])
      let found: string | null = null
      for (const [i, one] of some.entries()) {
        const all = [one, ...others.flatMap((list) => list[i] ?? [])].map((one) => one + end)
        const line = { ...written.coming(dom, at, weightOf(all.join(), at)), important }
        if (all.length !== bases.length || !written.wins(line, rival)) continue
        if (leavesRest(line)) return all.join(", ")
        found ??= all.join(", ")
      }
      return found
    }
    const behind = (rule: SheetRule): Place => written.placeAfter(rule) ?? { file: rule.file, ...(rule.sheet && { sheet: rule.sheet }), after: rule.selector, order: written.endOf(rule.file) }
    const made = (bases: string[], some: Place[]): Way[] =>
      some.flatMap((at) => {
        const selector = fresh(bases, at)
        const { order, mark: _, layer, ...where } = at
        if (!selector) return []
        const weight = weightOf(selector, at)
        const room = { to: "new" as const, selector, ...where, ...forced }
        const put = (way: Way, order: number) => (weights.set(way, { weight, order, layer, important }), [way])
        const line = (order: number) => ({ ...written.coming(dom, { ...where, layer, order }, weight), important })
        const late = windowsFor(line(order), about)
        const asks = ({ from, to }: Windows) => Number(from !== null) + Number(to !== null)
        if (!asks(late)) return put(room, order)
        // What the file says of it for other windows stands behind what it says for all of them.
        const first = Math.min(...cascade.all.flatMap((rule) => { const its = sourceOf(rule); return its && its.file === where.file && (its.sheet ?? 0) === (where.sheet ?? 0) && its.selector === selector ? [rule.order] : [] })) - 1
        const early = Number.isFinite(first) && written.wins(line(first), rival) ? windowsFor(line(first), about) : null
        if (early && asks(early) < asks(late)) {
          const { after, behind, ...rest } = room
          return put({ ...rest, ...(asks(early) && { at: [written.conditionFor(where.file, early)] }), before: selector }, first)
        }
        // Where the file has such a condition already, the rule goes there, and that may be further down. It stays here only if it would win over others there.
        return put({ ...room, at: [written.conditionFor(where.file, windowsFor(line(Infinity), about))] }, order)
      })
    const inFull = (source: SheetRule) => made(split(source.selector).filter((one, i, all) => all.length === 1 || !/::|:(before|after)\b/.test(one)), [behind(source)])
    // What a rule says for all windows is said once more in the same words for some of them.
    const again = !now && !state && isIts(rival?.rule, isAll) ? sourceOf(rival!.rule) : null
    const known = [...(now ? [place(now)] : []), ...ranked(like).slice(0, 1).map(({ source }): Way => ({ ...place(source), ...forced })), ...(again ? inFull(again) : [])]
    const others = (some: Way[]) => some.filter((one) => !known.some((other) => JSON.stringify(other) === JSON.stringify(one)))
    if (isAll) return gentle([...known, ...others(main ? inFull(main.source) : [])])
    const inTagAlone: Way[] = !state && !isInStates && !important && isApt(written.coming(dom, { order: Infinity }, Infinity), about) ? [{ to: "style" }] : []
    if (isBare) return gentle([...known, ...inTagAlone])
    const rooms = homes()
    const top = rival && sourceOf(rival.rule)
    const spot = top && written.placeAfter(top)
    const isThere = (at: Place) => at.file === spot?.file && (at.sheet ?? 0) === (spot?.sheet ?? 0)
    /** Right behind what says it now. What is said for a state or in the dark often stands further down, and goes on winning there. */
    const between = spot && hasRoom(top) ? rooms.filter(isThere).slice(0, 1).map(({ mark }): Place => ({ ...spot, mark, ...(top.around && { isInside: true, layer: rival.rule!.layer }) })) : []
    const madeAt = (bases: string[], usual: Place[]): Way[] => {
      const ways = made(bases, usual)
      return ways.some(isGentle) || !usual.some(isThere) ? ways : [...made(bases, between).filter(isGentle), ...ways]
    }
    const called = names.flatMap(({ name, file, last }) => {
      const base = [`.${CSS.escape(name)}`]
      // What is about it there by a word for blocks of others, `:slotted(.note)`, says nothing of a rule without that.
      const near = last ? madeAt(base, [behind(last)].filter(({ mark }) => !mark || dom.matches(mark))) : []
      return near.length ? near : madeAt(base, rooms.filter((at) => (file ? at.file === file && isNamed(at) : !isNamed(at))))
    })
    const own = madeAt(["&"], rooms).flatMap((one): Way[] => {
      if (one.to !== "new") return []
      const way: Way = { to: "own", selector: one.selector, ...(one.at && { at: one.at }), ...(one.after && { after: one.after, ...(one.behind && { behind: one.behind }), ...(one.isInside && { isInside: one.isInside }) }), file: one.file!, ...(one.sheet && { sheet: one.sheet }), ...forced, ...(!isNamed({ ...one, order: 0 }) && { busy: busyOn(written.doc, cascade.all) }) }
      weights.set(way, weights.get(one)!)
      return [way]
    })
    // Where the code dresses it in its tag alone, the rest goes there too. What it says wins over all that is said for a state.
    const tag = inTag && !mine.length && !names.some(({ last }) => last) ? inTagAlone : []
    return gentle([...tag, ...known, ...others(called).slice(0, 2), ...own.slice(0, 3)])
  }

  const mains = [...kinds].flatMap(([rule, kind]) => (kind === main ? [rule] : []))
  /** By which rules others get another look of a line together with the block. */
  const rulesBy = (name: string): PageRule[] => {
    const now = cascade.saidOn(dom, name, "", apart)?.rule
    return isIts(now, true) ? [now!] : mains
  }
  /** The look of the block alone, or of all that go by the same rule. */
  const read = (isAll: boolean) => {
    const but = isAll ? apart : []
    const saidBy: Written["saidBy"] = (_, name, _tops, state = "", without) => {
      const line = cascade.saidOn(dom, name, state, without)
      if (line && SENDS.test(line.value)) return null
      if (line && !line.rule) return !isAll && !state && saysItself(name) ? { line, source: null, theme: null } : null
      const source = line && isIts(line.rule, isAll) && isForState(line, state) ? sourceOf(line.rule) : null
      return source && { line: line!, source, theme: null }
    }
    /** All on the page that another look of a line is seen at: others may have one of their own that wins. */
    const alikeBy = ([name]: string[]): HTMLElement[] => {
      const [way] = isAll ? waysTo(true, { names: [name], state: "", want: null }) : []
      const line = way && lineAt(way, name)
      if (!line) return doms as HTMLElement[]
      const isGiven = (one: HTMLElement) => {
        const there = cascade.saidOn(one, name)
        const by = cascade.about(one).find(([its]) => its === line.rule)?.[1] ?? line.by
        return !there || there.rule === line.rule || isStronger({ ...line, dom: one, by }, there)
      }
      return [...new Set([...(doms as HTMLElement[]), ...rulesBy(name).flatMap((rule) => goingBy(rule).filter(isGiven))])]
    }
    const its: Written = { ...written, saidBy, waysTo: (goal) => waysTo(isAll, goal), isCommon: () => isAll }
    const isOnly = (names: string[]) => { const line = strongest(names.map((name) => cascade.saidOn(dom, name, "", but))); return line !== null && isApt(line, { names, state: "", but, limit }) }
    return readPiece([dom], its, { theme: model.theme, colorValues: model.colorValues, reach: { tops: doms, isOwn: () => true }, but, alikeBy, isBlock: true, isShared: together.length > 1, narrow: limit && { name: `max-${NARROW}`, isOnly } })
  }
  /** Everything that it looks like, whoever says that or nobody does, in the words of classes. */
  const words = (): string => {
    const saidBy: Written["saidBy"] = (_, name, _tops, state = "") => {
      const line = cascade.said(dom, name, state)
      if (line && isForState(line, state) && isMeantHere(line, dom)) return { line, source: null, theme: null }
      return state ? null : { line: { dom, rule: null, by: { text: "", weight: 0 }, name, value: lookOf(dom).getPropertyValue(name), important: false }, source: null, theme: null }
    }
    return readPiece([dom], { ...written, saidBy }, { theme: model.theme, colorValues: model.colorValues, reach: { tops: doms, isOwn: () => true }, isBlock: true }).slot.classes
  }
  /** What it takes for the block to look like another one, line by line, each with the places for that. `missed` are properties that have none, by the state that they are of. */
  const takeOn = (lines: Lines, words: string): { changes: Record<string, Wish>; missed: { state: string; property: string }[] } => {
    const styles = together.map(({ dom }) => lookOf(dom))
    const stands = (name: string, value: string) => styles.every((style) => style.getPropertyValue(name).trim() === value)
    const isIts = (line: Said | null, state: string) => line !== null && (line.rule ? kinds.get(line.rule)?.isMine === true && isForState(line, state) : !state && saysItself(line.name))
    const isAlone = (name: string, state: string) => {
      const line = cascade.saidOn(dom, name, state)
      const beneath = line && cascade.saidOn(dom, name, state, [line.rule])
      const said = line?.rule ? (kinds.get(line.rule)?.source.says.map(([one]) => one) ?? []) : Object.keys(el.inline ?? {})
      return isIts(line, state) && canGo(said, name) && !(beneath && isForState(beneath, state)) && isApt(line!, { names: [name], state, but: [], limit: state ? null : limit })
    }
    const comesAs = (lines: Record<string, string>) =>
      together.every(({ dom }) => {
        const names = Object.keys(lines)
        const [now, wanted] = [written.without(dom, names, names.map((name) => cascade.saidOn(dom, name)?.rule ?? null)), Object.values(lines)]
        return now.every((value, i) => value === wanted[i] || (/^-?[\d.]+px$/.test(value) && Math.abs(Number.parseFloat(value) - Number(wanted[i].replace(/px$/, ""))) < 0.01))
      })
    const changes: Record<string, Wish> = {}
    const missed: { state: string; property: string }[] = []
    /** Where lines for the rest of the time will stand. One for a state has to win over that. */
    const rests = new Map<string, Said | null>()
    const all = linesTo(lines, linesOn(cascade, dom), { stands, isShared: together.length > 1, isAlone, comesAs })
    for (const { state, property, lines } of gathered(all)) {
      const names = lines.map(({ name }) => name)
      const said = names.map((name) => cascade.saidOn(dom, name, state))
      const top = strongest(said)
      // What several rules say of it does not go all at once.
      const css = Object.fromEntries(lines.map(({ name, value, isGone }, i) => [name, isGone && said[i]?.rule === top?.rule ? null : value]))
      const isGone = Object.values(css).every((value) => value === null)
      const ways = waysTo(false, { names, state, want: isGone ? { gone: true } : null, isInStates: !state && all.some((one) => one.state && names.includes(one.name)), over: state ? names.map((name) => rests.get(name) ?? null) : [] })
      if (!ways.length) {
        missed.push({ state, property })
        continue
      }
      if (!state) for (const name of names) if (css[name] !== null) rests.set(name, lineAt(ways[0], name))
      const word = isGone ? undefined : given(words, chainTo(property), state)?.util
      const util = word && (sidesOf(property) ? restated(property, word) : word)
      changes[`${state}/${property}`] = { css, util: util ? (state ? `${state}:${util}` : util) : null, ...(isTurned(dom, names) && { isTurned: true }), ways }
    }
    return { changes, missed }
  }
  const timesOf = (whom: Iterable<string>) => [...new Set([...whom, el.id])].reduce((sum, id) => sum + timesSeen(model, model.elements[id].owner), 0)
  return {
    doms, read, words, takeOn, width,
    /** Up to which width a change goes. Null for one that is for all screens. */
    limit, isBare,
    /** The classes of its look are for narrow screens alone where they say so. */
    theme: { ...model.theme, rem: Number.parseFloat(lookOf(dom.ownerDocument.documentElement).fontSize) || 16, ...(limit && { max: true, screens: { [NARROW]: Math.max(limit.to + 0.01, roundOf(limit)) } }) },
    lines: () => linesOn(cascade, dom),
    isBound: (name: string, state: string) => isBound(cascade.saidOn(dom, name, state), state),
    /** What else on the page looks the same by the same rule. */
    alike: () => [...new Set(mains.flatMap((rule) => goingBy(rule)))].filter((one) => !copies.has(one)),
    /** Others look the same by the same rules, in so many places of the site. */
    places: main ? Math.max(2, timesOf(main.whom)) : 0,
    /** In how many of them another look of these properties is seen. Those that are on this page, `domsOf`, may have one of their own. */
    timesFor: (look: ReturnType<typeof read>, properties: string[], domsOf: (id: string) => Element[]) =>
      timesOf(properties.flatMap((property) => {
        const given = new Set<Element>(look.alikeBy(property, null))
        return rulesBy(look.nameOf(property)).flatMap((rule) => [...kinds.get(rule)!.whom]).filter((id) => { const its = domsOf(id); return !its.length || its.some((one) => given.has(one)) })
      })),
    /** Something is said of the block alone already. */
    hasOwn: mine.length > 0 || names.some(({ last }) => last !== null) || Boolean(inTag?.length),
  }
}

/** The block of the code that has the look of what stands there: a component that is used once is dressed in the tag that it starts with. Null for one that gets its look in another way. */
function wearerAt(model: Model, written: Written | null, id: string, dom: Element | undefined): ElementInfo | null {
  if (model.theme.native) return written?.native ? nativeWearer(model, written.native, model.elements[id], dom) : null
  const el = wearerOf(model, model.elements[id], dom)
  return el.component || el.chart ? null : el
}
/** Who has which look on a site without Tailwind, and where another one is written: in stylesheets, or in the code of an app on React Native. */
export const lookAt = (written: Written, model: Model, block: Block, domsOf: DomsOf, together?: Block[]): Own => (written.native && model.theme.native ? nativeOn : ownOn)(written, model, block, domsOf, together)
export function blockAt(model: Model, tree: Tree | undefined, written: Written | null, id: string, dom: Element | undefined): Block | null {
  const el = wearerAt(model, written, id, dom)
  return el && dom?.isConnected && "style" in dom ? { el, dom: dom as HTMLElement, doms: tree?.byId.get(el.id)?.flatMap((n) => n.doms) ?? [dom] } : null
}

/**
 * A new icon of an app, with the colour of the words in its box: none takes that from around it there. In a row or a button it is also as large as goes with them.
 * Where no words stand, it stays like the other icons of the app.
 */
export function iconBeside(model: Model, tree: Tree, written: Written | null, at: At, icon: NewIcon): NewIcon {
  const dom = tree.byId.get(addressOf(at))?.[0]?.doms.find((one) => one.isConnected)
  const box = "into" in at ? dom : dom?.parentElement
  const isWords = (one: Element) => /\bcss-text/.test(one.getAttribute("class") ?? "") && !isLetter(one) && Boolean(one.textContent?.trim())
  const words = dom && !("into" in at) && isWords(dom) ? dom : [...(box?.children ?? [])].find(isWords)
  const color = words && hexIn(lookOf(words).color)
  if (!box || !words || !color) return icon
  const its = blockOf(tree, words)
  const block = its && written && blockAt(model, tree, written, its.id, words)
  const paint = block && without(() => lookAt(written, model, block, domsIn(tree)).lines().rest.color?.paint)
  const isRow = lookOf(box).flexDirection.startsWith("row") || lookOf(box).cursor === "pointer"
  const side = sideBeside(words)
  // One set has no word for both sides.
  const size: IconLook = !isRow ? {} : /^iconoir/.test(icon.source) ? { width: side, height: side } : { size: side }
  return { ...icon, props: { ...icon.props, ...size, color }, ...(paint && { paint }) }
}

type Asked = {
  model: Model
  tree: Tree | undefined
  chosen: TreeNode | undefined
  written: Written | null
  /** It is the block itself that is worked with, and no library has made it. */
  isOn: boolean
  /** All of its look may be changed right here, though a component gives it one. */
  isFree?: boolean
}
export type OwnLook = NonNullable<ReturnType<typeof useOwn>>
/** What a block would be if classes said all of its look. */
const asDressed = (el: ElementInfo, dom: Element, classes: string): ElementInfo => ({ ...el, className: { target: "", classes: `${LAID[lookOf(dom).display] ?? ""} ${classes}` } })
/** The look of the block that is selected, where the stylesheets of the project say it and no classes that are known here. Null for one that has none of its own. */
export function useOwn({ model, tree, chosen, written, isOn, isFree = false }: Asked) {
  const [dom] = chosen?.doms ?? []
  const el = isOn && chosen && model.theme.mute ? wearerAt(model, written, chosen.id, dom) : null
  const own = useMemo(() => {
    const block = el && written && blockAt(model, tree, written, chosen!.id, dom)
    return block ? without(() => lookAt(written, model, block, domsIn(tree))) : null
  }, [el, written, dom, tree, model])
  const [picked, setPicked] = useState<{ id: string; isAll: boolean } | null>(null)
  // One that has nothing of its own is changed together with all that look the same, unless the person says otherwise.
  const isAll = Boolean(own?.places) && (picked?.id === el?.id ? picked!.isAll : !own!.hasOwn)
  const look = useMemo(() => own && without(() => own.read(isAll)), [own, isAll])
  const colors = useMemo(() => (own?.colorsFor ? without(() => own.colorsFor!(isAll)) : model.colors), [own, isAll, model])
  const alike = useMemo(() => (own && isAll ? own.alike() : []), [own, isAll])
  const { slot, hold } = useHeld(`${el?.id} ${isAll}`, look)
  if (!el || !own || !look || !slot) return null
  const label = nameOf(model, el)
  // A component stands in several places, and in each of them it has the same block.
  const home = timesSeen(model, el.owner) > 1 ? model.components[el.owner!].name : null
  const about = { name: label, piece: "", id: el.id }
  const dressed = asDressed(el, dom, slot.classes)
  const keysOf = (classes: string) => (tokens(classes) as string[]).map((cls) => classKey(cls)!)
  const takenOff = (classes: string): Changes => Object.fromEntries(keysOf(classes).map((key) => [key, null]))
  /** A copy of a component has its place to itself, and what it says already. The rest of its look is that of the component. */
  const isCopy = el.component !== null
  const its = new Set([...PLACING, ...PLACING.flatMap((property) => (property === "m" ? ["mx", "my", "mt", "mr", "mb", "ml"] : [])), ...keysOf(slot.classes).flatMap((key) => chainTo(splitKey(key).property))])
  // An icon is told all of its look where it stands, and a component that is one hands that on.
  const only = isCopy && !isFree && !look.isIcon ? look.only.filter((property) => its.has(property)) : look.only
  return {
    el, dom, doms: own.doms, isIcon: look.isIcon, label, slot, hold, isAll, alike, only, theme: own.theme, colors, width: own.width, isCopy,
    /** Why the code has no place for a change, where that is no common reason. */
    whyNot: (changes: Changes): string | undefined =>
      without(() => Object.keys(changes).some((key) => { const { property, condition } = splitKey(key); return own.isBound(look.nameOf(property), condition === NARROW ? "" : condition) }))
        ? "Это значение считает код компонента, и стилями его не изменить"
        : own.isBare ? "У этого блока нет класса, и стили сайта на это смотрят. Отдельно для телефона и для наведения его вид не задать" : own.limit ? "Этот вид задан в самом блоке сразу для всех экранов. Измените его на компьютере" : undefined,
    /** In how many places of the site others look the same. None where nothing else does. */
    places: own.places,
    /** What is said of this block alone, while others look the same by a rule with it. */
    said: isAll || !own.places ? {} : Object.fromEntries(keysOf(slot.classes).map((key) => [splitKey(key).property, [key]])),
    /** Where it is seen what is changed in this block alone. */
    here: home ? `Только в ${home}` : "Только здесь",
    setAll: (isAll: boolean) => setPicked({ id: el.id, isAll }),
    /** In how many places of the site a change will be seen. */
    timesFor: (changes: Changes) => (isAll ? without(() => own.timesFor(look, Object.keys(changes).map((key) => splitKey(key).property), domsIn(tree))) : 1),
    usual: look.isIcon ? look.usual : isCopy && !isFree ? [] : usualOf(dressed, dom, false),
    quick: quickOf(dressed, dom).filter((property) => only.includes(property) && !slot.own?.[property]),
    tryOn: (shown: Look) => look.tryOn(shown, null),
    /** The change as an edit, or null where the code has no place for it. */
    editOf: (changes: Changes): EditInput | null => without(() => look.editOf(changes, about)),
    /** The same for this block alone, and how to have it look like the others again. */
    editHere: (changes: Changes): EditInput | null => without(() => own.read(false).editOf(changes, about)),
    /** It is a copy of a component that says some of it, and not the block for itself. */
    isCopied: without(() => own.isGiven?.(Object.keys(slot.own ?? {}))) ?? false,
    likeOthers: (properties: string[]): EditInput | null => without(() => {
      if (own.likeOthers) return togetherOf(own.likeOthers(properties))
      const its = own.read(false)
      return its.editOf(takenOff(its.slot.classes), about)
    }),
    inWords: (changes: Changes) => inWords(changes, own),
  }
}

export type OwnLooks = NonNullable<ReturnType<typeof useOwnAll>>
/** The same for several blocks that are changed together, and nothing else with them. Null where none of them has a look of its own. */
export function useOwnAll({ model, tree, picks, written, isOn }: Omit<Asked, "chosen"> & { picks: string[] }) {
  const owns = useMemo(() => {
    if (!isOn || !written || !tree || !model.theme.mute) return []
    const all = picks.flatMap((id) => blockAt(model, tree, written, id, tree.byId.get(id)?.[0]?.doms[0]) ?? [])
    const blocks = [...new Map(all.map((block) => [block.el.id, block])).values()]
    return without(() => blocks.map((block) => ({ ...block, ...lookAt(written, model, block, domsIn(tree), blocks) })))
  }, [isOn, written, tree, model, picks])
  const looks = useMemo(() => without(() => owns.map((own) => own.read(false))), [owns])
  /** The names of colours that can be written for each of them. */
  const colors = useMemo(() => owns.reduce((all, own) => { const its = own.colorsFor?.(false); return its ? all.filter((name) => its.includes(name)) : all }, model.colors), [owns, model])
  const { slots, hold } = useHeldAll(owns.map(({ el }) => el.id).join(), looks)
  const [first] = owns
  if (!first) return null
  const only = looks[0].only.filter((property) => looks.every((look) => look.only.includes(property)))
  return {
    slots, hold, only, theme: first.theme, colors, width: first.width, isIcon: looks[0].isIcon,
    ids: owns.map(({ el }) => el.id),
    doms: owns.map(({ dom }) => dom as Element),
    usual: (looks[0].isIcon ? looks[0].usual : usualOf(asDressed(first.el, first.dom, slots[0].classes), first.dom, false)).filter((property) => only.includes(property)),
    tryOn: (shown: Look) => {
      const all = looks.map((look, i) => ({ ...look.tryOn(shown, null), isIcon: look.isIcon, own: owns[i].doms as HTMLElement[] }))
      // The lines of a drawing have its colour each for itself, and some of them another one.
      return { doms: all.flatMap(({ doms, own, isIcon }) => (isIcon ? doms : own)), look: Object.assign({}, ...all.map(({ look }) => look)) as Look, keeps: (dom: Element, name: string) => all.some(({ doms, isIcon, keeps }) => isIcon && doms.includes(dom as HTMLElement) && keeps(dom, name)) }
    },
    /** The change of each of them as one edit, and in how many the code has no place for it. */
    editOf: (given: Changes[]): { edit: EditInput | null; left: number } =>
      without(() => {
        const all = given.map((changes, i) => looks[i].editOf(changes, { name: nameOf(model, owns[i].el), piece: "", id: owns[i].el.id }))
        return { edit: togetherOf(all.flatMap((one) => (one?.type === "piece" ? one : []))), left: all.filter((one, i) => !one && Object.values(given[i]).some(Boolean)).length }
      }),
    inWords: (changes: Changes) => inWords(changes, first),
  }
}
/** Other looks for some blocks as one edit. */
export function togetherOf(all: Extract<EditInput, { type: "piece" }>[]): EditInput | null {
  const of = all.flatMap(({ name, id, changes }) => (id && Object.keys(changes).length ? [{ name, piece: "" as const, id, changes }] : []))
  return of.length > 1 ? { type: "pieces", of } : of.length ? { type: "piece", ...of[0] } : null
}
