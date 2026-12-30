// Tools that Angular works with, and what they have to know of the drafts. The one that puts the code together looks at the disk by itself, and has
// to be told of files that are only in the drafts, the one that waits for changes of those that nobody has saved, and the one that says whether a
// page can take them in as it is of the sheets that they are painted with. What makes the pages has something to learn too, see making.js.
import fs from 'node:fs'
import Module from 'node:module'
import path from 'node:path'
import { isMainThread } from 'node:worker_threads'
import { addedAt, changedAt } from '../copies.js'
import { resolver } from '../resolve.js'
import { isBorn, isGiven, isSheet, placeOf, sheets } from './files.js'
import { leaving } from './making.js'

const { root } = JSON.parse(process.env.TASWEER_SITE)
const ASIDE = path.join(root, '.tasweer') + path.sep
const beside = (file) => [addedAt(file), changedAt(file)].map((at) => path.join(root, at)).some((at) => fs.existsSync(at))

const resolve = resolver(root, { isThere: isBorn, names: () => ({}) })
/** Whether there are such files at all: most of the time there is none, and thousands of names to look at. */
let hasBorn = false
const look = () => {
  const dir = path.join(root, addedAt(''))
  hasBorn = fs.existsSync(dir) && fs.readdirSync(dir).length > 0
}
/** What esbuild would read by itself. The rest comes from Angular, and that has asked Node. */
const PLAIN = /\.(json|txt|md|svg|png|jpe?g|gif|webp|avif|ico|woff2?)$/i

/** @type {import('esbuild').Plugin} */
const drafts = {
  name: 'tasweer',
  setup(build) {
    look()
    build.onResolve({ filter: /./ }, async ({ path: source, importer, resolveDir, kind, namespace, pluginData }) => {
      if (!hasBorn || !resolveDir) return undefined
      // The sheet of a component is put together by itself, and is where that begins.
      const full = kind === 'entry-point' ? path.resolve(resolveDir, source) : resolve(source, placeOf(importer) ? importer : path.join(resolveDir, 'index.ts'))
      if (full && isBorn(full)) return { path: full }
      if (!isBorn(resolveDir)) return undefined
      // Nothing is found from a folder that is not there, not even a package.
      let dir = resolveDir
      while (isBorn(dir)) dir = path.dirname(dir)
      const found = await build.resolve(source.startsWith('.') ? `./${path.relative(dir, path.resolve(resolveDir, source)).split(path.sep).join('/')}` : source, { importer, resolveDir: dir, kind, namespace, pluginData })
      return found.errors.length ? { errors: found.errors, warnings: found.warnings } : found
    })
    build.onLoad({ filter: PLAIN, namespace: 'file' }, async ({ path: full }) => {
      const file = placeOf(full)
      if (!file || !beside(file)) return undefined
      const end = path.extname(full).toLowerCase()
      return { contents: await fs.promises.readFile(full), loader: build.initialOptions.loader?.[end] ?? (end === '.json' ? 'json' : end === '.txt' ? 'text' : 'file'), watchFiles: [full] }
    })
  },
}

/** Those who wait for changes, and changes that nobody has waited for yet. */
const waiting = new Set()
const early = new Set()
/** The number of the last changes that have come from us, and of the last ones that Angular has taken. */
let told = 0
export let taken = 0

/** Whether there is somebody to be told of drafts at all. */
export const isHeard = () => waiting.size > 0

/** Puts the changes that we know of among those that a watcher of Angular tells of. */
function withOurs(watcher, Changes) {
  const { next } = watcher
  const ours = { files: new Set(early), wake() {} }
  early.clear()
  waiting.add(ours)
  let coming = null
  watcher.next = async () => {
    for (;;) {
      coming ??= next.call(watcher)
      if (!ours.files.size) await Promise.race([coming, new Promise((done) => (ours.wake = done))])
      let changes = new Changes()
      if (!ours.files.size) {
        const { done, value } = await coming
        coming = null
        if (done || !value) return { done: true, value }
        changes = value
        // What we have put beside the site we tell of ourselves.
        for (const some of [changes.added, changes.modified, changes.removed]) for (const file of some) if (path.resolve(file).startsWith(ASIDE)) some.delete(file)
      }
      for (const file of ours.files) changes.modified.add(file)
      ours.files.clear()
      taken = told
      if (changes.all.length) return { done: false, value: changes }
    }
  }
  return watcher
}

const load = Module._load
const known = new WeakMap()
/** The same module with something else in it. Others may have it already. */
const instead = (made, change) => {
  if (!known.has(made)) known.set(made, Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(made), ...Object.fromEntries(Object.entries(change).map(([name, value]) => [name, { value, enumerable: true, configurable: true }])) }))
  return known.get(made)
}
Module._load = function (name) {
  const made = load.apply(this, arguments)
  if (/(^|\/)hmr-candidates(\.js)?$/.test(name) && made.collectHmrCandidates) return instead(made, { collectHmrCandidates: (changed, program, stale) => made.collectHmrCandidates(ofComponents(changed, program, stale), program, stale) })
  if (!isMainThread) return made
  if (/(^|\/)middlewares(\/index(\.js)?)?$/.test(name) && made.createAngularSsrInternalMiddleware) return instead(made, leaving(made))
  if (name === 'esbuild' && made.context) {
    const withDrafts = (make) => (options) => make({ ...options, plugins: [drafts, ...(options.plugins ?? [])] })
    return instead(made, { context: withDrafts(made.context), build: withDrafts(made.build) })
  }
  if (!/(^|\/)watcher(\.js)?$/.test(name) || typeof made?.ChangedFiles !== 'function') return made
  const heard = (make) => (options) => {
    const watcher = make(options)
    return watcher.then ? watcher.then((one) => withOurs(one, made.ChangedFiles)) : withOurs(watcher, made.ChangedFiles)
  }
  return instead(made, Object.fromEntries(['setupWatcher', 'createWatcher'].filter((key) => key in made).map((key) => [key, heard(made[key])])))
}

/** For a file that no component is made of Angular loads the page anew. Not all are worth it: a sheet of the whole site the page takes in by itself, and what goes out as it is concerns no code. */
function ofComponents(changed, { compiler }, stale) {
  const isPart = (file) => stale?.has(file) || compiler.getComponentsWithTemplateFile(file).size || compiler.getComponentsWithStyleFile(file).size
  return new Set([...changed].filter((file) => (!isSheet(file) && !isGiven(placeOf(file) ?? '')) || isPart(file)))
}

/** @param {string[]} files those of the project that the page is to get anew */
function change(files, hasClasses) {
  look()
  const all = [...files, ...(hasClasses ? sheets : [])].map((file) => path.join(root, file))
  if (!waiting.size) for (const file of all) early.add(file)
  for (const one of waiting) {
    for (const file of all) one.files.add(file)
    one.wake()
  }
}
if (isMainThread) {
  process.on('message', ({ changed, classes, turn }) => {
    if (!changed) return
    told = turn
    change(changed, classes)
  })
}
