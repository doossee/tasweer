// Metro tells pages what has changed in their code, and counts on a page that comes before the work and stays until it is over. With the editor several of
// them show one bundle, and they come and go while edits are made. Metro loses count then, and a page would go on with what it had.
import { AsyncLocalStorage } from 'node:async_hooks'

/** Stands at the end of an address that a page wants to hear about, with the name of what it has got from there. */
export const HAS = '&tasweer.has='
/** The header in which Metro says that name, and the one that a page can read. Each change of a bundle gives it another. */
const NAME = 'x-metro-delta-id'
export const named = (headers) => (headers[NAME] ? { ...headers, 'server-timing': `tasweer;desc="${headers[NAME]}"` } : headers)
/** So many changes of a bundle are kept for those who are late. */
const KEPT = 300

/**
 * Makes each page hear of every change since what it has got, whoever else has asked for its bundle in the meantime.
 * @param {Function} Server the class that tells the pages. Those that show one bundle are a group, and it goes by the name of what they have
 * @param {Function} Bundles the class that brings the bundles up to date. What has changed it hands out once, to whoever asks first
 */
export function tellAll(Server, Bundles) {
  /** What has changed in a bundle and what its name was before and after that, by its graph. */
  const logs = new WeakMap()
  const logOf = (graph) => logs.get(graph) ?? logs.set(graph, []).get(graph)
  /** The last of that which a group has heard of. */
  const heard = new WeakMap()
  /** For whom a bundle is brought up to date. Nothing is there when somebody loads it. */
  const asking = new AsyncLocalStorage()
  /** Who takes care of the pages of these bundles. */
  const servers = new WeakMap()

  /** Those who come or leave take turns, and wait for the news that are on their way. */
  const doors = new WeakMap()
  const doorOf = (server) => doors.get(server) ?? doors.set(server, { last: Promise.resolve(), news: new Set() }).get(server)
  const inTurn = (server, act) => {
    const door = doorOf(server)
    const turn = door.last.then(() => Promise.allSettled(door.news)).then(act)
    door.last = turn.then(() => {}, () => {})
    return turn
  }

  const { updateGraph } = Bundles.prototype
  Bundles.prototype.updateGraph = async function (from, ...rest) {
    const { delta } = await updateGraph.call(this, from, ...rest)
    // Whoever has been quicker may have given it another name.
    const revision = (await this.getRevisionByGraphId(from.graphId)) ?? from
    const { graph } = revision
    const log = logOf(graph)
    if (delta.added.size || delta.modified.size || delta.deleted.size) log.push({ from: from.id, to: revision.id, added: [...delta.added.keys()], modified: [...delta.modified.keys()] })
    if (log.length > KEPT) log.shift()
    const groups = servers.get(this)?._clientGroups
    const group = groups?.get(from.id)
    if (group && revision.id !== from.id) {
      for (const client of group.clients) client.revisionIds = client.revisionIds.map((id) => (id === from.id ? revision.id : id))
      groups.delete(from.id)
      groups.set((group.revisionId = revision.id), group)
    }
    const asks = asking.getStore()
    if (!asks) return { revision, delta }

    const sinceName = (name) => log.findLastIndex(({ to }) => to === name) + 1 || (log[0]?.from === name ? 0 : log.length)
    const since = Math.min(sinceName(asks.has), heard.has(asks.group) ? log.indexOf(heard.get(asks.group)) + 1 : log.length)
    heard.set(asks.group, log.at(-1))
    const news = { ...delta, added: new Map(delta.added), modified: new Map(delta.modified) }
    for (const one of log.slice(since)) {
      for (const kind of ['added', 'modified']) {
        for (const file of one[kind]) if (graph.dependencies.has(file) && !news.added.has(file) && !news.modified.has(file)) news[kind].set(file, graph.dependencies.get(file))
      }
    }
    return { revision, delta: news }
  }

  const { _registerEntryPoint: register, _handleFileChange: tell } = Server.prototype
  Server.prototype._registerEntryPoint = function (client, address, ...rest) {
    if (!doors.has(this)) {
      servers.set(this._bundler, this)
      const { onClientDisconnect: leave } = this
      this.onClientDisconnect = (client) => inTurn(this, () => leave.call(this, client))
    }
    const [own, has] = address.split(HAS)
    return inTurn(this, () => asking.run({ has }, () => register.call(this, client, own, ...rest)))
  }
  Server.prototype._handleFileChange = async function (group, options, ...rest) {
    const act = (has) => asking.run({ has, group }, () => tell.call(this, group, options, ...rest))
    // It is the turn of the one who has come.
    if (options.isInitialUpdate) return act(asking.getStore()?.has)
    const door = doorOf(this)
    for (let last; last !== door.last; ) await (last = door.last)
    // All its pages may have left by now.
    if (this._clientGroups.get(group.revisionId) !== group) return
    const news = act()
    door.news.add(news)
    try {
      await news
    } finally {
      door.news.delete(news)
    }
  }
}
