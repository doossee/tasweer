// A site on Angular. All of it is made in the browser, by code that Angular puts together before anybody asks for a page.
import { CONFIGS, configOf, siteIn } from '../angular/workspace.js'
import { readConfig } from '../config.js'
import { StartError } from '../errors.js'
import { asked, own } from '../packages.js'

/** The first build of a large site takes long. */
const PATIENCE = 5 * 60_000
/** What puts a site together with esbuild. The one before that knows nothing of news for a page that is open. */
const NEW = /:(application|browser-esbuild)$/

/** @type {import('./index.js').Platform} */
export const angular = {
  name: 'angular',
  fits: 'Angular 20 или новее',
  isIn: (dir) => configOf(dir) !== null && '@angular/core' in asked(dir),
  configs: CONFIGS,
  programs: ['ng'],

  async check(root) {
    const [core, compiler, tailwind] = ['@angular/core', '@angular/compiler', 'tailwindcss'].map((name) => own(root, name))
    if (!core || !compiler) throw new StartError(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
    if (core.major < 20) throw new StartError(`нужен Angular 20 или новее, а в проекте ${core.version}.`)
    const site = siteIn(root, readConfig(root).project)
    if (!NEW.test(site.maker)) throw new StartError(`сайт собирается старым способом (${site.maker || 'в angular.json он не назван'}), а Tasweer работает с новым. На него переводит команда: ng update @angular/cli --name use-application-builder`)
    return { site, tailwind, madeWith: `Angular ${core.version}` }
  },

  begin: async (root, found) => (await import('./begin.js')).begin(root, found, { src: found.site.src }),

  async start(root, found, { open, port, doing }) {
    const { openAngular } = await import('../angular.js')
    doing('Angular собирает сайт', PATIENCE)
    const { url } = await openAngular(root, { port, isOnly: Boolean(port), env: process.env })
    if (open) (await import('../browser.js')).openBrowser(`${url}__tasweer/`)
    return url
  },
}
