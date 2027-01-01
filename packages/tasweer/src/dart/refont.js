// Another font for an app: written wherever its code names this one, and where it names none, in the theme and in the styles that do not go by that.
import { EditError } from '../errors.js'
import { fontsIn, libraryAt, methodOf, OF_THEME } from './fonts.js'
import { stringOf } from './imports.js'
import { librariesNow } from './module.js'
import { aroundOf, nodeAt } from './paths.js'
import { Pen } from './pen.js'
import { gone, reach, reletter, tell } from './restyle.js'
import { inSteps } from './steps.js'
import { argOf, madeIn } from './values.js'

/** A string in the quotes that it has: `"Poppins"` becomes `"Inter"`. */
const quoted = (code, { start, end }, value) => (/^(['"])[^'"\\$]*\1$/.test(code.slice(start, end)) && !/['"\\$]/.test(value) ? code[start] + value + code[start] : stringOf(value, code))

/**
 * @param {object} mod
 * @param {{ was: string | null, value: string, ways?: string[][], font?: string }} edit `was` is the font that there is, or null for that of the phone. `ways` lead to where a style or a theme would name one,
 *   and to strings that nothing in the file itself tells that they are fonts. `font` is how a style begins with the letters of a library, `GoogleFonts.inter(`
 */
export function refont(mod, { was, value, ways = [], font }) {
  let count = 0
  const now = was === null ? inSteps(mod, ...ways.map((way) => (s, one) => void (count += begin(s, one, way, value, font)))) : inSteps(mod, (s) => void (count = rename(s, mod, was, value, ways)))
  if (!count) throw gone()
  return now
}

/** @returns {number} how many places there have been */
function rename(s, mod, was, value, ways) {
  const { libraries } = librariesNow()
  const isIt = (node) => node?.type === 'String' && quoted(mod.code, node, was).slice(1, -1) === mod.code.slice(node.start + 1, node.end - 1)
  const places = new Set(fontsIn(mod, libraries).filter(({ family }) => family === was).map(({ node }) => node))
  for (const way of ways) if (isIt(nodeAt(mod.ast, way))) places.add(nodeAt(mod.ast, way))
  for (const node of places) {
    if (node.type === 'String') {
      s.overwrite(node.start, node.end, quoted(mod.code, node, value))
      continue
    }
    const name = methodOf(libraryAt(node.value, mod, libraries), value)
    if (!name) throw new EditError(`В установленной версии библиотеки шрифтов нет ${value}.`)
    s.overwrite(node.end - node.name.length, node.end, name + (OF_THEME.exec(node.name)?.[0] ?? ''))
  }
  return places.size
}

/** Names a font where there was none. @returns {boolean} whether that could be done there */
function begin(s, mod, way, value, font) {
  const { home, rest } = reach(mod, way)
  const goes = rest.join(' ')
  if (home?.type !== 'Call' || !/^((style|theme) )?fontFamily$/.test(goes)) return false
  const around = aroundOf(mod.ast, home)
  const { libraries } = librariesNow()
  const pen = new Pen(s, mod, [mod.ast], { needs: new Set(), at: { code: mod.code, scope: mod.unit, libraries, way: around } })
  const text = `fontFamily: ${stringOf(value, mod.code)}`
  const made = madeIn(home)
  if (goes === 'fontFamily') {
    if (argOf(home, 'fontFamily')) return false
    if (made?.name === 'TextStyle' && font) return reletter(s, mod, home, around, font)
    tell(pen, home, 'fontFamily', { text: stringOf(value, mod.code), isConst: true })
  } else if (argOf(home, rest[0])) return false
  else if (rest[0] === 'style') pen.add(home, 'style', font ? { text: `${font})`, isConst: false } : { text: `TextStyle(${text})`, isConst: true })
  else pen.add(home, 'theme', { text: `${made?.prefix ? `${made.prefix}.` : ''}ThemeData(${text})`, isConst: false })
  return true
}
