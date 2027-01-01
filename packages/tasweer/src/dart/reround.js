// Rounder corners for a whole app, written where the code says them: at the name that it has for them, or in the theme, which is told of them from then on.
import MagicString from 'magic-string'
import { inUnit } from '../classes.js'
import { EditError } from '../errors.js'
import { step } from '../layout.js'
import { librariesNow, parseDart } from './module.js'
import { radiusIn } from './parts.js'
import { aroundOf, nodeAt } from './paths.js'
import { Pen } from './pen.js'
import { gone, reach, tell } from './restyle.js'
import { endsIn, roundOf, WHOLE } from './rounds.js'
import { bare, fixedBy, madeIn, sizeIn, sizeOf } from './values.js'

const PREFIX = 'rounded-'
/** What the theme of an app is told of each kind of widgets. */
const DATA = {
  cardTheme: 'CardThemeData', dialogTheme: 'DialogThemeData', bottomSheetTheme: 'BottomSheetThemeData', chipTheme: 'ChipThemeData', floatingActionButtonTheme: 'FloatingActionButtonThemeData', popupMenuTheme: 'PopupMenuThemeData',
  listTileTheme: 'ListTileThemeData', snackBarTheme: 'SnackBarThemeData', checkboxTheme: 'CheckboxThemeData', theme: 'ThemeData',
  filledButtonTheme: 'FilledButtonThemeData', elevatedButtonTheme: 'ElevatedButtonThemeData', outlinedButtonTheme: 'OutlinedButtonThemeData', textButtonTheme: 'TextButtonThemeData',
}
/** A sheet comes from below, so it is round only at its top. */
const AT_TOP = 'bottomSheetTheme'
/** All buttons, or those of one kind. */
const OF_BUTTONS = /^(buttons|(filled|elevated|outlined|text)ButtonTheme)$/
const numberIn = (value) => (value === WHOLE ? '999' : value === 'none' ? '0' : sizeIn(value))

/**
 * @param {object} mod
 * @param {{ way: string[], name: string, changes: Record<string, string | null> }} edit `way` are the names that lead to where it is written, or would be, and `name` is what it is about
 * @param {Partial<Record<string, string>> | null} units what sizes are counted in there
 */
export function reround(mod, { way, name, changes }, units) {
  const util = changes['/radius']
  if (!util) throw gone()
  if (!nodeAt(mod.ast, way)) return begin(mod, way, name, counted(mod, util, units))
  let now = mod
  let isKnown = false
  // One after the other: what stands around them may have to change with each.
  for (let i = 0; i < endsIn(nodeAt(now.ast, way)).length; i++) {
    const s = new MagicString(now.code)
    isKnown = change(s, now, endsIn(nodeAt(now.ast, way))[i], util, units) || isKnown
    if (s.toString() !== now.code) now = parseDart(mod.file, s.toString(), true)
  }
  if (!isKnown) throw new EditError('Каким здесь быть скруглению, решает код. Попросите Claude.')
  return now
}

/** A new size is counted as the other corners of the file are. */
function counted({ code }, util, units) {
  const own = [...code.matchAll(/\.circular\(\s*\d[\d.]*?(?:\.([a-z]\w*))?\s*\)/g)].map(([, unit = '']) => unit)
  return inUnit(util, own.length ? own.toSorted((a, b) => own.filter((unit) => unit === b).length - own.filter((unit) => unit === a).length)[0] : (units?.radius ?? ''))
}

/** Writes another number at one place that says how round something is. What only the app knows stays as it is. @returns {boolean} whether it is known how round that was */
function change(s, mod, { node, kind, said }, util, units) {
  const around = aroundOf(mod.ast, node)
  const at = { code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way: around.slice(0, -1) }
  const was = said ?? roundOf(node, at)
  if (was === null) return false
  if (numberIn(was) !== numberIn(util.slice(PREFIX.length))) write(s, mod, { node, kind, around, at }, util, units)
  return true
}
function write(s, mod, { node, kind, around, at }, util, units) {
  const pen = new Pen(s, mod, [mod.ast], { needs: new Set(), at })
  const isFixed = Boolean(fixedBy(around))
  if (kind === 'size' || kind === 'other') {
    const [, unit = ''] = sizeOf(node, at)?.match(/^[\d.]*\d\.([a-zA-Z]\w*)$/) ?? []
    return pen.swap(node, { text: numberIn(inUnit(util, unit).slice(PREFIX.length)), isConst: true })
  }
  const value = (isFixed ? util : counted(mod, util, units)).slice(PREFIX.length)
  const d = { at, isFixed }
  if (kind === 'none') {
    const home = node.type === 'Short' ? '' : mod.code.slice(node.value.start, node.value.end)
    const isOne = /(^|\.)Radius$/.test(home)
    const isLong = !isOne && isFixed
    return pen.swap(node, { text: isLong ? `${home}.all(Radius.circular(${numberIn(value)}))` : `${home}.circular(${numberIn(value)})`, isConst: isLong || isOne })
  }
  if (kind === 'whole') {
    const { start, end } = pen.classIn(node)
    s.overwrite(start, end, 'RoundedRectangleBorder')
  }
  pen.add(node, 'borderRadius', radiusIn(value, d))
}

/** Tells the theme of corners that it says nothing of. */
function begin(mod, way, name, util) {
  const { home, rest } = reach(mod, way)
  if (home?.type !== 'Call') throw gone()
  const s = new MagicString(mod.code)
  const around = aroundOf(mod.ast, home)
  const at = { code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way: around }
  const pen = new Pen(s, mod, [mod.ast], { needs: new Set(), at })
  const value = util.slice(PREFIX.length)
  const corners = name === AT_TOP ? { text: `BorderRadius.vertical(top: Radius.circular(${numberIn(value)}))`, isConst: true } : radiusIn(value, { at, isFixed: Boolean(fixedBy(around)) })
  const made = madeIn(home)
  const shape = value === WHOLE && name !== AT_TOP ? { text: 'StadiumBorder()', isConst: true } : { text: `RoundedRectangleBorder(borderRadius: ${corners.text})`, isConst: corners.isConst }
  // A style that is not made of plain values says for each state of a button what it is then.
  const isEach = OF_BUTTONS.test(name) && rest.length === 1 && made?.way !== 'styleFrom'
  let told = pen.settled(isEach ? { ...shape, text: `WidgetStatePropertyAll(${shape.text})` } : shape)
  for (let i = rest.length - 2; i >= 0; i--) {
    const isStyle = rest[i] === 'style'
    const button = isStyle && (rest[i - 1] ? DATA[rest[i - 1]] : made?.name)?.replace(/ThemeData$/, '')
    const isConst = told.isConst && !isStyle && rest[i] !== 'theme'
    const prefix = made?.prefix ? `${made.prefix}.` : ''
    told = { text: `${prefix}${isStyle ? `${button}.styleFrom` : DATA[rest[i]]}(\n${step(mod.code)}${rest[i + 1]}: ${(isConst ? told.text : pen.worded(told, [])).replace(/\n/g, `\n${step(mod.code)}`)},\n)`, isConst }
  }
  const [first] = rest
  if (/Theme$/.test(first) && rest.length > 1 && first !== 'theme') tell(pen, home, first, told)
  else pen.add(home, first, told)
  return parseDart(mod.file, s.toString(), true)
}
