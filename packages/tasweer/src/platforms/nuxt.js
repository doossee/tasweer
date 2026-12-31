// A site on Nuxt. It is started by its own command, in this process, with a module of ours beside those of the project. Nuxt makes the pages on the
// server first, so both of its Vites get the drafts.
import fs from 'node:fs'
import path from 'node:path'
import { built } from '../aside.js'
import { StartError } from '../errors.js'
import { asked, own } from '../packages.js'

const CONFIGS = ['ts', 'js', 'mjs', 'cjs', 'mts', 'cts'].map((ext) => `nuxt.config.${ext}`)
/** The module of Tailwind 3 has a style sheet of its own. */
const STYLES = '@nuxtjs/tailwindcss'
const has = (dir, ...files) => files.some((file) => fs.existsSync(path.join(dir, file)))
const posix = (file) => file.split(path.sep).join('/')
/** Building a large site for the first time takes long. */
const PATIENCE = 5 * 60_000

/** The settings of TypeScript name files that Nuxt makes, most often right after it has been installed. Without them it cannot read the code. */
function lacksTypes(root) {
  const file = path.join(root, 'tsconfig.json')
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  return [...text.matchAll(/"(\.[^"*\n]*\.json)"/g)].some(([, at]) => !has(root, at))
}

/** A package that Nuxt has brought along: the project itself may not see it. */
const inside = (nuxt, name) => own(fs.realpathSync(nuxt.dir), name)

/** @type {import('./index.js').Platform} */
export const nuxt = {
  name: 'nuxt',
  fits: 'Nuxt 3 или новее',
  isIn: (dir) => has(dir, ...CONFIGS) || ('nuxt' in asked(dir) && has(dir, 'app.vue', 'pages', 'app/app.vue', 'app/pages')),
  configs: CONFIGS,
  programs: ['nuxt', 'nuxi'],

  async check(root) {
    const [nuxt, tailwind] = ['nuxt', 'tailwindcss'].map((name) => own(root, name))
    if (!nuxt) throw new StartError(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
    if (nuxt.major < 3) throw new StartError(`нужен Nuxt 3 или новее, а в проекте ${nuxt.version}.`)
    return { nuxt, tailwind, madeWith: `Nuxt ${nuxt.version}` }
  },

  async begin(root, found) {
    const [{ begin }, { loadNuxtConfig }] = await Promise.all([import('./begin.js'), (inside(found.nuxt, '@nuxt/kit') ?? own(root, '@nuxt/kit')).load()])
    return begin(root, found, { src: srcOf(await loadNuxtConfig({ cwd: root }), root), styles: STYLES in asked(root) ? `из модуля ${STYLES}` : null })
  },

  async start(root, { nuxt }, { open, base, port, doing }) {
    const cli = inside(nuxt, '@nuxt/cli') ?? inside(nuxt, 'nuxi')
    const [{ runCommand, main }, { moduleFor }] = await Promise.all([cli.load(), import('../nuxt.js')])
    /** Some versions take the name of a command, and others the command itself. */
    const run = async (name, ...given) => runCommand(name, ...given).catch(async (error) => {
      if (!/must be named/.test(error.message)) throw error
      return runCommand(await main.subCommands[name](), ...given)
    })
    doing('Nuxt собирает сайт', PATIENCE)
    process.env.NODE_ENV ||= 'development'
    if (lacksTypes(root)) await run('prepare', [root])
    // The person may have the same site running in a terminal. What this one makes lies apart, so neither is in the way of the other.
    process.env.NUXT_IGNORE_LOCK = '1'
    const module = moduleFor(root)
    const apart = built(root, 'nuxt')
    const overrides = {
      buildDir: apart,
      typesDir: apart,
      // Its button would lie over the page.
      devtools: { enabled: false },
      modules: [module],
      vite: { cacheDir: built(root) },
      ...(base && { app: { baseURL: base } }),
    }
    const { result } = await run('dev', [root, '--no-fork', '--no-tui', ...(port ? ['--port', String(port), '--strictPort'] : [])], { overrides }).catch((error) => { throw module.failure ?? error })
    if (module.failure) throw module.failure
    // In a terminal it waits there for the settings to be put right, and says what is wrong with them.
    const url = module.address ?? result.listener.url
    if (open) (await import('../browser.js')).openBrowser(`${url}__tasweer/`)
    return url
  },
}

/** Where the code of the site is. Layers of the project lie beside it, and then all of the project is its code. */
export function srcOf({ srcDir, _layers: layers = [] }, root) {
  const own = layers.map(({ cwd, config }) => config?.rootDir ?? cwd).filter((dir) => dir && dir !== root && dir.startsWith(root + path.sep) && !dir.includes('node_modules'))
  return own.length ? '.' : posix(path.relative(root, srcDir)) || '.'
}
