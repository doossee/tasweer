// Fields to write in. Material keeps their look in `InputDecoration`, with a form for each of their states, and the theme of an app may say it for all of them.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const [PAGE, LOOK] = ['lib/page.dart', 'lib/look.dart']
const lab = await shop()

function put(widget, theme) {
  lab.put(LOOK, theme ? `import 'package:flutter/material.dart';\n\nfinal look = ThemeData(inputDecorationTheme: ${theme});\n` : null)
  lab.put(PAGE, pageWith(widget))
  lab.project.load({ edits: [], sources: {} })
  return lab.at(PAGE, widget.match(/^(?:const )?(\w+)/)[1])
}
async function lookOf(widget, theme) {
  const id = put(widget, theme)
  const { classes, busy = [] } = (await lab.project.model()).elements[id].className
  return { classes, busy: busy.join(' ') }
}
async function change(widget, changes, { theme, room } = {}) {
  await lab.project.stage({ type: 'class', target: put(widget, theme), changes, ...(room && { room }) })
  const code = lab.code(PAGE)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}
const looks = async (cases) => {
  for (const [widget, changes, after, more] of cases) assert.equal(await change(widget, changes, more), after)
}

test('фон, форма, рамка и отступ поля пишутся в его decoration', () => looks([
  // The ground of a field is only seen when it is told to be filled.
  [`const TextField()`, { '/bg': 'bg-Colors.white' }, `const TextField(decoration: InputDecoration(filled: true, fillColor: Colors.white))`],
  [`TextField(decoration: InputDecoration(hintText: 'а'))`, { '/radius': 'rounded-12' }, `TextField(decoration: InputDecoration(hintText: 'а', border: OutlineInputBorder(borderRadius: BorderRadius.circular(12))))`],
  // What somebody writes in goes by `border`, and what is seen until then by `enabledBorder`.
  [`TextField(decoration: InputDecoration(hintText: 'а'))`, { '/borderWidth': 'border-2', '/borderColor': 'border-primary' }, `TextField(decoration: InputDecoration(hintText: 'а', border: const OutlineInputBorder(), enabledBorder: OutlineInputBorder(borderSide: BorderSide(color: Theme.of(context).colorScheme.primary, width: 2))))`],
  [`const TextField()`, { '/borderWidth': 'border-0' }, `const TextField(decoration: InputDecoration(border: InputBorder.none))`],
  [`TextField(decoration: InputDecoration(hintText: 'а'))`, { '/p': 'p-16' }, `TextField(decoration: InputDecoration(hintText: 'а', contentPadding: const EdgeInsets.all(16)))`],
  [`const TextField()`, { '/align': 'text-center', '/fontSize': 'text-18' }, `const TextField(textAlign: TextAlign.center, style: TextStyle(fontSize: 18))`],
  // A line below a ground that is filled has no round corners.
  [`TextField(decoration: InputDecoration(filled: true, fillColor: Colors.white))`, { '/radius': 'rounded-12' }, `TextField(decoration: InputDecoration(filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none)))`],
]))

/** The way FlutterFlow writes a field. Its line cannot be seen until somebody writes there. */
const FLOWN = `TextFormField(
      decoration: InputDecoration(
        hintText: 'а',
        hintStyle: TextStyle(fontSize: 14, color: Colors.white),
        enabledBorder: OutlineInputBorder(borderSide: BorderSide(color: Color(0x00000000), width: 1.0), borderRadius: BorderRadius.circular(8.0)),
        focusedBorder: OutlineInputBorder(borderSide: BorderSide(color: Colors.red, width: 1.0), borderRadius: BorderRadius.circular(8.0)),
        filled: true,
        fillColor: Colors.white,
      ),
      style: TextStyle(fontSize: 14),
    )`
/** Lines of the code that an edit has changed. */
const differs = async (changes) => {
  const [before, after] = [FLOWN, await change(FLOWN, changes)].map((code) => code.split('\n').map((line) => line.trim()))
  return after.filter((line) => !before.includes(line))
}

test('поле, как его пишет FlutterFlow, меняется там, где это сказано, и во всех своих состояниях', async () => {
  assert.deepEqual(await lookOf(FLOWN), { classes: 'text-14 bg-Colors.white rounded-8', busy: '' })
  assert.deepEqual(await differs({ '/radius': 'rounded-12' }), [
    `enabledBorder: OutlineInputBorder(borderSide: BorderSide(color: Color(0x00000000), width: 1.0), borderRadius: BorderRadius.circular(12.0)),`,
    `focusedBorder: OutlineInputBorder(borderSide: BorderSide(color: Colors.red, width: 1.0), borderRadius: BorderRadius.circular(12.0)),`,
  ])
  assert.deepEqual(await differs({ '/borderWidth': 'border-2', '/borderColor': 'border-primary' }), [
    `enabledBorder: OutlineInputBorder(borderSide: BorderSide(color: Theme.of(context).colorScheme.primary, width: 2.0), borderRadius: BorderRadius.circular(8.0)),`,
  ])
  assert.deepEqual(await differs({ '/bg': 'bg-Colors.red' }), ['fillColor: Colors.red,'])
  const bare = await change(FLOWN, { '/bg': null })
  assert.ok(!/fill/.test(bare), bare)
})

test('то, что стоит в поле, пока там ничего не написано, меняет размер вместе с ним', async () => {
  assert.deepEqual(await differs({ '/fontSize': 'text-18' }), [`hintStyle: TextStyle(fontSize: 18, color: Colors.white),`, `style: TextStyle(fontSize: 18),`])
  assert.deepEqual(await differs({ '/color': 'text-Colors.red' }), [`style: TextStyle(fontSize: 14, color: Colors.red),`])
  assert.deepEqual(await differs({ '/fontSize': null }), [`hintStyle: TextStyle(color: Colors.white),`])
  await looks([
    // A hint goes along by itself, and a label by the theme.
    [`TextField(decoration: InputDecoration(hintText: 'а'))`, { '/fontSize': 'text-18' }, `TextField(decoration: InputDecoration(hintText: 'а'), style: const TextStyle(fontSize: 18))`],
    [`TextField(decoration: InputDecoration(labelText: 'а'))`, { '/fontSize': 'text-18', '/weight': 'font-bold' }, `TextField(decoration: InputDecoration(labelText: 'а', labelStyle: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold))`],
    [`TextField(decoration: InputDecoration(labelText: 'а'))`, { '/color': 'text-Colors.red' }, `TextField(decoration: InputDecoration(labelText: 'а'), style: const TextStyle(color: Colors.red))`],
    // The app has said for all of its fields what their labels are like.
    [`TextField(decoration: InputDecoration(labelText: 'а'))`, { '/fontSize': 'text-18' }, `TextField(decoration: InputDecoration(labelText: 'а'), style: const TextStyle(fontSize: 18))`, { theme: `InputDecorationTheme(labelStyle: TextStyle(fontSize: 12))` }],
    // A label that has its own size keeps it when that of the field is taken away.
    [`TextField(style: TextStyle(fontSize: 18), decoration: InputDecoration(labelText: 'а', labelStyle: TextStyle(fontSize: 12)))`, { '/fontSize': null }, `TextField(decoration: InputDecoration(labelText: 'а', labelStyle: TextStyle(fontSize: 12)))`],
  ])
})

test('поле помнит, что о нём сказано в теме приложения', async () => {
  const theme = `InputDecorationTheme(filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none))`
  const field = `TextField(decoration: InputDecoration(hintText: 'а'))`
  // What the theme says about the line would have to be written once more for one field.
  assert.deepEqual(await lookOf(field, theme), { classes: '', busy: 'borderWidth borderColor' })
  assert.deepEqual(await lookOf(field, `InputDecorationTheme(enabledBorder: OutlineInputBorder())`), { classes: '', busy: 'radius borderWidth borderColor' })
  await looks([
    [field, { '/bg': 'bg-Colors.red' }, `TextField(decoration: InputDecoration(hintText: 'а', fillColor: Colors.red))`, { theme }],
    [field, { '/radius': 'rounded-20' }, `TextField(decoration: InputDecoration(hintText: 'а', border: OutlineInputBorder(borderRadius: BorderRadius.circular(20), borderSide: BorderSide.none)))`, { theme }],
  ])
  // Without its own colour a field that the theme fills would only get another one.
  assert.equal(await change(`TextField(decoration: InputDecoration(filled: true, fillColor: Colors.red))`, { '/bg': null }, { theme }), `TextField(decoration: InputDecoration(filled: false))`)
  // The theme changes, and the page is read anew with that.
  put(field, theme)
  lab.project.live(lab.project.read(PAGE))
  assert.deepEqual((await lookOf(field)).busy, '')
})

test('форма поля, которую собирает код, здесь не меняется', async () => {
  assert.deepEqual(await lookOf(`TextField(decoration: InputDecoration(border: outlineOf(context)))`), { classes: '', busy: 'radius borderWidth borderColor' })
  await assert.rejects(change(`TextField(decoration: fieldOf(context))`, { '/bg': 'bg-Colors.red' }), /собирается в коде/)
})

test('когда меняют один отступ, другие остаются такими, как их видно на странице', async () => {
  const room = { p: { t: 20, r: 12, b: 12, l: 12 } }
  const button = `ElevatedButton(onPressed: null, child: Text('а'))`
  await looks([
    [`TextField(decoration: InputDecoration(border: OutlineInputBorder()))`, { '/pl': 'pl-32' }, `TextField(decoration: InputDecoration(border: OutlineInputBorder(), contentPadding: const EdgeInsets.only(left: 32, top: 20, right: 12, bottom: 12)))`, { room }],
    [`TextField(decoration: InputDecoration(border: OutlineInputBorder()))`, { '/p': 'p-16' }, `TextField(decoration: InputDecoration(border: OutlineInputBorder(), contentPadding: const EdgeInsets.all(16)))`, { room }],
    [button, { '/py': 'py-12' }, `ElevatedButton(onPressed: null, style: ElevatedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12)), child: Text('а'))`, { room: { p: { t: 4, r: 24, b: 4, l: 24 } } }],
    // What the code says itself is not made up from the page.
    [`TextField(decoration: InputDecoration(contentPadding: EdgeInsets.all(4)))`, { '/pl': 'pl-32' }, `TextField(decoration: InputDecoration(contentPadding: const EdgeInsets.only(left: 32, top: 4, right: 4, bottom: 4)))`, { room }],
    // A side that is taken away on purpose stays away.
    [`TextField(decoration: InputDecoration(border: OutlineInputBorder()))`, { '/pl': 'pl-32', '/pr': null }, `TextField(decoration: InputDecoration(border: OutlineInputBorder(), contentPadding: const EdgeInsets.only(left: 32, top: 20, bottom: 12)))`, { room }],
  ])
  // Two changes of one block are one edit, and the room is that from before the first of them.
  const id = put(`TextField(decoration: InputDecoration(border: OutlineInputBorder()))`)
  await lab.project.stage({ type: 'class', target: id, changes: { '/pl': 'pl-32' }, room })
  await lab.project.stage({ type: 'class', target: id, changes: { '/pl': 'pl-40' } })
  assert.match(lab.code(PAGE), /contentPadding: const EdgeInsets\.only\(left: 40, top: 20, right: 12, bottom: 12\)/)
  assert.equal(lab.project.edits.length, 1)
})
