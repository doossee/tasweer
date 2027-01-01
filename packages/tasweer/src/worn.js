// A component wears what its place gives it: one place can look different from the others then, and there is still one component for all of them.
import { attrNode, putAttr, setAttr } from './attrs.js'
import { EditError } from './errors.js'
import { missing } from './ids.js'
import { everyClass } from './looks.js'
import { children } from './nodes.js'

/** These only hold others, and nothing of them is on the page. */
export const HOLDS = /(Provider|Boundary|Suspense|StrictMode|Fragment|Portal)$/
/** And these send somebody to another page, or show what the address says. */
const SENDS = /^(Navigate|Redirect|Outlet|Routes?|Router)$/
/** What is seen of a component first. Of a tag that only holds others, by its name or as one of `holds`, or that hands its look on with `asChild`, that is what stands in it. */
export function facesOf(mod, name, holds = []) {
  const isOpen = (el) => HOLDS.test(el.tag) || holds.includes(el.tag) || attrNode(el, 'asChild')
  const within = (all) => all.flatMap((el) => (isOpen(el) ? within([...mod.elements.values()].filter(({ parent }) => parent === el.id)) : SENDS.test(el.tag) ? [] : el))
  return within(mod.components.get(name).shown)
}
/** The names that a block is given many things at once by: `{...rest}`. */
const spreadsOf = ({ node }) => node.openingElement.attributes.filter(({ type }) => type === 'JSXSpreadAttribute').map(({ argument }) => argument.name)

/**
 * Whether a component does something with a class that its place gives it. Where it only hands all that it is told on, `{...rest}`, these are the blocks that get it.
 * `<Box {...rest} className="w-full">` has its own instead.
 */
export function takes(mod, name) {
  const { fn, takesClass } = mod.components.get(name) ?? {}
  if (!takesClass || !fn?.params) return Boolean(takesClass)
  const pattern = patternOf(fn)
  const body = mod.code.slice(fn.body.start, fn.body.end)
  const all = pattern?.type === 'Identifier' ? pattern.name : pattern?.type === 'ObjectPattern' && !pattern.properties.some((p) => p.key?.name === 'className') && pattern.properties.at(-1)?.argument?.name
  if (!all) return true
  const called = all.replaceAll('$', '\\$')
  if (new RegExp(`(?<![\\w$.])${called}\\.className\\b|\\}\\s*=\\s*${called}(?![\\w$.])`).test(body)) return true
  const given = [...mod.elements.values()].filter((el) => el.owner === name && spreadsOf(el).includes(all))
  // It may also be worked on first: `useRender({ props: rest })`.
  if (!given.length) return new RegExp(`(\\.\\.\\.|[(,:]\\s*)${called}\\s*[,)}]`).test(body)
  const isLost = ({ node: { openingElement: { attributes } } }) => attributes.findLastIndex((a) => a.argument?.name === all) < attributes.findLastIndex((a) => a.name?.name === 'className')
  return given.filter((el) => !isLost(el))
}

/** Ways to put classes together that a file has at hand: `cn("p-4", className)`. */
const JOIN = /^(cn|clsx|cx|classNames|classnames|twMerge|twJoin)$/
const joinIn = (mod) => [...mod.names].find((one) => JOIN.test(one)) ?? null
const MEMBER = 'className?: string'
const spaceBefore = (code, at) => code.slice(0, at).match(/\s*$/)[0]
const holds = (node, at) => at >= node.start && at < node.end

/** Where a tag has its class from things that it is given all at once, and what that class is called: `common.className` of `{...common}`. */
function classBy({ node: { openingElement: { attributes } }, hasClassName }, { code }) {
  const spread = hasClassName && !attributes.some((a) => a.name?.name === 'className') && attributes.findLast(({ type }) => type === 'JSXSpreadAttribute')
  const all = spread && code.slice(spread.argument.start, spread.argument.end)
  return spread ? { at: spread.end, gap: spaceBefore(code, spread.start), given: `${/^[\w$.]+$/.test(all) ? all : `(${all})`}.className` } : null
}

/** Gives a place one more class, whatever it has already. */
export function addWorn(s, mod, { id, name }) {
  const el = mod.elements.get(id)
  if (!el) throw missing(id)
  if (everyClass(el.className).includes(name)) return
  const { parts = [], spare } = el.className ?? {}
  const attr = attrNode(el, 'className')
  // Such things may be those of other tags too, and this class is for one of them.
  const by = classBy(el, mod)
  const join = joinIn(mod)
  if (by) return s.appendLeft(by.at, `${by.gap}className={${join ? `${join}("${name}", ${by.given})` : `\`${name} \${${by.given} ?? ""}\``}}`)
  const always = parts.find((part) => !part.ways && attr && holds(attr, part.start))
  if (always) return always.put(s, `${name} ${always.classes}`)
  if (spare) return spare.put(s, name)
  if (!attr?.value) return setAttr(s, mod, el, 'className', name)
  const { start, end } = attr.value.expression
  s.overwrite(start, end, `\`${name} \${${mod.code.slice(start, end)}}\``)
}

/** Whether the code of a component has a place for a class that it is given: it is a function, and shows a block that can wear one. `but` are tags that take none. */
export function canLend(mod, name, about) {
  const { fn } = mod.components.get(name)
  return !mod.sfc && !mod.dart && /Function/.test(fn.type) && ['Identifier', 'ObjectPattern', undefined].includes(patternOf(fn)?.type) && wearersOf(mod, name, about).length > 0
}
/** The blocks that are to wear it. */
const wearersOf = (mod, name, { but = [], holds }) => facesOf(mod, name, holds).filter((el) => !but.includes(el.tag))
const patternOf = ({ params: [first] }) => (first?.type === 'AssignmentPattern' ? first.left : first)

/**
 * Has a component take a class from its place, beside all that it is told already, and put it on what is seen of it.
 * @param {{ name: string, but?: string[], holds?: string[] }} edit `but` are the tags in it that take none, and `holds` those that are nothing themselves beside what is in them
 */
export function addLent(s, mod, { name, but, holds }) {
  const { fn } = mod.components.get(name) ?? {}
  if (!fn) throw new EditError('Этого компонента в коде уже нет.')
  if (takes(mod, name) === true) return
  const faces = wearersOf(mod, name, { but, holds })
  const join = joinIn(mod)
  const isText = (el) => (attrNode(el, 'className')?.value || el.hasClassName) && !join
  const given = takeClass(s, mod, name, fn, faces.some(isText))
  for (const el of faces) wear(s, mod, el, given, join)
}

/** Writes the name of the class among those of the other things that a component is told. Returns what it is called in there, which is a text in any case where `isText`. */
function takeClass(s, mod, name, fn, isText) {
  const { code } = mod
  const [pattern, called] = [patternOf(fn), isMadeIn(fn.body, 'className') ? 'givenClass' : 'className']
  const word = `className${called === 'className' ? '' : `: ${called}`}${isText ? ' = ""' : ''}`
  const isTyped = /\.[cm]?tsx?$/.test(mod.file)
  if (!pattern) {
    s.appendLeft(code.indexOf('(', fn.typeParameters?.end ?? fn.id?.end ?? fn.start) + 1, `{ ${word} }${isTyped ? `: { ${MEMBER} }` : ''}`)
    return called
  }
  if (isTyped) typeClass(s, mod, name, fn, pattern)
  if (pattern.type === 'Identifier') return `${pattern.name}.className${isText ? ' ?? ""' : ''}`
  const [before, last] = [pattern.properties.at(-2), pattern.properties.at(-1)]
  if (last?.type === 'RestElement') s.appendRight(last.start, `${word},${before ? spaceBefore(code, last.start) : ' '}`)
  else if (last) s.appendLeft(last.end, `,${before ? spaceBefore(code, last.start) : spaceBefore(code, last.start).includes('\n') ? spaceBefore(code, last.start) : ' '}${word}`)
  else s.overwrite(pattern.start, code.indexOf('}', pattern.start) + 1, `{ ${word} }`)
  return called
}

/** Whether something in there is called so. */
function isMadeIn(node, name) {
  if (node.type === 'VariableDeclarator' && node.id.name === name) return true
  for (const child of children(node)) if (isMadeIn(child, name)) return true
  return false
}

/** Says in the type of a component that it takes a class: where its other things are listed, or beside that. */
function typeClass(s, mod, name, fn, pattern) {
  const { code, ast } = mod
  const args = (node) => (node?.typeArguments ?? node?.typeParameters)?.params
  /** `const Card: FC<Props> = …` and `forwardRef<HTMLDivElement, Props>(…)` say it around the function. */
  const around = () => {
    const line = ast.program.body.map((one) => one.declaration ?? one).find((one) => holds(one, fn.start))
    const made = line?.declarations?.find((one) => holds(one, fn.start))
    return args(made?.id.typeAnnotation?.typeAnnotation)?.[0] ?? (made?.init?.type === 'CallExpression' ? args(made.init)?.at(-1) : null)
  }
  const type = pattern.typeAnnotation?.typeAnnotation ?? around()
  if (!type) return
  const listIn = (node, met = []) => {
    if (node.type === 'TSTypeLiteral') return { node, members: node.members }
    if (node.type === 'TSIntersectionType') return node.types.map((one) => listIn(one, met)).find(Boolean) ?? null
    const called = node.type === 'TSTypeReference' && node.typeName.name
    if (!called || met.includes(called)) return null
    const made = ast.program.body.map((one) => one.declaration ?? one).find((one) => /^TS(Interface|TypeAlias)Declaration$/.test(one.type) && one.id.name === called)
    return made?.type === 'TSInterfaceDeclaration' ? { node: made.body, members: made.body.body } : made ? listIn(made.typeAnnotation, [...met, called]) : null
  }
  const list = listIn(type)
  if (!list) {
    const isOne = /^TS(TypeReference|TypeLiteral|IntersectionType)$/.test(type.type)
    if (!isOne) s.appendLeft(type.start, '(')
    return s.appendLeft(type.end, `${isOne ? '' : ')'} & { ${MEMBER} }`)
  }
  const { node, members } = list
  const last = members.at(-1)
  if (!last) return s.overwrite(node.start, node.end, `{ ${MEMBER} }`)
  const sign = code[last.end - 1].match(/[;,]/)?.[0] ?? ''
  // A word about the last one stays with it.
  const at = last.end + code.slice(last.end, node.end - 1).trimEnd().length
  const gap = spaceBefore(code, last.start)
  if (!sign) s.appendLeft(last.end, gap.includes('\n') ? '' : (code[members.at(-2)?.end - 1]?.match(/[;,]/)?.[0] ?? ';'))
  s.appendLeft(at, `${gap || ' '}${MEMBER}${sign}`)
}

/** Puts what a component is given to wear on one of its blocks, beside the classes that this one has. */
function wear(s, mod, el, given, join) {
  const attr = attrNode(el, 'className')
  const by = classBy(el, mod)
  if (by) return s.appendLeft(by.at, `${by.gap}className={${join ? `${join}(${by.given}, ${given})` : `\`\${${by.given}} \${${given}}\``}}`)
  if (!attr?.value) return putAttr(s, mod, el, `className={${given}}`)
  const { code } = mod
  const value = attr.value.type === 'JSXExpressionContainer' ? attr.value.expression : attr.value
  const text = code.slice(value.start, value.end)
  const words = value.type === 'StringLiteral' ? value.value : null
  if (value.type === 'CallExpression' && JOIN.test(value.callee.name) && value.arguments.length) return s.appendLeft(value.arguments.at(-1).end, `, ${given}`)
  if (value.type === 'TemplateLiteral') return s.appendLeft(value.end - 1, `${/\s`$/.test(text) ? '' : ' '}\${${given}}`)
  const list = value.type === 'CallExpression' && value.callee.property?.name === 'join' && code.slice(value.start, value.end).match(/^\[[\s\S]*\]\.filter\(Boolean\)/) ? value.callee.object.callee.object : null
  if (list?.elements?.length) return s.appendLeft(list.elements.at(-1).end, `, ${given}`)
  const both = join ? `${join}(${words === null ? text : JSON.stringify(words)}, ${given})` : words === null ? `[${text}, ${given}].filter(Boolean).join(" ")` : `\`${words} \${${given}}\``
  s.overwrite(attr.value.start, attr.value.end, `{${both}}`)
}
