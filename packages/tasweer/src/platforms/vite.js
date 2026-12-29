// React or Vue, put together by Vite.
import fs from 'node:fs'
import path from 'node:path'
import { StartError } from '../errors.js'
import { own } from '../packages.js'

const CONFIGS = ['ts', 'mts', 'js', 'mjs', 'cts', 'cjs'].map((ext) => `vite.config.${ext}`)

/** @type {import('./index.js').Platform} */
export const vite = {
  name: 'vite',
  fits: 'React и Vue 3 с Vite 5 или новее',
  isIn: (dir) => CONFIGS.some((file) => fs.existsSync(path.join(dir, file))),
  configs: CONFIGS,
  programs: ['vite'],

  async check(root) {
    const [vite, react, vue, tailwind] = ['vite', 'react', 'vue', 'tailwindcss'].map((name) => own(root, name))
    if (!vite) throw new StartError(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
    if (!react && !vue) throw new StartError('поддерживаются проекты на React и на Vue 3.')
    if (!react && vue.major < 3) throw new StartError(`нужен Vue 3, а в проекте ${vue.version}.`)
    if (vite.major < 5) throw new StartError(`нужен Vite 5 или новее, а в проекте ${vite.version}.`)
    return { vite, tailwind, madeWith: `${react ? `React ${react.version}` : `Vue ${vue.version}`}, Vite ${vite.version}` }
  },

  begin: async (root, found) => (await import('./begin.js')).begin(root, found),

  async start(root, { vite }, { open, base, port }) {
    const [{ createServer }, { default: tasweer }, { demoOf, startDemo }] = await Promise.all([vite.load(), import('../plugin.js'), import('../self.js')])
    const demo = demoOf(root)
    if (demo) await startDemo(demo).catch((error) => { throw new StartError(`не запустился демо-сайт, который показывает редактор. ${error.message}`) })
    // The site often runs already on the port that its config insists on. The next free one does as well.
    const server = await createServer({ root, ...(base && { base }), plugins: [tasweer({}, true)], server: { ...(port && { port }), strictPort: Boolean(port), open: open && '/__tasweer/' } })
    await server.listen()
    server.printUrls()
    return server.resolvedUrls.local[0]
  },
}
