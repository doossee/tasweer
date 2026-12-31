// Which component of Angular a tag stands for. A component says itself what it is known by, `selector: "button[appButton]"`, so it takes a look at
// all classes of the project, and at those of packages that it takes components from, to tell what a template is made of.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { parse } from '@babel/parser'
import { readExports, typesIn } from './parse.js'
import { resolver } from './resolve.js'

const KIND = /^(Component|Directive|Pipe|NgModule)$/
/** Whether a file makes something that templates know. */
export const hasClasses = (code) => /@(Component|Directive|Pipe|NgModule)\s*\(/.test(code)
/** The code of a class. It has no elements in it, so `<` may begin a type. */
export const readCode = (code) => parse(code, { sourceType: 'module', plugins: ['typescript', 'decorators-legacy', 'decoratorAutoAccessors', 'explicitResourceManagement'] })

const nameOf = ({ computed, key }) => (computed ? null : (key?.name ?? key?.value))
/** What an object of the code says under a name. */
export const said = (object, name) => object?.properties?.find((p) => p.type === 'ObjectProperty' && nameOf(p) === name)?.value ?? null
/** Words of the code that nothing else goes into. Null for anything else. */
export const textOf = (node) => (node?.type === 'StringLiteral' ? node.value : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null)
const isNoted = (member, name) => member.decorators?.find(({ expression: e }) => (e.callee ?? e).name === name)
/** Names in a list, also those that the list hands on: `[...CARD, Button]`. */
const namesIn = (list) => (list?.type === 'ArrayExpression' ? list.elements.flatMap((e) => (e?.type === 'Identifier' ? [e.name] : e?.type === 'SpreadElement' && e.argument.type === 'Identifier' ? [e.argument.name] : e?.type === 'ArrayExpression' ? namesIn(e) : e?.type === 'CallExpression' && e.callee.type === 'MemberExpression' ? [e.callee.object.name] : [])) : [])

/**
 * A class of Angular as its file has it.
 * @typedef {{ line: object, node: object, name: string, kind: 'Component' | 'Directive' | 'Pipe' | 'NgModule', by: object, meta: object | null }} Made `line` is the whole line of the code, `by` what the class is marked with, and `meta` the settings in it
 * @returns {Made[]}
 */
export function classesIn({ program }) {
  return program.body.flatMap((line) => {
    const node = /^Export(Named|Default)Declaration$/.test(line.type) ? line.declaration : line
    const by = node?.type === 'ClassDeclaration' && node.id ? node.decorators?.find(({ expression: e }) => e.type === 'CallExpression' && KIND.test(e.callee.name)) : null
    if (!by) return []
    const [given] = by.expression.arguments
    return [{ line, node, name: node.id.name, kind: by.expression.callee.name, by, meta: given?.type === 'ObjectExpression' ? given : null }]
  })
}

/**
 * What a class says of the tag that it is for: `host: { '[class]': 'classes()' }`, or a mark on one of its members.
 * @returns {{ name: string, value?: object, member?: object, made?: object, start: number, end: number }[]} `value` is a string of the code, `member` what gives the value, and `made` a function that does
 */
export function hostOf({ node, meta }) {
  const found = (said(meta, 'host')?.properties ?? []).flatMap((p) => (p.type === 'ObjectProperty' && nameOf(p) ? [{ name: String(nameOf(p)), value: p.value, start: p.start, end: p.end }] : []))
  for (const member of node.body.body) {
    const noted = isNoted(member, 'HostBinding')
    if (noted) found.push({ name: `[${textOf(noted.expression.arguments?.[0]) ?? member.key?.name}]`, member, start: member.start, end: member.end })
    // `constructor() { classes(() => 'flex gap-2') }` is how the components of spartan.ng say it.
    if (member.kind !== 'constructor') continue
    for (const { expression: e } of member.body.body) {
      const [made] = e?.type === 'CallExpression' && e.callee.name === 'classes' ? e.arguments : []
      if (/Function/.test(made?.type)) found.push({ name: '[class]', made, start: e.start, end: e.end })
    }
  }
  return found
}
/** Styles that stand in the settings of the classes of a file, between quotes. */
export function stylesIn(ast) {
  const all = [...ast.program.body.map((line) => (line.declaration ?? line).settings), ...classesIn(ast).map(({ meta }) => meta)].map((meta) => said(meta, 'styles'))
  return all.flatMap((node) => (node?.type === 'ArrayExpression' ? node.elements : [node])).filter((node) => /^(String|Template)Literal$/.test(node?.type))
}
const isLook = ({ name }) => /^\[?(class|className|ngClass)(\]|\.|$)/.test(name)

/** What people call a component: `HlmCardTitle` and `CardTitleComponent` are both a CardTitle. */
export const plainName = (name) => name.replace(/(Component|Directive)$/, '').replace(/^(Hlm|Zard|Ui|App|Ngx|My)(?=[A-Z][a-z])/, '') || name
/** The same model with the names that people use: where nothing else is a Card, CardComponent is one. */
export function inPlainNames({ components, insertable, ...model }) {
  const all = Object.values(components).map(({ name }) => plainName(name))
  const spoken = (name) => (all.indexOf(plainName(name)) === all.lastIndexOf(plainName(name)) ? plainName(name) : name)
  return { ...model, components: Object.fromEntries(Object.entries(components).map(([key, one]) => [key, { ...one, name: spoken(one.name) }])), insertable: insertable.map((one) => ({ ...one, name: spoken(one.name) })) }
}
const TAGS = { button: /^Button$|(Trigger|Close|Toggle)$/, a: /Link$/, table: /^Table$/, thead: /^T(ableHeader|Head)$/, tbody: /^T(ableB|B)ody$/, tr: /^T(ableRow|r)$/, th: /^T(ableHead|h)$/, td: /^T(ableCell|d)$/, input: /^Input$/, textarea: /^Textarea$/, label: /^Label$/, ol: /^BreadcrumbList$/, li: /^Breadcrumb(Item|Separator)$/, nav: /^Breadcrumb$/, span: /^(BreadcrumbPage|Badge)$/, h3: /Title$/, p: /Description$/ }
/** The tag for a component that may be put on any, `[appCard]`, by what it is called. */
export const usualTag = (name) => Object.keys(TAGS).find((tag) => TAGS[tag].test(plainName(name))) ?? 'div'

const NOWHERE = { start: 0, end: 0 }
const KINDS = { StringLiteral: 'TSStringKeyword', TemplateLiteral: 'TSStringKeyword', NumericLiteral: 'TSNumberKeyword', BooleanLiteral: 'TSBooleanKeyword' }
/** What a member of a class takes from outside: `input('x')`, `model()`, or `@Input() x`. Null for any other. */
function inputOf(member) {
  const noted = isNoted(member, 'Input')
  if (noted) {
    const [how] = noted.expression.arguments ?? []
    const type = member.typeAnnotation ?? member.params?.[0]?.typeAnnotation
    return { alias: textOf(how) ?? textOf(said(how, 'alias')), isRequired: said(how, 'required')?.value === true, type: type?.typeAnnotation, usual: member.value ?? null }
  }
  const { value } = member
  if (value?.type !== 'CallExpression') return null
  const { callee } = value
  const isRequired = callee.type === 'MemberExpression' && callee.property.name === 'required'
  if (!/^(input|model)$/.test((isRequired ? callee.object : callee).name)) return null
  const [first, second] = value.arguments
  return { alias: textOf(said(isRequired ? first : second, 'alias')), isRequired, type: (value.typeParameters ?? value.typeArguments)?.params[0], usual: isRequired ? null : (first ?? null) }
}

/** What a component takes, as the first parameter that a function of React would have. */
export function paramsOf({ node, meta }) {
  const all = node.body.body.flatMap((member) => {
    const found = inputOf(member)
    return found && member.key?.name ? [{ name: found.alias ?? member.key.name, member, ...found }] : []
  })
  // `inputs: ['size', 'tone: look']`, as it was written before.
  for (const e of said(meta, 'inputs')?.elements ?? []) {
    const [name, alias = name] = (textOf(e) ?? textOf(said(e, 'name')) ?? '').split(':').map((part) => part.trim())
    if (name && !all.some((one) => one.name === alias)) all.push({ name: alias, member: node.body.body.find((m) => m.key?.name === name) ?? {}, isRequired: said(e, 'required')?.value === true, type: node.body.body.find((m) => m.key?.name === name)?.typeAnnotation?.typeAnnotation, usual: null })
  }
  if (!all.length) return []
  const id = (name) => ({ type: 'Identifier', name, ...NOWHERE })
  const members = all.map(({ name, member, isRequired, type, usual }) => {
    const known = type ?? (KINDS[usual?.type] && { type: KINDS[usual.type] })
    return { type: 'TSPropertySignature', key: id(name), optional: !isRequired, leadingComments: member.leadingComments, ...(known && { typeAnnotation: { typeAnnotation: known } }) }
  })
  const properties = all.map(({ name, usual }) => ({ type: 'ObjectProperty', key: id(name), value: usual ? { type: 'AssignmentPattern', left: id(name), right: usual, ...NOWHERE } : id(name), ...NOWHERE }))
  return [{ type: 'ObjectPattern', properties, typeAnnotation: { typeAnnotation: { type: 'TSTypeLiteral', members } }, ...NOWHERE }]
}

/**
 * One way that a class is known by: `button[appButton]:not([plain])`.
 * @typedef {{ tag: string | null, attrs: [string, string][], classes: string[], not: Selector[] }} Selector
 * @returns {Selector[]}
 */
export function readSelector(text) {
  const all = []
  let one = null
  const parts = /\s*(,)\s*|:not\(((?:[^()"']|"[^"]*"|'[^']*')*)\)|\[\s*([^\]=\s]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\]]*?))\s*)?\]|\.([\w-]+)|([\w-]+|\*)/gy
  const fresh = () => (one = { tag: null, attrs: [], classes: [], not: [] })
  const line = String(text ?? '').replace(/\s+/g, ' ').trim()
  for (const [, comma, not, name, double, single, plain, cls, tag] of line.matchAll(parts)) {
    if (comma) one = null
    else if (!one) all.push(fresh())
    if (comma) continue
    if (not !== undefined) one.not.push(...readSelector(not))
    else if (name) one.attrs.push([name, double ?? single ?? plain ?? ''])
    else if (cls) one.classes.push(cls)
    else if (tag !== '*') one.tag = tag
  }
  return all
}
const isKnownBy = ({ tag, attrs, classes, not }, el) =>
  (!tag || tag === el.tag) && attrs.every(([name, value]) => el.attrs.has(name) && (!value || el.attrs.get(name) === value)) && classes.every((cls) => el.classes.includes(cls)) && !not.some((one) => isKnownBy(one, el))

const [ENDS, DECLARED] = [/^(?:\.\/)?|\.d\.[cm]?ts$/g, /ɵɵ(Component|Directive|Pipe|NgModule)Declaration<(?:\w+\.)?([\w$]+)(?:<[^"]*?>)?,\s*(?:"((?:[^"\\]|\\.)*)"|never)([^;]*)/g]
/** `export { NgForOf as NgFor }`: one class by two names. */
const RENAMED = /(?<=export\s*\{[^}]*)\b([\w$]+) as ([\w$]+)/g
/** What packages tell of their classes, by the folders that the types lie in. */
const packages = new Map()
/** All classes of a package that templates may know. Its types say what each of them is known by. */
function typesOf(root, source) {
  const parts = source.split('/')
  const name = parts.splice(0, source.startsWith('@') ? 2 : 1).join('/')
  let dir = root
  for (; !fs.existsSync(path.join(dir, 'node_modules', name, 'package.json')); dir = path.dirname(dir)) if (dir === path.dirname(dir)) return null
  const home = path.join(dir, 'node_modules', name)
  const key = `${home}\0${parts.join('/')}`
  const file = path.join(home, 'package.json')
  const stamp = fs.statSync(file).mtimeMs
  const known = packages.get(key)
  if (known?.stamp === stamp) return known.found
  const found = new Map()
  packages.set(key, { stamp, found })
  try {
    const { exports = {}, typings, types = typings } = JSON.parse(fs.readFileSync(file, 'utf8'))
    const at = parts.length ? exports[`./${parts.join('/')}`]?.types ?? `./${parts.join('/')}/index.d.ts` : (exports['.']?.types ?? types)
    if (!at) return found
    const folder = path.dirname(path.join(home, at))
    const stem = path.basename(at).replace(ENDS, '')
    const renamed = []
    for (const one of fs.readdirSync(folder, { recursive: parts.length > 0 || folder !== home })) {
      if (!/\.d\.[cm]?ts$/.test(one)) continue
      const text = fs.readFileSync(path.join(folder, one), 'utf8')
      // Its other files call things by letters for each other.
      if (one === path.basename(at)) renamed.push(...text.matchAll(RENAMED))
      for (const [, kind, name, selector, rest] of text.matchAll(DECLARED)) {
        if (found.has(name) && !one.startsWith(stem)) continue
        found.set(name, { kind, selector: selector ?? null, ...(kind === 'NgModule' && { gives: [...rest.slice(rest.lastIndexOf('[')).matchAll(/typeof\s+(?:\w+\.)?([\w$]+)/g)].map((m) => m[1]) }) })
      }
    }
    for (const [, name, other] of renamed) if (found.has(name) && !found.has(other)) found.set(other, Object.assign(found.get(name), { names: [name, ...(found.get(name).names ?? []).slice(1), other] }))
  } catch (error) {
    if (!(error instanceof SyntaxError) && !error.code) throw error
  }
  return found
}

/** Files that the settings of a class name from its own one. */
const filesIn = (from, ...nodes) => nodes.map(textOf).filter(Boolean).map((url) => path.posix.normalize(path.posix.join(path.posix.dirname(from), url)))

/** What a file of classes says of them, once for each version of it. */
const files = new Map()
function readFile(file, code) {
  const rev = createHash('sha1').update(code).digest('hex').slice(0, 12)
  const known = files.get(file)
  if (known?.rev === rev) return known
  const made = { rev, ast: null, all: [], imports: new Map(), lists: new Map(), passed: new Map(), stars: [] }
  files.set(file, made)
  try {
    made.ast = readCode(code)
  } catch {
    return made // Somebody is in the middle of changing it.
  }
  Object.assign(made, readExports(made.ast))
  for (const line of made.ast.program.body) {
    if (line.type === 'ImportDeclaration') for (const s of line.specifiers) made.imports.set(s.local.name, { source: line.source.value, imported: s.imported?.name ?? s.imported?.value ?? 'default' })
    // `export const CARD = [Card, CardTitle] as const` stands for all of them.
    for (const { id, init } of (line.declaration ?? line).declarations ?? []) {
      const list = init?.type === 'TSAsExpression' ? init.expression : init
      if (id.name && list?.type === 'ArrayExpression') made.lists.set(id.name, namesIn(list))
    }
  }
  made.all = classesIn(made.ast).map((one) => {
    const { name, kind, meta } = one
    const [template] = filesIn(file, said(meta, 'templateUrl'))
    return {
      // A pipe is known by its name: `| fileSize`.
      one, file, name, kind, selector: textOf(said(meta, kind === 'Pipe' ? 'name' : 'selector')), template: template ?? null,
      sheets: filesIn(file, said(meta, 'styleUrl'), ...(said(meta, 'styleUrls')?.elements ?? [])),
      uses: namesIn(said(meta, 'imports')), gives: namesIn(said(meta, 'exports')), holds: namesIn(said(meta, 'declarations')),
      isApart: kind !== 'NgModule' && said(meta, 'standalone')?.value === false,
      /** Whether it gives its tag a look of its own. */
      isDressed: hostOf(one).some(isLook),
      params: paramsOf(one),
      /** Names that its template may use. */
      members: one.node.body.body.flatMap((m) => [m.key?.name, ...(m.kind === 'constructor' ? m.params.map((p) => (p.parameter?.left ?? p.parameter)?.name) : [])]).filter((n) => typeof n === 'string' && n !== 'constructor'),
    }
  })
  return made
}

/** What the classes of a file take from packages. */
const takenBy = ({ all, imports }) => [...new Set(all.flatMap(({ uses, gives }) => [...uses, ...gives]))].map((name) => imports.get(name)).filter((from) => from && !from.source.startsWith('.'))
export const takenIn = (file, code) => takenBy(readFile(file, code))

/**
 * All classes of a project that its templates may know.
 * @typedef {object} Known what a tag stands for
 * @property {string} name the class
 * @property {'Component' | 'Directive' | 'Pipe'} kind
 * @property {string | null} file where it is made. Null for one that comes from a package
 * @property {string | null} source the package that it comes from
 */
export class Selectors {
  /**
   * @param {string} root
   * @param {Map<string, string>} codes the files that make classes, by their names from the project
   * @param {{ source: string, imported: string }[]} more what the drafts have brought into templates from packages before any class takes it, and what they have taken out of classes: the templates on the disk still have it
   * @param {Map<string, string>} drafted other files of the code that the drafts have changed or added, `index.ts` that hands classes on
   * @param {() => string[]} [configs] the settings of TypeScript that count here
   */
  constructor(root, codes = new Map(), more = [], drafted = new Map(), configs = undefined) {
    this.root = root
    this.codes = codes
    this.drafted = drafted
    const isThere = (full) => [codes, drafted].some((files) => files.has(path.relative(root, full).split(path.sep).join('/')))
    this.find = resolver(root, { isThere, configs })
    /** @type {Map<string, object[]>} files of templates, each with the classes that show it: one as a rule */
    this.templates = new Map()
    /** Classes of the project: `src/app/ui/card.ts#Card`. */
    this.classes = new Map()
    /** Files that belong together: that of a class, and those of its templates. */
    this.halves = new Map()
    this.byTag = new Map()
    this.byAttr = new Map()
    this.byPipe = new Map()
    this.others = []
    const read = [...codes].map(([file, code]) => [file, readFile(file, code)])
    for (const [file, { rev, all, imports, ast }] of read) {
      for (const made of all) {
        const one = { ...made, rev, imports, types: () => typesIn(ast) }
        this.classes.set(`${file}#${made.name}`, one)
        if (made.template) {
          this.templates.set(made.template, [...(this.templates.get(made.template) ?? []), one])
          this.halves.set(made.template, [...(this.halves.get(made.template) ?? []), file])
          this.halves.set(file, [...(this.halves.get(file) ?? []), made.template])
        }
        this.add(made.selector, { name: made.name, kind: made.kind, file, source: null })
      }
    }
    /** What is known of the classes of packages, by the package and the name: `@angular/router#RouterLink`. */
    this.taken = new Map()
    for (const one of [...read.flatMap(([, one]) => takenBy(one)), ...more]) this.take(one)
    const told = [...this.classes.values()].map(({ file, name, kind, selector, template, isApart, params }) => [file, name, kind, selector, template, isApart, params[0]?.properties.map((p) => p.key.name)])
    /** Another one whenever a tag may stand for something else. */
    this.stamp = createHash('sha1').update(JSON.stringify([told, [...this.taken.keys()].sort()])).digest('hex').slice(0, 12)
  }

  /** What comes from a package, with all that a module of it stands for. */
  take({ source, imported }) {
    const key = `${source}#${imported}`
    if (this.taken.has(key)) return
    const found = typesOf(this.root, source)?.get(imported) ?? null
    this.taken.set(key, found)
    if (found?.gives) for (const name of found.gives) this.take({ source, imported: name })
    else if (found) this.add(found.selector, { name: imported, kind: found.kind, file: null, source })
  }

  add(selector, known) {
    if (known.kind === 'Pipe') return void this.byPipe.set(selector, [...(this.byPipe.get(selector) ?? []), known])
    for (const way of readSelector(selector)) {
      const [group, key] = way.tag ? [this.byTag, way.tag] : way.attrs.length ? [this.byAttr, way.attrs[0][0]] : [null, null]
      const one = { way, known }
      if (group) group.set(key, [...(group.get(key) ?? []), one])
      else this.others.push(one)
    }
  }

  /**
   * What a tag of a template stands for: the component that fills it, or else a directive of the project that dresses it.
   * @param {{ tag: string, attrs: Map<string, string>, classes: string[] }} el
   * @param {string[]} [near] names that the class of this template takes, for the case that several go by the same selector
   * @returns {Known[]} the best one first
   */
  meant(el, near = []) {
    const all = [...(this.byTag.get(el.tag) ?? []), ...[...el.attrs.keys()].flatMap((name) => this.byAttr.get(name) ?? []), ...this.others].filter(({ way }) => isKnownBy(way, el)).map(({ known }) => known)
    const rank = ({ kind, file, name }) => (kind === 'Component' ? 0 : file ? 2 : 4) + (near.length && !near.includes(name) ? 1 : 0)
    return [...new Set(all)].sort((a, b) => rank(a) - rank(b))
  }

  /** The class that shows a template. Null for a file that is none. */
  of(file) {
    return this.templates.get(file)?.[0] ?? null
  }
  /** All classes that show what a file has under a name. */
  allOf(file, name) {
    const own = this.classes.get(`${file}#${name}`)
    return own ? [own] : (this.templates.get(file) ?? [])
  }

  /** The other half of a file: the templates of its classes, or the class that shows this template. */
  besides(file) {
    return this.halves.get(file) ?? []
  }

  /** The files that may hold styles for what a file shows: those of its class, and the class itself. */
  sheetsOf(file) {
    return [...this.classes.values()].filter((one) => one.file === file || one.template === file).flatMap((one) => [one.file, ...one.sheets])
  }

  /** Where the markup of a component is: in the file of its class, or in one of its own. */
  homeOf(file, name) {
    return `${this.classes.get(`${file}#${name}`)?.template ?? file}#${name}`
  }

  /** The class that a file has under a name, or that shows the template in it. */
  classOf(file, name) {
    return this.classes.get(`${file}#${name}`) ?? this.of(file)
  }

  /** A file of the project as a bundler would find it. Null for a package. */
  fileAt(source, file) {
    const found = this.find(source, path.join(this.root, file))
    return found && !found.includes('/node_modules/') ? path.relative(this.root, found).split(path.sep).join('/') : null
  }
  read(file) {
    try {
      return readFile(file, this.codes.get(file) ?? this.drafted.get(file) ?? fs.readFileSync(path.join(this.root, file), 'utf8'))
    } catch (error) {
      if (!error.code) throw error
      return null
    }
  }

  /** Where something is made that a file has under a name: `src/app/ui/card.ts#Card`, or `@angular/router#RouterLink`. Index files pass it on. */
  keyOf(file, name, deep = 0) {
    const from = this.read(file)?.imports.get(name)
    return from ? this.behind(from.source, from.imported, file, deep) : `${file}#${name}`
  }
  behind(source, name, file, deep = 0) {
    const at = this.fileAt(source, file)
    if (!at) return `${source}#${name}`
    const made = deep < 8 ? this.read(at) : null
    if (!made) return null
    const local = made.exports?.get(name)
    if (local) return this.keyOf(at, local, deep + 1)
    const passed = made.passed.get(name)
    if (passed) return this.behind(passed.source, passed.imported, at, deep + 1)
    for (const star of made.stars) {
      const found = this.behind(star, name, at, deep + 1)
      if (found && this.classes.has(found)) return found
    }
    return null
  }

  /** The modules by the classes that they hold, `declarations`, or that they give to others, `exports`: `src/app/ui/card.ts#Card`. Lists that are made elsewhere count too: `[App, ...PAGES]`. */
  modulesBy(what) {
    this.modules ??= Object.fromEntries(['holds', 'gives'].map((way) => {
      const found = new Map()
      for (const one of this.classes.values()) if (one.kind === 'NgModule') for (const key of this.listed(one.file, one[way])) if (!found.has(key)) found.set(key, one)
      return [way, found]
    }))
    return this.modules[what]
  }
  /** What names of a file stand for, with all that is in a list where one of them is a list. */
  listed(file, names, found = new Set()) {
    for (const name of names) {
      const key = this.keyOf(file, name)
      if (!key || found.has(key)) continue
      found.add(key)
      const [home, own] = key.split('#')
      if (/\.[cm]?ts$/.test(home)) this.listed(home, this.read(home)?.lists.get(own) ?? [], found)
    }
    return found
  }

  /** The class that says what a template may use: that of the template, or the module that it belongs to. Null when no module says that it does. */
  takerOf(one) {
    return one?.isApart ? (this.modulesBy('holds').get(`${one.file}#${one.name}`) ?? null) : one
  }

  /** What a class has to take for another one: that itself, or the module that gives it. Null for one that its module keeps to itself. */
  giverOf(one) {
    const key = `${one.file}#${one.name}`
    return one.file && this.classes.get(key)?.isApart ? (this.modulesBy('gives').get(key) ?? null) : one
  }

  /** All that a template knows once its class takes this. A module hands on what it gives, and `export const CARD = [Card, CardTitle]` all that it lists. */
  comesWith(key, found = new Set()) {
    if (!key || found.has(key)) return found
    found.add(key)
    const [file, name] = key.split('#')
    if (this.taken.has(key)) for (const next of this.taken.get(key)?.gives ?? this.taken.get(key)?.names ?? []) this.comesWith(`${file}#${next}`, found)
    else if (/\.[cm]?ts$/.test(file)) for (const next of this.classes.get(key)?.gives ?? this.read(file)?.lists.get(name) ?? []) this.comesWith(this.keyOf(file, next), found)
    return found
  }
  /** All that the template of a class knows, by where it is made: what it takes, and what comes with that. */
  reaches(one) {
    const taker = this.takerOf(one)
    const found = new Set()
    for (const name of [...(taker?.uses ?? []), ...(taker?.holds ?? [])]) this.comesWith(this.keyOf(taker.file, name), found)
    return found
  }
  /** What another class has to take for its template to know this too, the way that this class has it: the thing itself, or the module that it comes with. Null when nobody hands it on. */
  sourceOf(one, key) {
    const taker = this.takerOf(one)
    // A list that is made in the file of the class is for nobody else.
    const ways = (taker?.uses ?? []).filter((name) => this.read(taker.file)?.imports.has(name) || this.classes.has(`${taker.file}#${name}`)).map((name) => this.keyOf(taker.file, name))
    const way = ways.find((at) => at === key) ?? ways.find((at) => this.comesWith(at).has(key))
    if (way) return way
    const made = this.classes.get(key)
    const giver = made && this.giverOf(made)
    return giver ? `${giver.file}#${giver.name}` : null
  }

  /** How a file of the project gets something: the way that most of the others do it, or right from where it is made. */
  pathTo(key, file) {
    const [home, name] = key.split('#')
    if (this.taken.has(key)) return home
    const count = new Map()
    for (const other of this.codes.keys()) {
      for (const [local, { source, imported }] of this.read(other).imports) {
        if (imported !== name || this.keyOf(other, local) !== key) continue
        const way = source.startsWith('.') ? this.fileAt(source, other) : source
        count.set(way, (count.get(way) ?? 0) + 1)
      }
    }
    const [way = home] = [...count].sort((a, b) => b[1] - a[1])[0] ?? []
    if (!/\.[cm]?ts$/.test(way)) return way
    return path.posix.relative(path.posix.dirname(file), way.replace(/(\/index)?\.[cm]?ts$/, '')).replace(/^(?!\.)/, './') || '.'
  }

  /** What has to be known besides the text of a file to read it. */
  about(file) {
    return `${this.stamp} ${this.of(file)?.rev ?? ''}`
  }

  /** The class of the project that goes by a name, if any. */
  madeAs(name) {
    return [...this.classes.values()].find((one) => one.name === name && one.selector)
  }
  /** All ways that a class of the project or of a package goes by. */
  waysOf(name) {
    const own = this.madeAs(name) ?? [...this.taken].find(([key, one]) => one && key.endsWith(`#${name}`))?.[1]
    return readSelector(own?.selector)
  }

  /**
   * How a component is written in a template: its tag, and what else says that it is one.
   * @param {string} [tag] the tag that is there. It stays when the component is known by an attribute of it
   * @returns {{ tag: string, attrs: [string, string][], classes: string[] } | null}
   */
  written(name, tag) {
    const ways = this.waysOf(name)
    const way = ways.find((one) => one.tag === tag) ?? ways.find((one) => !one.tag) ?? ways[0]
    if (!way) return null
    // What it is known by may be something that it takes: `<button appButton="plain">`. Its type may leave no place for nothing then.
    const takes = this.madeAs(name)?.params[0]?.properties ?? []
    const usual = (attr) => textOf(takes.find(({ key }) => key.name === attr)?.value.right) ?? ''
    return { tag: way.tag ?? tag ?? usualTag(name), attrs: way.attrs.map(([key, value]) => [key, value || usual(key)]), classes: way.classes }
  }
}
