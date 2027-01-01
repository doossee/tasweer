import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { contrastOf, gradientIn, hexOf, hsvOf, isClear, rgbFrom, writtenLike } = await import('../src/lib/colors.ts')
const rgb = (hex) => [...hex.slice(1).match(/../g).map((part) => Number.parseInt(part, 16)).slice(0, 3), 1]
const COLORS = ['#000000', '#ffffff', '#edba00', '#0d1117', '#2563eb', '#16a34a', '#f43f5e', '#808080', '#010203', '#fefefe', '#7c3aed']

test('a colour comes back from the picker the way it went in', () => {
  for (const hex of COLORS) assert.equal(hexOf(rgbFrom(hsvOf(rgb(hex)))), hex)
})

test('a colour is written the way the old one is', () => {
  const blue = rgb('#2563eb')
  assert.equal(writtenLike(blue, '#fff'), '#2563eb')
  assert.equal(writtenLike(blue, '#EDBA00'), '#2563EB')
  assert.equal(writtenLike(blue, 'rgb(1, 2, 3)'), 'rgb(37, 99, 235)')
  assert.equal(writtenLike(blue, 'rgb(1 2 3)'), 'rgb(37 99 235)')
  assert.equal(writtenLike(blue, 'hsl(222.2 47.4% 11.2%)'), 'hsl(221.2 83.2% 53.3%)')
  assert.equal(writtenLike(blue, 'oklch(0.205 0 0)'), 'oklch(0.546 0.215 262.9)')
  assert.equal(writtenLike(blue, 'oklch(20.5% 0 0)'), 'oklch(54.6% 0.215 262.9)')
  assert.equal(writtenLike(blue, 'white'), '#2563eb')
  assert.equal(writtenLike(blue, 'color-mix(in oklab, red, blue)'), '#2563eb')
})

test('where only the numbers of a colour stand, only numbers are written', () => {
  const blue = rgb('#2563eb')
  assert.equal(writtenLike(blue, '13 17 23', 'rgb'), '37 99 235')
  assert.equal(writtenLike(blue, '13, 17, 23', 'rgb'), '37, 99, 235')
  assert.equal(writtenLike(blue, '222.2 47.4% 11.2%', 'hsl'), '221.2 83.2% 53.3%')
  assert.equal(writtenLike(blue, '222.2 47.4% 11.2%'), '221.2 83.2% 53.3%')
  assert.equal(writtenLike(blue, '0.205 0 0', 'oklch'), '0.546 0.215 262.9')
})

test('what shines through goes on shining through', () => {
  const veil = [37, 99, 235, 0.5]
  assert.equal(writtenLike(veil, '#00000080'), '#2563eb80')
  assert.equal(writtenLike(veil, 'rgba(0, 0, 0, 0.5)'), 'rgba(37, 99, 235, 0.5)')
  assert.equal(writtenLike(veil, 'oklch(0 0 0 / 50%)'), 'oklch(0.546 0.215 262.9 / 0.5)')
})

test('greys have no hue', () => {
  assert.equal(writtenLike(rgb('#808080'), 'oklch(0.2 0 0)'), 'oklch(0.6 0 0)')
  assert.equal(writtenLike(rgb('#ffffff'), 'hsl(0 0% 0%)'), 'hsl(0 0% 100%)')
  assert.equal(writtenLike(rgb('#000000'), 'hsl(0 0% 100%)'), 'hsl(0 0% 0%)')
})

test('contrast goes from nothing to black on white', () => {
  assert.equal(Math.round(contrastOf(rgb('#000000'), rgb('#ffffff'))), 21)
  assert.equal(contrastOf(rgb('#123456'), rgb('#123456')), 1)
  assert.ok(contrastOf(rgb('#777777'), rgb('#ffffff')) < 4.5)
  assert.ok(contrastOf(rgb('#767676'), rgb('#ffffff')) >= 4.5)
})

test('black and yellow are seen, though they end in a nought', () => {
  assert.deepEqual(['rgb(0, 0, 0)', 'rgb(237, 186, 0)', 'rgba(255, 0, 0, 0.5)', 'oklch(0.5 0 0)', 'rgb(1 2 3 / 0.1)', '#000'].map(isClear), Array(6).fill(false))
  assert.deepEqual(['transparent', 'rgba(0, 0, 0, 0)', 'rgba(255, 255, 255, 0)', 'oklch(0.5 0.1 20 / 0)', 'color(srgb 1 1 1 / 0)'].map(isClear), Array(5).fill(true))
})

test('a gradient is a background by itself where no colour is seen beneath it', () => {
  const pink = 'linear-gradient(90deg, rgb(255, 0, 102), rgb(102, 0, 255))'
  const on = (backgroundImage, more) => gradientIn({ backgroundImage, backgroundSize: 'auto', backgroundRepeat: 'repeat', backgroundClip: 'border-box', ...more })
  const lone = { backgroundRepeat: 'no-repeat' }
  assert.deepEqual([on(pink), on(pink, { ...lone, backgroundSize: 'cover' }), on(pink, { ...lone, backgroundSize: '200% 100%' }), on(pink, { backgroundSize: '20px 20px' })], [pink, pink, pink, pink])
  // A line beneath the words, something to see through, a picture, and the colour of the letters.
  assert.equal(on(pink, { ...lone, backgroundSize: '100% 2px' }), null)
  for (const other of ['none', 'linear-gradient(rgba(0, 0, 0, 0), rgb(0, 0, 0))', 'linear-gradient(oklch(0.5 0.1 20 / 0.4), rgb(0, 0, 0))', 'url("/a.png")', `url("/a.png"), ${pink}`]) assert.equal(on(other), null, other)
  assert.equal(on(pink, { backgroundClip: 'text' }), null)
  // A shade above one that hides what is beneath.
  const both = `linear-gradient(rgba(0, 0, 0, 0.2), rgba(0, 0, 0, 0)), ${pink}`
  assert.deepEqual([on(both), on(both, { backgroundSize: 'auto, 100% 2px', backgroundRepeat: 'repeat, no-repeat' })], [both, null])
})
