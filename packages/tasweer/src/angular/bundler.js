// What esbuild, which puts the code of a site on Angular together, has to know of the drafts. It is a program of its own and looks at the disk by
// itself, so it is told of the files that are only in the drafts, and gets the text of those that nobody else reads for it.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { deserialize, serialize } from 'node:v8'
import { addedAt, changedAt } from '../copies.js'
import { resolver } from '../resolve.js'
import { isBorn, isBornFile, placeOf } from './files.js'

const { root, configs } = JSON.parse(process.env.TASWEER_SITE)
const beside = (file) => [addedAt(file), changedAt(file)].map((at) => path.join(root, at)).some((at) => fs.existsSync(at))

const resolve = resolver(root, { isThere: isBornFile, configs: () => configs })
/** Whether something lies where the copy of a file would. */
const hasAny = (at) => {
  const dir = path.dirname(path.join(root, at))
  return fs.existsSync(dir) && fs.readdirSync(dir).length > 0
}
/** Whether there are such files at all: most of the time there is none, and thousands of names to look at. */
let hasBorn = false
export const look = () => {
  hasBorn = hasAny(addedAt('x'))
}
/** What esbuild would read by itself. The rest comes from Angular, and that has asked Node. */
const PLAIN = /\.(json|txt|md|svg|png|jpe?g|gif|webp|avif|ico|woff2?)$/i

/** @returns {import('esbuild').Plugin} `isAlone` when there is no Angular to read the code either */
export const drafts = ({ isAlone = false } = {}) => ({
  name: 'tasweer',
  setup(build) {
    look()
    build.onResolve({ filter: /./ }, async ({ path: source, importer, resolveDir, kind, namespace, pluginData }) => {
      if (!hasBorn || !resolveDir) return undefined
      // The sheet of a component is put together by itself, and is where that begins. In a sheet an address without a dot is one from here too.
      const ways = kind === 'entry-point' || (/^(url-token|import-rule)$/.test(kind) && /^[^./:]+(\/|\.|$)/.test(source)) ? [`./${source}`, source] : [source]
      // Sass puts several sheets together, and each address in them counts from the folder that it was written in.
      const full = ways.map((way) => resolve(way, path.join(resolveDir, 'index.ts'))).find((at) => at && isBornFile(at))
      if (full) return { path: full }
      if (!isBorn(resolveDir)) return undefined
      // Nothing is found from a folder that is not there, not even a package.
      let dir = resolveDir
      while (isBorn(dir)) dir = path.dirname(dir)
      const found = await build.resolve(source.startsWith('.') ? `./${path.relative(dir, path.resolve(resolveDir, source)).split(path.sep).join('/')}` : source, { importer, resolveDir: dir, kind, namespace, pluginData })
      return found.errors.length ? { errors: found.errors, warnings: found.warnings } : found
    })
    build.onLoad({ filter: isAlone ? /./ : PLAIN, namespace: 'file' }, async ({ path: full, with: asked }) => {
      const file = placeOf(full)
      // What the code itself says of how a file is to be read, `with { loader: 'text' }`, Angular sees to, and it asks Node for the file.
      if (!file || (asked?.loader && !isAlone) || !beside(file)) return undefined
      const end = path.extname(full).toLowerCase()
      const loader = asked?.loader ?? build.initialOptions.loader?.[end] ?? (!PLAIN.test(end) ? 'default' : end === '.json' ? 'json' : end === '.txt' ? 'text' : 'file')
      return { contents: await fs.promises.readFile(full), loader, watchFiles: [full] }
    })
  },
})

/** Where nothing else has to be made of plain CSS, no plugin of Angular asks for it, and esbuild would read it by itself. */
export const plainSheets = {
  name: 'tasweer-sheets',
  setup(build) {
    build.onLoad({ filter: /\.css$/i, namespace: 'file' }, async ({ path: full }) => {
      if (!placeOf(full)) return undefined
      const loader = build.initialOptions.loader?.['.css'] ?? (/\.module\.css$/i.test(full) ? 'local-css' : 'css')
      return { contents: await fs.promises.readFile(full, 'utf8'), loader, watchFiles: [full] }
    })
  },
}

/** Bundles something while everything else stands still, see aside.js. */
function bundledAside(options, tool) {
  const { stdout, error } = spawnSync(process.execPath, [fileURLToPath(new URL('./aside.js', import.meta.url))], { input: serialize({ tool, options }), maxBuffer: Infinity, stdio: ['pipe', 'pipe', 'inherit'] })
  if (error) throw error
  const { made, failed } = deserialize(stdout)
  if (failed) throw Object.assign(new Error(failed.message), failed)
  return made
}

/**
 * Angular bundles a worker, `new Worker(new URL('./count.worker', import.meta.url))`, while everything stands still, and esbuild asks no plugin then. When the
 * drafts have something to say of its code, it is made once more by somebody who may be asked.
 * @param {typeof import('esbuild')} esbuild
 * @param {string} tool where that is
 */
export const withWorkers = (esbuild, tool) => {
  const buildSync = (options) => {
    let made
    let failure = null
    try {
      made = esbuild.buildSync(options)
    } catch (error) {
      failure = error
    }
    const files = Object.keys(made?.metafile?.inputs ?? {}).map((name) => placeOf(path.resolve(options.absWorkingDir ?? root, name)))
    const isOther = failure ? hasAny(addedAt('x')) || hasAny(changedAt('x')) : files.some((file) => file && beside(file))
    if (isOther) return bundledAside(options, tool)
    if (failure) throw failure
    return made
  }
  /** What each plugin of Angular gets. */
  return (plugin) => ({ ...plugin, setup: (build) => plugin.setup({ ...build, esbuild: { ...build.esbuild, buildSync } }) })
}
