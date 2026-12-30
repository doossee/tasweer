// The look of a field to write in. Material has it in what a field is decorated with, `InputDecoration(filled: true, fillColor: …)`, and that has a form for each
// of its states: `enabledBorder` is the one that a page shows, and `border` stands in for all that are not told.
import { children } from '../nodes.js'
import { color } from './measures.js'
import { byProperty, insets, isUnseen, lineIn, one, radius, radiusIn, radiusOf, saidBy, side, sideOf, styled, wide, widthIn } from './parts.js'
import { follow, isPlain } from './pen.js'
import { read } from './syntax.js'
import { argOf, bare, chosenIn, colorIn, isSettled, madeIn, textOf } from './values.js'

/** @typedef {{ told: Set<string>, isFilled: boolean, isBare: boolean }} Fields what the theme of an app says of all its fields. `isBare` is set for a form that has no line */

const DRESS = ['decoration', 'InputDecoration']
const FORMS = ['enabledBorder', 'border', 'focusedBorder', 'errorBorder', 'focusedErrorBorder', 'disabledBorder']
/** @type {Fields} */
const PLAIN = { told: new Set(), isFilled: false, isBare: false }

const isBool = (arg, value) => bare(arg?.value)?.type === 'Bool' && bare(arg.value).value === value
const hasNoLine = (node) => {
  const made = madeIn(node)
  return chosenIn(node) === 'none' || Boolean(made && chosenIn(argOf(made.call, 'borderSide')?.value) === 'none')
}

/**
 * What a theme says about fields, `InputDecorationTheme(filled: true, …)`. The light one and the dark one of an app say the same about their form.
 * @param {string[]} codes of the files that have one
 * @returns {Fields}
 */
export function fieldsIn(codes) {
  const found = { told: new Set(), isFilled: false, isBare: false }
  const visit = (node) => {
    if (node.type === 'Call' && /^InputDecorationTheme(Data)?$/.test(madeIn(node)?.name)) {
      for (const arg of node.args.list) if (arg.name) found.told.add(arg.name)
      found.isFilled ||= isBool(argOf(node, 'filled'), true)
      found.isBare ||= Boolean(argOf(node, 'border')) && hasNoLine(argOf(node, 'border').value)
    }
    for (const child of children(node)) visit(child)
  }
  for (const code of codes) {
    try {
      visit(read(code).file)
    } catch {
      // Somebody is in the middle of writing it.
    }
  }
  return found
}

/** What a field is decorated with, if it says so where it stands. */
function dressOf(d) {
  const { call, isStuck, missing } = follow(d.call, [...DRESS, 'border'])
  return { dress: isStuck || missing?.length === 3 ? null : call, isStuck: Boolean(isStuck) }
}
/** One that is not told whether it has a ground goes by the theme, and one that the code decides about may have it. */
const isFilled = (dress, fields) => {
  const arg = dress && argOf(dress, 'filled')
  return arg ? !isBool(arg, false) : fields.isFilled
}

const paint = one('bg', 'bg', [...DRESS, 'fillColor'], color)
/** The ground of a field is seen only when it is told to be filled. */
const ground = {
  ...paint,
  read(d) {
    const found = paint.read(d)
    return isFilled(dressOf(d).dress, d.fields ?? PLAIN) ? found : { ...found, classes: [] }
  },
  write(pen, d, look, changed) {
    const { dress } = dressOf(d)
    const fields = d.fields ?? PLAIN
    if (!look.get('bg')) return dress && pen.many(dress, { filled: fields.isFilled ? 'false' : undefined, fillColor: undefined })
    if (!isFilled(dress, fields)) return pen.again(() => pen.put(d.call, [...DRESS, 'filled'], { text: 'true', isConst: true }), changed)
    paint.write(pen, d, look)
  },
}

/** A form that is written out. The code may make one in its own way, and then nobody can change it here. */
function formOf(name, dress, d) {
  const arg = dress && argOf(dress, name)
  if (!arg) return null
  const made = madeIn(arg.value)
  const call = made && !made.way && /^(Outline|Underline)InputBorder$/.test(made.name ?? '') ? made.call : null
  const round = argOf(call, 'borderRadius')?.value
  return { name, arg, call, isLine: made?.name === 'UnderlineInputBorder', isNone: chosenIn(arg.value) === 'none', isBare: hasNoLine(arg.value), round, radius: round ? radiusOf(round, d) : null }
}

const NO_LINE = { text: 'BorderSide.none', isConst: true }
const outline = {
  props: ['radius', 'borderWidth', 'borderColor'],
  // Only the form of the state that is seen shows the colour of its line.
  ends: [...['border', 'enabledBorder', 'focusedBorder'].map((name) => radius([...DRESS, name, '', 'borderRadius'])), side([...DRESS, 'enabledBorder', '', 'borderSide'])].flatMap((part) => part.ends),
  read(d) {
    const { dress, isStuck } = dressOf(d)
    if (!d.told.has('decoration')) return { classes: [], can: [] }
    const [enabled, all] = ['enabledBorder', 'border'].map((name) => formOf(name, dress, d))
    const form = enabled ?? all
    // The theme may have a form for all fields. What this one is told would have to say the rest of it once more.
    const theme = d.fields ?? PLAIN
    if (isStuck || (!enabled && theme.told.has('enabledBorder')) || (form && !form.call && !form.isNone)) return saidBy(this.props, [], false)
    if (!form && theme.told.has('border')) return { classes: [], can: ['radius'], busy: ['borderWidth', 'borderColor'] }
    if (!form?.call) return saidBy(this.props, [], true)
    const line = enabled && argOf(form.call, 'borderSide')?.value
    const said = line ? sideOf(line, d) : null
    if ((form.round && form.radius === null && !isPlain(form.round)) || (line && !said && !isPlain(line))) return saidBy(this.props, [], false)
    const lines = !said || said.width === null || isUnseen(said) ? [] : [wide(said), ...(said.color ? [`border-${said.color}`] : [])]
    return saidBy(this.props, [...(form.radius ? [`rounded-${form.radius}`] : []), ...lines], true)
  },
  write(pen, d, look, changed) {
    const { dress } = dressOf(d)
    const fields = d.fields ?? PLAIN
    const forms = FORMS.flatMap((name) => formOf(name, dress, d) ?? [])
    const all = forms.find((one) => one.name === 'border')
    const shown = forms.find((one) => one.name === 'enabledBorder') ?? all
    const put = (name, text, isConst) => pen.put(d.call, [...DRESS, name], { text, isConst })

    if (changed.includes('radius')) {
      const rest = changed.filter((property) => property !== 'radius')
      const value = look.get('radius')?.slice('rounded-'.length)
      const round = value ? radiusIn(value, d) : null
      if (!shown?.call) {
        if (!round) return
        // A ground with a line below it has corners of its own, and one with round corners has no line.
        const isBare = shown ? shown.isBare : fields.told.has('border') ? fields.isBare : isFilled(dress, fields)
        return pen.again(() => put(shown?.name ?? 'border', `OutlineInputBorder(borderRadius: ${round.text}${isBare ? ', borderSide: BorderSide.none' : ''})`, round.isConst), rest)
      }
      // The other states have a form of their own. Where that was as round as the one that is seen it stays so, and that one is the last to change.
      const next = forms.find((one) => one !== shown && one.call && one.radius === shown.radius) ?? shown
      const write = () => (round ? pen.put(next.call, ['borderRadius'], round) : pen.clear(next.call, ['borderRadius']))
      return pen.again(write, next === shown ? rest : changed)
    }

    const [thick, colour] = ['borderWidth', 'borderColor'].map((property) => look.get(property))
    const width = thick ? widthIn(thick) : '1'
    const isGone = (!thick && !colour) || width === '0'
    if (isGone && (!shown || shown.isNone)) return put(shown?.name ?? 'border', 'InputBorder.none', true)
    if (isGone) return pen.put(shown.call, ['borderSide'], NO_LINE)
    const tint = colour ? colour.slice('border-'.length) : d.hasScheme ? 'outline' : null
    const line = { text: `BorderSide(${lineIn({ width, color: tint }, d)})`, isConst: !tint || colorIn(tint, d.at).isConst }
    if (shown?.name === 'enabledBorder') {
      if (shown.call) return pen.put(shown.call, ['borderSide'], line)
      return put('enabledBorder', `OutlineInputBorder(borderSide: ${line.text})`, line.isConst)
    }
    // A field that somebody writes in goes by `border`, so that has to have the same form, and a line.
    if (!all?.call) return pen.again(() => put('border', 'OutlineInputBorder()', true), changed)
    if (all.isBare) return pen.again(() => pen.drop(all.call, argOf(all.call, 'borderSide')), changed)
    const round = all.round && textOf(d.at, all.round)
    put('enabledBorder', `${all.isLine ? 'UnderlineInputBorder' : 'OutlineInputBorder'}(${round ? `borderRadius: ${round}, ` : ''}borderSide: ${line.text})`, line.isConst && (!round || (/^(const |BorderRadius\.all\()/.test(round) && isSettled(round, d.at))))
  },
}

const own = styled(['style'])
/** What stands in a field until somebody writes there. The colour of that is another one. */
const BESIDE = ['hintStyle', 'labelStyle']
const LETTERS = ['fontSize', 'weight', 'leading', 'tracking', 'italic', 'line']
/** The letters of a field. What stands in it goes along: a hint by itself, if it is not told its own, and a label never, for that goes by the theme. */
const written = {
  ...own,
  write(pen, d, look, changed) {
    const { dress } = dressOf(d)
    const about = changed.filter((property) => LETTERS.includes(property))
    const before = byProperty(own.read(d).classes.join(' '))
    for (const name of dress && about.length ? BESIDE : []) {
      const isLabel = name === 'labelStyle'
      const isNew = isLabel && !argOf(dress, name) && !d.fields?.told.has(name) && Boolean(argOf(dress, 'labelText') ?? argOf(dress, 'label'))
      if (!isNew && !argOf(dress, name)) continue
      const part = styled([...DRESS, name])
      const { classes, can } = part.read(d)
      const was = byProperty(classes.join(' '))
      const left = about.filter((one) => can.includes(one) && was.get(one) !== look.get(one) && (look.get(one) ? isLabel || was.has('typo') || was.has(one) : was.get(one) === before.get(one)))
      if (!left.length) continue
      const next = isNew ? left : left.slice(0, 1)
      for (const one of next) look.get(one) ? was.set(one, look.get(one)) : was.delete(one)
      return pen.again(() => part.write(pen, d, was, next), changed)
    }
    own.write(pen, d, look, changed)
  },
}

/** @type {import('./parts.js').Part[]} */
export const field = [written, ground, insets('p', [...DRESS, 'contentPadding']), outline]
