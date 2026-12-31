// React, Vue or Svelte, put together by Vite.
import fs from 'node:fs'
import path from 'node:path'
import { writtenIn } from '../config.js'
import { StartError } from '../errors.js'
import { asked, own } from '../packages.js'

const CONFIGS = ['ts', 'mts', 'js', 'mjs', 'cts', 'cjs'].map((ext) => `vite.config.${ext}`)
/** What the components of a project are made with, and the first version that will do. */
const KINDS = { jsx: ['react', 'React'], vue: ['vue', 'Vue', 3], svelte: ['svelte', 'Svelte', 5] }

/** @type {import('./index.js').Platform} */
export const vite = {
  name: 'vite',
  fits: 'React, Vue 3 и Svelte 5 с Vite 5 или новее',
  isIn: (dir) => CONFIGS.some((file) => fs.existsSync(path.join(dir, file))),
  configs: CONFIGS,
  programs: ['vite'],

  async check(root) {
    // A shared folder of packages may have the others too, for the neighbours of this project.
    const [name, title, least = 0] = KINDS[writtenIn(root)]
    const [vite, made, tailwind] = ['vite', name, 'tailwindcss'].map((name) => own(root, name))
    if (!vite || (!made && name in asked(root))) throw new StartError(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
    if (!made) throw new StartError('поддерживаются проекты на React, Vue 3 и Svelte 5.')
    if (made.major < least) throw new StartError(`нужен ${title} ${least}, а в проекте ${made.version}.`)
    if (vite.major < 5) throw new StartError(`нужен Vite 5 или новее, а в проекте ${vite.version}.`)
    return { vite, tailwind, madeWith: `${title} ${made.version}, Vite ${vite.version}` }
  },

  begin: async (root, found) => (await import('./begin.js')).begin(root, found),

  async start(root, { vite }, { open, base, port }) {
    const [{ createServer }, { default: tasweer, addressOf }, { demoOf, startDemo }] = await Promise.all([vite.load(), import('../plugin.js'), import('../self.js')])
    const demo = demoOf(root)
    if (demo) await startDemo(demo).catch((error) => { throw new StartError(`не запустился демо-сайт, который показывает редактор. ${error.message}`) })
    // The site often runs already on the port that its config insists on. The next free one does as well.
    const server = await createServer({ root, ...(base && { base }), plugins: [tasweer({}, true)], server: { ...(port && { port }), strictPort: Boolean(port), open: open && '/__tasweer/' } })
    await server.listen()
    server.printUrls()
    return addressOf(server)
  },
}
