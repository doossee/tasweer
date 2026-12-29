import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { Letters } from '../src/flutter/letters.js'

/** A computer with these files in it. */
function computer(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-letters-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), file)
  }
  return { sdk: path.join(root, 'sdk'), system: path.join(root, 'system') }
}
const OWN = 'sdk/bin/cache/artifacts/material_fonts'
const ICONS = { family: 'MaterialIcons', fonts: [{ asset: 'fonts/MaterialIcons-Regular.otf' }] }

test('приложение получает Roboto всех толщин из SDK, а не один обычный из сети', (t) => {
  const letters = new Letters({ ...computer(t, ['Roboto-Regular.ttf', 'Roboto-Medium.ttf', 'Roboto-BoldItalic.ttf', 'Roboto-Italic.ttf', 'RobotoCondensed-Bold.ttf', 'MaterialIcons-Regular.otf'].map((name) => `${OWN}/${name}`)), phone: 'android' })
  const [icons, roboto, ...others] = letters.among([ICONS])
  assert.deepEqual([icons, others], [ICONS, []])
  assert.equal(roboto.family, 'Roboto')
  assert.deepEqual(Object.fromEntries(roboto.fonts.map(({ asset, ...how }) => [path.basename(asset), how])), {
    'Roboto-BoldItalic.ttf': { weight: 700, style: 'italic' },
    'Roboto-Italic.ttf': { weight: 400, style: 'italic' },
    'Roboto-Medium.ttf': { weight: 500 },
    'Roboto-Regular.ttf': { weight: 400 },
  })
  for (const { asset } of roboto.fonts) assert.equal(fs.readFileSync(letters.at(`/assets/${asset}`), 'utf8'), `${OWN}/${path.basename(asset)}`)
})

test('свой Roboto приложения остаётся как есть', (t) => {
  const letters = new Letters({ ...computer(t, [`${OWN}/Roboto-Regular.ttf`]), phone: 'android' })
  const own = [ICONS, { family: 'Roboto', fonts: [{ asset: 'assets/fonts/Roboto-Light.ttf' }] }]
  assert.deepEqual(letters.among(own), own)
})

test('приложению для iPhone Mac даёт его буквы, а другой компьютер ничего', (t) => {
  const mac = computer(t, [`${OWN}/Roboto-Regular.ttf`, 'system/SFNS.ttf', 'system/SFNSItalic.ttf'])
  const familiesOf = (about) => new Letters(about).among([]).map(({ family }) => family)
  assert.deepEqual(familiesOf({ ...mac, phone: 'iOS' }), ['Roboto', 'CupertinoSystemText', 'CupertinoSystemDisplay'])
  assert.deepEqual(familiesOf({ ...mac, phone: 'android' }), ['Roboto'])
  assert.deepEqual(familiesOf({ ...computer(t, [`${OWN}/Roboto-Regular.ttf`]), phone: 'iOS' }), ['Roboto'])
  // One file has every weight, and the page has to know that to thicken nothing by itself.
  assert.deepEqual(new Letters({ ...mac, phone: 'iOS' }).families[1].fonts.map(({ weight, style }) => [weight, style]), [['1 1000', undefined], ['1 1000', 'italic']])
})

test('по адресу букв не прочитать ничего другого', (t) => {
  const letters = new Letters({ ...computer(t, [`${OWN}/Roboto-Regular.ttf`, `${OWN}/secret.txt`]), phone: 'iOS' })
  assert.ok(letters.at('/assets/__tasweer/letters/Roboto-Regular.ttf'))
  for (const route of ['/assets/__tasweer/letters/secret.txt', '/assets/__tasweer/letters/../secret.txt', '/assets/__tasweer/letters/', '/assets/fonts/Roboto-Regular.ttf', '/']) assert.equal(letters.at(route), null)
})

test('без шрифтов в SDK список приложения не меняется', (t) => {
  assert.deepEqual(new Letters({ ...computer(t, []), phone: 'android' }).among([ICONS]), [ICONS])
})
