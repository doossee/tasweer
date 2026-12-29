// Sets of icons for Svelte come the way they were written: a file of markup for each icon. Only a compiler makes something of them, and
// two thousand files are too many to read at once for one drawing. So here a file is read when somebody asks for what is in it.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { parse } from '@babel/parser'
import MagicString from 'magic-string'

const ENDINGS = ['', '.js', '.svelte', '.svelte.js', '/index.js']
const ONE_LINE = /^(?:\s|\/\*[^]*?\*\/)*export \{ default \} from ["']([^"']+)["'];?\s*$/
const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false

/** Files of packages with their imports, for a place where nothing makes modules of them. Something that is only handed on is looked for when it is asked for. */
class Shelf {
  constructor(compiler) {
    this.compiler = compiler
    this.read = new Map()
    this.run = new Map()
  }

  /** The file that an import leads to. Null for one that Node can load by itself. */
  find(source, from) {
    if (/^\.{1,2}(\/|$)/.test(source)) return ENDINGS.map((end) => path.resolve(path.dirname(from), source) + end).find(isFile) ?? null
    const file = createRequire(from).resolve(source)
    return path.isAbsolute(file) && /\bsvelte\b/.test(file.slice(file.lastIndexOf('node_modules'))) && !/node_modules[\\/]svelte[\\/]/.test(file) ? file : null
  }

  /** The code of a file, with the names that it only hands on. */
  open(file) {
    if (this.read.has(file)) return this.read.get(file)
    const text = fs.readFileSync(file, 'utf8')
    const how = { generate: 'server', filename: file }
    const code = file.endsWith('.svelte') ? this.compiler.compile(text, { ...how, css: 'external' }).js.code : /\.svelte\.js$/.test(file) ? this.compiler.compileModule(text, how).js.code : text
    const page = { code, body: parse(code, { sourceType: 'module' }).program.body, passed: new Map(), stars: [] }
    for (const node of page.body) {
      if (node.type === 'ExportAllDeclaration') page.stars.push(node.source.value)
      if (node.type === 'ExportNamedDeclaration' && node.source) for (const s of node.specifiers) page.passed.set(s.exported.name ?? s.exported.value, { source: node.source.value, imported: s.type === 'ExportNamespaceSpecifier' ? '*' : (s.local.name ?? s.local.value) })
    }
    this.read.set(file, page)
    return page
  }

  /** The files that the names of this one come from: `{ House: { file: '…/house.svelte', name: 'default' } }`. */
  names(file, seen = new Set()) {
    const found = new Map()
    if (seen.has(file) || !file) return found
    seen.add(file)
    const { passed, stars } = this.open(file)
    for (const source of stars) for (const [name, at] of this.names(this.find(source, file), seen)) if (name !== 'default') found.set(name, at)
    for (const [name, { source, imported }] of passed) if (imported !== '*') found.set(name, this.origin(this.find(source, file), imported))
    return found
  }
  /** Where something is in truth. An icon that has got another name has a file for the old one too, of one line. */
  origin(file, name) {
    if (!file || file.endsWith('.svelte')) return { file, name }
    const [, source] = name === 'default' ? (fs.readFileSync(file, 'utf8').match(ONE_LINE) ?? []) : []
    return source ? this.origin(this.find(source, file), name) : (this.names(file).get(name) ?? { file, name })
  }

  /** What a file gives to those who import it. */
  load(file) {
    if (this.run.has(file)) return this.run.get(file)
    const given = {}
    this.run.set(file, given)
    const { code, body, passed, stars } = this.open(file)
    const take = (source) => {
      const at = this.find(source, file)
      return at ? this.load(at) : createRequire(file)(source)
    }
    const s = new MagicString(code)
    const [imports, exports] = [[], []]
    for (const node of body) {
      if (node.type === 'ImportDeclaration') {
        const from = `take(${JSON.stringify(node.source.value)})`
        for (const { type, local, imported } of node.specifiers) imports.push(`const ${local.name} = ${from}${type === 'ImportNamespaceSpecifier' ? '' : `[${JSON.stringify(type === 'ImportDefaultSpecifier' ? 'default' : (imported.name ?? imported.value))}]`}`)
        if (!node.specifiers.length) imports.push(from)
        s.remove(node.start, node.end)
      } else if (node.type === 'ExportDefaultDeclaration') {
        const { id } = node.declaration
        s.overwrite(node.start, node.declaration.start, id ? '' : 'given.default = ')
        if (id) exports.push(`given.default = ${id.name}`)
      } else if (node.type === 'ExportNamedDeclaration' && node.declaration) {
        s.remove(node.start, node.declaration.start)
        const { id, declarations } = node.declaration
        for (const { name } of declarations?.map((d) => d.id) ?? [id]) exports.push(`given.${name} = ${name}`)
      } else if (/^Export/.test(node.type)) {
        if (!node.source) for (const { local, exported } of node.specifiers) exports.push(`given[${JSON.stringify(exported.name ?? exported.value)}] = ${local.name}`)
        s.remove(node.start, node.end)
      }
    }
    for (const [name, { source, imported }] of passed) Object.defineProperty(given, name, { enumerable: true, configurable: true, get: () => (imported === '*' ? take(source) : take(source)[imported]) })
    for (const source of stars) {
      const { default: _, ...others } = Object.getOwnPropertyDescriptors(take(source))
      Object.defineProperties(given, others)
    }
    new Function('take', 'given', `'use strict'\n${imports.join('\n')}\n${s}\n${exports.join('\n')}`)(take, given)
    return given
  }
}

/** What is the same for a name and for the file of an icon: `ArrowDown01` and `arrow-down-0-1`. */
export const plainName = (name) => name.toLowerCase().replace(/[^a-z\d]/g, '')
/** Some drawings say themselves what they are: `class="lucide lucide-house"`. */
const TOLD = /^(?:lucide|tabler-icon)-(.+)$/

/**
 * A set of icons as icondrawer.js wants it.
 * @param {string} from a file of the project: an import leads from there to the package
 */
export function openSvelte(source, from) {
  const need = createRequire(from)
  const { render } = need('svelte/server')
  const shelf = new Shelf(need('svelte/compiler'))
  const names = new Map()
  const called = new Map()
  const same = new Map()
  for (const [name, at] of [...shelf.names(need.resolve(source))].sort(([a], [b]) => a.length - b.length)) {
    if (!/^[A-Z]/.test(name) || !at.file?.endsWith('.svelte')) continue
    const key = `${at.file}#${at.name}`
    const one = same.get(key) ?? same.set(key, at).get(key)
    names.set(one, [...(names.get(one) ?? []), name])
    called.set(plainName(name), one)
  }
  const find = (name) => called.get(plainName(name)) ?? called.get(`icon${plainName(name)}`)
  return {
    names,
    /** A page of Svelte tells by what name the code calls a component, and most call an icon as the set does. */
    calledSo: (all) => [...new Set(all.flatMap((name) => find(name) ?? []))],
    toldBy: (svg) => (svg.match(/^<svg\b[^>]*\sclass="([^"]*)"/)?.[1].split(/\s+/) ?? []).flatMap((word) => word.match(TOLD)?.[1] ?? []),
    draw: (one, props) => render(shelf.load(one.file)[one.name], { props }).body.replace(/<!--[^]*?-->/g, ''),
  }
}
