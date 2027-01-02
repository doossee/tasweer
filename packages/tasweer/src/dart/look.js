// How a widget looks, in the words that the editor has for a look: `p-16` is its padding, `bg-primary` its colour. Flutter keeps all of
// that in what a widget is told, `padding: EdgeInsets.all(16)`, so each word knows where it is written there and how.
import { changeClasses, classKey, sizesOf, tokens } from '../classes.js'
import { EditError } from '../errors.js'
import { field } from './fields.js'
import { PARTS as LETTERS } from './letters.js'
import { fillIn, isList, roomsIn } from './lists.js'
import { circle, color, number, size } from './measures.js'
import { besides, breadth, byProperty, cast, corner, frame, height, insets, isFree, long, one, pick, radius, saidBy, shape, side, spot, styled, tint } from './parts.js'
import { alien, apiece, elsewhere, follow, isPlain, needed, Pen } from './pen.js'
import { isApart, readGaps, writeGaps } from './spacing.js'
import { isTold, real } from './told.js'
import { argOf, chosenIn, madeIn, numberOf, sizeIn, sizeOf, textOf } from './values.js'

/**
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./parts.js').End} End
 * @typedef {import('./parts.js').Dressed} Dressed
 */

// Which widget has what.

/** A box that is painted: its colour stands right in the widget until something else has to be painted too. */
const painted = (() => {
  const inner = ['decoration', 'BoxDecoration']
  const parts = { bg: one('bg', 'bg', [...inner, 'color'], color), at: spot('bgAt', 'bg', [...inner, 'image', 'DecorationImage', 'alignment']), radius: radius([...inner, 'borderRadius']), frame: frame([...inner, 'border']), shadow: cast([...inner, 'boxShadow']) }
  const alone = one('bg', 'bg', ['color'], color)
  const all = Object.values(parts)
  const isRound = (d) => {
    const { arg, missing } = follow(d.call, [...inner, 'shape'])
    return !missing && arg && chosenIn(arg.value) === 'circle'
  }
  return {
    props: all.flatMap((part) => part.props),
    ends: [...alone.ends, ...all.flatMap((part) => part.ends ?? [])],
    read(d) {
      const hasBox = argOf(real(d.call), 'decoration')
      const read = [hasBox || !d.told.has('color') ? parts.bg : alone, ...all.slice(1)].map((part) => part.read(d))
      const classes = read.flatMap((r) => r.classes)
      return { classes: isRound(d) ? [...classes, 'rounded-full'] : classes, can: read.flatMap((r) => r.can), busy: read.flatMap((r) => r.busy ?? []) }
    },
    write(pen, d, look, changed) {
      const [hasBox, own] = ['decoration', 'color'].map((name) => argOf(real(d.call), name))
      const others = changed.filter((property) => property !== 'bg')
      if (!hasBox && own && others.some((property) => look.get(property))) {
        // Both cannot be told at once, so the colour goes into the box first.
        return pen.again(() => pen.s.overwrite(own.start, own.end, `decoration: BoxDecoration(color: ${textOf(d.at, own.value)})`), changed)
      }
      if (changed.includes('radius') && isRound(d)) return pen.again(() => pen.clear(d.call, [...inner, 'shape']), changed)
      const [first, ...rest] = [...new Set(changed.map((property) => (property === 'bg' && !hasBox && d.told.has('color') && !others.some((p) => look.get(p)) ? alone : all.find((part) => part.props.includes(property)))))]
      const about = (part) => changed.filter((property) => part.props.includes(property))
      if (rest.length) return pen.again(() => first.write(pen, d, look, about(first)), changed.filter((property) => !first.props.includes(property)))
      first.write(pen, d, look, changed)
    },
  }
})()

const bounds = (path) => [['minW', 'min-w', 'minWidth'], ['maxW', 'max-w', 'maxWidth'], ['minH', 'min-h', 'minHeight'], ['maxH', 'max-h', 'maxHeight']].map(([property, prefix, name]) => one(property, prefix, [...path, 'BoxConstraints', name], size))
const JUSTIFY = { start: 'justify-start', center: 'justify-center', end: 'justify-end', spaceBetween: 'justify-between', spaceAround: 'justify-around', spaceEvenly: 'justify-evenly' }
const ITEMS = { start: 'items-start', center: 'items-center', end: 'items-end', stretch: 'items-stretch', baseline: 'items-baseline' }
const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right', justify: 'text-justify', start: 'text-start', end: 'text-end' }
const FIT = { cover: 'object-cover', contain: 'object-contain', fill: 'object-fill', none: 'object-none', scaleDown: 'object-scale-down' }
const width = one('w', 'w', ['width'], size)
const tall = one('h', 'h', ['height'], size)
const opacity = one('opacity', 'opacity', ['opacity'], number(100), '1')
const align = pick('align', ['textAlign'], 'TextAlign', ALIGN)

/** Words of a look that a widget has by what it is. */
const always = (...classes) => ({ props: [], read: () => ({ classes, can: [] }), write() {} })
/** A row that may become a column. */
const direction = {
  props: ['direction'],
  read: ({ tag }) => ({ classes: ['flex', tag === 'Row' ? 'flex-row' : 'flex-col'], can: ['direction'] }),
  write(pen, d, look) {
    const util = look.get('direction') ?? 'flex-row'
    if (!/^flex-(row|col)$/.test(util)) throw alien()
    const { callee } = d.call
    const name = callee.type === 'Member' ? callee.at : callee
    const next = util === 'flex-row' ? 'Row' : 'Column'
    pen.letIn(d.call, next)
    pen.s.overwrite(name.start, name.end, next)
    // What keeps the blocks apart goes the new way with them.
    const [from, to] = util === 'flex-row' ? ['height', 'width'] : ['width', 'height']
    for (const { start, name: way } of roomsIn(d.call)) if (way === from) pen.s.overwrite(start, start + from.length, to)
  },
}
/** What keeps the widgets of a row apart: the row itself does it, empty boxes between them, or the list, `children: […].divide(SizedBox(height: 12))`. */
const gap = (() => {
  const own = one('gap', 'gap', ['spacing'], size)
  /** Lists that scroll cannot do it themselves. */
  const canItself = (d) => d.told.has('spacing')
  const inBoxes = (d) => (argOf(d.call, 'spacing') ? null : readGaps(d, !canItself(d)))
  return {
    props: ['gap'],
    ends: own.ends,
    read(d) {
      const found = fillIn(d)
      if (!found) return inBoxes(d) ?? (canItself(d) ? own.read(d) : { classes: [], can: [] })
      const value = found.arg ? size.read(found.arg.value, d) : null
      return saidBy(['gap'], value === null ? [] : [`gap-${value}`], !found.arg || value !== null || isPlain(found.arg.value, d.at))
    },
    write(pen, d, look) {
      const found = fillIn(d)
      const util = look.get('gap')
      const isEach = Boolean(sizesOf(util))
      if (!found) {
        const told = argOf(d.call, 'spacing')
        if (inBoxes(d) || (isEach && !told)) return writeGaps(pen, d, util)
        if (!isEach) return own.write(pen, d, look)
        // The row itself has one size for all, so boxes take its place.
        if (isTold(told.value)) throw elsewhere()
        own.write(pen, d, new Map())
        return pen.more()
      }
      if (isEach) throw new EditError('Промежуток здесь один на все блоки: его ставит сам список. Напишите один размер.')
      const { call, fill, name, arg } = found
      if (!util && !isTold(fill) && isList(call.callee.value)) return void pen.s.remove(call.callee.value.end, call.end)
      const written = size.write(util ? util.slice(4) : '0')
      arg ? pen.swap(arg.value, written) : pen.add(fill, name, written)
    },
  }
})()
const flex = [direction, pick('justify', ['mainAxisAlignment'], 'MainAxisAlignment', JUSTIFY), pick('items', ['crossAxisAlignment'], 'CrossAxisAlignment', ITEMS), gap]

const aspect = {
  props: ['aspect'],
  read(d) {
    const arg = argOf(d.call, 'aspectRatio')
    const n = arg && numberOf(arg.value, d.at)
    if (!n) return { classes: [], can: [], busy: ['aspect'] }
    return { classes: [Math.abs(n - 1) < 0.001 ? 'aspect-square' : Math.abs(n - 16 / 9) < 0.01 ? 'aspect-video' : `aspect-[${Math.round(n * 1000) / 1000}]`], can: ['aspect'] }
  },
  write(pen, d, look) {
    const util = look.get('aspect')
    const text = { 'aspect-square': '1', 'aspect-video': '16 / 9' }[util] ?? util?.match(/^aspect-\[([\d.\s/]+)\]$/)?.[1]
    if (!text) throw alien()
    pen.put(d.call, ['aspectRatio'], { text, isConst: true })
  },
}

/** A button is told its look all in one. */
const button = [
  one('bg', 'bg', ['style', '*.styleFrom', 'backgroundColor'], color), one('color', 'text', ['style', '*.styleFrom', 'foregroundColor'], color),
  insets('p', ['style', '*.styleFrom', 'padding']), shape(['style', '*.styleFrom', 'shape']), side(['style', '*.styleFrom', 'side']), height(['style', '*.styleFrom', 'elevation']),
  besides(styled(['style', '', 'textStyle']), ...['minimumSize', 'fixedSize'].flatMap((name) => [one('w', 'w', ['style', '', name, '', 'width'], size), one('h', 'h', ['style', '', name, '', 'height'], size)])),
]
const icon = [one('size', 'size', ['size'], size), one('color', 'text', ['color'], color)]
const picture = [width, tall, pick('fit', ['fit'], 'BoxFit', FIT), spot('fitAt', 'object', ['alignment'])]
/** A photo has its own colours, so nobody is offered another one for it. An icon that is kept in a file is told one. */
const ink = one('color', 'text', ['color'], color)
const photo = [...picture, { ...ink, read: (d) => (argOf(d.call, 'color') ? ink.read(d) : { classes: [], can: [] }) }]
const text = [styled(['style']), align, long]
/**
 * A text of several pieces has a style of its own, and its outermost piece may have another over that: `Text.rich(TextSpan(style: …, children: […]), style: …)`. What that one says counts, and what it
 * does not say comes from the text. Where its style has a name, or is made by the code, nothing can be seen of the other.
 */
const spoken = (() => {
  const [over, under] = [styled([0, 'TextSpan', 'style']), styled(['style'])]
  /** What the outermost piece says itself: all of it, or only so much. */
  const saidOver = (d) => {
    const { classes, busy = [] } = over.read(d)
    const said = new Set([...byProperty(classes.join(' ')).keys(), ...busy])
    return said.has('typo') ? new Set(over.props) : said
  }
  return {
    props: under.props,
    ends: [...over.ends, ...under.ends],
    read(d) {
      const said = saidOver(d)
      const [one, other] = [over, under].map((part) => part.read(d))
      const join = (key) => [...(one[key] ?? []).filter((property) => said.has(property)), ...(other[key] ?? []).filter((property) => !said.has(property))]
      const left = [...byProperty(other.classes.join(' '))].flatMap(([property, cls]) => (said.has(property) ? [] : [cls]))
      return { classes: [...left, ...one.classes], can: join('can'), busy: join('busy') }
    },
    write(pen, d, look, changed) {
      const said = saidOver(d)
      const own = changed.filter((property) => said.has(property))
      if (!own.length) return under.write(pen, d, look, changed)
      // What is gone from here may still be said there.
      const rest = changed.filter((property) => !own.includes(property) || !look.get(property))
      rest.length ? pen.again(() => over.write(pen, d, look, own), rest) : over.write(pen, d, look, own)
    },
  }
})()
/** Where what a box holds stands in it. Nothing stands in an empty one. */
const within = (() => {
  const own = spot('innerAt', 'place', ['alignment'])
  return { ...own, read: (d) => (argOf(d.call, 'child') || argOf(d.call, 'children') ? own.read(d) : { classes: [], can: [] }) }
})()
/** The same for those that do nothing else. Without a word of it that is the middle, and `Center` cannot be told another place. What a package makes of them, `TopLeft`, knows its place itself. */
const placed = {
  props: ['innerAt'],
  read(d) {
    const { classes, can, busy } = within.read(d)
    if (classes.length || busy) return { classes, can, busy }
    return madeIn(d.call).name === d.tag ? { classes: ['place-center'], can: ['innerAt'] } : { classes: [], can, busy: ['innerAt'] }
  },
  write(pen, d, look) {
    if (!look.get('innerAt')) throw needed()
    if (d.tag !== 'Center') return within.write(pen, d, look)
    const { start, end } = pen.classIn(d.call)
    pen.letIn(d.call, 'Align')
    pen.s.overwrite(start, end, 'Align')
    pen.more()
  },
}
const box = [within, insets('p', ['padding']), insets('m', ['margin']), painted, width, tall, ...bounds(['constraints'])]
const grid = (path) => [always('grid'), one('cols', 'grid-cols', [...path, 'crossAxisCount'], number()), one('gapX', 'gap-x', [...path, 'crossAxisSpacing'], size), one('gapY', 'gap-y', [...path, 'mainAxisSpacing'], size)]
const padded = [insets('p', ['padding'])]
/** What keeps two others apart in a row goes the way of the row. */
const between = (() => {
  const [wide, high] = [one('w', 'w', [0], size), one('h', 'h', [0], size)]
  const partOf = ({ isAcross }) => (isAcross ? wide : high)
  return { props: ['w', 'h'], read: (d) => partOf(d).read(d), write: (pen, d, look) => partOf(d).write(pen, d, look) }
})()
/** An empty box that keeps two others apart has a size of one way, and nobody would see another. */
const apart = (part, name, other) => ({ ...part, read: (d) => (argOf(d.call, 'child') || argOf(d.call, name) || !argOf(d.call, other) ? part.read(d) : { classes: [], can: [] }) })

/** Fields as an iPhone has them are painted like any other box. */
const cupertino = [styled(['style']), align, insets('p', ['padding']), painted]

/** @type {Record<string, Part[]>} */
const PARTS = {
  Text: text, SelectableText: text, AutoSizeText: text, RichText: [styled(['text', 'TextSpan', 'style']), align, long], TextSpan: [styled(['style'])],
  ...Object.fromEntries(['Text', 'SelectableText', 'AutoSizeText'].map((name) => [`${name}.rich`, [spoken, align, long]])),
  Icon: icon, ImageIcon: icon,
  Image: photo, FadeInImage: picture, SvgPicture: [...picture, tint], CachedNetworkImage: photo, ExtendedImage: photo,
  Container: box, AnimatedContainer: box, Ink: [...padded, painted, width, tall], DecoratedBox: [painted], ColoredBox: [one('bg', 'bg', ['color'], color, 'Colors.transparent')],
  Padding: padded, AnimatedPadding: padded, SliverPadding: padded,
  Center: [placed], Align: [placed], AnimatedAlign: [placed], Stack: [within], IndexedStack: [within], FractionallySizedBox: [within],
  Row: flex, Column: flex,
  Wrap: [always('flex', 'flex-wrap'), pick('justify', ['alignment'], 'WrapAlignment', { ...JUSTIFY }), one('gapX', 'gap-x', ['spacing'], size), one('gapY', 'gap-y', ['runSpacing'], size)],
  SizedBox: [apart(width, 'width', 'height'), apart(tall, 'height', 'width')], Gap: [between], SliverGap: [between], ConstrainedBox: bounds(['constraints']), LimitedBox: [], AspectRatio: [aspect], Opacity: [opacity], AnimatedOpacity: [opacity],
  ClipRRect: [radius(['borderRadius'])],
  Card: [one('bg', 'bg', ['color'], color), shape(['shape']), height(['elevation']), insets('m', ['margin'])],
  Material: [one('bg', 'bg', ['color'], color), radius(['borderRadius']), height(['elevation'])],
  CircleAvatar: [one('size', 'size', ['radius'], circle), one('bg', 'bg', ['backgroundColor'], color), one('color', 'text', ['foregroundColor'], color)],
  ListView: [...padded, gap], SingleChildScrollView: padded, BoxScrollView: padded,
  GridView: [...padded, ...grid([])], 'GridView.builder': [...padded, ...grid(['gridDelegate', 'SliverGridDelegateWithFixedCrossAxisCount'])],
  Scaffold: [one('bg', 'bg', ['backgroundColor'], color)],
  AppBar: [one('bg', 'bg', ['backgroundColor'], color), one('color', 'text', ['foregroundColor'], color), height(['elevation'])],
  FilledButton: button, ElevatedButton: button, OutlinedButton: button, TextButton: button,
  IconButton: [one('size', 'size', ['iconSize'], size), one('color', 'text', ['color'], color), besides(...button)],
  FloatingActionButton: [one('bg', 'bg', ['backgroundColor'], color), one('color', 'text', ['foregroundColor'], color), height(['elevation']), shape(['shape'])],
  Chip: [one('bg', 'bg', ['backgroundColor'], color), insets('p', ['padding']), shape(['shape'])],
  ListTile: [insets('p', ['contentPadding']), one('bg', 'bg', ['tileColor'], color), shape(['shape'])],
  TextField: [...field, align], TextFormField: [...field, align], DropdownButtonFormField: field,
  CupertinoTextField: cupertino, CupertinoTextFormFieldRow: cupertino,
  Divider: [one('color', 'text', ['color'], color), one('h', 'h', ['height'], size)], VerticalDivider: [one('color', 'text', ['color'], color), one('w', 'w', ['width'], size)],
  CircularProgressIndicator: [one('color', 'text', ['color'], color), one('bg', 'bg', ['backgroundColor'], color)], LinearProgressIndicator: [one('color', 'text', ['color'], color), one('bg', 'bg', ['backgroundColor'], color)],
}
PARTS['GridView.extent'] = padded
PARTS['GridView.custom'] = padded

/** What only says how a widget stands among others, and draws nothing itself. */
export const AROUND = new Set(['Expanded', 'Flexible', 'Positioned'])

/** The share of the room that a widget takes in its row. */
const share = {
  props: ['stretch'],
  read({ around, inFlex, at, tag }) {
    const own = around.findLast((call) => /^(Expanded|Flexible)$/.test(madeIn(call).name))
    // A spacer is nothing but such a share itself.
    if (!own) return { classes: [], can: inFlex && !around.length && tag !== 'Spacer' ? ['stretch'] : [] }
    const flex = argOf(own, 'flex')
    const n = flex ? numberOf(flex.value, at) : 1
    const isLoose = madeIn(own).name === 'Flexible' && chosenIn(argOf(own, 'fit')?.value) !== 'tight'
    return saidBy(['stretch'], [isLoose ? 'flex-auto' : `flex-${n ?? 1}`], !flex || isPlain(flex.value, at))
  },
  write(pen, { around, cover }, look) {
    const own = around.findLast((one) => /^(Expanded|Flexible)$/.test(madeIn(one).name))
    const util = look.get('stretch')
    const name = !util || /^flex-(none|initial)$/.test(util) ? null : util === 'flex-auto' ? 'Flexible' : 'Expanded'
    const n = util?.match(/^flex-(\d+)$/)?.[1]
    if (!name) return own && pen.unwrap(own, argOf(own, 'child').value)
    if (!own) return pen.wrap(cover, name, n && n !== '1' ? `flex: ${n}, ` : '')
    const { start, end } = pen.classIn(own)
    pen.letIn(own, name)
    pen.s.overwrite(start, end, name)
    // Where copies are told the share, the code goes on asking for it.
    const isAsked = isTold(argOf(own, 'flex')?.value)
    pen.many(own, { ...(n || !isAsked ? { flex: n && (n !== '1' || isAsked) ? n : undefined } : {}), fit: undefined })
  },
}
/** Where a widget is kept over what is under it. */
const kept = {
  props: ['position', 'top', 'right', 'bottom', 'left'],
  read({ around, at, sizes }) {
    const own = around.findLast((call) => madeIn(call).name === 'Positioned')
    if (!own || madeIn(own).way) return { classes: own ? ['absolute'] : [], can: [] }
    const sides = this.props.slice(1)
    const said = sides.flatMap((side) => (argOf(own, side) ? [[side, sizeOf(argOf(own, side).value, at, sizes)]] : []))
    const busy = sides.filter((side) => argOf(own, side) && !isFree(argOf(own, side).value, { at }))
    return { classes: ['absolute', ...said.flatMap(([side, value]) => (value === null ? [] : value.startsWith('-') ? `-${side}-${value.slice(1)}` : `${side}-${value}`))], can: sides.filter((side) => !busy.includes(side)), busy }
  },
  write(pen, { around }, look, changed) {
    const own = around.findLast((call) => madeIn(call).name === 'Positioned')
    if (!own || changed.includes('position')) throw alien()
    pen.many(own, Object.fromEntries(changed.map((side) => {
      const util = look.get(side)
      const [, sign, value] = util?.match(/^(-?)[a-z]+-(.+)$/) ?? []
      return [side, value && value !== 'auto' ? sign + sizeIn(value) : undefined]
    })))
  },
}

const partsBy = (tag) => PARTS[tag] ?? PARTS[tag.split('.')[0]]
const partsOf = (d) => [...(d.parts ?? partsBy(d.tag) ?? []), share, kept]
/** Whether the gap of a row is made of empty boxes in it. @param {Dressed} d */
export const isBoxed = (d) => partsOf(d).includes(gap) && !fillIn(d) && !argOf(d.call, 'spacing') && isApart(d)

/** Whether the look of a widget is known here at all. */
export const isDressed = (tag) => Boolean(partsBy(tag))

const ends = new Map()
/**
 * What a widget does with a value that comes to it from another one, by the names on the way there.
 * @param {string | Part[]} of its tag, or its own parts
 * @returns {Map<string, End>}
 */
export function endsOf(of) {
  if (typeof of !== 'string') return new Map(of.flatMap((part) => part.ends ?? []).reverse().map((one) => [one.way, one]))
  if (!ends.has(of)) ends.set(of, endsOf(partsBy(of) ?? []))
  return ends.get(of)
}

/** What the usual names mean where nobody can tell what becomes of a value: the types that it may have, its names, and the part for it. */
const USUAL = [
  [/^Color$/, /^(background|bg|fill|surface|button|box|card|container)(_?colou?r)?$/i, (path) => one('bg', 'bg', path, color)],
  [/^Color$/, /^(foreground|text|font|label|title)_?colou?r$/i, (path) => one('color', 'text', path, color)],
  [/^Color$/, /^(border|outline)_?colou?r$/i, (path) => one('borderColor', 'border', path, color)],
  [/^EdgeInsets/, /^(content|inner)?_?padding$/i, (path, kind) => insets('p', path, kind)],
  [/^EdgeInsets/, /^(outer)?_?margin$/i, (path, kind) => insets('m', path, kind)],
  [/^BorderRadius/, /^(border)?_?radius$/i, radius],
  [/^(double|num|int)$/, /^(border|corner)_?radius$/i, (path) => one('radius', 'rounded', path, corner)],
  [/^(double|num|int)$/, /^border_?width$/i, breadth],
  [/^BorderSide$/, /^(border_?)?side$/i, side],
  [/^(Shape|Outlined)Border$/, /^shape$/i, shape],
  [/^(double|num)$/, /^elevation$/i, height],
  [/^(double|num|int)$/, /^font_?size$/i, (path) => one('fontSize', 'text', path, LETTERS.fontSize[2])],
  [/^FontWeight$/, /^(font_?)?weight$/i, (path) => one('weight', 'font', path, LETTERS.weight[2])],
  [/^TextStyle$/, /^(text_?)?style$/i, styled],
  [/^TextAlign$/, /^(text_?)?align$/i, (path) => pick('align', path, 'TextAlign', ALIGN)],
  [/^BoxFit$/, /^fit$/i, (path) => pick('fit', path, 'BoxFit', FIT)],
]
/** @returns {Part | null} */
export const usual = (kind, name, path) => USUAL.find(([type, names]) => type.test(kind) && names.test(name))?.[2](path, kind) ?? null
/** One that a widget is told for both of its sides. */
export const squared = (path) => one('size', 'size', path, size)

const readBy = (parts, d) => parts.map((part) => part.read(d))
/**
 * What a widget looks like, and what of it can be changed.
 * @param {Dressed} d
 */
export function lookOf(d) {
  const read = readBy(partsOf(d), d)
  const [can, busy] = ['can', 'busy'].map((key) => [...new Set(read.flatMap((r) => r[key] ?? []))])
  return { classes: read.flatMap((r) => r.classes).join(' '), can, busy }
}

/**
 * The next step of a change of the look: one part of it is written at a time.
 * @param {Record<string, string | null>} changes
 * @returns {Record<string, string | null>} what is left for the steps after it
 */
export function redress(s, mod, d, way, changes) {
  const pen = new Pen(s, mod, way, d)
  const parts = partsOf(d)
  const { classes, can } = lookOf(d)
  const next = changeClasses(classes, changes)
  if (Object.keys(changes).some((key) => !key.startsWith('/'))) throw new EditError('Во Flutter вид не меняется по ширине экрана или по нажатию. Попросите Claude.')
  const [was, look] = [classes, next].map(byProperty)
  const changed = Object.keys(changes).map((key) => key.slice(1)).filter((property) => look.get(property) !== was.get(property))
  if (!changed.length) return {}
  const part = parts.find((one) => one.props.includes(changed[0]))
  if (!part) throw alien()
  const own = changed.filter((property) => part.props.includes(property))
  if (own.some((property) => !can.includes(property))) throw own.some((property) => d.asks?.[property]) ? apiece() : own.some((property) => part.read(d).busy?.includes(property)) ? elsewhere() : alien()
  let left = changed.filter((property) => !own.includes(property))
  pen.again = (step, rest) => {
    step()
    left = [...rest, ...left]
  }
  /** Goes on with the same once the code has been read again. */
  pen.more = () => pen.again(() => {}, own)
  part.write(pen, d, look, own)
  return Object.fromEntries(left.map((property) => [`/${property}`, look.get(property) ?? null]))
}
