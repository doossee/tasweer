// What Tasweer is to a site on Nuxt: a module of it, beside those that the project has. It is asked for only when such a site is started.
import fs from 'node:fs'
import path from 'node:path'
import { StartError } from './errors.js'
import { frontOf, standBefore } from './front.js'
import { srcOf } from './platforms/nuxt.js'
import tasweer from './plugin.js'

const STAGE = '/__tasweer/stage'
/** The page without anything of its own. */
const EMPTY = "import { h } from 'vue'\nexport default { name: 'TasweerStage', render: () => h('i') }\n"
/** Pages that are asked for like this are made by the browser alone. Nuxt has had an option for it, which is off by itself and gone in the latest ones. */
const BARE = 'x-nuxt-no-ssr'
const LEAVE = `export default Object.assign((event) => {
  if (event.node ? event.node.req.headers['${BARE}'] : event.req.headers.get('${BARE}')) (event.context.nuxt ??= {}).noSSR = true
}, { __is_handler__: true })
`
/** Nuxt Image makes a picture as large as the page wants it. */
const SIZED = /^_ipx\/[^/]+\//
const posix = (file) => file.split(path.sep).join('/')

/** Pages one by one, with the files of those that they stand in: `[{ path: '/shop', file, children: [{ path: ':id()' }] }]`. */
function flat(pages, parent = '', around = []) {
  return pages.flatMap(({ path: at, file, meta, redirect, children = [] }) => {
    const whole = at.startsWith('/') ? at : `${parent}/${at}`
    const rest = flat(children, whole, file ? [file, ...around] : around)
    // A frame around others is seen only with one of them in it.
    if (redirect || !file || children.some((child) => child.path === '')) return rest
    return [{ path: plainPath(whole), file, layout: meta?.layout, around }, ...rest]
  })
}
/** `/shop/:id()` as it is written in a router of React, and `/docs/:slug(.*)*`, which may be anything, without its end. */
const plainPath = (at) => at.replace(/\/:[\w-]+\((?:\\.|[^()])*\)[*+]/g, '').replace(/\((?:\\.|[^()])*\)/g, '').replace(/\/:[\w-]+\?/g, '').replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1') || '/'

/**
 * The module for one start of a site. Nuxt starts itself anew when its settings change, and calls it once more.
 * @returns {((given: object, nuxt: any) => void) & { address: string | null }} `address` is there once the site has begun to listen
 */
export function moduleFor(root) {
  let base = '/'
  const front = frontOf({ base: () => base, bare: (req) => void (req.headers[BARE] = '1') })
  const rel = (file) => posix(path.relative(root, file))
  const cache = path.join(root, 'node_modules/.cache/tasweer')
  const isOwn = (file) => file?.startsWith(root + path.sep) && !/(^|\/)(node_modules|\.[^/]+)\//.test(rel(file))

  function module(given, nuxt) {
    const { options } = nuxt
    if (typeof options.builder === 'string' && !options.builder.includes('vite')) throw (module.failure = new StartError(`этот сайт собирает ${options.builder}, а Tasweer умеет открывать Nuxt только с Vite.`))
    base = options.app.baseURL.replace(/^\.\//, '/')

    /** Nuxt wants files, and it may empty the folder for them each time it starts. */
    const written = (name, text) => {
      const file = path.join(options.buildDir, name)
      fs.mkdirSync(options.buildDir, { recursive: true })
      fs.writeFileSync(file, text)
      return file
    }

    // Nuxt goes on filling these lists after it has shown them.
    let [components, names, known] = [[], new Map(), 0]
    nuxt.hook('components:extend', (list) => void ([components, known] = [list, -1]))
    const namesNow = () => {
      if (known !== components.length) {
        known = components.length
        // Of two with one name the first is the one for the browser.
        names = new Map(components.filter((c) => isOwn(c.filePath)).toReversed().map((c) => [c.pascalName, { file: rel(c.filePath), imported: c.export ?? 'default' }]))
      }
      return names
    }
    let pages = []
    nuxt.hook('pages:extend', (list) => {
      pages = list
      // A site of one page has no router, and every address is that page. Given a page more it would get one, and know only that.
      if (!list.length) return
      // Components are shown over a page that has nothing of its own: with the app around it, and without what a page asks for.
      list.push({ name: 'tasweer-stage', path: STAGE, file: written('tasweer-stage.mjs', EMPTY), meta: { layout: false } })
    })
    const pagesNow = () => {
      const { mainComponent, layouts = {} } = nuxt.apps?.default ?? {}
      const own = (files) => files.filter(isOwn).map(rel)
      const all = pages.filter((page) => page.path !== STAGE)
      if (!all.length) return isOwn(mainComponent) ? [{ path: '/', own: own([mainComponent]), around: [] }] : []
      return flat(all).map(({ path: at, file, layout = 'default', around }) => ({ path: at, own: own([file]), around: own([...around, layouts[layout]?.file, mainComponent]) }))
    }

    // The module of Tailwind 3 has a config that it puts together itself. It looks for classes where that says, and those of the drafts are here.
    let isTold = false
    nuxt.hook('tailwindcss:config', (config) => {
      const { content } = config
      const files = Array.isArray(content) ? content : (config.content = { ...content, files: [...(content?.files ?? [])] }).files
      files.push(posix(path.join(cache, 'tasweer-classes.txt')))
      isTold = true
    })

    options.serverHandlers.unshift({ middleware: true, handler: path.join(options.buildDir, 'tasweer-bare.mjs') })
    nuxt.hook('nitro:init', () => void written('tasweer-bare.mjs', LEAVE))

    const listening = new Promise((done) => nuxt.hook('build:done', () => done(module.address)))
    nuxt.hook('listen', (server, listener) => {
      module.address = new URL(base, listener.url).href
      standBefore(server, front.handle)
    })
    nuxt.hook('close', front.closed)
    options.vite.plugins = [...(options.vite.plugins ?? []), tasweer({}, true, {
      platform: 'nuxt',
      title: 'Nuxt',
      root,
      base,
      src: srcOf(options, root),
      publicDir: path.resolve(options.srcDir, options.dir.public),
      cache,
      tailwind: () => isTold,
      listening,
      isMain: (config) => !config.build.ssr,
      // Many versions keep the modules that pages are made of in another process, and tell it only of what the watcher has seen.
      stale: (server, file) => server.watcher.emit('all', 'change', file),
      opened: front.opened,
      known: { tailwind: () => isTold, names: namesNow, pages: pagesNow, plain: (address) => (address.startsWith(base) ? base + address.slice(base.length).replace(SIZED, '') : address), addressed: /^Nuxt(Img|Picture)$/, folders: { '~/': options.srcDir === root ? '' : `${rel(options.srcDir)}/` } },
    })]
  }
  return Object.assign(module, { address: null, failure: null })
}
