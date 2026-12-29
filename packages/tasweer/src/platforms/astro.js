// A site on Astro. It starts its own Vite, in this process, with ours beside what the project has there.
import { ASTRO, isOnAstro } from '../config.js'
import { StartError } from '../errors.js'
import { own } from '../packages.js'

/** @type {import('./index.js').Platform} */
export const astro = {
  name: 'astro',
  fits: 'Astro 5 или новее',
  isIn: isOnAstro,
  configs: ASTRO,
  programs: ['astro'],

  async check(root) {
    const [astro, tailwind] = ['astro', 'tailwindcss'].map((name) => own(root, name))
    if (!astro) throw new StartError(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
    if (astro.major < 5) throw new StartError(`нужен Astro 5 или новее, а в проекте ${astro.version}.`)
    return { astro, tailwind, madeWith: `Astro ${astro.version}` }
  },

  begin: async (root, found) => (await import('./begin.js')).begin(root, found),

  async start(root, { astro }, { open, base, port }) {
    const [{ dev }, { settingsFor }] = await Promise.all([astro.load(), import('../astro.js')])
    const { settings, addressOf } = settingsFor(root)
    const site = await dev({ ...settings, root, server: { open: false, ...(port && { port }) }, ...(base && { base }), vite: { ...settings.vite, server: { strictPort: Boolean(port) } } })
    const url = addressOf(site)
    if (open) (await import('../browser.js')).openBrowser(`${url}__tasweer/`)
    return url
  },
}
