// Settings of a block that the code chooses by what the data says: `variant={TONE[status]}`, `tone={isLate ? 'danger' : 'info'}`.
// Each string that such a setting may come to is written somewhere, and can be another one there.
import { madeAround } from './names.js'
import { bare, children, isMember, keyOf } from './nodes.js'
import { attributeOf, constantsIn, isFunction, partsOf, reachOf, saidBy, stringOf } from './paints.js'
import { finder, homeOf } from './settings.js'

const DEEP = 14

/** What the code compares with to come here: `status === 'paid'`, or one of several. */
function casesOf(test) {
  const node = bare(test)
  if (node?.type === 'LogicalExpression' && node.operator === '||') return [node.left, node.right].flatMap(casesOf)
  if (node?.type !== 'BinaryExpression' || !/^={2,3}$/.test(node.operator)) return []
  return [node.left, node.right].flatMap((side) => stringOf(bare(side)) ?? [])
}

/** What a function gives back, in the order of the code, each with what it is given back for. */
function givenFor(fn) {
  const all = []
  const visit = (node, at) => {
    if (node.type === 'ReturnStatement') return void (node.argument && all.push(at))
    if (isFunction(node)) return
    if (node.type === 'IfStatement') {
      const cases = casesOf(node.test)
      visit(node.consequent, cases.length ? cases : at)
      return void (node.alternate && visit(node.alternate, at))
    }
    if (node.type === 'SwitchStatement') {
      let waiting = []
      for (const { test, consequent } of node.cases) {
        waiting.push(...(test ? [stringOf(bare(test))].filter((one) => one !== null) : []))
        for (const line of consequent) visit(line, waiting.length ? waiting : at)
        if (consequent.length) waiting = []
      }
      return
    }
    for (const child of children(node)) visit(child, at)
  }
  if (fn.body.type !== 'BlockStatement') return [[]]
  visit(fn.body, [])
  return all
}

/**
 * Every string that a setting may come to, with the place where it is written.
 * @typedef {import('./paints.js').Place & { value: string, at: string[], uses?: number, shared?: true }} Outcome `at` is what the code tells the case by: the name in a table, or what something is compared with. For `uses` and `shared` see `reachOf`
 * @param {{ file: string, code: string, ast: object, elements: Map<string, object> }} mod
 * @param {(source: string, file: string) => Promise<{ file: string, ast: object, code: string } | null>} read what a file takes something from
 * @returns {Promise<Outcome[]>}
 */
export async function outcomesOf({ file, code, ast, elements }, id, name, read) {
  const codes = new Map([[file, code]])
  const find = finder(async (source, from) => {
    const found = await read(source, from)
    if (found?.file && !codes.has(found.file)) codes.set(found.file, found.code)
    return found
  })

  /** What a name stands for, and the way to that. Null when only the page that runs knows. */
  async function meant(node, home) {
    const around = madeAround(home.ast, node, true)
    const found = around.has(node.name) ? { node: around.get(node.name), home } : (constantOf(home, node.name) ?? (await find('values', node.name, home)))
    const way = found?.node && constantsIn(found.home.ast).find((one) => one.node === found.node)?.way
    return way ? { ...found, place: { file: found.home.file, way } } : null
  }
  /** One that the file takes out of something at its top. */
  const constantOf = (home, name) => {
    const own = constantsIn(home.ast).find(({ way, node }) => way.length === 1 && way[0] === name && isMember(node))
    return own ? { node: own.node, home } : null
  }

  /** Every piece of code that another one may turn out to be. */
  async function ends(expression, home, place, at = [], deep = 0) {
    const node = bare(expression)
    if (!node || deep > DEEP) return []
    const all = async (some) => (await Promise.all(some)).flat()
    const go = ([step, part], cases = at) => ends(part, home, { ...place, way: [...place.way, step] }, cases, deep + 1)
    if (node.type === 'ConditionalExpression') {
      const [yes, no] = partsOf(node)
      const cases = casesOf(node.test)
      return all([go(yes, cases.length ? cases : at), go(no)])
    }
    if (node.type === 'LogicalExpression') return all(partsOf(node).map((part) => go(part)))
    if (node.type === 'Identifier') {
      const found = await meant(node, home)
      return found ? ends(found.node, found.home, found.place, at, deep + 1) : []
    }
    if (isMember(node)) {
      const key = keyOf(node)
      return all((await go(partsOf(node)[0])).map(async (holder) => {
        if (!/^(Object|Array)Expression$/.test(holder.node.type)) return []
        const parts = partsOf(holder.node).filter(([step]) => key === null || step === key)
        return all(parts.map(([step, part]) => ends(part, holder.home, { ...holder.place, way: [...holder.place.way, step] }, key === null ? [step] : holder.at, deep + 1)))
      }))
    }
    if (node.type === 'CallExpression') {
      const [kept] = partsOf(node)
      if (kept) return go(kept)
      const made = node.callee.type === 'Identifier' ? await meant(node.callee, home) : null
      return isFunction(bare(made?.node)) ? ends(made.node, made.home, made.place, at, deep + 1) : []
    }
    // One that is called stands for what it gives back.
    if (isFunction(node)) {
      const cases = givenFor(node)
      return all(partsOf(node).map((part, i) => go(part, cases[i]?.length ? cases[i] : at)))
    }
    return [{ node, home, place, at }]
  }

  const said = saidBy(attributeOf(elements.get(id), name))
  const found = said ? await ends(said, homeOf({ file, ast }), { file, id, way: [name] }) : []
  const seen = new Set()
  return found.flatMap(({ node, home, place, at }) => {
    const value = stringOf(node)
    const key = JSON.stringify(place)
    if (value === null || seen.has(key)) return []
    seen.add(key)
    return [{ ...place, was: codes.get(home.file).slice(node.start, node.end), value, at, ...reachOf({ file, ast }, place) }]
  })
}
