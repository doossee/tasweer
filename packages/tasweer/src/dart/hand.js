// An edit may ask for the context in a function that has none: `Widget _title() => Text('a', style: Theme.of(context)…)`. The function is told it then, and all who call it hand theirs on.
import { EditError } from '../errors.js'
import { indentAt } from '../layout.js'
import { askingIn, hearersOf } from './context.js'
import { librariesNow } from './module.js'
import { insert, rowOf } from './rows.js'

/** What need not be told by its place stands in brackets of its own, `[int? count]`. */
const isInBrackets = (code, params, { named, optional, start }) => named || (optional && code.slice(params.start, start).includes('['))

/**
 * @param {import('magic-string').default} s
 * @param {object} mod the file with the edit
 * @param {object} before the file as it was
 */
export function handContext(s, mod, before) {
  if (mod.code === before.code || !/\bcontext\b/.test(mod.code)) return
  const asking = askingIn(mod.ast)
  if (!asking.size) return
  // Where the code has asked for it before, its class has it from one that it is made of.
  const old = askingIn(before.ast)
  const { libraries, nowIn, isTested } = librariesNow()
  const all = new Map()
  for (const [key, way] of asking) {
    if (old.has(key)) continue
    const hearers = hearersOf({ way, scope: mod.unit, libraries, codeOf: (unit) => (nowIn?.(unit) ?? unit).code })
    if (!hearers || [...hearers.keys()].some(({ name }) => !name.startsWith('_') && isTested?.(name))) throw new EditError('Эту часть экрана собирает отдельная функция, и темы приложения она не знает. Попросите Claude.')
    for (const [fn, calls] of hearers) all.set(fn, calls)
  }
  for (const [{ params }, calls] of all) {
    const placed = params.list.filter((param) => !isInBrackets(mod.code, params, param))
    if (placed.length) insert(s, mod, { open: params.start, end: params.end, items: placed }, 0, 'BuildContext context')
    else {
      const [first] = params.list
      const isTall = first && /\n/.test(mod.code.slice(params.start, first.start))
      s.appendLeft(params.start + 1, `${isTall ? `\n${indentAt(mod.code, first.start)}` : ''}BuildContext context${first ? ', ' : ''}`)
    }
    for (const { call, name } of calls) insert(s, mod, rowOf(call.args), 0, name)
  }
}
