// Next itself, in a process of its own: it is started the way a server of one's own starts it, with settings that are the project's and a
// loader of ours beside those of the project. Whoever has started this process stands in front of it and answers the browser.
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { readDrafts } from './files.js'
import { asked, standBefore, within } from './requests.js'

const { root, src, port, base, bundler, loader, options, dist, hosts } = JSON.parse(process.env.TASWEER_NEXT)
const need = createRequire(path.join(root, 'package.json'))
const say = (message) => process.send?.(message)
// Nobody could stop it any more.
process.on('disconnect', () => process.exit())
// Next puts its own way around these, so they have to be there before it.
standBefore(say)
readDrafts(root, () => Boolean(asked.getStore()), (file) => say({ read: file }))

/** Puts other things in the place of some that a module of Next gives to the rest of it. */
function instead(name, change) {
  const file = need.resolve(name)
  const own = need(file)
  const changed = change(own)
  const next = Object.defineProperty({}, '__esModule', { value: true })
  for (const key of new Set([...Object.keys(own), ...Object.keys(changed)])) Object.defineProperty(next, key, { enumerable: true, get: () => (key in changed ? changed[key] : own[key]) })
  need.cache[file].exports = next
}

const [major, minor] = need('next/package.json').version.split('.').map(Number)
const isTurbopack = bundler === 'turbopack'
const ours = { loader, options: { root, src, ...options } }
/** Files that the drafts may change. Pictures come by another name. */
const GLOBS = ['*.tsx', '*.jsx', '*.ts', '*.js', '*.mjs', '*.css', '*.scss', '*.json', '*.md', '*.mdx']
const isLoader = (one) => typeof one === 'string' || Boolean(one?.loader)

/** The rules of the project for some files with our loader in them, which gets the files before the others. */
function withOurs(rule) {
  if (Array.isArray(rule)) return rule.every(isLoader) ? { loaders: [...rule, ours] } : [...rule.filter((one) => !isLoader(one)).map(withOurs), ...(rule.some(isLoader) ? [withOurs(rule.filter(isLoader))] : [])]
  if (!rule || typeof rule !== 'object') return rule
  if (rule.loaders || rule.as || rule.type) return { ...rule, loaders: [...(rule.loaders ?? []), ours] }
  // Before Next 16 a rule could be one for each place that the code runs at.
  return Object.fromEntries(Object.entries(rule).map(([when, one]) => [when, withOurs(one)]))
}
/** Files of packages are not looked at, or it would take a long time. */
const plainRule = major >= 16 ? { condition: { not: 'foreign' }, loaders: [ours] } : { foreign: false, default: { loaders: [ours] } }

function changed(config) {
  // Next reads its settings more than once, and some versions give the same ones.
  if (config.tasweer) return config
  Object.defineProperty(config, 'tasweer', { value: { dist: config.distDir } })
  // The person may have the same site running in a terminal. What this one makes lies apart, so neither is in the way of the other.
  config.distDir = dist
  // Its button would lie over the page.
  config.devIndicators = major === 15 && minor < 2 ? { appIsrStatus: false, buildActivity: false } : false
  if (hosts.length) config.allowedDevOrigins = [...(config.allowedDevOrigins ?? []), ...hosts]
  if (isTurbopack) {
    // New in 16.5: what nobody has asked for lately is thrown away. Once a page still needed it, and all of Next ended.
    if (config.experimental && config.experimental.turbopackGc === undefined) config.experimental.turbopackGcOptions = undefined
    const { rules = {} } = (config.turbopack ??= {})
    // Any rule for these files looks to it like a way of the project's own to make them.
    if (config.experimental && !rules['*.scss']) config.experimental.turbopackUseBuiltinSass ??= true
    // Before 16 it would take our rule for these files in the place of the one that calls Sass.
    const globs = GLOBS.filter((glob) => major >= 16 || glob !== '*.scss')
    config.turbopack.rules = { ...Object.fromEntries(globs.map((glob) => [glob, rules[glob] ? withOurs(rules[glob]) : plainRule])), ...Object.fromEntries(Object.entries(rules).filter(([glob]) => !globs.includes(glob))) }
    return config
  }
  const { webpack } = config
  const isOwn = (file) => (file.startsWith(root + path.sep) || /\.(css|scss)$/.test(file)) && !/[\\/]node_modules[\\/]/.test(file) && GLOBS.some((glob) => file.endsWith(glob.slice(1)))
  config.webpack = (given, about) => {
    const made = webpack?.(given, about) ?? given
    // Told by a function: from a pattern Next would think that the project has a way of its own with styles, and leave them to it.
    made.module.rules.unshift({ test: isOwn, enforce: 'pre', use: [ours] })
    return made
  }
  return config
}

instead('next/dist/server/config', ({ default: load }) => ({ default: async (...args) => changed(await load(...args)) }))
// It would write its own wishes into the tsconfig.json of the project, and name our folder there.
const plainTypes = async () => ({ version: null })
instead('next/dist/lib/verify-typescript-setup', () => ({ verifyTypeScriptSetup: plainTypes, verifyAndRunTypeScript: plainTypes }))

async function start() {
  const { PHASE_DEVELOPMENT_SERVER } = need('next/constants')
  const config = await need('next/dist/server/config').default(PHASE_DEVELOPMENT_SERVER, root)
  if (base) config.basePath = base
  const { basePath = '', pageExtensions, i18n, images, trailingSlash, output } = config
  const names = (isTurbopack && config.turbopack?.resolveAlias) || {}
  // The folder that the site is made in without us. With another one around it, that one.
  const made = [String(config.tasweer.dist ?? '').split(/[\\/]/).find((part) => part && part !== '.')].filter((dir) => dir && dir !== '..')
  say({ config: { basePath, made, pageExtensions, trailingSlash, output, locales: i18n?.locales ?? [], images: { path: images?.path, loader: images?.loader }, names: Object.fromEntries(Object.entries(names).filter(([, at]) => typeof at === 'string')) } })
  const server = http.createServer()
  const app = need('next')({ dev: true, dir: root, hostname: 'localhost', port, httpServer: server, turbo: isTurbopack, turbopack: isTurbopack, webpack: !isTurbopack })
  await app.prepare()
  const handle = app.getRequestHandler()
  server.on('request', (req, res) => within(req, res, () => handle(req, res)))
  // Pages may take as long as they need, and so may lines that stay open.
  server.requestTimeout = 0
  server.listen(0, '127.0.0.1', () => say({ ready: server.address().port }))
}

start().catch((error) => {
  console.error(error)
  if (process.send) process.send({ failed: String(error?.message ?? error) }, () => process.exit(1))
  else process.exit(1)
})
