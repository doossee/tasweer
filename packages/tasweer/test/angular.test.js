// Шаблоны Angular: как они читаются и как в них пишется, внутри кода и в файле рядом с ним.
import * as compiler from '@angular/compiler'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { knowTags, readWith } from '../src/angularfile.js'
import { dialects } from '../src/dialect.js'
import { fold, output, play, preview } from '../src/draft.js'
import { findLiterals, writeLiteral } from '../src/literals.js'
import { isAlike, outline, unitsOf } from '../src/outline.js'
import { parseModule } from '../src/parse.js'
import { inPlainNames, Selectors } from '../src/selectors.js'

readWith(compiler)

const CARD = `import { Component, input } from '@angular/core';

@Component({ selector: 'app-card', host: { class: 'rounded border' }, template: '<ng-content />' })
export class Card {
  readonly title = input.required<string>();
}
`
const PAGE = `import { Component, input, signal } from '@angular/core';
import { Card } from './ui/card';

type Row = { id: number; name: string };

@Component({
  selector: 'app-page',
  imports: [Card],
  template: \`
    <main class="p-4">
      <!-- Start -->
      <h1 class="text-xl" [class.font-bold]="on()">Hi &amp; bye</h1>
      @if (on()) {
        <app-card title="A">One</app-card>
      } @else if (size() === 'lg') {
        <p>Page {{ size() }}</p>
      } @else {
        Nothing <b>here</b>
      }
      @for (row of rows; track row.id; let i = $index) {
        <li class="flex" [class]="i ? 'px-1' : 'px-2'">{{ row.name }}</li>
      } @empty {
        <li>Empty</li>
      }
      @switch (size()) {
        @case ('sm') {
          <em>Small</em>
        }
        @default {
          <i>Other</i>
        }
      }
      <button type="button" (click)="on.set(!on())">Go "now"</button>
      <div><ng-content /></div>
    </main>
  \`,
})
export class Page {
  /** What it is called. */
  readonly title = input.required<string>();
  readonly size = input<'sm' | 'lg'>('sm');
  protected readonly on = signal(false);
  protected readonly rows: Row[] = [{ id: 1, name: 'Tea' }];
}
`
const HTML = `<section class="p-4">
  <h2 *ngIf="isOn; else off">On</h2>
  <ng-template #off><p>Off</p></ng-template>
  <app-card *ngFor="let row of rows" [title]="row.name">{{ row.name }}</app-card>
  <img src="a.png" alt="A">
</section>
`
const SHELF = `import { NgFor, NgIf } from '@angular/common';
import { Component } from '@angular/core';
import { Card } from './ui/card';

@Component({ selector: 'app-shelf', imports: [NgFor, NgIf, Card], templateUrl: './shelf.html' })
export class ShelfComponent {
  isOn = true;
  rows = [{ name: 'Tea' }];
}
`
knowTags(new Selectors('/nowhere', new Map([['src/app/ui/card.ts', CARD], ['src/app/page.ts', PAGE], ['src/app/shelf.ts', SHELF]])))

const only = (mod, tag) => [...mod.elements.values()].find((e) => e.tag === tag)
/** What Angular itself says of a template: words of an error, or null. */
const wrongIn = (template) => compiler.parseTemplate(template, 'page.html').errors?.[0].msg ?? null
const inlineOf = (code) => code.match(/template: `([^]*?[^\\])`,/)[1].replace(/\\([`$\\])/g, '$1')
/** The file after edits. `id` and the place are named by tags. */
function edited(file, code, ...edits) {
  const mod = parseModule(file, code)
  const id = (tag) => tag && only(mod, tag).id
  let { draft } = fold(mod, [])
  edits.forEach(({ place, ...edit }, i) => {
    const at = place && Object.fromEntries(Object.entries(place).map(([k, v]) => [k, id(v)]))
    draft = play(draft, { uid: `u${i}`, ...edit, ...(edit.id && { id: id(edit.id) }), ...(edit.target && { target: id(edit.target) }), ...(at && { place: at }) })
  })
  const next = output(mod, draft)
  assert.equal(wrongIn(file.endsWith('.html') ? next : inlineOf(next)), null)
  return next
}
const change = (from, to, ...edits) => assert.equal(edited('src/app/page.ts', PAGE, ...edits), PAGE.replace(from, () => to))
const changeFile = (from, to, ...edits) => assert.equal(edited('src/app/shelf.html', HTML, ...edits), HTML.replace(from, () => to))

test('компонент Angular читается так же, как компонент React', () => {
  const mod = parseModule('src/app/page.ts', PAGE)
  assert.deepEqual([...mod.elements.values()].map((e) => e.tag), ['main', 'h1', 'Card', 'p', 'b', 'li', 'li', 'em', 'i', 'button', 'div', 'ng-content'])
  const [page] = mod.components.values()
  assert.deepEqual([page.name, page.props.map((p) => [p.name, p.kind, p.optional, p.fallback, p.note])], ['Page', [['title', 'text', false, null, 'What it is called.'], ['size', 'choice', true, 'sm', undefined]]])
  assert.deepEqual([page.takesClass, page.takesChildren, page.needs], [true, true, ['title']])
  const [li, em] = ['li', 'em'].map((tag) => only(mod, tag))
  assert.deepEqual([li.loop, li.moves, em.loop, only(mod, 'p').moves, only(mod, 'h1').texts, only(mod, 'p').texts], [true, false, false, true, [{ index: 0, value: 'Hi & bye' }], [{ index: 0, value: 'Page' }]])
  assert.deepEqual([only(mod, 'button').dynamic, only(mod, 'Card').props, only(mod, 'ng-content').marked], [['onClick'], { title: 'A' }, false])
  // Every place is that of the file itself.
  for (const { node, tag } of mod.elements.values()) assert.match(PAGE.slice(node.start, node.end), new RegExp(`^<${tag === 'Card' ? 'app-card' : tag}[\\s>]`))
  assert.equal(edited('src/app/page.ts', PAGE), PAGE)
})

test('шаблон в своём файле знает, чей он, и что в нём стоит', () => {
  const mod = parseModule('src/app/shelf.html', HTML)
  assert.deepEqual([...mod.elements.values()].map((e) => [e.tag, e.loop]), [['section', false], ['h2', false], ['ng-template', false], ['p', false], ['Card', true], ['img', false]])
  assert.deepEqual([[...mod.components.keys()], only(mod, 'Card').dynamic], [['ShelfComponent'], ['title']])
  assert.equal(edited('src/app/shelf.html', HTML), HTML)
})

test('текст пишется так, чтобы Angular не принял его за код, а кавычки шаблона остались целы', () => {
  change('Hi &amp; bye', '&lt;b> &#123;x&#125; &amp; \\`&#64;if\\` $&#123;y&#125; \\\\', { type: 'text', id: 'h1', index: 0, value: '<b> {x} & `@if` ${y} \\' })
  change('Page {{', 'Стр. {{', { type: 'text', id: 'p', index: 0, value: 'Стр.' })
  changeFile('>Off<', '>Off &#64;home `now`<', { type: 'text', id: 'p', index: 0, value: 'Off @home `now`' })
  // In these Angular ends the words at each sign, and leaves a value among them.
  const area = '<textarea>Tea &amp; milk&#10;for {{ name }}</textarea>\n<textarea>Tea &amp; milk</textarea>\n'
  const areas = [...parseModule('src/app/shelf.html', area).elements.values()]
  assert.deepEqual(areas.map(({ texts }) => texts), [[{ index: 0, value: 'Tea & milk' }], [{ index: 0, value: 'Tea & milk' }]])
  const [said] = findLiterals('src/app/page.ts', PAGE, 'Nothing')
  assert.equal(writeLiteral(PAGE, said, 'No {thing}'), PAGE.replace('Nothing', 'No &#123;thing&#125;'))
  // `$` right before a value would begin a piece of code between the quotes of the class.
  const priced = PAGE.replace('Page {{', 'Page{{').replace('Nothing <b>', 'Nothing{{ size() }}<b>')
  const [loose] = findLiterals('src/app/page.ts', priced, 'Nothing')
  assert.equal(writeLiteral(priced, loose, 'US$'), priced.replace('Nothing{{', () => 'US\\${{'))
  assert.equal(edited('src/app/page.ts', priced, { type: 'text', id: 'p', index: 0, value: 'US$' }), priced.replace('Page{{', () => 'US\\${{'))
  const parted = PAGE.replace('Page {{', () => '$<b>US</b>{{')
  assert.equal(edited('src/app/page.ts', parted, { type: 'remove', id: 'b' }), PAGE.replace('Page {{', () => '\\${{'))
})

test('знак &ngsp;, который бережёт пробел между словом и тегом, остаётся на своём месте', () => {
  const html = '<p>Hello&ngsp;<b>x</b>&ngsp;and&ngsp;more&nbsp;</p>\n'
  assert.deepEqual(only(parseModule('src/app/shelf.html', html), 'p').texts, [{ index: 0, value: 'Hello' }, { index: 2, value: 'and more' }])
  const say = (index, value) => edited('src/app/shelf.html', html, { type: 'text', id: 'p', index, value })
  assert.equal(say(0, 'Bye'), html.replace('Hello', 'Bye'))
  assert.equal(say(2, 'so on'), html.replace('and&ngsp;more', 'so on'))
})

test('вид меняется в class, в условии внутри [class] и в [class.имя]', () => {
  change('"text-xl"', '"text-3xl"', { type: 'class', target: 'h1', changes: { '/fontSize': 'text-3xl' } })
  change('[class.font-bold]', '[class.font-semibold]', { type: 'class', target: 'h1', picked: [0], changes: { '/weight': 'font-semibold' } })
  change(`'px-1' : 'px-2'`, `'px-1' : 'px-3'`, { type: 'class', target: 'li', picked: [1], changes: { '/px': 'px-3' } })
  change('<p>Page', '<p class="mt-4">Page', { type: 'class', target: 'p', changes: { '/mt': 'mt-4' } })
  change('<app-card title', '<app-card class="mt-4" title', { type: 'class', target: 'Card', changes: { '/mt': 'mt-4' } })
})

test('у компонента есть и вид собственного тега: в host, в HostBinding и в getter', () => {
  const look = (code) => {
    const mod = parseModule('src/app/ui/card.ts', code)
    const host = [...mod.elements.values()].find((e) => e.node.isHost)
    return [mod, host, host?.className?.parts.map((part) => part.ways?.map((way) => way && way.classes) ?? part.classes)]
  }
  const [mod, host, parts] = look(CARD)
  assert.deepEqual([host.tag, parts], ['app-card', ['rounded border']])
  assert.equal(output(mod, play(fold(mod, []).draft, { uid: 'u', type: 'class', target: host.id, changes: { '/radius': 'rounded-xl' } })), CARD.replace('rounded border', 'rounded-xl border'))
  const TONES = "const TONES: Record<'ok' | 'bad', string> = { ok: 'text-ok', bad: 'text-bad' };\n"
  const made = (inside) => `import { Component, HostBinding, Input } from '@angular/core';\n\n${TONES}\n@Component({ selector: 'app-tag', template: '<ng-content />' })\nexport class TagComponent {\n  @Input() tone: 'ok' | 'bad' = 'ok';\n${inside}}\n`
  assert.deepEqual(look(made("  @HostBinding('class') look = 'rounded px-2';\n"))[2], ['rounded px-2'])
  assert.deepEqual(look(made("  @HostBinding('class')\n  get look(): string {\n    return `rounded ${TONES[this.tone]}`;\n  }\n"))[2], ['rounded', ['text-ok', 'text-bad']])
  assert.equal(look(made(''))[2], undefined, 'своего вида у тега может и не быть')
  // All of it is in the variants, and there is no place for more.
  const [badge, tag] = look(made('  constructor() {\n    classes(() => tagVariants({ tone: this.tone }));\n  }\n').replace(TONES, "const tagVariants = cva('rounded', { variants: { tone: { ok: 'text-ok', bad: 'text-bad' } } });\n"))
  assert.deepEqual([tag.className ?? null, tag.hasClassName], [null, true])
  assert.throws(() => play(fold(badge, []).draft, { uid: 'u', type: 'class', target: tag.id, changes: { '/mt': 'mt-4' } }), /собирается в коде/)
})

test('свойства получают имена и значения по правилам Angular', () => {
  change('title="A"', 'title="Новое &quot;имя&quot;"', { type: 'prop', id: 'Card', name: 'title', value: 'Новое "имя"' })
  change('<app-card title', '<app-card [columns]="2" title', { type: 'prop', id: 'Card', name: 'columns', value: 2 })
  change('<app-card title', '<app-card [wide]="true" title', { type: 'prop', id: 'Card', name: 'wide', value: true })
  change('<button type="button"', '<button', { type: 'prop', id: 'button', name: 'type', value: null })
  changeFile('[title]="row.name"', 'title="Чай"', { type: 'prop', id: 'Card', name: 'title', value: 'Чай' })
})

test('когда уходит одна из веток, условие остаётся верным', () => {
  // It was the only card, so its import goes too.
  const bare = PAGE.replace("import { Card } from './ui/card';\n", '').replace('  imports: [Card],\n', '')
  assert.equal(edited('src/app/page.ts', PAGE, { type: 'remove', id: 'Card' }), bare.replace("@if (on()) {\n        <app-card title=\"A\">One</app-card>\n      } @else if (size() === 'lg') {", "@if (size() === 'lg') {"))
  change("} @else if (size() === 'lg') {\n        <p>Page {{ size() }}</p>\n      }", '}', { type: 'remove', id: 'p' })
  change("        @case ('sm') {\n          <em>Small</em>\n        }\n", '', { type: 'remove', id: 'em' })
  changeFile('  <img src="a.png" alt="A">\n', '', { type: 'remove', id: 'img' })
  // The only thing in its part may have a condition of its own.
  const html = '@if (on) {\n  <b *ngIf="off">A</b>\n} @else {\n  <i *ngTemplateOutlet="b"></i>\n}\n@for (x of xs; track x) {\n  <p>B</p>\n} @empty {\n  <em *ngIf="on">C</em>\n}\n'
  const without = (tag) => edited('src/app/shelf.html', html, { type: 'remove', id: tag })
  assert.equal(without('b'), html.replace('@if (on) {\n  <b *ngIf="off">A</b>\n} @else {', '@if (!(on)) {'))
  assert.equal(without('i'), html.replace(' @else {\n  <i *ngTemplateOutlet="b"></i>\n}', ''))
  assert.equal(without('em'), html.replace(' @empty {\n  <em *ngIf="on">C</em>\n}', ''))
})

test('ветка @switch, у которой несколько значений, знает их все и уходит целиком', () => {
  const parts = ['    @case (1)\n    @case (2) {\n      <i>two</i>\n    }\n', '    @case (3) {\n      <b>three</b>\n    }\n', '    @case (4)\n    @default {\n      <u>rest</u>\n    }\n']
  const html = `<main>\n  @switch (rows.length) {\n${parts.join('')}  }\n</main>\n`
  for (const [i, tag] of ['i', 'b', 'u'].entries()) assert.equal(edited('src/app/shelf.html', html, { type: 'remove', id: tag }), html.replace(parts[i], ''))
  const { test } = only(parseModule('src/app/shelf.html', html), 'i').unitNode.expression
  assert.deepEqual([test.operator, test.left.right.value, test.right.right.value], ['||', 1, 2])
})

test('блок Angular переезжает, копируется и оборачивается', () => {
  const button = '      <button type="button" (click)="on.set(!on())">Go "now"</button>\n'
  const moved = edited('src/app/page.ts', PAGE, { type: 'move', id: 'button', place: { after: 'h1' } })
  assert.equal(moved, PAGE.replace(button, '').replace('bye</h1>\n', (end) => end + button))
  change(button, button + button, { type: 'duplicate', id: 'button' })
  change(button, `      <div class="flex gap-2">\n  ${button}      </div>\n`, { type: 'wrap', id: 'button', classes: 'flex gap-2' })
  changeFile('  <img src="a.png" alt="A">\n', '  <div class="flex">\n    <img src="a.png" alt="A">\n  </div>\n', { type: 'wrap', id: 'img', classes: 'flex' })
  assert.throws(() => edited('src/app/page.ts', PAGE, { type: 'move', id: 'li', place: { after: 'h1' } }), /повторяется из списка/)
  // For Angular a paragraph ends where a block begins, and so its own end would be one too many.
  assert.equal(edited('src/app/shelf.html', '<p>Go <a href="/">on</a></p>\n', { type: 'wrap', id: 'a', classes: 'flex' }), '<p>Go <span class="flex"><a href="/">on</a></span></p>\n')
  assert.throws(() => edited('src/app/shelf.html', '<div>A</div>\n<p>Go <b>on</b></p>\n', { type: 'move', id: 'div', place: { into: 'p' } }), /Внутрь <p> такой блок не положить/)
})

test('блоки в корне шаблона меняются местами друг с другом, а не с тем, что внутри соседа', () => {
  const html = '<header>\n  <h1>Hi</h1>\n</header>\n<main>M</main>\n<footer>F</footer>\n'
  const { elements } = parseModule('src/app/shelf.html', html)
  const [header, h1, main, footer] = [...elements.values()].map(({ list, unit }) => ({ list, unit }))
  assert.deepEqual([main, footer], [{ list: header.list, unit: 1 }, { list: header.list, unit: 2 }])
  assert.notEqual(h1.list, header.list)
  assert.equal(edited('src/app/shelf.html', html, { type: 'move', id: 'main', place: { before: 'header' } }), `<main>M</main>\n${html.replace('<main>M</main>\n', '')}`)
})

test('видно всё, что шаблон берёт у своего класса: директивы и фильтры, где бы они ни стояли', () => {
  const files = new Map([
    ['src/app/given.ts', `import { Directive, Pipe } from '@angular/core';
@Directive({ selector: '[each][eachOf]' }) export class Each {}
@Directive({ selector: 'form:not([plain]),[isForm]' }) export class Form {}
@Directive({ selector: 'ng-template[row]' }) export class Row {}
@Pipe({ name: 'sum' }) export class SumPipe {}
@Pipe({ name: 'late' }) export class LatePipe {}
`],
    ['src/app/all.ts', "import { Component } from '@angular/core';\n@Component({ selector: 'app-all', templateUrl: './all.html' }) export class All {}\n"],
  ])
  knowTags(new Selectors('/nowhere', files))
  const helps = (html) => [...parseModule('src/app/all.html', html).components.values()][0].fn.helps.map(({ at, one }) => [html.slice(at, at + 5), one.name])
  assert.deepEqual(helps('<li *each="let one of list | late; trackBy: idOf">{{ one }}</li>').toSorted(), [['<li *', 'Each'], ['| lat', 'LatePipe']])
  // The star makes a template of its own around the tag, which is no form.
  assert.deepEqual(helps('<form plain *row></form>'), [['<form', 'Row']])
  assert.deepEqual(helps('<form></form><div isForm></div>'), [['<form', 'Form'], ['<div ', 'Form']])
  for (const html of ['{{ a | sum }}', '<b [title]="(a | sum) + 1"></b>', '<b title="{{ a | sum: 1 : 2 }}"></b>', '@if (a | sum; as b) { x }', '@for (x of a | sum; track x) { x }', '@let b = a | sum;', '@switch (a | sum) { @case (1) { x } }', '{{ `${a | sum} zł` }}', '{{ `${ {b: `${a | sum}`}.b }` }}', '{n, plural, =0 {{{ a | sum }}} other {x}}', '{a | sum, select, b {x} other {{n, plural, other {y}}}}', '{n, plural, other {<b title="{{ a | sum }}">x</b>}}', '<textarea>&amp; {{ a | sum }}</textarea>'])
    assert.deepEqual(helps(`<p>${html}</p>`), [['| sum', 'SumPipe']], html)
  assert.deepEqual(helps("{{ 'a | sum' }} {{ `a | sum` }} {{ a || sum }}"), [])
})

test('на странице метки стоят в шаблоне, и он остаётся понятен Angular', () => {
  const { code: shown } = preview(parseModule('src/app/page.ts', PAGE))
  const template = inlineOf(shown)
  assert.equal(wrongIn(template), null)
  assert.match(template, /<main data-tsv="src\/app\/page\.ts:\d+:\d+" class="p-4">/)
  assert.match(template, /<app-card data-tsv="[^"]+" title="A">/)
  assert.doesNotMatch(template, /<ng-content [^>]*data-tsv/)
  const { code: file } = preview(parseModule('src/app/shelf.html', HTML))
  assert.equal(wrongIn(file), null)
  assert.match(file, /<img data-tsv="src\/app\/shelf\.html:5:3" src="a\.png" alt="A">/)
})

test('разметка из JSX становится разметкой Angular', () => {
  const { markup } = dialects.angular
  const html = markup('<div className="flex" hidden>\n  <Button size="sm" count={2} onClick={() => save()}>Go {name}{"{x}"}</Button>\n  <label htmlFor="b" tabIndex={0}>@home {/* note */}</label>\n</div>')
  assert.equal(html, '<div class="flex" hidden>\n  <Button size="sm" [count]="2" (click)="save()">Go {{ name }}&#123;x&#125;</Button>\n  <label for="b" tabindex="0">&#64;home <!-- note --></label>\n</div>')
  assert.equal(wrongIn(html), null)
})

test('файлы Angular сравниваются по блокам', () => {
  const tags = (file, code) => [...unitsOf(outline(file, code))].flatMap(({ tag }) => tag || [])
  assert.deepEqual(tags('src/app/shelf.html', HTML), ['section', 'h2', 'ng-template', 'p', 'app-card', 'img'])
  assert.deepEqual(tags('src/app/page.ts', PAGE), ['main', 'h1', '@if', 'app-card', '@else if', 'p', '@else', 'b', '@for', 'li', '@empty', 'li', '@switch', '@case', 'em', '@default', 'i', 'button', 'div', 'ng-content'])
  assert.ok(isAlike('src/app/shelf.html', HTML, HTML.replace('src="a.png" alt="A">', 'src="a.png"\n    alt="A">')))
  assert.ok(!isAlike('src/app/shelf.html', HTML, HTML.replace('isOn', 'isOff')))
})

test('люди видят имена без окончаний, которые нужны только коду', () => {
  const model = (...names) => ({ project: 1, components: Object.fromEntries(names.map((name) => [name, { name }])), insertable: names.map((name) => ({ name })) })
  const plain = (...names) => Object.values(inPlainNames(model(...names)).components).map(({ name }) => name)
  assert.deepEqual(plain('BadgeComponent', 'HlmCardTitle', 'TooltipDirective', 'AppMenu'), ['Badge', 'CardTitle', 'Tooltip', 'Menu'])
  assert.deepEqual(plain('CardComponent', 'Card', 'Page'), ['CardComponent', 'Card', 'Page'], 'два разных компонента не станут одним')
  assert.deepEqual(inPlainNames(model('BadgeComponent')).insertable, [{ name: 'Badge' }])
})
