// Reads code into a tree, and goes through it.
import { parse } from '@babel/parser'
import { isSfc, parseSfc } from './sfc.js'

const PLUGINS = ['jsx', 'typescript', 'decorators-legacy']
const SKIP_KEYS = new Set(['loc', 'start', 'end', 'extra', 'leadingComments', 'trailingComments', 'innerComments', 'errors', 'tokens'])

export const parseSource = (code, file = '') =>
  isSfc(file) ? parseSfc(code, file) : parse(code, { sourceType: 'module', plugins: /\.[cm]?ts$/.test(file) ? PLUGINS.slice(1) : PLUGINS, errorRecovery: false })

export function* children(node) {
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue
    const value = node[key]
    if (Array.isArray(value)) {
      for (const item of value) if (item && typeof item.type === 'string') yield item
    } else if (value && typeof value.type === 'string') yield value
  }
}

/** What stands behind its types and brackets. */
export const bare = (node) => (/^TS(As|Satisfies|NonNull)Expression$|^ParenthesizedExpression$/.test(node?.type) ? bare(node.expression) : node)
