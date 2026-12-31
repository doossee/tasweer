// Code of a fresh widget of a project, with all that it has to be told before it can stand on a page.

/** Words for what a widget says, by the name that it is told them by. The first line that fits is the one. */
const WORDS = [
  [/(url|uri|image|photo|asset|path|route|link|href|id|key|code|email|phone)$/i, null],
  [/^(label|text|title|child)$/i, 'Кнопка', /Button$/], [/^(label|text|title)$/i, 'Метка', /(Badge|Chip|Tag|Pill)$/],
  [/sub(title|heading|header)|secondary/i, 'Подзаголовок'], [/title|heading|header|headline/i, 'Заголовок'], [/label|caption/i, 'Подпись'], [/hint|placeholder|tooltip/i, 'Подсказка'],
  [/description|body|message|content|details|text|note/i, 'Текст'], [/name|user|author/i, 'Имя'], [/date/i, '12 мая'], [/time/i, '10:30'], [/price|amount|total|cost|sum/i, '1 200 ₽'],
]
/** Values of kinds that come with Flutter. */
const VALUES = {
  bool: 'false', int: '1', double: '1', num: '1', Widget: "Text('Текст')", Color: 'Colors.blue', IconData: 'Icons.star', TextStyle: 'TextStyle()', Duration: 'Duration(seconds: 1)', DateTime: 'DateTime.now()',
  EdgeInsets: 'EdgeInsets.all(16)', EdgeInsetsGeometry: 'EdgeInsets.all(16)', BorderRadius: 'BorderRadius.circular(12)', Object: "''", dynamic: 'null', void: 'null',
}

/** A function that does nothing, of the kind that is wanted. */
function idle(kind, scope, say) {
  // What is told by its name has a name of its own here too, and nobody can make up a good one.
  if (kind.takes.some(({ name }) => name !== null)) return null
  const params = `(${kind.takes.map((_, i) => '_'.repeat(i + 1)).join(', ')})`
  if (kind.name === 'void') return `${params} {}`
  if (/^Future(Or)?$/.test(kind.name)) return kind.args[0]?.name === 'void' ? `${params} async {}` : null
  const value = kind.gives ? 'null' : say({ ...kind, makes: false, maybe: false }, scope)
  return value && `${params} => ${value}`
}

/**
 * @param {import('../dart/libraries.js').Thing} thing a widget
 * @param {import('../dart/libraries.js').Libraries} libraries
 * @returns {string | null} null when it needs something that only the code knows
 */
export function sampleOf(thing, libraries) {
  const say = (kind, scope, name = '', deep = 0) => {
    if (!kind || deep > 4) return null
    if (kind.makes) return idle(kind, scope, say)
    const found = Object.hasOwn(VALUES, kind.name) || kind.name === 'String' ? null : libraries.find(scope, kind.name, kind.prefix)
    // `typedef VoidCallback = void Function();`
    if (found?.sort === 'type') return say(found.kind, found.unit, name, deep + 1)
    if (kind.maybe) return 'null'
    if (kind.name === 'String') {
      const [, words] = WORDS.find(([names, , owner]) => names.test(name) && (!owner || owner.test(thing.name))) ?? [null, 'Текст']
      return words && `'${words}'`
    }
    if (kind.name === 'List') return kind.args[0]?.name === 'Widget' ? `[${VALUES.Widget}]` : '[]'
    if (kind.name === 'Map' || kind.name === 'Set') return '{}'
    if (found?.sort === 'enum') return found.values.length ? `${kind.name}.${found.values[0]}` : null
    return Object.hasOwn(VALUES, kind.name) ? VALUES[kind.name] : null
  }
  if (thing.isAbstract || !thing.ways.has('')) return null
  const told = libraries.toldBy(thing).filter((t) => t.required || /^(child|children)$/.test(t.name))
  const values = told.map((t) => ({ ...t, code: say(t.required ? t.kind : t.kind && { ...t.kind, maybe: false }, thing.unit, t.name) }))
  if (values.some((t) => t.code === null && t.required)) return null
  return `${thing.name}(${values.filter((t) => t.code !== null).sort((a, b) => /^child/.test(a.name) - /^child/.test(b.name)).map((t) => (t.named ? `${t.name}: ${t.code}` : t.code)).join(', ')})`
}
