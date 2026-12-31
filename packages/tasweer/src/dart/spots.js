// Places by name that a widget has for something small beside what it says: the ends of a row of a list, the inside of a field, the buttons of a header.
import { OF_FLUTTER } from './libraries.js'
import { librariesNow } from './module.js'
import { follow } from './pen.js'
import { madeAs } from './ready.js'
import { bare } from './values.js'

const LEADING = [['leading'], ['trailing']]
const TRAILING = [['trailing'], ['leading']]
const [BEFORE, AFTER] = ['prefixIcon', 'suffixIcon'].map((name) => ['decoration', 'InputDecoration', name])
/** The same places for whatever it is. */
const all = (...paths) => ({ shown: paths, pressed: paths, else: paths })
/** The second line of a row, smaller and paler than the first. */
const words = [['subtitle']]
/**
 * What is shown goes to the first of its places that is free, and so do what is pressed and `words`. Anything `else` has a place only where there is room for all.
 * `full` is where one more goes when none of them is free: beside what stands there.
 */
const SPOTS = new Map(
  Object.entries({
    'ListTile CupertinoListTile': { shown: LEADING, pressed: TRAILING, words, else: TRAILING, full: ['trailing'] },
    'CheckboxListTile SwitchListTile RadioListTile': { ...all(['secondary']), words },
    ExpansionTile: { shown: [['leading']], words },
    'AppBar SliverAppBar': { ...all(['actions']), full: ['actions'] },
    // At the start of such a bar is the way back, and it is gone as soon as something else stands there.
    'CupertinoNavigationBar CupertinoSliverNavigationBar': { ...all(['trailing']), full: ['trailing'] },
    'TextField TextFormField DropdownButtonFormField': { shown: [BEFORE, AFTER], pressed: [AFTER, BEFORE] },
    'Chip ActionChip ChoiceChip FilterChip InputChip': { shown: [['avatar']] },
  }).flatMap(([names, spots]) => names.split(' ').map((name) => [name, spots]))
)
/** The bars over a page. */
const BAR = /^(Cupertino(Sliver)?NavigationBar|(Sliver)?AppBar)$/
export const isBar = ({ name, unit }) => BAR.test(name) && OF_FLUTTER.test(unit.path)

const SHOWN = /Icon$|^(CircleAvatar|(Cached|FadeIn)?(Network)?Image|SvgPicture|FlutterLogo)$/
const PRESSED = /^(IconButton|Checkbox|Switch|Radio|Cupertino(Button|Checkbox|Switch|Radio)|PopupMenuButton|MenuAnchor|\w*Chip|Badge)$/
const sortOf = (name) => (SHOWN.test(name) ? 'shown' : PRESSED.test(name) ? 'pressed' : name === 'Text' ? 'words' : 'else')

/** Whether a widget has such a place at all: Flutter has not always had all of them. */
const isKnown = ({ told }, [first, ...more]) => {
  const inner = more.length ? madeAs(more[0]) : null
  return told.some(({ name }) => name === first) && (!more.length || Boolean(inner && librariesNow().libraries.toldBy(inner.thing).some(({ name }) => name === more[1])))
}
/** Whether nothing stands at the end of a path. Where only the code knows that, it is taken for something. */
function isEmpty({ node }, path) {
  const { arg, isStuck } = follow(node, path)
  return !isStuck && (!arg || bare(arg.value).type === 'Null')
}

const placesOf = ({ thing }) => (OF_FLUTTER.test(thing.unit.path) ? SPOTS.get(thing.name) : undefined)
/** The first place that is free for one of the sorts. */
const freeFor = (element, sort) => placesOf(element)?.[sort]?.find((path) => isKnown(element, path) && isEmpty(element, path)) ?? null

/**
 * The place by name that a new block of some class goes to in a widget.
 * @param {object} element
 * @param {string | null} name the class that the block is of
 * @returns {(string | number)[] | null} the way to it, as `Pen` goes it. Null where the widget has none for such a thing, or no room there
 */
export function spotFor(element, name) {
  const sort = sortOf(name ?? '')
  // A text that cannot be the second line goes where anything else does.
  const sorts = sort === 'words' ? ['words', 'else'] : [sort]
  const { full = null, ...spots } = placesOf(element) ?? {}
  return sorts.map((one) => freeFor(element, one)).find(Boolean) ?? (sorts.some((one) => spots[one]) ? full : null)
}

/** What a person puts into such places from the menu: an icon of any set, a text, and ready widgets by their classes. */
const SMALL = ['icon', 'text', 'CircleAvatar', 'IconButton', 'Checkbox', 'Switch', 'Chip', 'CupertinoSwitch']
/** Which of them have a free place in a widget. Undefined when it has no such places at all. */
export function spotsOf(element) {
  if (!placesOf(element)) return undefined
  // What Material presses needs a sheet of it to stand on, and the widgets of the iPhone have none.
  const isAtHome = (one) => !/^Cupertino/.test(element.thing.name) || /^(icon|text|Cupertino\w+|CircleAvatar)$/.test(one)
  return SMALL.filter((one) => isAtHome(one) && (one === 'text' ? freeFor(element, 'words') : spotFor(element, one === 'icon' ? 'Icon' : one)))
}
