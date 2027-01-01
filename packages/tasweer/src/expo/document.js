// What stands around every page of an app on Expo Router: `app/+html.tsx`. Since Expo 58 this file itself has to put the styles and the code of the app on the page.
// One that was written before does not know of that. Expo says nothing, and the browser gets a page that has no look and does nothing. Here it gets them all the same.
import { own } from '../packages.js'

const SINCE = 58
const FILE = /(^|\/)\+html(\.web)?\.[jt]sx?$/
const GIVES = 'useServerDocumentContext'
/** To React it is a hook, and goes by a name for those. */
const NAME = 'useTasweerDocument'

/**
 * Changes the code that the page is made of. No line of it moves to another place.
 * @param {import('magic-string').default} s
 * @param {{ file: string, code: string, elements: Map<string, { tag: string, node: import('@babel/types').JSXElement }> }} mod
 * @param {string} root the project
 */
export function fillDocument(s, mod, root) {
  if (!FILE.test(mod.file) || mod.code.includes(GIVES) || !(own(root, 'expo-router')?.major >= SINCE)) return
  const endOf = (tag) => [...mod.elements.values()].find((one) => one.tag === tag)?.node.closingElement?.start
  const body = endOf('body')
  if (body === undefined) return
  s.appendLeft(endOf('head') ?? body, `{${NAME}().headNodes}`).appendLeft(body, `{${NAME}().bodyNodes}`)
  s.prepend(`import { ${GIVES} as ${NAME} } from 'expo-router/html'; `)
}
