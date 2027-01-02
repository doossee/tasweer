// A block that shows what only its page knows goes to another page the way it is on the screen: what the code says stays code, and the data of the page are written out.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { edited, PAGE } from './flutter.js'

const OTHER = 'lib/other.dart'
const EMPTY = `import 'package:flutter/material.dart';

class Other extends StatelessWidget {
  const Other({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(children: [Text('там')]);
  }
}
`
/** A page with data of its own: a `tea`, and all the `teas`. */
const page = (body, lines = '', rest = '') => `import 'package:flutter/material.dart';
import 'theme/colors.dart';

class Trial extends StatefulWidget {
  const Trial({super.key, required this.teas});

  final List<Tea> teas;

  @override
  State<Trial> createState() => _TrialState();
}

class _TrialState extends State<Trial> {
  late Tea tea;

  @override
  Widget build(BuildContext context) {
    return Column(children: [${body}, Text('конец')]);
  }
${lines && `\n${lines.replace(/^(?=.)/gm, '  ')}\n`}}

enum Kind { green, dark }

class Tea {
  const Tea(this.name, {this.price = 0, this.kind = Kind.green, this.color, this.icon, this.tags = const []});

  final String name;
  final int price;
  final Kind kind;
  final Color? color;
  final IconData? icon;
  final List<String> tags;
}
${rest && `\n${rest}\n`}`

const thing = (of, has = {}) => ({ is: 'thing', of, has })
const one = (of, name) => ({ is: 'one', of, name })
const color = (of) => ({ is: 'color', of })
const icon = (codePoint) => thing('IconData', { codePoint, fontFamily: 'MaterialIcons' })
const act = { is: 'act' }
/** What goes on doing something, and what the page can tell of it. */
const live = (of, has = {}) => ({ is: 'live', of, has })
const STAR = 0xe5f9
const RED = color(0xfff44336)

/**
 * The other page after a copy of a block has been put behind its words.
 * @param {string} tag the block, `Row#1` is the second one of these in the page
 * @param {(w: (tag: string, has?: object, built?: object[]) => object) => object} shown what the page shows of it. `~Row` is one that the page does not have in its code
 */
async function paste(code, tag, shown, other = EMPTY) {
  const lab = await edited(code, [], { files: { [OTHER]: other } })
  const named = (full) => [full.replace(/^~|#\d+$/g, ''), Number(/#(\d+)$/.exec(full)?.[1] ?? 0)]
  const w = (full, has = {}, built) => ({ is: 'widget', id: full.startsWith('~') ? null : lab.widget(PAGE, ...named(full)), of: named(full)[0].split('.')[0], has, ...(built && { built }) })
  const born = await lab.project.paste({ after: lab.at(OTHER, 'Text') }, [lab.at(PAGE, ...named(tag))], 'блок', shown && [shown(w)])
  return { ...born, lab, code: lab.code(OTHER) }
}
/** What is written there, on one line. */
const between = (code) => code.slice(code.indexOf(`Text('там'),`) + 12, code.indexOf(']);\n  }\n')).trim().replace(/\s*\n\s*/g, ' ').replace(/([([]) /g, '$1').replace(/,? ([)\]])/g, '$1').replace(/,$/, '')
async function copied(body, tag, shown, lines, rest) {
  const { code, isStill } = await paste(page(body, lines, rest), tag, shown)
  assert.equal(isStill, true)
  return between(code)
}
const isRefused = (body, tag, shown, lines, rest) => assert.rejects(copied(body, tag, shown, lines, rest), /^Error: Этот блок показывает данные, которых здесь нет\.$/)

test('данные страницы в копии становятся обычным кодом, а остальное остаётся, как написано', async () => {
  const row = `Row(spacing: AppSpacing.md, children: [Icon(tea.icon, color: tea.color), Text(tea.name, style: Theme.of(context).textTheme.titleLarge), Text('\${tea.price} ₽', maxLines: tea.tags.length)])`
  const shown = (by) => (w) => w('Row', { spacing: 16, children: [w('Icon', { icon: icon(STAR), color: by }), w('Text', { data: 'Улун', style: thing('TextStyle', { fontSize: 22 }) }), w('Text#1', { data: '490 ₽', maxLines: 2 })] })
  const now = (by) => `Row(spacing: AppSpacing.md, children: [Icon(Icons.star${by}), Text('Улун', style: Theme.of(context).textTheme.titleLarge), Text('490 ₽', maxLines: 2)])`
  assert.equal(await copied(row, 'Row', shown(color(0xff112233))), now(', color: Color(0xFF112233)'))
  // A colour of the project goes by its name, and what is nothing needs no word.
  assert.equal(await copied(row, 'Row', shown(color(0xff2e7d5b))), now(', color: AppColors.brand'))
  assert.equal(await copied(row, 'Row', shown(null)), now(''))
  // The other file gets what it asks for now, and the page itself stays as it was.
  const { code, lab } = await paste(page(row), 'Row', shown(null))
  assert.equal(code.slice(0, code.indexOf('class')), `import 'package:flutter/material.dart';\n\nimport 'theme/colors.dart';\n\n`)
  assert.equal(lab.code(PAGE), page(row))
})

test('блок, который ничьих данных не показывает, копируется по-старому', async () => {
  const card = `const Card(margin: EdgeInsets.all(AppSpacing.sm), child: Text('Чай'))`
  const { code, isStill } = await paste(page(card), 'Card', (w) => w('Card', { child: w('Text', { data: 'не то' }) }))
  assert.deepEqual([between(code), Boolean(isStill)], [card, false])
  // Without the page nobody knows what its data are.
  await assert.rejects(paste(page('Card(child: Text(tea.name))'), 'Card'), /показывает данные, которых здесь нет/)
})

test('из условий, циклов и чужих списков в копии остаётся то, что на экране', async () => {
  const row = `Row(children: [if (tea.price > 100) Text('дорого', style: TextStyle(color: tea.price > 1000 ? Colors.red : AppColors.brand)) else Icon(Icons.home), for (final one in widget.teas) Text(one.name), ...widget.teas.map((one) => Chip(label: Text(one.name))), if (tea.tags.isEmpty) Icon(Icons.search), const SizedBox(width: 8)])`
  const shown = (first, teas) => (w) => w('Row', { children: [first(w), ...teas.map((data) => w('Text#1', { data })), ...teas.map((data) => w('Chip', { label: w('Text#2', { data }) })), w('SizedBox', { width: 8 })] })
  const rich = (w) => w('Text', { data: 'дорого', style: thing('TextStyle', { color: RED }) })
  assert.equal(await copied(row, 'Row', shown(rich, ['Улун'])), `const Row(children: [Text('дорого', style: TextStyle(color: Colors.red)), Text('Улун'), Chip(label: Text('Улун')), SizedBox(width: 8)])`)
  assert.equal(await copied(row, 'Row', shown((w) => w('Icon', { icon: icon(0xe318) }), [])), `const Row(children: [Icon(Icons.home), SizedBox(width: 8)])`)
  // A list with more in it than one line takes has each on its own.
  const { code } = await paste(page(row), 'Row', shown(rich, ['Улун', 'Пуэр']))
  assert.ok(code.includes(`    return Column(children: [Text('там'),
      const Row(children: [
        Text('дорого', style: TextStyle(color: Colors.red)),
        Text('Улун'),
        Text('Пуэр'),
        Chip(label: Text('Улун')),
        Chip(label: Text('Пуэр')),
        SizedBox(width: 8),
      ]),
    ]);
`))
})

test('список, который делает строки по одной, в копии держит все, что есть', async () => {
  const count = 'itemCount: widget.teas.length'
  const rows = (w) => ['Улун', 'Пуэр'].map((data) => w('Text', { data }))
  /** What scrolls takes the room that is left of a column. */
  const inRoom = (list) => `Expanded(child: ${list})`
  const made = (name, has = {}) => (w) => w(name, { ...has, childrenDelegate: thing('SliverChildBuilderDelegate', { builder: act }) }, rows(w))
  assert.equal(await copied(`ListView.builder(shrinkWrap: true, ${count}, itemBuilder: (context, i) => Text(widget.teas[i].name))`, 'ListView.builder', made('ListView.builder')), `ListView(shrinkWrap: true, children: [Text('Улун'), Text('Пуэр')])`)
  assert.equal(
    await copied(`ListView.separated(${count}, separatorBuilder: (_, _) => const Divider(), itemBuilder: (context, i) { final tea = widget.teas[i]; return Text(tea.name); })`, 'ListView.separated', (w) => w('ListView.separated', {}, [rows(w)[0], w('Divider'), rows(w)[1]])),
    inRoom(`ListView(children: [Text('Улун'), const Divider(), Text('Пуэр')])`),
  )
  const grid = (name, rest) => `${name}(gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: tea.price > 100 ? 2 : 3), ${rest})`
  assert.equal(
    await copied(grid('GridView.builder', `${count}, itemBuilder: (_, i) => Text(widget.teas[i].name)`), 'GridView.builder', made('GridView.builder', { gridDelegate: thing('SliverGridDelegateWithFixedCrossAxisCount', { crossAxisCount: 2, mainAxisSpacing: 0, crossAxisSpacing: 0 }) })),
    inRoom(`GridView(gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2), children: [Text('Улун'), Text('Пуэр')])`),
  )
  const slivers = `CustomScrollView(slivers: [SliverList(delegate: SliverChildBuilderDelegate((context, i) => Text(widget.teas[i].name), childCount: widget.teas.length)), SliverList.builder(${count}, itemBuilder: (context, i) => Icon(widget.teas[i].icon))])`
  assert.equal(
    await copied(slivers, 'CustomScrollView', (w) => w('CustomScrollView', { slivers: [w('SliverList', { delegate: thing('SliverChildBuilderDelegate', { builder: act }) }, rows(w)), w('SliverList.builder', { delegate: thing('SliverChildBuilderDelegate', { builder: act }) }, [w('Icon', { icon: icon(STAR) })])] })),
    inRoom(`CustomScrollView(slivers: [SliverList(delegate: SliverChildListDelegate([Text('Улун'), Text('Пуэр')])), SliverList.list(children: [Icon(Icons.star)])])`),
  )
  // How much of a page is seen says its controller, and a new one says the same.
  const pages = (w, viewportFraction) => w('PageView.builder', { controller: live('PageController', { initialPage: 0, viewportFraction }) }, rows(w))
  const turned = `PageView.builder(controller: _pages, ${count}, itemBuilder: (context, i) => Text(widget.teas[i].name))`
  const lines = 'final _pages = PageController(viewportFraction: 0.8);'
  assert.equal(await copied(turned, 'PageView.builder', (w) => pages(w, 0.8), lines), inRoom(`PageView(controller: PageController(viewportFraction: 0.8), children: [Text('Улун'), Text('Пуэр')])`))
  assert.equal(await copied(turned, 'PageView.builder', (w) => pages(w, 1), lines), inRoom(`PageView(children: [Text('Улун'), Text('Пуэр')])`))
})

test('виджет приложения получает в копии данные такими, какие они сейчас', async () => {
  const rest = `class TeaRow extends StatelessWidget {
  const TeaRow({super.key, required this.tea, this.isOpen = false, this.onTap});

  final Tea tea;
  final bool isOpen;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Text(tea.name);
}`
  const row = 'TeaRow(tea: tea, isOpen: tea.price > 1000, onTap: () => setState(() {}))'
  const shown = (tea, isOpen = false) => (w) => w('TeaRow', { tea: thing('Tea', tea), isOpen, onTap: act })
  // What it would have by itself is not said, and a press is left to those who write the app.
  assert.equal(await copied(row, 'TeaRow', shown({ name: 'Улун', price: 490, kind: one('Kind', 'green'), tags: [] }), '', rest), `TeaRow(tea: Tea('Улун', price: 490), isOpen: false, onTap: () {})`)
  assert.equal(
    await copied(row, 'TeaRow', shown({ name: "Да'р", price: 0, kind: one('Kind', 'dark'), color: RED, icon: icon(STAR), tags: ['чай', '$'] }, true), '', rest),
    String.raw`TeaRow(tea: Tea('Да\'р', kind: Kind.dark, color: Colors.red, icon: Icons.star, tags: ['чай', '\$']), isOpen: true, onTap: () {})`,
  )
  // The other file learns where these are, and one that only its own file knows goes along.
  const { code } = await paste(page(row, '', rest), 'TeaRow', shown({ name: 'Улун', price: 490, kind: one('Kind', 'green'), tags: [] }))
  assert.match(code, /^import 'package:flutter\/material\.dart';\n\nimport 'trial\.dart';\n/)
  const own = await paste(page(row, '', rest).replaceAll('TeaRow', '_TeaRow'), '_TeaRow', (w) => w('_TeaRow', { tea: thing('Tea', { name: 'Улун', price: 490, kind: one('Kind', 'green'), tags: [] }), isOpen: false, onTap: act }))
  assert.match(own.code, /Text\('там'\), _TeaRow\(tea: Tea\('Улун', price: 490\), isOpen: false, onTap: \(\) \{\}\)\]\);/)
  assert.match(own.code, /\nclass _TeaRow extends StatelessWidget \{\n {2}const _TeaRow\(/)
})

test('даты, таблицы, множества и перечисления из данных пишутся так, как их пишут в Dart', async () => {
  const rest = `class Meeting extends StatelessWidget {
  const Meeting({super.key, required this.at, required this.lasts, required this.site, this.days = const [], this.marks = const {}, this.names = const {}, this.size = double.infinity, this.next, this.edge = EdgeInsets.zero, this.weight});

  final DateTime at;
  final Duration lasts;
  final Uri site;
  final List<DateTime> days;
  final Map<Kind, int> marks;
  final Set<String> names;
  final double size;
  final Meeting? next;
  final EdgeInsets edge;
  final FontWeight? weight;
}`
  const names = ['at', 'lasts', 'site', 'days', 'marks', 'names', 'size', 'next', 'edge', 'weight']
  const meeting = `Meeting(${names.map((name) => `${name}: it.${name}`).join(', ')})`
  const at = { is: 'date', of: '2026-12-31T10:30:00.000' }
  const site = { is: 'uri', of: 'https://x.ru/?a=1' }
  const shown = (more) => (w) => w('Meeting', { at, lasts: { is: 'time', of: 5400e6 }, site, ...more })
  const now = (text, lasts = 'Duration(minutes: 90)') => `Meeting(at: DateTime(2026, 12, 31, 10, 30), lasts: ${lasts}, site: Uri.parse('https://x.ru/?a=1')${text && `, ${text}`})`
  const said = (more) => copied(meeting, 'Meeting', shown(more), 'late Meeting it;', rest)
  assert.equal(
    await said({ days: [{ is: 'date', of: '2026-01-02T00:00:00.000Z' }, { is: 'date', of: '2026-01-02T03:04:05.006007' }], marks: { is: 'map', of: [[one('Kind', 'green'), 2]] }, names: { is: 'set', of: ['а'] }, size: 4.5, edge: thing('EdgeInsets', { left: 8, top: 4, right: 8, bottom: 4 }), weight: thing('FontWeight', { value: 600 }) }),
    now(`days: [DateTime.utc(2026, 1, 2), DateTime(2026, 1, 2, 3, 4, 5, 6, 7)], marks: {Kind.green: 2}, names: {'а'}, size: 4.5, edge: EdgeInsets.symmetric(vertical: 4, horizontal: 8), weight: FontWeight.w600`),
  )
  // Of the ways to say a thing it takes the one with the fewest words.
  const edge = async (left, top, right, bottom) => /edge: (.*)\)$/.exec(await said({ lasts: { is: 'time', of: 0 }, days: [], marks: { is: 'map', of: [] }, names: { is: 'set', of: [] }, size: one('double', 'infinity'), edge: thing('EdgeInsets', { left, top, right, bottom }) }))[1]
  assert.equal(await edge(0, 0, 0, 0), 'EdgeInsets.zero')
  assert.equal(await edge(8, 8, 8, 8), 'EdgeInsets.all(8)')
  assert.equal(await edge(0, 4, 0, 4), 'EdgeInsets.symmetric(vertical: 4)')
  assert.equal(await edge(0, 0, 0, 4), 'EdgeInsets.only(bottom: 4)')
  assert.equal(await edge(1, 2, 3, 4), 'EdgeInsets.fromLTRB(1, 2, 3, 4)')
  assert.equal(
    await said({ lasts: { is: 'time', of: 0 }, days: [], marks: { is: 'map', of: [] }, names: { is: 'set', of: [] }, size: one('double', 'infinity'), edge: thing('EdgeInsets', { left: 0, top: 0, right: 0, bottom: 0 }) }),
    now('days: [], marks: {}, names: {}, size: double.infinity, edge: EdgeInsets.zero', 'Duration.zero'),
  )
})

test('данные собираются тем конструктором, который может сказать о них всё', async () => {
  const rest = `abstract class Note {
  const factory Note({required String title, int stars}) = _Note;
}

class _Note implements Note {
  const _Note({required this.title, this.stars = 0});

  final String title;
  final int stars;
}

class Draft {
  Draft(this.title) : id = 7;
  Draft.of(Draft one) : title = one.title, id = one.id;

  String title;
  bool isOpen = false;
  final int id;
}

class Sheet {
  Sheet(String text) : _words = text.split(' ');

  final List<String> _words;
}

class NoteRow extends StatelessWidget {
  const NoteRow({super.key, required this.note});

  final Object note;

  @override
  Widget build(BuildContext context) => const SizedBox();
}`
  const said = (note) => copied('NoteRow(note: it)', 'NoteRow', (w) => w('NoteRow', { note }), 'late Object it;', rest)
  // Only its file knows the class, and everybody knows who makes one.
  assert.equal(await said(thing('_Note', { title: 'чай', stars: 3 })), `const NoteRow(note: Note(title: 'чай', stars: 3))`)
  // What no constructor is told is given to the thing afterwards, and what it has by itself need not be.
  assert.equal(await said(thing('Draft', { title: 'чай', isOpen: false, id: 7 })), `NoteRow(note: Draft('чай'))`)
  assert.equal(await said(thing('Draft', { title: 'чай', isOpen: true, id: 7 })), `NoteRow(note: Draft('чай')..isOpen = true)`)
  // Nobody can make this one again: it has another number than any new one, and that is of the words which it has kept.
  for (const note of [thing('Draft', { title: 'чай', isOpen: false, id: 8 }), thing('Sheet', { _words: ['а', 'б'] }), thing('Stranger', {}), { is: 'other' }]) {
    await assert.rejects(said(note), /показывает данные, которых здесь нет/)
  }
})

test('на месте того, что ждёт данных или следит за ними, в копии стоит то, что оно показало', async () => {
  const words = (w, nth = 0) => w(`Text#${nth}`, { data: 'Улун' })
  const stream = (made) => `StreamBuilder<Tea>(stream: _teas, builder: (context, now) => ${made})`
  const lines = 'late Object _teas;'
  const waits = (built) => (w) => w('StreamBuilder', { stream: live('_Stream'), builder: act }, [built(w)])
  assert.equal(await copied(stream(`now.hasData ? Card(child: Text(now.data!.name)) : const Icon(Icons.home)`), 'StreamBuilder', waits((w) => w('Card', { child: words(w) })), lines), `const Card(child: Text('Улун'))`)
  assert.equal(await copied(stream(`now.hasData ? Card(child: Text(now.data!.name)) : const Icon(Icons.home)`), 'StreamBuilder', waits((w) => w('Icon', { icon: icon(0xe318) })), lines), 'const Icon(Icons.home)')
  // The theme of a context has every page, whatever the function calls it.
  assert.equal(await copied('Builder(builder: (ctx) => Card(color: Theme.of(ctx).colorScheme.surface, child: Text(tea.name)))', 'Builder', (w) => w('Builder', { builder: act }, [w('Card', { color: RED, child: words(w) })])), `Card(color: Theme.of(context).colorScheme.surface, child: Text('Улун'))`)
  // Of what goes on moving is taken how it is now, and what it was told beside that.
  const moving = `AnimatedBuilder(animation: _move, builder: (context, child) => Opacity(opacity: tea.price / 1000, child: child), child: Text(tea.name))`
  assert.equal(await copied(moving, 'AnimatedBuilder', (w) => w('AnimatedBuilder', { animation: live('AnimationController', { value: 1 }), builder: act, child: words(w) }, [w('Opacity', { opacity: 0.49, child: words(w) })]), 'late Object _move;'), `const Opacity(opacity: 0.49, child: Text('Улун'))`)
  // Its room goes on being asked as long as anything depends on it.
  const box = (made) => `LayoutBuilder(builder: (context, box) { final isWide = box.maxWidth > 600; return ${made}; })`
  const shown = (built) => (w) => w('LayoutBuilder', { builder: act }, [built(w)])
  assert.equal(await copied(box('SizedBox(width: box.maxWidth / 2, child: isWide ? Text(tea.name) : Icon(tea.icon))'), 'LayoutBuilder', shown((w) => w('SizedBox', { width: 180, child: words(w) }))), `LayoutBuilder(builder: (context, box) => SizedBox(width: box.maxWidth / 2, child: Text('Улун')))`)
  assert.equal(await copied(box('isWide ? Text(tea.name) : Icon(tea.icon)'), 'LayoutBuilder', shown(words)), `const Text('Улун')`)
  // What a function has put something else around is not all that there is.
  await isRefused('Builder(builder: (context) => framed(Text(tea.name)))', 'Builder', (w) => w('Builder', { builder: act }, [words(w)]), '', 'Widget framed(Widget one) => Padding(padding: const EdgeInsets.all(4), child: one);')
  await isRefused(stream('Text(now.data!.name)'), 'StreamBuilder', (w) => w('StreamBuilder', { builder: act }), lines)
})

test('блок, который собирает функция страницы, встаёт готовым, и функция с ним не едет', async () => {
  const lines = `Widget _card(Tea one) {
  final isDear = one.price > 100;
  return Card(
    color: isDear ? AppColors.sand : null,
    child: Text(one.name),
  );
}`
  const shown = (data, by) => (w) => w('Card', { ...(by && { color: by }), child: w('Text#1', { data }) })
  const sand = color(0xfff6f1e7)
  assert.equal(await copied('_card(tea)', 'Card', shown('Улун', sand), lines), `const Card(color: AppColors.sand, child: Text('Улун'))`)
  assert.equal(await copied('_card(tea)', 'Card', shown('Пуэр'), lines), `const Card(child: Text('Пуэр'))`)
  // What is called on it there goes along, and so does what stands around it where that is known.
  const boxed = 'extension Boxed on Widget {\n  Widget boxed(double by) => Padding(padding: EdgeInsets.all(by), child: this);\n}'
  assert.equal(await copied('_card(tea).boxed(8)', 'Card', shown('Улун', sand), lines, boxed), `Card(color: AppColors.sand, child: Text('Улун')).boxed(8)`)
  await isRefused('_card(tea).boxed(tea.price / 10)', 'Card', shown('Улун', sand), lines, boxed)
  // One of the rows of a list, the one that the person has in hand. Its share of the room goes along, as with any other copy.
  const row = 'Row(children: [for (final one in widget.teas) Expanded(child: Card(child: Text(one.name)))])'
  assert.equal(await copied(row, 'Card', (w) => w('Card', { child: w('Text', { data: 'Пуэр' }) })), `const Expanded(child: Card(child: Text('Пуэр')))`)
})

test('что делает нажатие, в копии решают заново, а виджеты из функций остаются', async () => {
  const button = (press) => `ElevatedButton(onPressed: ${press}, child: Text(tea.name))`
  const shown = (press) => (w) => w('ElevatedButton', { ...(press && { onPressed: act }), child: w('Text', { data: 'Улун' }) })
  const now = (press) => `ElevatedButton(onPressed: ${press}, child: Text('Улун'))`
  assert.equal(await copied(button('() => setState(() => tea = widget.teas.first)'), 'ElevatedButton', shown(true)), now('() {}'))
  // One that cannot be pressed looks so in the copy too.
  assert.equal(await copied(button('tea.price > 0 ? () => setState(() {}) : null'), 'ElevatedButton', shown(true)), now('() {}'))
  assert.equal(await copied(button('tea.price > 0 ? () => setState(() {}) : null'), 'ElevatedButton', shown(false)), `const ${now('null')}`)
  assert.equal(await copied('Checkbox(value: tea.price > 100, onChanged: _turn)', 'Checkbox', (w) => w('Checkbox', { value: true, onChanged: act }), 'void _turn(bool? on) => setState(() {});'), 'Checkbox(value: true, onChanged: (_) {})')
  const rest = `class Framed extends StatelessWidget {
  const Framed({super.key, this.builder, this.rows, this.child});

  final Widget Function(BuildContext context, Widget? child)? builder;
  final List<Widget> Function(BuildContext context)? rows;
  final Widget? child;

  @override
  Widget build(BuildContext context) => Card(child: Column(children: [?builder?.call(context, child), ...?rows?.call(context)]));
}`
  const framed = (told, inside) => (w) => w('Framed', told(w), [w('~Card', { child: w('~Column', { children: inside(w) }) })])
  const words = (w, data, nth = 0) => w(`Text#${nth}`, { data })
  assert.equal(
    await copied('Framed(builder: (context, child) => Row(children: [Text(tea.name), child!]), child: Icon(Icons.home))', 'Framed', framed((w) => ({ builder: act, child: w('Icon') }), (w) => [w('Row', { children: [words(w, 'Улун'), w('Icon')] })]), '', rest),
    `Framed(builder: (context, child) => Row(children: [Text('Улун'), Icon(Icons.home)]), child: Icon(Icons.home))`,
  )
  assert.equal(await copied('Framed(builder: _row)', 'Framed', framed(() => ({ builder: act }), (w) => [words(w, 'Улун', 1)]), 'Widget _row(BuildContext context, Widget? child) => Text(tea.name);', rest), `Framed(builder: (_, __) => Text('Улун'))`)
  assert.equal(await copied('Framed(rows: (context) => [for (final one in widget.teas) Text(one.name)])', 'Framed', framed(() => ({ rows: act }), (w) => [words(w, 'Улун'), words(w, 'Пуэр')]), '', rest), `Framed(rows: (context) => [Text('Улун'), Text('Пуэр')])`)
})

test('то, что появляется с движением, в копии уже на месте, а повёрнутое остаётся повёрнутым', async () => {
  const lines = 'late Animation<double> _move;\nlate Animation<Offset> _way;'
  const words = (w) => w('Text', { data: 'Улун' })
  const fade = (value) => (w) => w('FadeTransition', { opacity: live('AnimationController', { value }), child: words(w) })
  const slide = (_dx) => (w) => w('SlideTransition', { listenable: live('_AnimatedEvaluation', { value: thing('Offset', { _dx, _dy: 0 }) }), child: words(w) })
  assert.equal(await copied('FadeTransition(opacity: _move, child: Text(tea.name))', 'FadeTransition', fade(1), lines), `const Text('Улун')`)
  assert.equal(await copied('SlideTransition(position: _way, child: Text(tea.name))', 'SlideTransition', slide(0), lines), `const Text('Улун')`)
  // Half of the way it stands still just there.
  assert.equal(await copied('FadeTransition(opacity: _move, child: Text(tea.name))', 'FadeTransition', fade(0.50004), lines), `const FadeTransition(opacity: AlwaysStoppedAnimation(0.5), child: Text('Улун'))`)
  assert.equal(await copied('SlideTransition(position: _way, child: Text(tea.name))', 'SlideTransition', slide(1), lines), `const SlideTransition(position: AlwaysStoppedAnimation(Offset(1, 0)), child: Text('Улун'))`)
  const turned = (_m4storage) => (w) => w('Transform', { transform: thing('Matrix4', { _m4storage }), child: words(w) })
  const [cos, sin] = [Math.cos(0.3), Math.sin(0.3)]
  const shown = (tag, m) => (w) => ({ ...turned(m)((name, has) => (name === 'Transform' ? w(tag, has) : w(name, has))) })
  assert.equal(await copied('Transform.rotate(angle: tea.price / 1000, child: Text(tea.name))', 'Transform.rotate', shown('Transform.rotate', [cos, sin, 0, 0, -sin, cos, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), `Transform.rotate(angle: 0.3, child: Text('Улун'))`)
  assert.equal(await copied('Transform.translate(offset: Offset(0, tea.price / 10), child: Text(tea.name))', 'Transform.translate', shown('Transform.translate', [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 49, 0, 1])), `Transform.translate(offset: Offset(0, 49), child: Text('Улун'))`)
  // Sixteen numbers say nothing to those who read the code.
  await isRefused('Transform(transform: _turn, child: Text(tea.name))', 'Transform', turned([1, 2, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 'late Matrix4 _turn;')
})

test('то, что живёт дальше и показывает одно значение, в копии держит то, что показывает сейчас', async () => {
  const rest = `class Dial extends StatelessWidget {
  const Dial({super.key, required this.turn, required this.name, this.fade});

  final ValueNotifier<double> turn;
  final ValueListenable<String> name;
  final Animation<Color?>? fade;

  @override
  Widget build(BuildContext context) => const Text('');
}`
  const dial = (turn, name, fade) => (w) => w('Dial', { turn, name, ...(fade ? { fade } : {}) })
  const lines = 'late ValueNotifier<double> _turn;'
  const [turn, name] = [live('ValueNotifier', { value: 120 }), live('_Names', { value: 'Улун' })]
  assert.equal(await copied('Dial(turn: _turn, name: tea.names, fade: tea.fade)', 'Dial', dial(turn, name, live('AnimationController', { value: RED })), lines, rest), `Dial(turn: ValueNotifier(120), name: ValueNotifier('Улун'), fade: AlwaysStoppedAnimation(Colors.red))`)
  // Nobody has to know of the third one. Without the second the block is not there.
  assert.equal(await copied('Dial(turn: _turn, name: tea.names, fade: tea.fade)', 'Dial', dial(turn, name, live('AnimationController')), lines, rest), `Dial(turn: ValueNotifier(120), name: ValueNotifier('Улун'))`)
  await isRefused('Dial(turn: _turn, name: tea.names)', 'Dial', dial(turn, live('_Names')), lines, rest)
})

test('то, что только ставит другое на место, едет вместе с тем, что в нём показано', async () => {
  const placed = page('Stack(children: [Positioned(left: 8, child: badge)])').replace('return', 'final badge = Text(tea.name);\n    return')
  const { code } = await paste(placed, 'Positioned', (w) => w('Positioned', { left: 8, child: w('Text', { data: 'Улун' }) }), EMPTY.replace('Column(', 'Stack('))
  assert.equal(between(code), `const Positioned(left: 8, child: Text('Улун'))`)
})

test('поле и вкладки в копии остаются без того, кто ими на своей странице управляет', async () => {
  const lines = 'late TextEditingController _name;\nlate TabController _tabs;'
  assert.equal(
    await copied('TextField(controller: _name, decoration: InputDecoration(labelText: tea.name, prefixIcon: Icon(tea.icon)))', 'TextField', (w) => w('TextField', { controller: live('TextEditingController', { text: 'набрано' }), decoration: thing('InputDecoration', { labelText: 'Имя', prefixIcon: w('Icon', { icon: icon(STAR) }) }) }), lines),
    `const TextField(decoration: InputDecoration(labelText: 'Имя', prefixIcon: Icon(Icons.star)))`,
  )
})

test('из нескольких блоков одной функции копируется тот, который виден', async () => {
  const lines = `Widget _page(int n) {\n  switch (n) {\n    case 0:\n      return Text('Пусто');\n    default:\n      return Text(tea.name);\n  }\n}`
  assert.equal(await copied('Row(children: [_page(tea.price)])', 'Text#2', (w) => w('Text#2', { data: 'Улун' }), lines), `const Text('Улун')`)
})

test('то, что только слушает, что в нём происходит, в копии не нужно', async () => {
  const listens = (w) => w('NotificationListener', { onNotification: act, child: w('Text', { data: 'Улун' }) })
  assert.equal(await copied('NotificationListener<ScrollNotification>(onNotification: (one) { tea = widget.teas.first; return false; }, child: Text(tea.name))', 'NotificationListener', listens), `const Text('Улун')`)
})

test('вкладки в копии переключает тот, кто встаёт вместе с ними', async () => {
  const lines = 'late TabController _tabs;'
  const teas = (tag, has) => (w) => w(tag, { controller: live('TabController', has), tabs: [w('Tab', { text: 'Улун' }), w('Tab', { text: 'Пуэр' })] })
  const bar = 'TabBar(controller: _tabs, tabs: [for (final one in widget.teas) Tab(text: one.name)])'
  const tabs = `[Tab(text: 'Улун'), Tab(text: 'Пуэр')]`
  // The tabs look for somebody above them, and where nobody is the page would break.
  assert.equal(await copied(bar, 'TabBar', teas('TabBar', { length: 2 }), lines), `const DefaultTabController(length: 2, child: TabBar(tabs: ${tabs}))`)
  assert.equal(await copied(bar, 'TabBar', teas('TabBar', { length: 2, _index: 1 }), lines), `const DefaultTabController(length: 2, initialIndex: 1, child: TabBar(tabs: ${tabs}))`)
  await isRefused(bar, 'TabBar', teas('TabBar'), lines)
  const both = (length) => (w) => w('Column#1', { children: [teas('TabBar', { length: 2 })(w), w('~Expanded', { child: w('TabBarView', { controller: live('TabController', { length }), children: [w('Text', { data: 'Улун' }), w('Text', { data: 'Пуэр' })] }) })] })
  const page = `Column(children: [${bar}, Expanded(child: TabBarView(controller: _tabs, children: [for (final one in widget.teas) Text(one.name)]))])`
  assert.equal(await copied(page, 'Column#1', both(2), lines), `const Expanded(child: DefaultTabController(length: 2, child: Column(children: [TabBar(tabs: ${tabs}), Expanded(child: TabBarView(children: [Text('Улун'), Text('Пуэр')]))])))`)
  // Nobody turns two rows of tabs of different lengths.
  await isRefused(page, 'Column#1', both(3), lines)
})

test('то, чем окружает блок чужая функция, остаётся в копии, если данные страницы ей не нужны', async () => {
  const merged = (style) => `Card(child: DefaultTextStyle.merge(style: ${style}, child: Text(tea.name)))`
  const shown = (w) => w('Card', { child: w('~Builder', { builder: act }, [w('Text', { data: 'Улун' })]) })
  assert.equal(await copied(merged('TextStyle(color: AppColors.brand)'), 'Card', shown), `Card(child: DefaultTextStyle.merge(style: TextStyle(color: AppColors.brand), child: Text('Улун')))`)
  await isRefused(merged('TextStyle(color: tea.color)'), 'Card', shown)
})

test('что держит блок посередине его страницы, остаётся на ней', async () => {
  const pages = 'TabBarView(children: [for (final one in widget.teas) Center(child: Text(one.name))])'
  const shown = (w) => w('Center', { child: w('Text', { data: 'Улун' }) })
  assert.equal(await copied(pages, 'Text', shown), `const Text('Улун')`)
  // Beside others it goes along, as it says where the block stands among them.
  assert.equal(await copied('Column(children: [Center(child: Text(tea.name)), Text(tea.name)])', 'Text', shown), `const Center(child: Text('Улун'))`)
  await isRefused(pages, 'Text', (w) => w('Center', { child: w('Text#1', { data: 'Улун' }) }))
})

test('без чего виджет не бывает, то в копии новое, и ничего не делает', async () => {
  const rest = `class Field extends StatelessWidget {
  const Field({super.key, required this.text, required this.node, this.scroll, this.send});

  final TextEditingController text;
  final FocusNode node;
  final ScrollController? scroll;
  final Future<bool> Function(String)? send;

  @override
  Widget build(BuildContext context) => const Text('');
}`
  const lines = 'late TextEditingController _text;\nlate FocusNode _node;\nlate ScrollController _scroll;'
  const shown = (w) => w('Field', { text: live('TextEditingController'), node: live('FocusNode'), scroll: live('ScrollController'), send: act })
  assert.equal(await copied('Field(text: _text, node: _node, scroll: _scroll, send: (words) async { tea = widget.teas.first; return true; })', 'Field', shown, lines, rest), 'Field(text: TextEditingController(), node: FocusNode(), send: (words) async => false)')
})

test('то, в чём живёт набранный текст, в копии новое, даже когда страница говорит, что в нём', async () => {
  const typed = { value: thing('TextEditingValue', { text: 'набрано' }) }
  const [lines, rest] = ['late TextEditingController _text;', `class Field extends StatelessWidget {
  const Field({super.key, required this.text});

  final TextEditingController text;

  @override
  Widget build(BuildContext context) => const Text('');
}`]
  assert.equal(await copied('Field(text: _text)', 'Field', (w) => w('Field', { text: live('TextEditingController', typed) }), lines, rest), 'Field(text: TextEditingController())')
  const shown = (w) => w('TextField', { controller: live('TextEditingController', typed), decoration: thing('InputDecoration', { labelText: 'Улун' }) })
  assert.equal(await copied('TextField(controller: _text, decoration: InputDecoration(labelText: tea.name))', 'TextField', shown, lines), `const TextField(decoration: InputDecoration(labelText: 'Улун'))`)
})

test('сдвиг и размытие по данным страницы пишутся числами, а чего страница не сказала, того копия не выдумывает', async () => {
  const moved = (has) => (w) => w('SlideTransition', { listenable: live('AnimationController', { value: thing('Offset', has) }), child: w('Text', { data: 'Улун' }) })
  const slides = ['SlideTransition(position: _move, child: Text(tea.name))', 'SlideTransition']
  assert.equal(await copied(...slides, moved({ _dx: 12, _dy: 0 }), 'late Animation<Offset> _move;'), `const SlideTransition(position: AlwaysStoppedAnimation(Offset(12, 0)), child: Text('Улун'))`)
  await isRefused(...slides, moved({ _dx: 12 }), 'late Animation<Offset> _move;')
  const blurred = async (has) => {
    const code = page('ImageFiltered(imageFilter: ImageFilter.blur(sigmaX: tea.price / 100, sigmaY: 2), child: Text(tea.name))')
    const { code: other } = await paste(`import 'dart:ui';\n\n${code}`, 'ImageFiltered', (w) => w('ImageFiltered', { imageFilter: thing('ImageFilter', has), enabled: true, child: w('Text', { data: 'Улун' }) }))
    return between(other)
  }
  assert.equal(await blurred({ sigmaX: 4.9, sigmaY: 2 }), `ImageFiltered(imageFilter: ImageFilter.blur(sigmaX: 4.9, sigmaY: 2), child: Text('Улун'))`)
  await assert.rejects(blurred({ radiusX: 4.9, radiusY: 2 }), /^Error: Этот блок показывает данные, которых здесь нет\.$/)
})

test('стили, собранные из темы и данных, остаются собранными из темы', async () => {
  const styled = (color, more = {}) => (w) => w('Text', { data: 'Улун', style: thing('TextStyle', { color, fontSize: 22, ...more }) })
  const large = 'Theme.of(context).textTheme.titleLarge!'
  assert.equal(await copied(`Text(tea.name, style: ${large}.copyWith(color: tea.color, height: 1.2))`, 'Text', styled(RED, { height: 1.2 })), `Text('Улун', style: ${large}.copyWith(color: Colors.red, height: 1.2))`)
  // The function that puts a style together stays behind, and so does the way that was not taken.
  const lines = 'TextStyle _style(Tea one) => one.price > 100 ? Theme.of(context).textTheme.titleLarge!.copyWith(color: one.color) : TextStyle(color: AppColors.brand, fontSize: 10);'
  assert.equal(await copied('Text(tea.name, style: _style(tea))', 'Text', styled(color(0xff2e7d5b), { fontSize: 10 }), lines), `const Text('Улун', style: TextStyle(color: AppColors.brand, fontSize: 10))`)
  const choice = `Text(tea.name, style: tea.price > 100 ? ${large}.copyWith(color: Colors.red) : ${large}.copyWith(color: AppColors.sand))`
  assert.equal(await copied(choice, 'Text', styled(RED)), `Text('Улун', style: ${large}.copyWith(color: Colors.red))`)
  assert.equal(await copied(choice, 'Text', styled(color(0xfff6f1e7))), `Text('Улун', style: ${large}.copyWith(color: AppColors.sand))`)
  const button = `OutlinedButton(onPressed: null, style: OutlinedButton.styleFrom(backgroundColor: tea.color, foregroundColor: tea.color, padding: const EdgeInsets.all(12)), child: Text(tea.name))`
  assert.equal(
    await copied(button, 'OutlinedButton', (w) => w('OutlinedButton', { style: thing('ButtonStyle', { backgroundColor: { is: 'state', of: RED } }), child: w('Text', { data: 'Улун' }) })),
    `OutlinedButton(onPressed: null, style: OutlinedButton.styleFrom(backgroundColor: Colors.red, padding: const EdgeInsets.all(12)), child: Text('Улун'))`,
  )
  // Letters that the page has fetched by itself nobody else can ask for by that name.
  await isRefused('Text(tea.name, style: _letters)', 'Text', styled(RED, { fontFamily: 'Inter_700' }), 'late TextStyle _letters;')
  assert.equal(await copied('Text(tea.name, style: _letters)', 'Text', styled(RED), 'late TextStyle _letters;'), `const Text('Улун', style: TextStyle(color: Colors.red, fontSize: 22))`)
})

test('куски текста, пункты меню и строки таблицы в копии тоже выписаны', async () => {
  const rich = `Text.rich(TextSpan(text: 'Всего ', children: [TextSpan(text: '\${tea.price} ₽', style: const TextStyle(fontWeight: FontWeight.bold)), if (tea.tags.isEmpty) const TextSpan(text: ' пусто'), for (final one in widget.teas) TextSpan(text: one.name, style: TextStyle(color: one.color))]))`
  const shown = (w) => w('Text.rich', { textSpan: w('~TextSpan', { text: 'Всего ', children: [w('TextSpan', { text: '490 ₽' }), w('TextSpan#2', { text: 'Улун', style: thing('TextStyle', { color: RED }) })] }) })
  assert.equal(await copied(rich, 'Text.rich', shown), `const Text.rich(TextSpan(text: 'Всего ', children: [TextSpan(text: '490 ₽', style: TextStyle(fontWeight: FontWeight.bold)), TextSpan(text: 'Улун', style: TextStyle(color: Colors.red))]))`)
  const bar = `BottomNavigationBar(currentIndex: _at, onTap: (at) => setState(() => _at = at), items: [const BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Дом'), for (final one in widget.teas) BottomNavigationBarItem(icon: Icon(one.icon), label: one.name)])`
  const item = (w, tag, codePoint, label) => thing('BottomNavigationBarItem', { icon: w(tag, { icon: icon(codePoint) }), label })
  assert.equal(
    await copied(bar, 'BottomNavigationBar', (w) => w('BottomNavigationBar', { currentIndex: 1, onTap: act, items: [item(w, 'Icon', 0xe318, 'Дом'), item(w, 'Icon#1', STAR, 'Чай')] }), 'int _at = 1;'),
    `BottomNavigationBar(currentIndex: 1, onTap: (at) {}, items: [const BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Дом'), BottomNavigationBarItem(icon: Icon(Icons.star), label: 'Чай')])`,
  )
  const table = `DataTable(columns: const [DataColumn(label: Text('Имя'))], rows: widget.teas.map((one) => DataRow(selected: one.price > 100, cells: [DataCell(Text(one.name))])).toList())`
  const row = (w, data, selected) => thing('DataRow', { selected, cells: [thing('DataCell', { child: w('Text#1', { data }), placeholder: false })] })
  assert.equal(await copied(table, 'DataTable', (w) => w('DataTable', { rows: [row(w, 'Улун', true), row(w, 'Пуэр', false)] })), `DataTable(columns: const [DataColumn(label: Text('Имя'))], rows: [DataRow(selected: true, cells: [DataCell(Text('Улун'))]), DataRow(selected: false, cells: [DataCell(Text('Пуэр'))])])`)
  // Flutter makes such a button out of a class that only it knows.
  const own = (w, more) => ({ ...w('OutlinedButton.icon', { onPressed: act, child: { ...w('~Row', more), of: '_OutlinedButtonWithIconChild' } }), of: '_OutlinedButtonWithIcon' })
  assert.equal(await copied('OutlinedButton.icon(onPressed: () => setState(() {}), icon: Icon(tea.icon), label: Text(tea.name))', 'OutlinedButton.icon', (w) => own(w, { icon: w('Icon', { icon: icon(STAR) }), label: w('Text', { data: 'Улун' }) })), `OutlinedButton.icon(onPressed: () {}, icon: Icon(Icons.star), label: Text('Улун'))`)
})

test('чего страница о себе не сказала, того копия не выдумывает', async () => {
  const card = 'Card(child: Text(tea.name))'
  await isRefused(card, 'Card', (w) => w('Card', { child: w('Text', { data: { is: 'other' } }) }))
  await isRefused(card, 'Card', (w) => w('Card', { child: w('Text') }))
  // What has been seen is another block, or another widget has got in its place since.
  await isRefused(card, 'Card', (w) => w('Text', { data: 'Улун' }))
  await isRefused(card, 'Card', (w) => ({ ...w('Card', { child: w('Text', { data: 'Улун' }) }), of: 'Chip' }))
  await isRefused(card, 'Card', () => ({ is: 'thing', of: 'Card', has: {} }))
  // A list as long as that is no part of a page any more but its data.
  await isRefused('Column(children: [for (final one in widget.teas) Text(one.name)])', 'Column#1', (w) => w('Column#1', { children: Array.from({ length: 900 }, () => w('Text', { data: 'Улун' })) }))
})

test('что показывает виджет, страница читает из него самого, и то, что видно только его файлу, тоже', () => {
  const page = {}
  new Function('window', readFileSync(new URL('../src/flutter/app/told.js', import.meta.url), 'utf8'))(page)
  const told = (thing) => {
    const all = []
    page.tasweerTold.each(thing, (...one) => all.push(one))
    return all
  }
  /** So the compiler of Dart leaves a thing in the page: each field under a symbol of its own, and what it has of other classes after that. */
  const field = (name) => Symbol(name)
  const row = { [field('ProductCard.price')]: 490, [field('_ProductCard._note')]: 'чай', [field('_#ProductCard#once')]: true, [field('Widget.key')]: null, [field('Base.price')]: 1, [field('')]: 'x', [field('_identityHashCode')]: 7 }
  assert.deepEqual(told(row), [['price', 490], ['_note', 'чай'], ['once', true], ['key', null]])
  // Of a class that no other file knows, and that is never constant, the fields have only their names. The types that it is made of stand there too.
  assert.deepEqual(told({ $ti: [], title: 'чай', [field('_count')]: 2, [field('Widget.key')]: null }), [['title', 'чай'], ['_count', 2], ['key', null]])
})
