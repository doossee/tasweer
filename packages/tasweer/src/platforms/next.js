// A site on Next.js. Its pages are made on the server first, by React too, and only the parts that need it run in the browser.
import fs from 'node:fs'
import path from 'node:path'
import { aside } from '../aside.js'
import { readConfig } from '../config.js'
import { StartError } from '../errors.js'
import { asked, own } from '../packages.js'

const CONFIGS = ['js', 'mjs', 'ts', 'cjs', 'mts', 'cts'].map((ext) => `next.config.${ext}`)
const has = (dir, ...files) => files.some((file) => fs.existsSync(path.join(dir, file)))
/** Building a large site for the first time takes long. */
const PATIENCE = 5 * 60_000

/** Where the code of the site is. Next takes its pages from "src" only when there are none beside it. */
export const srcOf = (root) => (!has(root, 'app', 'pages') && has(root, 'src/app', 'src/pages') ? 'src' : '.')

/** What the project itself says of how it is started: `next dev --webpack -p 4000`. */
function saidIn(root) {
  try {
    const { scripts = {} } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    const all = Object.values(scripts).filter((line) => /\bnext dev\b/.test(line))
    const line = [scripts.dev, ...all].find((one) => all.includes(one)) ?? ''
    const [, words] = line.match(/\bnext dev\b([^&|;]*)/) ?? ['', '']
    return { bundler: /--webpack\b/.test(words) ? 'webpack' : /--turbo(pack)?\b/.test(words) ? 'turbopack' : null, port: Number(words.match(/(?:-p|--port)[ =]?(\d+)/)?.[1]) || undefined }
  } catch {
    return { bundler: null, port: undefined }
  }
}

/**
 * What puts the site together: the one that the project says, or else the one that this version takes by itself. Before 15.5 Turbopack gave the
 * styles to Tailwind first and to others later, so nobody could tell it of classes that are only in the drafts, and before 16 nobody could do so
 * without taking the place of Sass. Such a site can do without it: what goes to the server of its visitors was made by webpack then.
 * @param {{ version: string }} next
 * @param {'webpack' | 'turbopack' | null} said
 * @param {string} [css] where the styles of Tailwind are
 */
function bundlerOf({ version }, said, css = '') {
  const [major, minor] = version.split('.').map(Number)
  if (major === 15) return minor < 5 || css.endsWith('.scss') ? 'webpack' : (said ?? 'webpack')
  return said ?? 'turbopack'
}

/** Next starts programs of its own with whatever goes by the name of "node". The app for the desktop may be the only one here that can be it. */
function withNode(root, env) {
  if (!process.versions.electron) return { ...env, PATH: [path.dirname(process.execPath), env.PATH].filter(Boolean).join(path.delimiter) }
  const dir = aside(root, 'bin')
  fs.writeFileSync(path.join(dir, 'node'), `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${JSON.stringify(process.execPath)} "$@"\n`, { mode: 0o755 })
  return { ...env, ELECTRON_RUN_AS_NODE: '1', PATH: [dir, env.PATH].filter(Boolean).join(path.delimiter) }
}

/** @type {import('./index.js').Platform} */
export const next = {
  name: 'next',
  fits: 'Next.js 15 или новее',
  isIn: (dir) => has(dir, ...CONFIGS) || ('next' in asked(dir) && has(dir, 'app', 'pages', 'src/app', 'src/pages')),

  async check(root) {
    const [next, react, tailwind] = ['next', 'react', 'tailwindcss'].map((name) => own(root, name))
    if (!next || !react) throw new StartError(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
    // What tells the browser which of its own components has made a piece of the page came with React 19.
    if (next.major < 15) throw new StartError(`нужен Next.js 15 или новее, а в проекте ${next.version}.`)
    return { next, tailwind, madeWith: `Next.js ${next.version}` }
  },

  begin: async (root, found) => (await import('./begin.js')).begin(root, found, { src: srcOf(root) }),

  async start(root, { next }, { open, port, doing }) {
    const said = saidIn(root)
    const { openNext } = await import('../next.js')
    doing('Next.js собирает сайт', PATIENCE)
    const { url } = await openNext(root, { bundler: bundlerOf(next, said.bundler, readConfig(root, {}, srcOf(root)).css), port: port ?? said.port, isOnly: Boolean(port), env: withNode(root, process.env) })
    if (open) (await import('../browser.js')).openBrowser(`${url}__tasweer/`)
    return url
  },
}
