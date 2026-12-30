// What the code of a site asks for on the server. In the browser the scripts of the editor see to it that a page is shown empty, failing or
// waiting, or with the data of another server. A page that a framework makes on its server gets most of its data before that.
import { AsyncLocalStorage } from 'node:async_hooks'
import { fetchAs, TOLD, toldIn } from './answers.js'

/** @type {AsyncLocalStorage<import('./answers.js').About>} */
export const asked = new AsyncLocalStorage()

/** Answers a request with all that is known of its page. */
export function within(req, res, run) {
  const said = req.headers[TOLD]
  if (said === undefined) return run()
  delete req.headers[TOLD]
  const gone = new AbortController()
  // By this name Next knows that nobody waits any more, and says nothing of it.
  res.on('close', () => gone.abort(new DOMException('Страницу больше никто не ждёт.', 'AbortError')))
  return asked.run({ ...toldIn(said), gone: gone.signal }, run)
}

/**
 * Stands before whatever the code asks others with. A framework puts its own way around it, so this has to be there first.
 * @param {Parameters<typeof fetchAs>[2]} say
 */
export function standBefore(say) {
  // Asked by what is laid around the pages of Next, see next/stage.js.
  globalThis.tasweerStaged = () => Boolean(asked.getStore()?.stage)
  globalThis.fetch = fetchAs(globalThis.fetch, () => asked.getStore(), say)
}
