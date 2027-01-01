// What angular.json says of a site. It may hold several projects: sites, and libraries that they are made of.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { StartError } from '../errors.js'
import { commandsIn, scriptsIn } from '../packages.js'
import { looseJson, pathsIn } from '../resolve.js'

/** Names that the settings may have. */
export const CONFIGS = ['angular.json', '.angular.json']
export const configOf = (root) => CONFIGS.find((name) => fs.existsSync(path.join(root, name))) ?? null

const CODE_CONFIG = 'tsconfig.json'
const posix = (file) => file.split(path.sep).join('/')
/** `./src/` and `/src` are both the folder "src", and the project itself is "". */
const plainly = (at) => path.posix.join('/', posix(at)).replace(/^\/|\/$/g, '')
const read = (file) => {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

/** Flags that are not for the one who asks: the editor stands in front of the site, and knows best how it is to be shown. */
const OURS = /^(port|host|open|ssl|sslKey|sslCert|watch|liveReload|hmr|allowedHosts|publicHost|inspect|poll|help)$/
/** What is known of the flags where the builder does not tell itself: `--open shop` is no way to open "shop". */
const USUAL = { ...Object.fromEntries(['open', 'ssl', 'watch', 'liveReload', 'hmr', 'verbose', 'help'].map((name) => [name, { type: 'boolean' }])), port: { type: 'number' }, allowedHosts: { oneOf: [{ type: 'array' }, { type: 'boolean' }] }, define: { type: 'object' }, headers: { type: 'object' } }
const SHORT = { c: 'configuration', o: 'open' }

/** What a builder takes, by the schema that it comes with. */
function takenBy(root, builder) {
  try {
    const [from, name] = builder.split(':')
    const file = createRequire(path.join(root, 'package.json')).resolve(`${from}/package.json`)
    const all = path.join(path.dirname(file), JSON.parse(read(file)).builders)
    const { properties } = looseJson(read(path.join(path.dirname(all), looseJson(read(all)).builders[name].schema)))
    return { ...USUAL, ...properties }
  } catch {
    return USUAL
  }
}

/** The flags of a command, and its words without a dash. */
function flagsOf(words, takes) {
  const [flags, plain] = [{}, []]
  for (let i = 0; i < words.length; i++) {
    const [, dash, not, given, , said] = words[i].match(/^(--?)(no-)?([\w-]+)(=([^]*))?$/) ?? []
    if (!dash) {
      plain.push(words[i])
      continue
    }
    const camel = given.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
    const name = (dash === '-' && SHORT[camel]) || camel
    const kinds = [takes[name]?.type, ...(takes[name]?.oneOf ?? []).map(({ type }) => type)].flat().filter(Boolean)
    const isMere = kinds.length > 0 && kinds.every((kind) => kind === 'boolean')
    const next = words[i + 1]
    const value = said ?? (not || next === undefined || next.startsWith('-') || (isMere && !/^(true|false)$/.test(next)) ? undefined : words[++i])
    const isSwitch = value === undefined || (/^(true|false)$/.test(value) && (!kinds.length || kinds.includes('boolean')))
    if (isSwitch) flags[name] = !not && value !== 'false'
    else if (kinds.includes('array')) flags[name] = [...(Array.isArray(flags[name]) ? flags[name] : []), value]
    else if (kinds.includes('object')) flags[name] = { ...flags[name], [value.split('=')[0]]: value.slice(value.indexOf('=') + 1) }
    else flags[name] = kinds.includes('number') || (!kinds.length && /^\d+$/.test(value)) ? Number(value) : value
  }
  return { flags, plain }
}

/**
 * What the project itself says of how it is started, by each of its scripts that do it: `ng serve shop -c staging --port 4300`, `ng run shop:serve:staging`.
 * @param {string} [builder] what takes the rest of it
 * @returns {{ name?: string, configuration?: string, port?: number, heap?: number, allowed?: string[] | true, given: Record<string, any> }[]} `heap` is how much the program may keep in mind, as large sites ask for
 */
export function saidIn(root, builder = '') {
  const takes = takenBy(root, builder)
  return scriptsIn(root).flatMap((line) => commandsIn(line).flatMap((words) => {
    const at = words.findIndex((word, i) => /(^|[\\/])ng(\.\w+)?$/.test(word) && /^(serve|dev|s|run)$/.test(words[i + 1]))
    if (at < 0) return []
    const { flags, plain } = flagsOf(words.slice(at + 2), takes)
    const [name, target, own] = plain[0]?.split(':') ?? []
    if (words[at + 1] === 'run' && target !== 'serve') return []
    const { configuration = own, project, port, allowedHosts, ...others } = flags
    const heap = Number(line.match(/--max[-_]old[-_]space[-_]size[= ](\d+)/)?.[1])
    return [{
      ...((name || typeof project === 'string') && { name: name || project }),
      ...(typeof configuration === 'string' && { configuration }),
      ...(port > 0 && { port }),
      ...(heap > 0 && { heap }),
      ...(allowedHosts && { allowed: allowedHosts }),
      given: Object.fromEntries(Object.entries(others).filter(([one]) => !OURS.test(one))),
    }]
  }))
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
 * @property {Record<string, any>} given what the script says besides
 * @property {number} [port]
 * @property {number} [heap] how much memory the script lets it have, in megabytes
 * @property {string[] | true} allowed names that it answers to
 * @property {string} base the address that it stands at, "/" as a rule
 * @property {boolean} relative whether addresses in its pages count from there: its first page says so as a rule
 * @property {string} builder what serves it, `@angular/build:dev-server`
 * @property {string} maker what puts it together, `@angular/build:application`
 * @property {string} home the folder that it has in the project, "" for the project itself
 * @property {string} src the folder with its code
 * @property {string | null} index the page that it begins with
 * @property {string} main the code that it begins with
 * @property {Asset[]} assets
 * @property {string[]} styles sheets for all of its pages
 * @property {string} media where the site has the pictures of its style sheets
 * @property {string[]} made folders that it is built into
 * @property {string | null} types the settings for its types
 * @property {string[]} read other files that it reads only when it starts, by their names from the project
 * @property {string[]} configs those that may say what its code calls folders, the ones that count first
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
  const targets = (name) => projects[name]?.architect ?? projects[name]?.targets ?? {}
  const sites = Object.keys(projects).filter((name) => targets(name).serve?.builder && projects[name].projectType !== 'library')
  if (!sites.length) throw new StartError(`в файле ${file} нет сайта: ни у одного проекта нет команды serve.`)
  const said = saidIn(root, targets(sites[0]).serve.builder)
  const name = [chosen, said[0]?.name].find((one) => sites.includes(one)) ?? sites[0]
  // What a script says of one site is not for another.
  const { configuration: asked, port, heap, allowed, given } = said.find((one) => one.name === name) ?? said.find((one) => !one.name) ?? { given: {} }
  const { serve, build } = targets(name)
  const home = plainly(projects[name].root ?? '')
  const src = plainly(projects[name].sourceRoot ?? path.posix.join(home, 'src'))
  const options = { ...optionsOf(serve, asked), ...given }
  // `shop:build:staging`. What is left out of it is the project itself, its "build" and its settings for work.
  const [project, target, configuration] = String(options.buildTarget ?? options.browserTarget ?? '').split(':')
  const maker = targets(project || name)[target || 'build'] ?? build ?? {}
  const made = optionsOf(maker, configuration || (options.buildTarget ? undefined : 'development'))
  const index = made.index === false ? null : posix(typeof made.index === 'string' ? made.index : (made.index?.input ?? path.posix.join(src, 'index.html')))
  const href = index && read(path.join(root, index)).match(/<base\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/i)?.[2]
  const outputs = [made.outputPath?.base ?? made.outputPath].filter((dir) => typeof dir === 'string' && dir)
  const configs = [made.tsConfig, CODE_CONFIG].filter(Boolean)
  return {
    name,
    ...(asked && { configuration: asked }),
    given,
    port: port ?? (Number(options.port) || undefined),
    ...(heap && { heap }),
    allowed: allowed ?? options.allowedHosts ?? [],
    base: baseOf(options.servePath ?? made.baseHref ?? href),
    relative: (made.baseHref ?? href) !== undefined,
    builder: serve.builder,
    maker: maker.builder ?? '',
    home,
    // What it is made of may be in libraries beside it.
    src: sites.length === 1 && (home ? Object.keys(projects).length > 1 : hasOwnParts(root, projects, src, configs)) ? '.' : src || '.',
    index,
    main: path.posix.normalize(posix(made.browser ?? made.main ?? path.posix.join(src, 'main.ts'))),
    assets: (made.assets ?? []).map((one) => assetOf(root, one, src, home)).filter(Boolean),
    styles: (made.styles ?? []).map((one) => (typeof one === 'string' ? one : one.input)).filter(Boolean),
    media: made.outputPath?.media || 'media',
    made: outputs.length ? outputs : ['dist'],
    types: made.tsConfig ?? null,
    read: [made.tsConfig, options.proxyConfig].filter((file) => typeof file === 'string').map(plainly),
    configs,
    tests: targets(name).test ?? null,
  }
}

/** Whether the code of the site takes in a library of the project by its code, and not by what has been built of it. */
function hasOwnParts(root, projects, src, configs) {
  const { paths = [] } = pathsIn(configs.map((name) => path.join(root, name)).find((file) => fs.existsSync(file)) ?? '')
  const all = Object.values(projects).filter(({ projectType }) => projectType === 'library').map(({ root: home = '', sourceRoot = path.posix.join(home, 'src') }) => path.join(root, sourceRoot) + path.sep)
  return all.some((dir) => !dir.startsWith(path.join(root, src || '.') + path.sep) && paths.some(({ places }) => places.some((at) => at.startsWith(dir))))
}

/** Written as a mere path, `src/assets`, they keep the place that they have in the code of the site. */
function assetOf(root, asset, src, home) {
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

/** The stylesheets of the project that all of its pages have. Others that are named in the same place come from packages. */
export const commonSheets = (root, { styles }) => styles.map((one) => path.posix.normalize(posix(one))).filter((file) => !/(^|\/)node_modules\//.test(file) && fs.existsSync(path.join(root, file)))

/** The file behind an address of the site that it gives out by itself: `src/favicon.ico` for `/favicon.ico`. */
export const fileOf = ({ assets }, address) => {
  const one = assets.find(({ glob, input, output }) => !/[*{?[]/.test(glob) && isOurs(path.posix.join(input, glob)) && address === path.posix.join('/', output, glob))
  return one ? path.posix.join(one.input, one.glob) : null
}
