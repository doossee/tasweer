// Code that asks for files by other names: what the drafts add to a project lies elsewhere until it is written.
import path from 'node:path'
import { children } from '../nodes.js'

const isAsking = (node) => (node.type === 'CallExpression' && (node.callee.type === 'Import' || node.callee.name === 'require')) || node.type === 'ImportExpression'

/** The strings that name other modules: `import … from "…"`, `export … from "…"`, `import("…")`, `require("…")`. */
export function namesIn(ast) {
  const found = []
  const visit = (node) => {
    if (/^(Import|ExportNamed|ExportAll)Declaration$/.test(node.type) && node.source) return void (/^type(of)?$/.test(node.importKind ?? node.exportKind) || found.push(node.source))
    if (isAsking(node) && (node.source ?? node.arguments[0])?.type === 'StringLiteral') found.push(node.source ?? node.arguments[0])
    for (const child of children(node)) visit(child)
  }
  visit(ast.program)
  return found
}

/**
 * @param {import('magic-string').default} s
 * @param {object} ast
 * @param {(source: string) => string | null} nameOf the file that a name leads to, by its path from the project, when it is to be asked for by another one
 * @param {string} at the folder of the project that this code is read from
 */
export function askElsewhere(s, ast, nameOf, at) {
  for (const { start, end, value } of namesIn(ast)) {
    const [plain, ...rest] = value.split(/(?=\?)/)
    const file = nameOf(plain)
    if (file) s.overwrite(start, end, JSON.stringify(path.posix.relative(at, file).replace(/^(?!\.\.?\/)/, './') + rest.join('')))
  }
}
