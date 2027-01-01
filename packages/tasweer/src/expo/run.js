// Expo itself, in a process of its own. Metro makes the code of the pages for it, and asks us for every file of the project before it makes anything
// of it: it gets the file with our marks, and with the drafts. Nothing of that is written into the project.
import { createRequire } from 'node:module'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import { resolver } from '../resolve.js'
import { ENDS } from '../native/files.js'
import { tellAll } from './news.js'

const { root, port } = JSON.parse(process.env.TASWEER_SITE)
const need = createRequire(path.join(root, 'package.json'))
const say = (message) => process.send?.(message)
// Nobody could stop it any more.
process.on('disconnect', () => process.exit())

const tryTo = (find) => {
  try {
    return find()
  } catch {
    return null
  }
}
/** What Expo works with are packages of its own. The project may have another Metro beside that. */
const expo = createRequire(need.resolve('expo/package.json'))
const cli = createRequire(expo.resolve('@expo/cli'))
/** Since 54 it comes in a package that Expo has put around it. */
const around = tryTo(() => createRequire(cli.resolve('@expo/metro/package.json')))
const metro = path.dirname(tryTo(() => around.resolve('metro/package.json')) ?? cli.resolve('metro/package.json'))
const partOf = (name) => {
  const made = need(path.join(metro, 'src', name))
  return made.default ?? made
}

const posix = (file) => file.split(path.sep).join('/')
/** The name that a file has in the project. Null for one of a package, and for what somebody has made. */
const nameOf = (full) => {
  const file = path.isAbsolute(full) ? posix(path.relative(root, full)) : ''
  return !file || file.startsWith('../') || path.isAbsolute(file) || /(^|\/)(node_modules|\.[^/]+)\//.test(file) ? null : file
}

/** Questions that our server has not answered yet, by their numbers. */
const asked = new Map()
let count = 0
/** What the page is to get in the place of a file. Null for the file as it is. */
const codeOf = (file) => new Promise((done) => {
  asked.set(++count, done)
  say({ wants: { id: count, file } })
})

/** Files that only the drafts have, and pictures that take the place of others, each with the place that it lies at. */
let born = new Set()
let drawn = new Map()
/** The maps of all files that Metro works with. */
const graphs = new Set()
/** The editor writes its notes into a folder of the project at each edit, and those are no news for the app. */
const isNote = ({ changes, rootDir, eventsQueue = [] }) => {
  const files = changes ? ['addedFiles', 'modifiedFiles', 'removedFiles'].flatMap((kind) => [...(changes[kind] ?? [])].map(([file]) => path.resolve(rootDir, file))) : eventsQueue.map(({ filePath }) => filePath)
  return files.length > 0 && files.every((file) => file.startsWith(path.join(root, '.tasweer') + path.sep))
}
function join(graph) {
  if (!graph || graphs.has(graph)) return
  graphs.add(graph)
  const watcher = graph.getWatcher()
  const { emit } = watcher
  watcher.emit = (what, ...about) => (what === 'change' && isNote(about[0]) ? true : emit.call(watcher, what, ...about))
}

/** Tells Metro that these files are others now, as the system does when somebody has saved them. */
function tell(files) {
  const stat = { isSymlink: false, modifiedTime: Date.now(), size: 0, type: 'f' }
  const own = files.map((file) => file.split('/').join(path.sep))
  const news = {
    logger: null, rootDir: root, timestamp: Date.now(),
    changes: { addedFiles: new Map(), modifiedFiles: new Map(own.map((file) => [file, stat])), removedFiles: new Map() },
    // Before 0.84 it was a list.
    eventsQueue: own.map((file) => ({ type: 'change', filePath: path.join(root, file), metadata: stat })),
  }
  for (const graph of graphs) graph.getWatcher().emit('change', news)
}
process.on('message', ({ code, changed, added }) => {
  if (code) {
    asked.get(code.id)?.(code.text)
    asked.delete(code.id)
  }
  if (added) [born, drawn] = [new Set(added.born), new Map(added.drawn)]
  if (changed) tell(changed)
})

const Bundler = partOf('Bundler.js')
const { transformFile } = Bundler.prototype
Bundler.prototype.transformFile = async function (full, options, given) {
  join(this._depGraph)
  const file = given || options.type === 'asset' ? null : nameOf(full)
  const text = file && (await codeOf(file))
  return transformFile.call(this, full, options, typeof text === 'string' ? Buffer.from(text) : given)
}

const resolve = resolver(root, { isThere: (file) => born.has(posix(path.relative(root, file))), ends: ENDS })
const Graph = partOf('node-haste/DependencyGraph.js')
const { resolveDependency } = Graph.prototype
Graph.prototype.resolveDependency = function (from, dependency, ...rest) {
  join(this)
  // In older ones it was the name alone.
  const name = dependency?.name ?? dependency
  const to = (born.size || drawn.size) && nameOf(from) !== null && /^(\.|@|~|#|[\w-]+\/)/.test(name) ? resolve(name, from) : null
  const file = to && nameOf(to)
  if (file && drawn.has(file)) return { type: 'assetFiles', filePaths: [path.join(root, drawn.get(file))] }
  if (file && born.has(file)) return { type: 'sourceFile', filePath: to }
  return resolveDependency.call(this, from, dependency, ...rest)
}

tellAll(partOf('HmrServer.js'), partOf('IncrementalBundler.js'))

/** It is only for us who stand in front of it, so it gets a place of its own. All that it tells others of itself is the one that we stand at. */
const { listen } = net.Server.prototype
net.Server.prototype.listen = function (...given) {
  const wanted = given[0] && typeof given[0] === 'object' ? given[0].port : given[0]
  if (Number(wanted) !== port) return listen.apply(this, given)
  if (this instanceof http.Server) this.once('listening', () => say({ ready: this.address().port }))
  return listen.call(this, { port: 0, host: '127.0.0.1' }, ...given.filter((one) => typeof one === 'function').slice(-1))
}

const fail = (error) => {
  console.error(error)
  if (process.send) process.send({ failed: String(error?.message ?? error) }, () => process.exit(1))
  else process.exit(1)
}
/** The folder with the pages: each file in it is one. Which one it is has changed between the versions, so Expo says it itself. */
const routesIn = (exp) => {
  if (!tryTo(() => need.resolve('expo-router/package.json'))) return null
  const { getRouterDirectoryModuleIdWithManifest: find } = need(path.join(path.dirname(expo.resolve('@expo/cli/package.json')), 'build/src/start/server/metro/router.js'))
  return posix(path.relative(root, path.resolve(root, find(root, exp))))
}
try {
  const { exp } = expo('@expo/config').getConfig(root, { skipSDKVersionRequirement: true })
  say({ config: { bundler: exp.web?.bundler ?? null, routes: routesIn(exp) } })
  process.argv = [process.argv[0], 'expo', 'start', '--port', String(port)]
  expo('@expo/cli')
} catch (error) {
  fail(error)
}
