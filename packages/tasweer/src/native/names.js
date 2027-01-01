// What a name of the code stands for, in whatever file of the app that is: `theme.colors` leads to the object with the colours.
import { nameOf } from '../looks.js'
import { chainOf, parseSource, thawed } from '../nodes.js'
import { readExports } from '../parse.js'

/** So many names may lead from one to another. */
const DEEP = 8

const tops = new WeakMap()
/** The constants at the top of a file. What it gives away without a name goes by `default`. */
export function topsOf(ast) {
  if (!tops.has(ast)) {
    const found = new Map()
    for (const line of ast.program.body) {
      const made = line.declaration ?? line
      for (const { id, init } of made.kind === 'const' ? made.declarations : []) if (id.type === 'Identifier' && init) found.set(id.name, init)
      if (line.type === 'ExportDefaultDeclaration' && !/Declaration$/.test(made.type) && made.type !== 'Identifier') found.set('default', made)
    }
    tops.set(ast, found)
  }
  return tops.get(ast)
}

const importsOf = (ast) =>
  ast.program.body.flatMap((line) => (line.type === 'ImportDeclaration' && line.importKind !== 'type' ? line.specifiers.map((s) => ({ local: s.local.name, imported: s.imported?.name ?? s.imported?.value ?? (s.type === 'ImportDefaultSpecifier' ? 'default' : '*'), source: line.source.value })) : []))

/** Files that hold no markup, as they were read last: each project with its own. */
const read = new WeakMap()

/**
 * Something that the code has at one place: `way` leads to it from a constant at the top of its file, `['theme', 'colors']`.
 * @typedef {{ file: string, way: string[], node: import('@babel/types').Node }} Spot
 */
export class Names {
  /** @param {Map<string, ReturnType<typeof import('../parse.js').parseModule>>} lives files with their drafts */
  constructor(project, lives) {
    Object.assign(this, { project, lives, reached: new Map() })
    if (!read.has(project)) read.set(project, new Map())
  }

  /** What a file is made of, with its drafts. Null when nobody can read it. */
  sourceOf(file) {
    const live = this.lives.get(file)
    if (live) return live
    // All that can be read are among those, and the page shows what is wrong with this one. Its drafts are for what it was.
    if (this.project.isModule(file)) return null
    const files = read.get(this.project)
    const code = this.project.text(file)
    if (files.get(file)?.code !== code) {
      let source = null
      try {
        const ast = code === null ? null : parseSource(code, file)
        source = ast && { ast, imports: importsOf(ast), ...readExports(ast) }
      } catch {} // The page shows what is wrong with it.
      files.set(file, { code, source })
    }
    return files.get(file).source
  }

  /** Whether a file asks for another one, by itself or through others. That one cannot ask for it in return: it would get nothing at the start. */
  async leadsTo(from, to) {
    const reach = async () => {
      const all = new Set([from])
      for (const file of all) {
        const source = this.sourceOf(file)
        if (!source?.ast?.program) continue
        const asked = [...source.imports.flatMap((one) => (one.typeOnly ? [] : [one.source])), ...[...(source.passed?.values() ?? [])].map((one) => one.source), ...(source.stars ?? [])]
        for (const one of new Set(asked)) { const far = await this.project.resolveFile(one, file); if (far) all.add(far) }
      }
      return all
    }
    if (!this.reached.has(from)) this.reached.set(from, reach())
    return (await this.reached.get(from)).has(to)
  }

  /** What a file gives away under a name: a constant of its own, or one that it only passes on. All of a file goes by `*`. */
  async given(file, name, deep = 0) {
    const source = file && deep < DEEP ? this.sourceOf(file) : null
    if (!source?.ast?.program) return null
    const own = topsOf(source.ast)
    const local = source.exports.get(name) ?? (name === 'default' ? name : null)
    if (local && own.has(local)) return { file, name: local }
    const from = source.passed.get(name) ?? (local && source.imports.find((i) => i.local === local))
    if (from) return this.#far(from, file, deep + 1)
    for (const star of source.stars) {
      const found = await this.given(await this.project.resolveFile(star, file), name, deep + 1)
      if (found) return found
    }
    return null
  }
  async #far({ source, imported }, file, deep = 0) {
    const there = await this.project.resolveFile(source, file)
    return there && (imported === '*' ? { file: there, name: '*' } : this.given(there, imported, deep))
  }

  /** The object or the value that a name of a file leads to with the names of its parts. Null for what the code only works out. @returns {Promise<Spot | null>} */
  async find(file, [name, ...keys], deep = 0) {
    const source = deep < DEEP ? this.sourceOf(file) : null
    if (!source?.ast?.program) return null
    const from = topsOf(source.ast).has(name) ? null : source.imports.find((i) => i.local === name && !i.typeOnly)
    let root = from ? await this.#far(from, file) : { file, name }
    // After all of a file comes the name of something in it.
    if (root?.name === '*') root = keys.length ? await this.given(root.file, keys.shift()) : null
    const init = root && topsOf(this.sourceOf(root.file).ast).get(root.name)
    return init ? this.#down({ file: root.file, way: [root.name], node: thawed(init) }, keys, deep) : null
  }
  async #down(spot, keys, deep) {
    const { file, way, node } = spot
    const chain = chainOf(node)
    // One that stands for another thing leads there.
    if (chain) return this.find(file, [...chain, ...keys], deep + 1)
    if (!keys.length) return spot
    if (node.type !== 'ObjectExpression') return null
    const [key, ...rest] = keys
    for (const line of node.properties.toReversed()) {
      if (line.type === 'ObjectProperty' && String(nameOf(line)) === key) return this.#down({ file, way: [...way, key], node: thawed(line.value) }, rest, deep)
      // `{ ...base, primary: … }`
      const base = line.type === 'SpreadElement' ? chainOf(line.argument) : null
      const found = base && (await this.find(file, [...base, ...keys], deep + 1))
      if (found) return found
    }
    return null
  }
}
