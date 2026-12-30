import assert from 'node:assert/strict'
import { test } from 'node:test'
import { composed, pageOf } from '../src/astrostage.js'
import { stageModule } from '../src/stage.js'

const BUTTON = { key: 'src/components/ui/Button.astro#Button', name: 'Button', file: 'src/components/ui/Button.astro', exportedAs: 'default', exported: true, system: true }
const TAG = { key: 'src/components/ui/tag.tsx#Tag', name: 'Tag', file: 'src/components/ui/tag.tsx', exportedAs: 'Tag', exported: true, system: true }
const CHIP = { key: 'src/components/ui/Chip.vue#Chip', name: 'Chip', file: 'src/components/ui/Chip.vue', exportedAs: 'default', exported: true, system: true }
const SWITCH = { key: 'src/components/ui/switch.tsx#Switch', name: 'Switch', file: 'src/components/ui/switch.tsx', exportedAs: 'default', exported: true, system: true }
const cell = ({ key }, more = {}) => ({ id: `${key} {}`, component: key, props: {}, children: null, ...more })
const about = { css: '/site/src/styles/global.css', fileAt: (file) => `/site/${file}`, packages: { react: '19' } }

test('страница с компонентами: каждый берётся так, как его отдаёт файл, и рисуется своим фреймворком', () => {
  const cells = [cell(BUTTON, { children: 'Button', label: 'обычное', props: { variant: 'outline', className: 'bg-red-600' } }), cell(TAG, { props: { className: 'p-2' } }), cell(CHIP), cell(SWITCH), cell(BUTTON, { icon: true, children: 'Button' })]
  const page = pageOf([BUTTON, TAG, CHIP, SWITCH], JSON.stringify([{ title: 'Состояния', cells }]), about)
  assert.match(page, /^import "\/site\/src\/styles\/global\.css"$/m)
  assert.match(page, /^import C0 from "\/site\/src\/components\/ui\/Button\.astro"$/m)
  assert.match(page, /^import \{ Tag as C1 \} from "\/site\/src\/components\/ui\/tag\.tsx"$/m)
  assert.match(page, /^import C2 from "\/site\/src\/components\/ui\/Chip\.vue"$/m)
  assert.match(page, /^import C3 from "\/site\/src\/components\/ui\/switch\.tsx"$/m)
  // Класс редактор пишет так, как его пишет React.
  const given = JSON.parse(page.match(/^const given = (.*)$/m)[1])
  assert.deepEqual(given.map(({ props }) => props), [{ variant: 'outline', class: 'bg-red-600' }, { className: 'p-2' }, {}, {}, {}])
  assert.match(page, /<Guard><C0 \{\.\.\.given\[0\]\.props\}>\{given\[0\]\.children\}<\/C0><\/Guard>/)
  assert.match(page, /<C1 \{\.\.\.given\[1\]\.props\} client:load><\/C1><C1 \{\.\.\.given\[1\]\.props\} slot="later" client:only="react"><\/C1>/)
  assert.match(page, /<C2 \{\.\.\.given\[2\]\.props\} client:load><\/C2><C2 \{\.\.\.given\[2\]\.props\} slot="later" client:only="vue"><\/C2>/)
  assert.match(page, /<C0 \{\.\.\.given\[4\]\.props\}><svg /)
})

test('слова с тремя чертами не обрывают начало страницы, а незнакомый компонент просто пропускается', () => {
  const page = pageOf([BUTTON], JSON.stringify([{ title: '---', cells: [cell(BUTTON, { children: 'a --- b' }), cell(TAG)] }]), { ...about, css: '' })
  assert.equal(page.match(/^---$/gm).length, 2)
  assert.equal(page.split('---').length, 3)
  assert.equal(JSON.parse(page.match(/^const given = (.*)$/m)[1])[0].children, 'a --- b')
  assert.equal(page.match(/data-cell=/g).length, 1)
})

const PARTS = `<!DOCTYPE html><html><head><style data-vite-dev-id="/site/src/styles/global.css">a{}</style><style data-vite-dev-id="/site/src/components/ui/Button.astro?astro&type=style">.b{}</style><script type="module" src="/@vite/client"></script></head> <body> <!--tasweer:components--><div data-scroll data-shown="[]">Сами компоненты</div></body></html>`

test('компоненты встают на страницу сайта вместо всего, что на ней было', () => {
  const site = `<!DOCTYPE html><html lang="ru" class="dark"><head><!-- <body class="no"> --><meta http-equiv="refresh" content="5;url=/ru/"><title>a <body> b</title><script type="module" src="/@vite/client"></script><script type="module" src="/src/components/Menu.astro?astro&#38;type=script&#38;index=0&#38;lang.ts"></script><script>const page = '<body>'</script><style data-vite-dev-id="/site/src/styles/global.css">a{}</style></head><body class="bg-black" data-a="x > y"><main>Страница</main></body></html>`
  const page = composed(site, PARTS)
  assert.match(page, /^<!DOCTYPE html><html lang="ru" class="dark">/)
  assert.match(page, /<body class="bg-black" data-a="x > y"><div data-scroll data-shown="\[\]">Сами компоненты<\/div><\/body><\/html>$/)
  assert.doesNotMatch(page, /Страница|refresh|Menu\.astro/)
  // То, что есть у обеих, стоит один раз.
  assert.equal(page.match(/global\.css/g).length, 1)
  assert.equal(page.match(/@vite\/client/g).length, 1)
  assert.match(page, /Button\.astro\?astro&type=style">\.b\{\}<\/style><body/)
})

test('без страницы сайта компоненты остаются на своей', () => {
  assert.equal(composed(null, PARTS), PARTS)
  assert.equal(composed('Not found', PARTS), PARTS)
})

test('компонент React, который файл отдаёт по умолчанию, тоже есть на показе', () => {
  const code = stageModule({ components: { [SWITCH.key]: SWITCH, [TAG.key]: TAG } }, { css: '' })
  assert.match(code, /"src\/components\/ui\/switch\.tsx#Switch": m0\["default"\]/)
  assert.match(code, /"src\/components\/ui\/tag\.tsx#Tag": m1\["Tag"\]/)
})
