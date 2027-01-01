// An app on React Native that is made with Expo, shown the way it is in a browser.
import fs from 'node:fs'
import path from 'node:path'
import { StartError } from '../errors.js'
import { asked, mainOf, own } from '../packages.js'
import { withNode } from './node.js'

/** The first one that is taken here. */
const LEAST = 54
/** Building an app for the first time takes long. */
const PATIENCE = 5 * 60_000
const CONFIGS = ['app.json', ...['json', 'js', 'ts', 'cjs', 'mjs'].map((end) => `app.config.${end}`)]
const has = (dir, ...files) => files.some((file) => fs.existsSync(path.join(dir, file)))
/** Whether an app begins in this folder. Large repositories name all packages at their top, those of the apps below too. */
const beginsIn = (dir) => has(dir, ...CONFIGS, ...['tsx', 'jsx', 'ts', 'js'].map((end) => `App.${end}`)) || /\bexpo\b/.test(mainOf(dir))

/** Where the code of the app is. */
export const srcOf = (root) => (has(root, 'src/app', 'src/App.tsx', 'src/App.js') && !has(root, 'app', 'components', 'screens') ? 'src' : '.')

/** What the browser needs of an app that was only for phones. */
const FOR_WEB = ['react-dom', 'react-native-web']

/** @type {import('./index.js').Platform} */
export const expo = {
  name: 'expo',
  fits: `React Native с Expo ${LEAST} или новее`,
  isIn: (dir) => 'expo' in asked(dir) && 'react-native' in asked(dir) && beginsIn(dir),
  configs: CONFIGS,
  programs: ['expo'],

  async check(root) {
    const [expo, react] = ['expo', 'react'].map((name) => own(root, name))
    if (!expo || !react) throw new StartError(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
    if (expo.major < LEAST) throw new StartError(`нужен Expo ${LEAST} или новее, а в проекте ${expo.version}.`)
    const lacks = FOR_WEB.filter((name) => !own(root, name))
    if (lacks.length) throw new StartError(`Tasweer показывает приложение в браузере, а для этого в проекте нет ${lacks.length > 1 ? 'пакетов' : 'пакета'} ${lacks.join(' и ')}. Выполните npx expo install ${lacks.join(' ')} и запустите снова.`, 'web')
    return { expo, tailwind: own(root, 'tailwindcss'), madeWith: `Expo ${expo.version}` }
  },

  /** Expo itself knows which versions go together. */
  web: (root) => ({ name: 'npx', args: ['expo', 'install', ...FOR_WEB.filter((name) => !own(root, name))], dir: root }),

  begin: async (root, found) => (await import('./begin.js')).begin(root, found, { src: srcOf(root) }),

  async start(root, found, { open, port, doing }) {
    const { openExpo } = await import('../expo.js')
    doing('Expo собирает приложение', PATIENCE)
    const env = { ...withNode(root, process.env), NODE_ENV: 'development', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_TYPESCRIPT_SETUP: '1', EXPO_NO_DEPENDENCY_VALIDATION: '1', EXPO_NO_DOCTOR: '1', EXPO_UNSTABLE_BONJOUR: '0', BROWSER: 'none' }
    // With this Metro would not look after the files at all.
    delete env.CI
    const { url } = await openExpo(root, { port, isOnly: Boolean(port), env })
    if (open) (await import('../browser.js')).openBrowser(`${url}__tasweer/`)
    return url
  },
}
