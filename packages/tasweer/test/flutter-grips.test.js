// The words of a button and of a row in a list are widgets of their own in Flutter: what is meant when a person takes them.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { edited, PAGE, pageWith, shop } from './flutter.js'

/** What each widget of such a page stands for, by its words or its class: with `!` it is all that is meant wherever this one goes. */
async function gripsIn(widget) {
  const lab = await shop({ [PAGE]: pageWith(widget) })
  const { elements } = await lab.project.model()
  const here = Object.values(elements).filter((el) => el.file === PAGE)
  return Object.fromEntries(here.flatMap(({ tag, texts, dynamicText, grip, core }) => (grip || texts.length || dynamicText ? [[texts[0]?.value ?? tag, grip ? `${elements[grip].tag}${core ? '!' : ''}` : null]] : [])))
}

test('слова кнопки берут вместе с кнопкой, что бы в ней ни стояло', async () => {
  assert.deepEqual(await gripsIn(`Column(children: [
    FilledButton(onPressed: () {}, child: Text('кнопка')),
    FilledButton(onPressed: () {}, child: Row(children: [Text('в ряду'), Icon(Icons.home)])),
    FilledButton(onPressed: () {}, child: busy ? Text('первое') : Text('второе')),
    Card(child: Text('карточка')),
    InkWell(onTap: () {}, child: Text('нажимаемое')),
  ])`), { кнопка: 'FilledButton!', Row: 'FilledButton!', 'в ряду': 'FilledButton', первое: 'FilledButton!', второе: 'FilledButton!', карточка: null, нажимаемое: null })
  assert.deepEqual(await gripsIn(`IconButton(onPressed: () {}, icon: Icon(Icons.home))`), { Icon: 'IconButton!' })
})

test('иконка кнопки уходит сама, только пока у кнопки есть слова', async () => {
  // Without an icon a button of a menu has its own, and a list to choose from has its own arrow.
  assert.deepEqual(await gripsIn(`Column(children: [
    PopupMenuButton(icon: Icon(Icons.star), itemBuilder: (context) => []),
    PopupMenuButton(icon: Icon(Icons.home), child: Text('меню'), itemBuilder: (context) => []),
    DropdownButton(icon: Icon(Icons.home), items: [DropdownMenuItem(value: 1, child: Text('пункт'))], onChanged: (_) {}),
  ])`), { Icon: 'PopupMenuButton!', меню: 'PopupMenuButton!', пункт: 'DropdownMenuItem!' })
})

test('строку списка берут за любые её слова, а то, что в ней нажимают, остаётся отдельным', async () => {
  assert.deepEqual(await gripsIn(`ListView(children: [
    ListTile(leading: CircleAvatar(child: Text('буква')), title: Text('первая'), subtitle: Text('вторая'), trailing: Icon(Icons.home)),
    ListTile(title: OutlinedButton(onPressed: () {}, child: Text('кнопка')), trailing: IconButton(onPressed: () {}, icon: Icon(Icons.home))),
    ListTile(title: TextField(), subtitle: Column(children: [Text('в столбце')])),
    ExpansionTile(title: Text('раскрыть'), children: [Text('внутри')]),
  ])`), { буква: 'CircleAvatar!', первая: 'ListTile!', вторая: 'ListTile', кнопка: 'OutlinedButton!', Icon: 'IconButton!', 'в столбце': 'ListTile', раскрыть: 'ExpansionTile!', внутри: null })
})

test('после переноса и удаления остаётся выбранным то, что было, а не то, что встало на пустое место', async () => {
  const page = `Column(children: [FilledButton(onPressed: () {}, child: Text('а')), Text('б')])`
  const staged = async (make) => {
    const lab = await edited(page, [])
    const { select } = await lab.project.stage(make((tag, nth) => lab.at(PAGE, tag, nth)))
    return { select, code: lab.code(PAGE) }
  }
  const moved = await staged((at) => ({ type: 'move', id: at('Text'), place: { after: at('Text', 1) } }))
  assert.match(moved.code, /child: const SizedBox\.shrink\(\)/)
  assert.equal(moved.select, null)
  assert.equal((await staged((at) => ({ type: 'remove', id: at('Text') }))).select, null)
  assert.match((await staged((at) => ({ type: 'duplicate', id: at('FilledButton') }))).select, /:\+\w+:0$/)
})
