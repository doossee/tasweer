// Goes along with the code of a site that does not run in this process. One for Cloudflare runs in a place like the one where it is going to
// live. What it asks for there is answered the way it is here, see ../asked.js, and each page brings along what is wanted of it.
import { fetchAs, TOLD, toldIn } from '../answers.js'

/** Not every such place knows of it. Without it all that is asked for belongs to the last page. */
const { AsyncLocalStorage } = await import('node:async_hooks').catch(() => ({}))
let last = null
const asked = AsyncLocalStorage ? new AsyncLocalStorage() : { getStore: () => last, run: (about, make) => ((last = about), make()) }

/** This file may be read again, and what is around it stays. */
const own = (globalThis.tasweerFetch ??= globalThis.fetch)
/** The page may be done as soon as this is answered, and by then it has to be known there. */
const tell = (news) => {
  const { id, heard } = asked.getStore()
  return own(heard, { method: 'POST', body: JSON.stringify({ ...news, id }) }).catch(() => {})
}
globalThis.fetch = fetchAs(own, () => asked.getStore(), tell)

function answer(request, make) {
  const said = request.headers.get(TOLD)
  if (said === null) return asked.run(null, () => make(request))
  const headers = new Headers(request.headers)
  headers.delete(TOLD)
  return asked.run(toldIn(said), () => make(new Request(request, { headers })))
}

/** What answers for the site there: a class, or an object that may do more than this. */
export const ours = (entry) => {
  if (typeof entry === 'function')
    return class extends entry {
      fetch(request) {
        return answer(request, (one) => super.fetch(one))
      }
    }
  return entry.fetch ? Object.create(entry, { fetch: { value: (request, ...rest) => answer(request, (one) => entry.fetch(one, ...rest)) } }) : entry
}
