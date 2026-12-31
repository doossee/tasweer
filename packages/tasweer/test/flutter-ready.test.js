// The widgets that Flutter has ready: put on a page, turned into another kind of the same, and told what is no matter of their look.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { edited, PAGE, pageWith, shop, shownBy } from './flutter.js'

const insert = (block, tag = 'Text', nth = 0) => (at) => ({ type: 'insert', block, place: { after: at(tag, nth) } })
const tell = (name, value, tag, nth = 0) => (at) => ({ type: 'prop', id: at(tag, nth), name, value })
const turn = (kind, tag, nth) => tell('variant', kind, tag, nth)
const told = async (lab, tag, nth = 0) => {
  const id = lab.at(PAGE, tag, nth)
  return (await lab.project.model()).elements[id]
}
/** What the panel shows of a widget: the settings by their names, and what they are now. */
const settingsOf = async (widget, tag = widget.match(/[\w.]+/)[0]) => {
  const { settings, props } = await told(await edited(widget, []), tag)
  return [(settings ?? []).map(({ name, kind }) => `${name}: ${kind}`), props]
}

test('в меню стоят те готовые виджеты, которые есть у Flutter этого приложения', async () => {
  const { project } = await shop()
  assert.deepEqual((await project.model()).ready, ['FilledButton', 'IconButton', 'TextField', 'Card', 'ListTile', 'ExpansionTile', 'Checkbox', 'CircleAvatar', 'Divider'])
})

test('приложению в стиле iPhone предлагаются виджеты iPhone', async () => {
  const page = (name, shown) => `import 'package:flutter/cupertino.dart';\n\nclass ${name} extends StatelessWidget {\n  const ${name}({super.key});\n\n  @override\n  Widget build(BuildContext context) => ${shown};\n}\n`
  const { project, at, code } = await shop({
    'lib/main.dart': `import 'package:flutter/cupertino.dart';\n\nimport 'trial.dart';\n\nvoid main() => runApp(const CupertinoApp(home: Trial()));\n`,
    [PAGE]: page('Trial', `Column(children: [Text('а')])`), 'lib/pages/home_page.dart': null, 'lib/pages/cart_page.dart': null,
  })
  assert.deepEqual((await project.model()).ready, ['CupertinoButton', 'CupertinoTextField'])
  const { select } = await project.stage({ type: 'insert', block: 'CupertinoButton', place: { after: at(PAGE, 'Text') } })
  assert.equal(code(PAGE), page('Trial', `Column(children: [Text('а'), CupertinoButton.filled(onPressed: () {}, child: const Text('Кнопка'))])`))
  await project.stage({ type: 'prop', id: select, name: 'variant', value: 'plain' })
  assert.match(code(PAGE), /CupertinoButton\(onPressed: /)
  await project.stage({ type: 'insert', block: 'CupertinoTextField', place: { after: select } })
  const { settings, props } = (await project.model()).elements[at(PAGE, 'CupertinoTextField')]
  assert.deepEqual([settings, props], [[{ name: 'placeholder', kind: 'text', optional: true, fallback: null }], { placeholder: 'Подсказка' }])
})

test('готовый виджет встаёт на страницу со словами для пробы, и постоянное в нём сказано постоянным', async () => {
  const list = (inside, more = '') => `Scaffold(body: Column(children: [Text('а')${inside}]${more}))`
  const put = (block) => shownBy(list(''), insert(block))
  assert.equal(await put('FilledButton'), list(`, FilledButton(onPressed: () {}, child: const Text('Кнопка'))`))
  assert.equal(await put('TextField'), list(`, const TextField(decoration: InputDecoration(labelText: 'Подпись'))`))
  assert.equal(await put('Checkbox'), list(`, Checkbox(value: true, onChanged: (_) {})`))
  // Its room and its words are those that the project has for them.
  assert.equal(await put('Card'), list(`, Card(child: Padding(padding: const EdgeInsets.all(AppSpacing.md), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, spacing: AppSpacing.sm, children: [Text('Заголовок', style: Theme.of(context).textTheme.titleMedium), const Text('Текст')])))`))
  // What needs an end to its room gets one, like any other block.
  assert.equal(await shownBy(`Scaffold(body: Row(children: [Text('а')]))`, insert('TextField')), `Scaffold(body: Row(children: [Text('а'), const Expanded(child: TextField(decoration: InputDecoration(labelText: 'Подпись')))]))`)
  // In a list that is made once for the whole app there is no place for what can be pressed.
  assert.equal(await shownBy(`Column(children: const [Text('а')])`, insert('IconButton')), `Column(children: [const Text('а'), IconButton(onPressed: () {}, icon: const Icon(Icons.favorite_border))])`)
  assert.equal(await shownBy(`Column(children: const [Text('а')])`, insert('Divider')), `Column(children: const [Text('а'), Divider()])`)
  await assert.rejects(put('Hopscotch'), /нельзя вставить/)
})

test('виджет Flutter не путается с виджетом проекта, у которого такое же имя', async () => {
  const page = pageWith(`Column(children: [Card(), Text('а')])`, { imports: `import 'widgets/card.dart';\n` }).replace('material.dart', `material.dart' hide Card;`).replace(`Card;';`, 'Card;')
  const lab = await edited(page, insert('Card'), { files: { 'lib/widgets/card.dart': `import 'package:flutter/widgets.dart';\n\nclass Card extends StatelessWidget {\n  const Card({super.key});\n\n  @override\n  Widget build(BuildContext context) => const Text('своя');\n}\n` } })
  assert.match(lab.code(PAGE), /import 'package:flutter\/material\.dart' as material;/)
  assert.match(lab.code(PAGE), /\[Card\(\), Text\('а'\),\n {6}material\.Card\(/)
  await lab.project.stage({ type: 'prop', id: lab.at(PAGE, 'Card', 1), name: 'variant', value: 'outline' })
  assert.match(lab.code(PAGE), /\n {6}material\.Card\.outlined\(/)
  assert.equal((await lab.project.model()).elements[lab.at(PAGE, 'Card')].settings, undefined, 'у своей карточки таких видов нет')
})

test('вид кнопки меняется, а всё, что ей сказано, остаётся', async () => {
  const button = (tag, more = '') => `${tag}(onPressed: () {}${more}, child: const Text('Купить'))`
  assert.equal(await shownBy(button('FilledButton'), turn('outline', 'FilledButton')), button('OutlinedButton'))
  assert.equal(await shownBy(button('FilledButton'), turn('tonal', 'FilledButton')), button('FilledButton.tonal'))
  assert.equal(await shownBy(button('FilledButton'), [turn('tonal', 'FilledButton'), turn('solid', 'FilledButton.tonal')]), button('FilledButton'))
  const style = (name) => `, style: ${name}.styleFrom(backgroundColor: Colors.red)`
  assert.equal(await shownBy(button('ElevatedButton', style('ElevatedButton')), turn('outline', 'ElevatedButton')), button('OutlinedButton', style('OutlinedButton')))
  // This one takes no style here, so that stays behind.
  assert.equal(await shownBy(button('ElevatedButton', style('ElevatedButton')), turn('solid', 'ElevatedButton')), button('FilledButton'))
  assert.equal(await shownBy(`OutlinedButton.icon(onPressed: null, icon: Icon(Icons.add), label: Text('а'))`, turn('solid', 'OutlinedButton.icon')), `FilledButton.icon(onPressed: null, icon: Icon(Icons.add), label: Text('а'))`)
  assert.equal(await shownBy(`Card(elevation: 2, child: Text('а'))`, turn('outline', 'Card')), `Card.outlined(elevation: 2, child: Text('а'))`)
  // One of them can only be made while the app runs, so nothing around it is made before that.
  assert.equal(await shownBy(`const Column(children: [OutlinedButton(onPressed: null, child: Text('а')), Text('б')])`, turn('solid', 'OutlinedButton')), `const Column(children: [FilledButton(onPressed: null, child: Text('а')), Text('б')])`)
  const few = await edited(pageWith(button('FilledButton')).replace(`material.dart'`, `material.dart' show BuildContext, FilledButton, StatelessWidget, Text, Widget`), turn('outline', 'FilledButton'))
  assert.match(few.code(PAGE), /show BuildContext, FilledButton, StatelessWidget, Text, Widget, OutlinedButton;/)
  await assert.rejects(shownBy(button('FilledButton'), turn('ghost', 'FilledButton')), /Такого варианта у виджета нет/)
  // The kinds are those that this Flutter has: there is no `TextButton` in it.
  const { settings, props } = await told(await edited(button('FilledButton'), []), 'FilledButton')
  assert.deepEqual([settings, props.variant], [[{ name: 'variant', kind: 'choice', values: ['solid', 'tonal', 'elevated', 'outline'], optional: false, fallback: null }], 'solid'])
})

test('у готового виджета видно то, что решает не код', async () => {
  assert.deepEqual(await settingsOf(`Checkbox(value: true, onChanged: (_) {})`), [['value: flag'], { value: true }])
  assert.deepEqual(await settingsOf(`Checkbox(value: isOn, onChanged: (_) {})`), [['value: flag'], {}])
  assert.deepEqual(await settingsOf(`Text('а')`), [[], {}])
  const { settings } = await told(await edited(`Scaffold(appBar: AppBar(title: Text('а')), body: TextField())`, []), 'TextField')
  assert.deepEqual(settings.filter(({ kind }) => kind !== 'text'), [{ name: 'maxLines', kind: 'number', optional: true, fallback: 1 }, { name: 'obscureText', kind: 'flag', optional: true, fallback: false }, { name: 'enabled', kind: 'flag', optional: true, fallback: true }], 'поле включено, пока код не скажет другого')
  const bar = await told(await edited(`Scaffold(appBar: AppBar(title: Text('а')), body: TextField())`, []), 'AppBar')
  assert.deepEqual(bar.settings, [{ name: 'centerTitle', kind: 'choice', values: [true, false], optional: true, fallback: null }], 'на iPhone заголовок стоит посередине, а на Android слева')
  await assert.rejects(shownBy('TextField()', tell('maxLines', 1.5, 'TextField')), /только целое число/)
})

test('подпись и подсказка поля пишутся в его оформление', async () => {
  const field = (inside) => `TextField(${inside})`
  assert.equal(await shownBy(field(''), tell('labelText', 'Почта', 'TextField')), field(`decoration: const InputDecoration(labelText: 'Почта')`))
  assert.equal(await shownBy(field(`decoration: InputDecoration(filled: true)`), tell('hintText', 'ivan@site.ru', 'TextField')), field(`decoration: InputDecoration(filled: true, hintText: 'ivan@site.ru')`))
  assert.equal(await shownBy(field(`decoration: InputDecoration(labelText: 'Почта', filled: true)`), tell('labelText', 'Телефон', 'TextField')), field(`decoration: InputDecoration(labelText: 'Телефон', filled: true)`))
  assert.equal(await shownBy(field(`decoration: InputDecoration(labelText: 'Почта')`), tell('labelText', null, 'TextField')), field(''))
  assert.deepEqual(await settingsOf(field(`decoration: InputDecoration(labelText: 'Почта')`)), [['labelText: text', 'hintText: text', 'helperText: text', 'maxLines: number', 'obscureText: flag', 'enabled: flag'], { labelText: 'Почта' }])
  // A label that is a widget has words of its own, and what the code makes is told there.
  assert.deepEqual((await settingsOf(field(`decoration: InputDecoration(label: Text('Почта'), hintText: hint)`)))[0], ['helperText: text', 'maxLines: number', 'obscureText: flag', 'enabled: flag'])
  assert.deepEqual((await settingsOf(field(`decoration: dressed(context)`)))[0], ['maxLines: number', 'obscureText: flag', 'enabled: flag'])
})
