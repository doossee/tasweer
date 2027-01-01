// Что стили React Native говорят словами CSS, и обратно.
import assert from 'node:assert/strict'
import test from 'node:test'
import { aboutOf, cssOf, FAMILIES, isKey, isOnPhones, isShare, keyFor, sayAll, valueFor } from '../src/native/styles.js'

test('у каждого имени в стиле известно, о каких строках CSS оно говорит', () => {
  assert.deepEqual(aboutOf('paddingHorizontal').lines, ['padding-right', 'padding-left'])
  assert.deepEqual(aboutOf('marginStart').lines, ['margin-left'])
  assert.deepEqual(aboutOf('borderTopLeftRadius').lines, ['border-top-left-radius'])
  assert.deepEqual(aboutOf('borderWidth').lines, ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'])
  assert.deepEqual(aboutOf('gap').lines, ['row-gap', 'column-gap'])
  assert.deepEqual(aboutOf('flex').lines, ['flex', 'flex-grow', 'flex-shrink', 'flex-basis'])
  assert.deepEqual(aboutOf('resizeMode').lines, ['object-fit'])
  assert.deepEqual(aboutOf('fontSize').lines, ['font-size'])
  // Это видно только на телефоне.
  assert.deepEqual(aboutOf('elevation').lines, [])
  assert.deepEqual(['fontSize', 'shadowRadius', 'flexDirection', 'title', 'onPress', 'children'].map(isKey), [true, true, true, false, false, false])
  // У каждой стороны первым идёт обычное имя.
  for (const { lines, each } of FAMILIES) for (const [i, [name]] of each.entries()) if (name) assert.deepEqual(aboutOf(name).lines, [lines[i]])
})

test('значение стиля становится строкой CSS', () => {
  assert.equal(cssOf('padding', 16), '16px')
  assert.equal(cssOf('opacity', 0.5), '0.5')
  assert.equal(cssOf('zIndex', 3), '3')
  assert.equal(cssOf('width', '50%'), '50%')
  assert.equal(cssOf('fontWeight', 'bold'), '700')
  assert.equal(cssOf('fontWeight', '600'), '600')
  assert.deepEqual(['flex', 'flex-grow', 'flex-shrink', 'flex-basis'].map((line) => cssOf('flex', 2, line)), ['2 1 0%', '2', '1', '0%'])
  assert.equal(cssOf('flex', -1, 'flex-basis'), 'auto')
  // То, что движется, знает только работающее приложение.
  assert.equal(cssOf('transform', [{ scale: 2 }]), null)
})

test('из двух имён об одной строке решает более узкое, где бы оно ни стояло, а из равных последнее', () => {
  assert.equal(keyFor({ paddingLeft: 4, padding: 16 }, 'padding-left').key, 'paddingLeft')
  assert.equal(keyFor({ paddingHorizontal: 8, padding: 16 }, 'padding-left').key, 'paddingHorizontal')
  assert.equal(keyFor({ paddingLeft: undefined, padding: 16 }, 'padding-left').key, 'padding')
  assert.equal(keyFor({ flexGrow: 1, flex: 2 }, 'flex-grow').key, 'flexGrow')
  assert.equal(keyFor({ resizeMode: 'cover', objectFit: 'contain' }, 'object-fit').key, 'objectFit')
  assert.equal(keyFor({ color: 'red' }, 'font-size'), null)
})

test('строка CSS записывается так, как её знает телефон', () => {
  const all = [
    ['padding', '16px', 16], ['opacity', '0.5', 0.5], ['marginTop', '-4px', -4], ['lineHeight', '24px', 24], ['top', '0', 0],
    ['width', '50%', '50%'], ['width', 'auto', 'auto'], ['alignItems', 'start', 'flex-start'], ['justifyContent', 'end', 'flex-end'], ['justifyContent', 'space-between', 'space-between'],
    ['color', '#ff0000', '#ff0000'], ['color', 'rgba(0, 0, 0, 0.5)', 'rgba(0, 0, 0, 0.5)'], ['fontWeight', '600', '600'],
    ['boxShadow', '0 1px 2px rgb(0 0 0 / 0.25)', '0 1px 2px rgba(0, 0, 0, 0.25)'], ['boxShadow', '0 1px 2px rgb(0 0 0 / 50%)', '0 1px 2px rgba(0, 0, 0, 0.5)'],
  ]
  for (const [key, css, value] of all) assert.equal(valueFor(key, css), value, `${key}: ${css}`)
  // Таких слов на телефоне нет, или они там значат другое.
  const none = [
    ['padding', '1rem'], ['width', '100vw'], ['width', 'calc(100% - 8px)'], ['width', 'max-content'], ['height', 'fit-content'], ['padding', 'auto'], ['fontSize', '120%'], ['lineHeight', '1.5'],
    ['display', 'grid'], ['position', 'sticky'], ['overflow', 'auto'], ['textAlign', 'start'], ['alignItems', 'normal'], ['borderStyle', 'double'], ['color', 'var(--text)'], ['color', 'oklch(0.5 0.1 20)'], ['color', 'inherit'],
  ]
  for (const [key, css] of none) assert.equal(valueFor(key, css), undefined, `${key}: ${css}`)
})

test('заранее видно, что на телефоне сказать можно, а что нельзя', () => {
  for (const [line, css] of [['padding-left', '8px'], ['flex', '1 1 0%'], ['flex', '0 0 auto'], ['aspect-ratio', '16 / 9'], ['aspect-ratio', '1.5'], ['flex-direction', 'row'], ['width', '33.33%']]) assert.equal(isOnPhones(line, css), true, `${line}: ${css}`)
  for (const [line, css] of [['grid-template-columns', '1fr 1fr'], ['float', 'left'], ['flex', '1 1 20vw'], ['display', 'inline-block'], ['font-size', '2rem'], ['text-wrap', 'balance']]) assert.equal(isOnPhones(line, css), false, `${line}: ${css}`)
  assert.equal(isShare('aspectRatio', '16/9'), true)
  assert.equal(isShare('width', '16 / 9'), false)
})

const family = (name) => FAMILIES.find(({ all }) => all.includes(name))
const said = (style) => Object.entries(style).map(([key, text]) => ({ key, text }))
/** @returns что станет с именами: `null` уходит */
const told = (name, style, wanted, exact, hidden) => { const puts = sayAll(family(name), said(style), wanted, exact, hidden); return puts && Object.fromEntries(puts) }

test('о сторонах говорится как можно короче, и с тем, что в стиле уже есть', () => {
  const [all, sides, top] = [['16', '16', '16', '16'], [undefined, '24', undefined, '24'], ['8', undefined, undefined, undefined]]
  const cases = [
    [{}, all, { padding: '16' }],
    [{}, sides, { paddingHorizontal: '24' }],
    [{}, top, { paddingTop: '8' }],
    [{}, ['8', '24', '8', '24'], { paddingVertical: '8', paddingHorizontal: '24' }],
    [{ padding: '16' }, sides, { paddingHorizontal: '24' }],
    [{ padding: '16' }, top, { paddingTop: '8' }],
    [{ padding: '16' }, ['8', '8', '8', '8'], { padding: '8' }],
    // Исключение, которое стало как все, больше не нужно.
    [{ padding: '16', paddingHorizontal: '24' }, [undefined, '16', undefined, '16'], { paddingHorizontal: null }],
    [{ padding: '16', paddingTop: '8' }, ['16', undefined, undefined, undefined], { paddingTop: null }],
    [{ paddingTop: '8', paddingBottom: '8' }, [null, undefined, null, undefined], { paddingTop: null, paddingBottom: null }],
    [{ padding: '16' }, [null, null, null, null], { padding: null }],
    // Имя, которым проект уже говорит о стороне, остаётся.
    [{ paddingStart: '4' }, [undefined, undefined, undefined, '12'], { paddingStart: '12' }],
    // Сторону, о которой больше не говорят, нельзя оставить под общим именем.
    [{ padding: '16' }, [null, undefined, undefined, undefined], { padding: null, paddingBottom: '16', paddingHorizontal: '16' }],
  ]
  for (const [style, wanted, puts] of cases) assert.deepEqual(told('padding', style, wanted), puts, JSON.stringify([style, wanted]))
  assert.deepEqual(told('borderRadius', { borderRadius: '8' }, ['0', '0', undefined, undefined]), { borderTopLeftRadius: '0', borderTopRightRadius: '0' })
  assert.deepEqual(told('gap', { gap: '8' }, ['16', undefined]), { rowGap: '16' })
})

test('то, что считает код, остаётся на месте, а поверх него говорится отдельно', () => {
  assert.deepEqual(told('padding', { padding: null }, ['8', undefined, undefined, undefined]), { paddingTop: '8' })
  assert.deepEqual(told('padding', { padding: '16', paddingTop: null }, [undefined, '24', undefined, '24']), { paddingHorizontal: '24' })
  // Его самого не переписать.
  assert.equal(told('padding', { paddingTop: null }, ['8', undefined, undefined, undefined]), null)
  assert.equal(told('padding', { padding: null }, ['8', '8', '8', '8']), null)
})

test('строка, которую другой стиль называет по имени, говорится своим именем', () => {
  assert.deepEqual(told('padding', {}, ['16', undefined, '16', undefined], [true, false, true, false]), { paddingTop: '16', paddingBottom: '16' })
  assert.deepEqual(told('padding', { paddingVertical: '8' }, ['16', undefined, undefined, undefined], [true]), { paddingTop: '16' })
})

test('строка, которую закрывает другой стиль, не выходит вперёд под более узким именем', () => {
  const [first, last] = [[true], [false, false, false, true]]
  const three = ['0', '0', '0', undefined]
  assert.deepEqual(told('borderWidth', { borderWidth: '1' }, three), { borderWidth: '0', borderLeftWidth: '1' })
  assert.deepEqual(told('borderWidth', { borderWidth: '1' }, three, [], last), { borderTopWidth: '0', borderRightWidth: '0', borderBottomWidth: '0' })
  // Под общим именем ей остаться нельзя, и никто её не видит: она уходит.
  assert.deepEqual(told('padding', { paddingVertical: '6' }, [undefined, undefined, null, undefined]), { paddingVertical: null, paddingTop: '6' })
  assert.deepEqual(told('padding', { paddingVertical: '6' }, [undefined, undefined, null, undefined], [], first), { paddingVertical: null })
  assert.deepEqual(told('padding', { padding: '8' }, [undefined, undefined, undefined, '14'], [], first), { paddingLeft: '14' })
})
