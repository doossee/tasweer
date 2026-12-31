// A site on SvelteKit. Its server is that of Vite, with Kit in it.
import fs from 'node:fs'
import path from 'node:path'
import { StartError } from '../errors.js'
import { asked, own } from '../packages.js'

/** Its settings have a file of their own, or since Kit 3 a place in those of Vite. */
const CONFIGS = ['svelte.config.js', 'svelte.config.ts', ...['js', 'ts', 'mjs', 'mts'].map((end) => `vite.config.${end}`)]

/** A project may ask for the package without being a site on it, so something else has to tell of that too. */
function isIn(dir) {
  if (!('@sveltejs/kit' in asked(dir))) return false
  const found = CONFIGS.filter((name) => fs.existsSync(path.join(dir, name)))
  return found.some((name) => name.startsWith('vite')) && (fs.existsSync(path.join(dir, 'src/routes')) || found.some((name) => /\bkit\b/.test(fs.readFileSync(path.join(dir, name), 'utf8'))))
}

/** @type {import('./index.js').Platform} */
export const kit = {
  name: 'sveltekit',
  fits: 'SvelteKit 2 или новее',
  isIn,
  configs: CONFIGS,
  programs: ['vite', 'svelte-kit'],

  async check(root) {
    const [kit, svelte, vite, tailwind] = ['@sveltejs/kit', 'svelte', 'vite', 'tailwindcss'].map((name) => own(root, name))
    if (!kit || !svelte || !vite) throw new StartError(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
    if (kit.major < 2) throw new StartError(`нужен SvelteKit 2 или новее, а в проекте ${kit.version}.`)
    if (svelte.major < 5) throw new StartError(`нужен Svelte 5, а в проекте ${svelte.version}.`)
    return { vite, tailwind, madeWith: `SvelteKit ${kit.version}, Svelte ${svelte.version}` }
  },

  begin: async (root, found) => (await import('./begin.js')).begin(root, found),

  async start(root, { vite }, { open, port }) {
    const [{ createServer }, { pluginsFor }, { addressOf }] = await Promise.all([vite.load(), import('../kit.js'), import('../plugin.js')])
    const server = await createServer({ root, plugins: pluginsFor(root), server: { ...(port && { port }), strictPort: Boolean(port), open: open && '/__tasweer/' } })
    await server.listen()
    server.printUrls()
    return addressOf(server)
  },
}
