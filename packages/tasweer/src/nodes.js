// Reads code into a tree, and goes through it.
import { parse } from '@babel/parser'
import { isAngular, parseAngular } from './angularfile.js'
import { isAstro, parseAstro } from './astrofile.js'
import { isVueFile, parseSfc } from './sfc.js'
import { isSvelte, parseSvelte } from './sveltefile.js'

const PLUGINS = ['jsx', 'typescript', 'decorators-legacy']
const SKIP_KEYS = new Set(['loc', 'start', 'end', 'extra', 'leadingComments', 'trailingComments', 'innerComments', 'errors', 'tokens'])

/** Whether a file is one component, with its script and its markup beside each other. */
export const isSfc = (file) => isVueFile(file) || isSvelte(file) || isAstro(file)

/**
 * @param {boolean} [flat] of a component only what stands in its file, one after another, for a comparison of two versions
 * @param {string[]} [brought] what the drafts have brought into a template of Angular, see angularfile.js
 */
export const parseSource = (code, file = '', flat = false, brought = undefined) =>
  isVueFile(file) ? parseSfc(code, file, flat)
  : isSvelte(file) ? parseSvelte(code, file, flat)
  : isAstro(file) ? parseAstro(code, file, flat)
  : isAngular(file, code) ? parseAngular(code, file, flat, brought)
  : parse(code, { sourceType: 'module', plugins: /\.[cm]?ts$/.test(file) ? PLUGINS.slice(1) : PLUGINS, errorRecovery: false })

/** A piece of markup is no file by itself: what stands around it for as long as it is read, and what such a file is called. */
const AROUND = { jsx: ['(<>', '</>)', ''], vue: ['<template>', '</template>', 'a.vue'], svelte: ['', '', 'a.svelte'], astro: ['', '', 'a.astro'], angular: ['', '', 'a.html'] }
/**
 * A piece of markup as a tree. Its places are `lead` letters further on than in the piece itself.
 * @param {import('./dialect.js').Lang} lang
 */
export function readMarkup(code, lang) {
  const [head, tail, file] = AROUND[lang]
  const { program } = parseSource(head + code + tail, file)
  return { program, lead: head.length }
}
/** The only tag of a piece of markup. */
export function readTag(code, lang) {
  const { program, lead } = readMarkup(code, lang)
  const shown = lang === 'jsx' ? program.body[0].expression : program.body.at(-1).body.body.at(-1).argument
  return { node: shown.type === 'JSXElement' ? shown : shown.children.find((c) => c.type === 'JSXElement'), lead }
}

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
