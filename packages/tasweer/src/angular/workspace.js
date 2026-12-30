// What angular.json says of a site. It may hold several projects: sites, and libraries that they are made of.
import fs from 'node:fs'
import path from 'node:path'
import { StartError } from '../errors.js'
import { scriptsIn } from '../packages.js'
import { looseJson } from '../resolve.js'

/** Names that the settings may have. */
export const CONFIGS = ['angular.json', '.angular.json']
export const configOf = (root) => CONFIGS.find((name) => fs.existsSync(path.join(root, name))) ?? null

const posix = (file) => file.split(path.sep).join('/')
const read = (file) => {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

/** Flags that are not for the one who asks: the editor stands in front of the site, and knows best how it is to be shown. */
const OURS = /^(port|host|open|o|ssl|sslKey|sslCert|watch|liveReload|hmr|allowedHosts|publicHost|inspect|poll|help)$/
const valueOf = (word) => (/^(true|false)$/.test(word) ? word === 'true' : /^\d+$/.test(word) ? Number(word) : word.replace(/^(["'])(.*)\1$/, '$2'))

/**
 * What the project itself says of how it is started: `ng serve shop -c staging --port 4300`, `ng run shop:serve:staging`.
 * @returns {{ name?: string, configuration?: string, port?: number, given: Record<string, string | number | boolean> }}
 */
export function saidIn(root) {
  for (const line of scriptsIn(root)) {
    const [, command, rest] = line.match(/(?:^|[\s;&|("'/])ng\s+(serve|dev|s|run)(?=$|[\s;&|)"'])([^&|;)]*)/) ?? []
    if (!command) continue
    const words = rest.trim().split(/\s+/).filter(Boolean)
    const said = { given: {} }
    const flags = {}
    for (let i = 0; i < words.length; i++) {
      const [, dash, not, name, , value] = words[i].match(/^(--?)(no-)?([\w-]+)(=(.*))?$/) ?? []
      if (!dash) {
        const [project, target, configuration] = words[i].split(':')
        if (command === 'run' && target !== 'serve') break
        said.name ??= project
        if (configuration) said.configuration = configuration
        continue
      }
      const next = value ?? (not || !words[i + 1] || words[i + 1].startsWith('-') ? undefined : words[++i])
      flags[name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())] = not ? false : next === undefined ? true : valueOf(next)
    }
    if (command === 'run' && !said.name) continue
    const { c, configuration = c, project, port, ...others } = flags
    if (typeof configuration === 'string') said.configuration = configuration
    if (typeof project === 'string') said.name ??= project
    if (typeof port === 'number') said.port = port
    said.given = Object.fromEntries(Object.entries(others).filter(([name]) => !OURS.test(name)))
    return said
  }
  return { given: {} }
}

/** What a target is told, with one of its sets of settings: the one that is asked for, or the one that it takes by itself. */
function optionsOf(target, asked) {
  const names = String(asked || target?.defaultConfiguration || '').split(',').map((one) => one.trim())
  return Object.assign({}, target?.options, ...names.map((one) => target?.configurations?.[one]))
}

/**
 * @typedef {object} Asset files that the site gives out as they are
 * @property {string} glob
 * @property {string} input the folder that they are in
 * @property {string} output the one that they have on the site, "" for the site itself
 * @property {string[]} ignore patterns of those that stay where they are
 *
 * @typedef {object} Site
 * @property {string} name what it is called in there
 * @property {string} [configuration] the settings that its script asks for
 * @property {Record<string, string | number | boolean>} given what the script says besides
 * @property {number} [port]
 * @property {string} base the address that it stands at, "/" as a rule
 * @property {boolean} relative whether addresses in its pages count from there: its first page says so as a rule
 * @property {string} builder what serves it, `@angular/build:dev-server`
 * @property {string} maker what puts it together, `@angular/build:application`
 * @property {string} src the folder with its code
 * @property {string | null} index the page that it begins with
 * @property {string} main the code that it begins with
 * @property {Asset[]} assets
 * @property {string[]} styles sheets for all of its pages
 * @property {string} media where the site has the pictures of its style sheets
 * @property {string[]} made folders that it is built into
 * @property {string | null} types the settings for its types
 * @property {{ builder?: string, options?: object } | null} tests what runs its tests
 */

/** The parts of an address, `./` and `https://…` among them, that stand between the computer and the site. */
const baseOf = (href) => `${new URL(href || '/', 'http://localhost').pathname}/`.replace(/\/+$/, '/')

/**
 * @param {string} root
 * @param {string} [chosen] what tasweer.json calls the one that is meant
 * @returns {Site}
 */
export function siteIn(root, chosen) {
  const file = configOf(root) ?? CONFIGS[0]
  let projects
  try {
    projects = looseJson(fs.readFileSync(path.join(root, file), 'utf8')).projects ?? {}
  } catch (error) {
    throw new StartError(`файл ${file} не прочитать: ${error.message}`)
  }
  const said = saidIn(root)
  const targets = (name) => projects[name]?.architect ?? projects[name]?.targets ?? {}
  const sites = Object.keys(projects).filter((name) => targets(name).serve?.builder && projects[name].projectType !== 'library')
  if (!sites.length) throw new StartError(`в файле ${file} нет сайта: ни у одного проекта нет команды serve.`)
  const name = [chosen, said.name].find((one) => sites.includes(one)) ?? sites[0]
  const { serve, build } = targets(name)
  const { root: home = '', sourceRoot = path.posix.join(home, 'src') } = projects[name]
  const options = optionsOf(serve, name === (said.name ?? name) ? said.configuration : undefined)
  // `shop:build:staging`. What is left out of it is the project itself, its "build" and its settings for work.
  const [project, target, configuration] = String(options.buildTarget ?? options.browserTarget ?? '').split(':')
  const maker = targets(project || name)[target || 'build'] ?? build ?? {}
  const made = optionsOf(maker, configuration || (options.buildTarget ? undefined : 'development'))
  const index = made.index === false ? null : posix(typeof made.index === 'string' ? made.index : (made.index?.input ?? path.posix.join(sourceRoot, 'index.html')))
  const href = index && read(path.join(root, index)).match(/<base\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/i)?.[2]
  const outputs = [made.outputPath?.base ?? made.outputPath].filter((dir) => typeof dir === 'string' && dir)
  const all = Object.keys(projects)
  return {
    name,
    ...(name === (said.name ?? name) && said.configuration && { configuration: said.configuration }),
    given: said.given,
    port: said.port ?? (Number(options.port) || undefined),
    base: baseOf(said.given.servePath ?? options.servePath ?? made.baseHref ?? href),
    relative: (made.baseHref ?? href) !== undefined,
    builder: serve.builder,
    maker: maker.builder ?? '',
    // What it is made of may be in libraries beside it.
    src: all.length > sites.length && sites.length === 1 && home ? '.' : posix(sourceRoot),
    index,
    main: path.posix.normalize(posix(made.browser ?? made.main ?? path.posix.join(sourceRoot, 'main.ts'))),
    assets: (made.assets ?? []).map((one) => assetOf(root, one, posix(sourceRoot), home)).filter(Boolean),
    styles: (made.styles ?? []).map((one) => (typeof one === 'string' ? one : one.input)).filter(Boolean),
    media: made.outputPath?.media || 'media',
    made: outputs.length ? outputs : ['dist'],
    types: made.tsConfig ?? null,
    tests: targets(name).test ?? null,
  }
}

/** Written as a mere path, `src/assets`, they keep the place that they have in the code of the site. */
function assetOf(root, asset, src, home) {
  const plainly = (at) => path.posix.join('/', at).replace(/^\/|\/$/g, '')
  if (typeof asset !== 'string') return asset?.input === undefined ? null : { glob: asset.glob ?? '**/*', input: plainly(asset.input), output: plainly(asset.output ?? ''), ignore: asset.ignore ?? [] }
  const at = plainly(asset)
  const isDir = fs.statSync(path.join(root, at), { throwIfNoEntry: false })?.isDirectory() ?? !path.posix.extname(at)
  const input = isDir ? at : path.posix.dirname(at)
  const from = [src, home, ''].find((dir) => !dir || `${at}/`.startsWith(`${dir}/`))
  return { glob: isDir ? '**/*' : path.posix.basename(at), input, output: path.posix.relative(from, input), ignore: [] }
}

const WILD = { '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' }
/** Whether a file goes by a pattern, `**\/*.{png,svg}`. */
function goesBy(glob) {
  let deep = 0
  const text = glob.replace(/\*\*\/|\*\*|\[!?[^\]/]+\]|[^\w/]/g, (sign) => {
    if (sign === '{') return deep++, '(?:'
    if (sign === '}' && deep) return deep--, ')'
    return WILD[sign] ?? (sign.length > 1 ? sign.replace('[!', '[^') : sign === ',' && deep ? '|' : `\\${sign}`)
  })
  const pattern = deep ? null : new RegExp(`^${text}$`)
  return (file) => Boolean(pattern?.test(file))
}

const isAll = (glob) => /^\*\*\/(\*|\*\.\*)$/.test(glob)
const isOurs = (folder) => folder && !/^\.\.(\/|$)|(^|\/)node_modules(\/|$)/.test(folder)

/** What the site gives out as it is: `{ folder: 'src/assets', at: '/assets' }`. Whole folders come first, and among them those at the very address of the site. `fits` tells which files of a folder are meant where not all of them are. */
export function sharesOf({ assets }) {
  const all = assets.filter(({ input }) => isOurs(input)).map(({ glob, input, output, ignore }) => {
    const [isMeant, ...apart] = [glob, ...ignore].map(goesBy)
    return { folder: input, at: output && `/${output}`, ...((!isAll(glob) || ignore.length > 0) && { fits: (file) => isMeant(file) && !apart.some((isIt) => isIt(file)) }) }
  })
  return all.sort((a, b) => Number('fits' in a) - Number('fits' in b) || a.at.length - b.at.length)
}

/** The file behind an address of the site that it gives out by itself: `src/favicon.ico` for `/favicon.ico`. */
export const fileOf = ({ assets }, address) => {
  const one = assets.find(({ glob, input, output }) => !/[*{?[]/.test(glob) && isOurs(path.posix.join(input, glob)) && address === path.posix.join('/', output, glob))
  return one ? path.posix.join(one.input, one.glob) : null
}
