// The ready widgets of Flutter, the way a person who draws pages knows them: what a new one is, the kinds that there are of the same thing, and which of its settings
// are no matter of code. A button that is filled and one that only has a frame are two classes, and for a person it is one button that looks different.
import { EditError } from '../errors.js'
import { addImports, stringOf } from './imports.js'
import { OF_FLUTTER } from './libraries.js'
import { librariesNow, plainOf, settingBy } from './module.js'
import { follow, Pen } from './pen.js'
import { remove, rowOf } from './rows.js'
import { argOf, fixedBy, madeIn, unfix } from './values.js'

/** What a kind is called, and what makes a widget of it. All of one line are told the same. */
const KINDS = [
  { solid: 'FilledButton', tonal: 'FilledButton.tonal', elevated: 'ElevatedButton', outline: 'OutlinedButton', text: 'TextButton' },
  { solid: 'FilledButton.icon', tonal: 'FilledButton.tonalIcon', elevated: 'ElevatedButton.icon', outline: 'OutlinedButton.icon', text: 'TextButton.icon' },
  { plain: 'IconButton', solid: 'IconButton.filled', tonal: 'IconButton.filledTonal', outline: 'IconButton.outlined' },
  { elevated: 'Card', solid: 'Card.filled', outline: 'Card.outlined' },
  { small: 'FloatingActionButton.small', medium: 'FloatingActionButton', large: 'FloatingActionButton.large' },
  { solid: 'CupertinoButton.filled', tonal: 'CupertinoButton.tinted', plain: 'CupertinoButton' },
]
/** The setting that a person chooses a kind by. */
export const KIND = 'variant'

/** What else a person may want to tell these widgets, beside their look and what stands in them. */
const SETTINGS = new Map(
  Object.entries({
    'TextField TextFormField': 'labelText hintText helperText prefixText suffixText maxLines maxLength obscureText enabled',
    'DropdownButtonFormField': 'labelText hintText helperText',
    'CupertinoTextField': 'placeholder maxLines maxLength obscureText enabled',
    'SearchBar DropdownMenu': 'hintText',
    'CupertinoSearchTextField': 'placeholder',
    'Checkbox Switch CupertinoCheckbox CupertinoSwitch': 'value',
    'CheckboxListTile SwitchListTile': 'value dense',
    'Slider CupertinoSlider': 'value min max divisions',
    'ListTile': 'dense isThreeLine selected enabled',
    'ExpansionTile': 'initiallyExpanded',
    'Divider VerticalDivider': 'thickness indent endIndent',
    'LinearProgressIndicator': 'value minHeight',
    'CircularProgressIndicator': 'value strokeWidth',
    'ChoiceChip FilterChip': 'selected',
    'AppBar SliverAppBar': 'centerTitle',
    'TabBar': 'isScrollable',
    'NavigationBar': 'labelBehavior',
    'Badge': 'isLabelVisible',
    'Tooltip': 'message',
    'AspectRatio': 'aspectRatio',
    'FractionallySizedBox': 'widthFactor heightFactor',
  }).flatMap(([tags, names]) => tags.split(' ').map((tag) => [tag, names.split(' ')]))
)
/** These are told to what the widget is decorated with. */
const WITHIN = new Map(['labelText', 'hintText', 'helperText', 'prefixText', 'suffixText'].map((name) => [name, ['decoration', 'InputDecoration', name]]))
/** What Flutter takes for granted where the code says nothing, and only decides while the app runs. */
const USUAL = new Map(Object.entries({ enabled: true, dense: false, isThreeLine: false }))
/** Phones do not agree on what is usual here, so it is not a switch, but a choice of yes and no. */
const OPEN = new Set(['centerTitle'])
/** What a setting is for the widget, where its name does not say that: a switch only has a value. @type {Record<string, [RegExp, string][]>} */
const MEANT = { value: [[/Checkbox/, 'checked'], [/Switch/, 'enabled']], message: [[/^Tooltip$/, 'tooltip']] }

const tagOf = ({ thing, how }) => (how ? `${thing.name}.${how}` : thing.name)
/** The class of a kind, and the way to make it. Null where the app has no such class. */
export function madeAs(tag) {
  const { libraries, homes } = librariesNow()
  const [name, how = ''] = tag.split('.')
  const uri = homes?.(name)
  const thing = uri ? libraries.named(libraries.host.resolve(uri), name) : null
  return thing?.ways?.has(how) && OF_FLUTTER.test(thing.unit.path) ? { thing, how } : null
}

/**
 * The kinds that there are of a widget, and which one it is.
 * @param {{ thing: import('./libraries.js').Thing, how: string }} widget
 * @returns {{ now: string, kinds: Map<string, string> } | null}
 */
export function kindsOf({ thing, how }) {
  if (!OF_FLUTTER.test(thing.unit.path)) return null
  const tag = tagOf({ thing, how })
  const family = KINDS.find((one) => Object.values(one).includes(tag))
  if (!family) return null
  const kinds = new Map(Object.entries(family).filter(([, one]) => one === tag || madeAs(one)))
  return kinds.size > 1 ? { now: [...kinds].find(([, one]) => one === tag)[0], kinds } : null
}
/** Where a widget is told something that stands inside of something else. Null for what it is told itself, and for what it cannot be told. */
export function withinOf({ thing, told }, name) {
  const path = WITHIN.get(name)
  if (!path || !OF_FLUTTER.test(thing.unit.path) || !SETTINGS.get(thing.name)?.includes(name) || !told.some((t) => t.name === path[0])) return null
  const made = madeAs(path[1])
  return made && librariesNow().libraries.toldBy(made.thing).some((t) => t.name === name) ? path : null
}

/**
 * What a person can tell a widget that Flutter has ready, and what it is told now.
 * @returns {{ settings: object[], props: Record<string, string | number | boolean> }}
 */
export function settingsOf(mod, element) {
  const { thing, told, node, props } = element
  const settings = []
  const now = {}
  const kinds = kindsOf(element)
  if (kinds) {
    settings.push({ name: KIND, kind: 'choice', values: [...kinds.kinds.keys()], optional: false, fallback: null })
    now[KIND] = kinds.now
  }
  for (const name of (OF_FLUTTER.test(thing.unit.path) && SETTINGS.get(thing.name)) || []) {
    const own = told.find((t) => t.name === name)
    if (own) {
      const setting = settingBy(thing, own)
      if (!setting) continue
      const as = MEANT[name]?.find(([kind]) => kind.test(thing.name))?.[1]
      settings.push({ ...setting, ...(OPEN.has(name) && { kind: 'choice', values: [true, false] }), fallback: setting.fallback ?? USUAL.get(name) ?? null, ...(as && { as }) })
      if (name in props) now[name] = props[name]
      continue
    }
    const path = withinOf(element, name)
    if (!path) continue
    const { call, arg, missing, isStuck } = follow(node, path)
    const words = arg && !isStuck ? plainOf(mod.code, arg.value) : undefined
    // What the code puts together itself cannot be told here, and neither can words where it has a widget for them: `label: Text('Почта')`.
    if (isStuck || (arg && typeof words !== 'string') || (missing?.length === 1 && argOf(call, name.replace(/Text$/, '')))) continue
    settings.push({ name, kind: 'text', optional: true, fallback: null })
    if (arg) now[name] = words
  }
  return { settings, props: now }
}

/** Tells a widget such a thing, or no longer. */
export function tellWithin(s, mod, { node, way, look }, path, value) {
  const pen = new Pen(s, mod, way, look)
  value === null ? pen.clear(node, path) : pen.put(node, path, { text: stringOf(value, mod.code), isConst: true })
}

/** Makes a widget one of another kind. What it is told goes along, and what the other kind does not take stays behind. */
export function turn(s, mod, element, kind) {
  const { node, way, thing } = element
  const tag = kindsOf(element)?.kinds.get(kind)
  const next = tag && madeAs(tag)
  if (!next) throw new EditError('Такого варианта у виджета нет.')
  const { libraries, homes } = librariesNow()
  const told = new Set(libraries.toldBy(next.thing, next.how).map(({ name }) => name))
  const lost = node.args.list.filter(({ name }) => name && !told.has(name))
  if (lost.length) remove(s, mod, rowOf(node.args), ...lost)
  if (!next.thing.ways.get(next.how).isConst && fixedBy(way)) unfix(s, mod, way)
  const { name } = next.thing
  const { prefix } = madeIn(node)
  const called = name === thing.name ? (prefix ? `${prefix}.${name}` : name) : addImports(s, mod, [{ component: name, importPath: homes(name) }]).get(name)
  s.overwrite(node.callee.start, node.callee.end, next.how ? `${called}.${next.how}` : called)
  // `style: FilledButton.styleFrom(…)` has the same words for all buttons.
  const style = told.has('style') ? madeIn(argOf(node, 'style')?.value) : null
  if (style?.name === thing.name && style.way === 'styleFrom' && name !== thing.name) s.overwrite(style.call.callee.start, style.call.callee.end, `${called}.styleFrom`)
}

/**
 * New widgets that are ready to be put on a page. `size` writes a size the way the project counts them, and `words` a style of the theme.
 * @type {Record<string, (say: { size: (px: number, of: 'across' | 'along') => string, style: (name: string, px: number) => string }) => string>}
 */
const READY = {
  FilledButton: () => "FilledButton(onPressed: () {}, child: Text('Кнопка'))",
  IconButton: () => 'IconButton(onPressed: () {}, icon: Icon(Icons.favorite_border))',
  TextField: () => "TextField(decoration: InputDecoration(labelText: 'Подпись'))",
  Card: ({ size, style }) =>
    `Card(\n  child: Padding(\n    padding: EdgeInsets.all(${size(16, 'across')}),\n    child: Column(\n      mainAxisSize: MainAxisSize.min,\n      crossAxisAlignment: CrossAxisAlignment.start,\n      spacing: ${size(8, 'along')},\n      children: [\n        Text('Заголовок', style: ${style('titleMedium', 16)}),\n        Text('Текст'),\n      ],\n    ),\n  ),\n)`,
  ListTile: () => "ListTile(\n  leading: Icon(Icons.star_border),\n  title: Text('Заголовок'),\n  subtitle: Text('Подпись'),\n)",
  ExpansionTile: () => "ExpansionTile(\n  title: Text('Заголовок'),\n  children: [ListTile(title: Text('Текст'))],\n)",
  Checkbox: () => 'Checkbox(value: true, onChanged: (_) {})',
  Switch: () => 'Switch(value: true, onChanged: (_) {})',
  Slider: () => 'Slider(value: 0.5, onChanged: (_) {})',
  Chip: () => "Chip(label: Text('Метка'))",
  CircleAvatar: () => "CircleAvatar(child: Text('А'))",
  Divider: () => 'Divider()',
  LinearProgressIndicator: () => 'LinearProgressIndicator(value: 0.6)',
}
/** The same for an app that looks like the iPhone itself. */
const READY_OF_APPLE = {
  CupertinoButton: () => "CupertinoButton.filled(onPressed: () {}, child: Text('Кнопка'))",
  CupertinoTextField: () => "CupertinoTextField(placeholder: 'Подсказка')",
  CupertinoListTile: () => "CupertinoListTile(\n  leading: Icon(CupertinoIcons.star),\n  title: Text('Заголовок'),\n  subtitle: Text('Подпись'),\n)",
  CupertinoSwitch: () => 'CupertinoSwitch(value: true, onChanged: (_) {})',
  CupertinoSlider: () => 'CupertinoSlider(value: 0.5, onChanged: (_) {})',
}
/** The ready widgets that an app can have. @param {boolean} isApple whether it looks like the iPhone itself and has no Material */
export const readyIn = (isApple) => Object.keys(isApple ? READY_OF_APPLE : READY).filter((name) => madeAs(name))
/** The code of a new one, or null. */
export const readyCode = (name, say) => ({ ...READY, ...READY_OF_APPLE })[name]?.(say) ?? null
