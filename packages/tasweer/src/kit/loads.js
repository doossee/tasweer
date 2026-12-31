// What the pages of SvelteKit get their data by: the `load` of a file beside them. It may ask a database as well as another server, so a page
// that is to be shown empty, failing or waiting has the state laid around the whole of it, and not only around `fetch`.
import { asked } from '../asked.js'
import { isFrom, routeIn } from '../answers.js'
import { FAILED, rulesOf } from '../states.js'
import { partsOf } from './routes.js'

const BRINGS = /^(?:(.*)\/)?\+(page|layout)(?:\.server)?\.[cm]?[jt]s$/
const LANGUAGE = /^:(lang|language|locale|lng|i18n)$/i
const LAY = '(globalThis.tasweerLoad ?? ((load) => load))'

/**
 * Whether a state of the page means the data that this file brings. What the outermost frames bring are the visitor and the menus: without
 * them there would be another page. Null for a file that brings none.
 * @param {string} file its place in the folder of the routes
 */
export function isMeant(file) {
  const [all, folder = '', kind] = file.match(BRINGS) ?? []
  return all === undefined ? null : kind === 'page' || partsOf(folder).some((part) => !LANGUAGE.test(part))
}

/** Lets a state be laid around the `load` that a file gives. */
export function layAround(s, { ast, code }, isIts) {
  const add = (made) => s.append(`\nconst tsvLaid = ${LAY}(${made}, ${isIts})\nexport { tsvLaid as load }\n`)
  for (const node of ast.program.body) {
    if (node.type !== 'ExportNamedDeclaration' || node.exportKind === 'type') continue
    const { declaration, source } = node
    if (declaration?.type === 'FunctionDeclaration' && declaration.id.name === 'load') {
      s.remove(node.start, declaration.start)
      add('load')
    }
    for (const { id, init } of declaration?.declarations ?? []) {
      if (id.name !== 'load' || !init) continue
      s.appendLeft(init.start, `${LAY}(`)
      s.prependRight(init.end, `, ${isIts})`)
    }
    for (const one of node.specifiers) {
      if (one.exported?.name !== 'load' || one.exportKind === 'type') continue
      const own = one.local.name
      // Kit allows a file to give more only by names like this one.
      s.overwrite(one.start, one.end, `${own} as _tsvOwn`)
      if (source) s.append(`\nimport { ${own} as tsvOwn } from ${code.slice(source.start, source.end)}`)
      add(source ? 'tsvOwn' : own)
    }
  }
}

/**
 * The one who lays it. It runs in the page as well as on the server, so it may use nothing from this file.
 * @param {(isIts: boolean, run: (told: { wanted: string, caught: number, waited?: boolean } | null) => Promise<unknown>) => Promise<unknown>} side
 *   what is asked for now, on this side: `wanted` is the state, `caught` counts what it has met, and `waited` tells that there is nothing to see of a wait
 */
export function layerOf(side, at, failed, rulesOf) {
  const isPlain = (value) => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))
  /** What a page does not wait for stays on its way. */
  const hold = (value, told) => {
    if (typeof value?.then === 'function') {
      value.then(() => {}, () => {})
      told.caught++
      return new Promise(() => {})
    }
    if (Array.isArray(value)) return value.map((one) => hold(one, told))
    return isPlain(value) ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, hold(one, told)])) : value
  }
  /** Kit hands out an answer that watches what is taken from it, and it may even forbid to ask what kind of answer that is. So only what comes out of it is another. */
  const emptied = (answer, rules) => {
    if (!answer.ok) return answer
    const its = { json: async () => rules.empty(await answer.json()), text: async () => rules.emptyText(await answer.text()), clone: () => emptied(answer.clone(), rules) }
    return new Proxy(answer, {
      get(all, name) {
        const value = Object.hasOwn(its, name) ? its[name] : Reflect.get(all, name, all)
        return typeof value === 'function' ? value.bind(all) : value
      },
    })
  }
  /** Kit answers by itself what a site asks of itself, so nobody else hears of that. */
  const ask = async (told, own, input, init) => {
    const request = input instanceof Request ? input : null
    const url = new URL(request ? request.url : input, at())
    const rules = told.wanted === 'loading' ? null : rulesOf(told.wanted)
    if (!rules || url.origin !== new URL(at()).origin || !rules.concerns(url, init?.method ?? request?.method)) return own(input, init)
    told.caught++
    if (told.wanted === 'error') return new Response(JSON.stringify(failed), { status: 500, headers: { 'content-type': 'application/json' } })
    return emptied(await own(input, init), rules)
  }
  return (load, isIts) => (event) =>
    side(isIts, async (told) => {
      if (!told) return load(event)
      const { caught } = told
      const found = await load(new Proxy(event, { get: (all, name) => (name === 'fetch' ? (...given) => ask(told, all.fetch, ...given) : all[name]) }))
      if (told.wanted === 'loading') {
        const waiting = hold(found, told)
        // What the page does wait for has no look of its own: nobody sees a page before it is there.
        if (told.caught === caught) told.waited = true
        return waiting
      }
      if (told.wanted === 'empty') return told.caught++, rulesOf('empty').empty(found)
      // Whoever has asked for nothing by `fetch` has got it in another way, and that one fails too.
      if (told.wanted === 'error' && told.caught === caught) {
        told.caught++
        throw new Error(failed.message)
      }
      return found
    })
}

/** The same in the page. */
function inPage(layerOf, failed, rulesOf) {
  const seen = window.tasweerState
  if (seen) globalThis.tasweerLoad = layerOf((isIts, run) => run(isIts ? Object.assign(seen, { wanted: seen.state }) : null), () => location.href, failed, rulesOf)
}
export const loads = `(${inPage})(${layerOf}, ${JSON.stringify(FAILED)}, ${rulesOf})`

/** And on the server, where each request may be another page. */
export function layHere() {
  const side = async (isIts, run) => {
    const about = asked.getStore()
    const wanted = isIts ? about?.wanted : null
    if (!wanted) return run(null)
    // While it waits the page itself is to come: only what it does not wait for stays on its way.
    const told = { ...about, state: wanted === 'loading' ? null : wanted, caught: 0 }
    return asked.run(told, () => run(told)).finally(() => {
      about.caught += told.caught
      about.waited ||= told.waited
    })
  }
  globalThis.tasweerLoad = layerOf(side, () => asked.getStore().at, FAILED, rulesOf)
  // What a site asks of itself never leaves Kit, though the data may have to come from another server now.
  globalThis.tasweerAsk = (own) => (input, init) => {
    const { source, at, base, cookie } = asked.getStore() ?? {}
    const request = input instanceof Request ? input : null
    const url = source && new URL(request ? request.url : input, at)
    if (!url || url.origin !== new URL(at).origin || !isFrom(source, routeIn(base, url.pathname))) return own(input, init)
    const headers = new Headers(init?.headers ?? request?.headers)
    if (cookie && !headers.has('cookie')) headers.set('cookie', cookie)
    return fetch(request ?? url, { ...init, headers })
  }
}

/** Lets it be laid there. */
export const layAsk = (code) => code.replace(/\bexport function create_fetch\(/, 'export const create_fetch = (told) => (globalThis.tasweerAsk ?? ((own) => own))(tsvFetch(told))\nfunction tsvFetch(')
