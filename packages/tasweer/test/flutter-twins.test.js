import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deskFor, shop } from './flutter.js'

const CARD = 'lib/widgets/stat_card.dart'
const PAGE = 'lib/pages/dashboard_page.dart'

/** The card of most tests. It remembers something, has a part in a function beside it, and the class has more than one place needs. */
const STAT = `/// A number with its name, see [StatCard.small].
class StatCard extends StatefulWidget {
  const StatCard({super.key, required this.title, this.size = width});
  const StatCard.small({super.key, required this.title}) : size = 80;

  final String title;
  final double size;

  static const double width = 120;
  static int shown = 0;

  static Route<void> route() => MaterialPageRoute(builder: (_) => const StatCard(title: 'Один'));

  @override
  State<StatCard> createState() => _StatCardState();
}

class _StatCardState extends State<StatCard> {
  @override
  Widget build(BuildContext context) {
    StatCard.shown++;
    return Container(
      width: widget.size,
      child: Column(children: [_title(widget.title), Text('\${StatCard.shown} из $_most')]),
    );
  }
}`
const TITLE = "Widget _title(String text) => Text(text, style: const TextStyle(fontSize: 16));"
const statCard = (code = STAT, more = TITLE) => `import 'package:flutter/material.dart';

const _most = 3;

${code}

${more}
`
const page = (children, { imports = "import '../widgets/stat_card.dart';", name = 'DashboardPage', more = '' } = {}) => `import 'package:flutter/material.dart';

${imports}

class ${name} extends StatelessWidget {
  const ${name}({super.key});

  @override
  Widget build(BuildContext context) => Column(children: const [${children}]);
}
${more}`
const TWO = "StatCard(title: 'Один'), StatCard.small(title: 'Два')"

async function project(files) {
  const lab = await shop(files)
  await lab.project.model()
  const idOf = (name, file = PAGE, nth = 0) => lab.elements(file).filter(({ tag }) => tag.split('.')[0] === name)[nth].id
  return { ...lab, idOf, alone: (ids, inside) => lab.project.detach({ ids: [ids].flat(), inside }) }
}

test('одно место получает свою копию класса со всем, что ей нужно, другие остаются при старом', async () => {
  const { code, idOf, alone } = await project({ [CARD]: statCard(), [PAGE]: page(TWO) })
  const done = await alone(idOf('StatCard', PAGE, 1))
  assert.deepEqual(done.files, [CARD, PAGE])
  assert.equal(done.alone.key, `${CARD}#DashboardStatCard`)
  const copy = STAT
    .replace("  static int shown = 0;\n\n  static Route<void> route() => MaterialPageRoute(builder: (_) => const StatCard(title: 'Один'));\n\n", '\n')
    .replaceAll('StatCard', 'DashboardStatCard').replaceAll('DashboardStatCard.shown', 'StatCard.shown').replace('_title(', '_dashboardTitle(')
  assert.equal(code(CARD), statCard(`${STAT}\n\n${copy}\n\n${TITLE.replace('_title', '_dashboardTitle')}`))
  assert.equal(code(PAGE), page("StatCard(title: 'Один'), DashboardStatCard.small(title: 'Два')"))
})

test('изменённое в копии видно только в ней, а отмена убирает копию и возвращает место', async () => {
  const { project: p, code, onDisk, idOf, alone } = await project({ [CARD]: statCard(), [PAGE]: page(TWO) })
  const title = idOf('Text', CARD, 1)
  const { alone: { born } } = await alone(idOf('StatCard'))
  const before = code(CARD)
  await p.stage({ type: 'class', target: born[title], changes: { '/fontSize': 'text-20' } }, 'правка')
  assert.equal(code(CARD), before.replace('_dashboardTitle(String text) => Text(text, style: const TextStyle(fontSize: 16)', '_dashboardTitle(String text) => Text(text, style: const TextStyle(fontSize: 20)'))
  for (const { uid } of p.edits.toReversed()) if (p.edits.some((e) => e.uid === uid)) await p.unstage(uid)
  assert.deepEqual([code(CARD), code(PAGE)], [onDisk(CARD), onDisk(PAGE)])
})

test('виджет для одного файла и его копия остаются при своём файле, и имя его состояния ничего не путает', async () => {
  const TILE = `class _Tile extends StatefulWidget {
  const _Tile(this.name);

  final String name;

  @override
  State<_Tile> createState() => _State();
}

class _State extends State<_Tile> {
  @override
  Widget build(BuildContext context) => Text(widget.name);
}`
  const { code, idOf, alone } = await project({ [PAGE]: page("_Tile('Один'), _Tile('Два')", { imports: '', more: `\n${TILE}\n` }) })
  const { alone: { key } } = await alone(idOf('_Tile'))
  assert.equal(key, `${PAGE}#_DashboardTile`)
  const copy = TILE.replaceAll('_Tile', '_DashboardTile').replaceAll('_State', '_DashboardState')
  assert.equal(code(PAGE), page("_DashboardTile('Один'), _Tile('Два')", { imports: '', more: `\n${TILE}\n\n${copy}\n` }))
})

const PLAIN = `class StatCard extends StatelessWidget {
  const StatCard({super.key, this.title = ''});
  final String title;
  @override
  Widget build(BuildContext context) => Text(title);
}`

test('копия берётся оттуда же, откуда место знает сам компонент', async () => {
  const shown = async (imports, files = {}, children = TWO.replace('.small', '')) => {
    const { code, idOf, alone } = await project({ [CARD]: statCard(PLAIN, ''), ...files, [PAGE]: page(children, { imports }) })
    await alone(idOf('StatCard'))
    const now = code(PAGE)
    return [now.slice(now.indexOf('\n\n') + 2, now.indexOf('\n\nclass')), now.match(/\[(\w+(\.\w+)?)\(/)[1]]
  }
  assert.deepEqual(await shown("import '../widgets/stat_card.dart' as cards;", {}, "cards.StatCard(title: 'Один'), cards.StatCard()"), ["import '../widgets/stat_card.dart' as cards;", 'cards.DashboardStatCard'])
  assert.deepEqual(await shown("import '../widgets/stat_card.dart' show StatCard;"), ["import '../widgets/stat_card.dart' show StatCard, DashboardStatCard;", 'DashboardStatCard'])
  const all = (rest) => ({ 'lib/widgets/all.dart': `export 'stat_card.dart'${rest};\n` })
  assert.deepEqual(await shown("import '../widgets/all.dart';", all('')), ["import '../widgets/all.dart';", 'DashboardStatCard'])
  assert.deepEqual(await shown("import '../widgets/all.dart';", all(' show StatCard')), ["import '../widgets/all.dart';\nimport '../widgets/stat_card.dart';", 'DashboardStatCard'])
})

test('занятое имя копия не берёт', async () => {
  const { idOf, alone } = await project({ [CARD]: statCard(PLAIN, ''), [PAGE]: page('StatCard(), StatCard()', { imports: "import '../widgets/other.dart';\nimport '../widgets/stat_card.dart';" }), 'lib/widgets/other.dart': 'class DashboardStatCard {}\n' })
  assert.equal((await alone(idOf('StatCard'))).alone.key, `${CARD}#DashboardStatCard2`)
})

test('копия того, что названо по этому месту, вторым словом о нём не зовётся', async () => {
  const { code, idOf, alone } = await project({ [CARD]: statCard(PLAIN, ''), [PAGE]: page('StatCard(), StatCard()') })
  await alone([idOf('StatCard'), idOf('StatCard', PAGE, 1)])
  assert.equal((await alone(idOf('DashboardStatCard'))).alone.key, `${CARD}#DashboardStatCard2`)
  assert.match(code(PAGE), /const \[DashboardStatCard2\(\), DashboardStatCard\(\)\]/)
})

const ROW = 'lib/widgets/stat_row.dart'
const row = (children, more = '') => `import 'package:flutter/material.dart';

import 'stat_card.dart';

class StatRow extends StatelessWidget {
  const StatRow({super.key});
${more}
  @override
  Widget build(BuildContext context) => Column(children: const [${children}]);
}
`
const ROWS = page('StatRow(), StatRow()', { imports: "import '../widgets/stat_row.dart';" })

test('компонент внутри компонента: копия есть у обоих, и блок находится в новой', async () => {
  const { code, idOf, alone, project: p } = await project({ [CARD]: statCard(PLAIN, ''), [ROW]: row("StatCard(title: 'Один'), StatCard()"), [PAGE]: ROWS })
  const text = idOf('Text', CARD)
  const { alone: { key, born, by } } = await alone(idOf('StatRow'), [idOf('StatCard', ROW)])
  assert.deepEqual([key, by], [`${CARD}#DashboardStatCard`, undefined])
  assert.match(code(PAGE), /children: const \[DashboardStatRow\(\), StatRow\(\)\]/)
  assert.match(code(ROW), /class StatRow [^]*const \[StatCard\(title: 'Один'\), StatCard\(\)\][^]*class DashboardStatRow [^]*const \[DashboardStatCard\(title: 'Один'\), StatCard\(\)\]/)
  assert.equal(p.live(p.read(CARD)).elements.get(born[text]).owner, 'DashboardStatCard')
  // The place shows the copy by now, and the page has asked for a block of the first one.
  await assert.rejects(alone(idOf('DashboardStatRow'), [idOf('StatCard', ROW)]), /Элемент не найден/)
})

test('компонент с состоянием вокруг остаётся один, а копия есть у того, что в нём', async () => {
  const list = (children) => `import 'package:flutter/material.dart';

import 'stat_card.dart';

class StatRow extends StatefulWidget {
  const StatRow({super.key});
  @override
  State<StatRow> createState() => _StatRowState();
}

class _StatRowState extends State<StatRow> {
  @override
  Widget build(BuildContext context) => Column(children: const [${children}]);
}
`
  const { code, idOf, alone } = await project({ [CARD]: statCard(PLAIN, ''), [ROW]: list('StatCard(), StatCard()'), [PAGE]: ROWS })
  const { alone: { key, by } } = await alone(idOf('StatRow'), [idOf('StatCard', ROW)])
  assert.deepEqual([key, by], [`${CARD}#StatRowStatCard`, `${ROW}#StatRow`])
  assert.deepEqual([code(PAGE), code(ROW)], [ROWS, list('StatRowStatCard(), StatCard()')])
})

test('тип, который стоит в коде ради одного места, меняется вместе с ним', async () => {
  const more = `
class Other extends StatelessWidget {
  const Other({super.key});
  StatCard _top() => const StatCard();
  @override
  Widget build(BuildContext context) => _top();
}
`
  const { code, idOf, alone } = await project({ [CARD]: statCard(PLAIN, ''), [PAGE]: page('StatCard()', { more }) })
  await alone(idOf('StatCard', PAGE, 1))
  assert.match(code(PAGE), /\n {2}OtherStatCard _top\(\) => const OtherStatCard\(\);\n/)
})

const KNOWN = 'Остальной код узнаёт StatCard по его классу, и отдельная копия работала бы не так. Поручите это Claude.'
const HELD = 'К этому месту обращается другой код, и с отдельной копией StatCard он бы его не нашёл. Поручите это Claude.'
const PARTED = 'StatCard собирается в коде из частей, и отдельной копии у него не сделать. Поручите это Claude.'
const withMembers = (code, members) => code.replace(/(class StatCard [^]*?\n)\}/, (_, body) => `${body}${members}}`)

for (const [name, files, message] of [
  ['код спрашивает, тот ли это класс', { 'lib/rules.dart': "import 'widgets/stat_card.dart';\n\nbool isCard(Object o) => o is StatCard;\n" }, KNOWN],
  ['код сравнивает сам класс', { 'lib/rules.dart': "import 'widgets/stat_card.dart';\n\nbool isCard(Object o) => o.runtimeType == StatCard;\n" }, KNOWN],
  ['то, что внутри, ищет состояние вокруг себя', { [CARD]: statCard(withMembers(STAT, '  static _StatCardState? of(BuildContext context) => context.findAncestorStateOfType<_StatCardState>();\n')), 'lib/inner.dart': "import 'package:flutter/material.dart';\nimport 'widgets/stat_card.dart';\n\nvoid look(BuildContext context) => StatCard.of(context);\n" }, KNOWN],
  ['сам виджет отдаётся функции, которая ждёт только его', { [CARD]: statCard(STAT.replace('Column(children: [', 'Column(children: [Text(_nameOf(widget)), '), `${TITLE}\n\nString _nameOf(StatCard card) => card.title;`) }, KNOWN],
  ['у состояния есть добавка для него одного', { [CARD]: statCard(STAT.replace('State<StatCard> {', 'State<StatCard> with _Counting {'), `${TITLE}\n\nmixin _Counting on State<StatCard> {}`) }, KNOWN],
  ['своё состояние виджет отдаёт тем, кто его ставит', { [CARD]: statCard(STAT.replace('  final double size;\n', '  final double size;\n  final Widget Function(_StatCardState card)? foot;\n').replaceAll('_StatCardState', 'StatCardState')), 'lib/foot.dart': "import 'package:flutter/material.dart';\nimport 'widgets/stat_card.dart';\n\nWidget foot(StatCardState card) => Text(card.toString());\n" }, KNOWN],
  ['состояние лежит в другом файле', { [CARD]: statCard(STAT.replace('=> _StatCardState()', '=> otherState()')) }, PARTED],
  ['показывать ему нечего', { [CARD]: statCard("class StatCard extends StatelessWidget {\n  const StatCard({super.key, this.title = ''});\n  final String title;\n  @override\n  Widget build(BuildContext context) => parts.first;\n}", '') }, PARTED],
]) {
  test(`копии нет, и понятно почему: ${name}`, async () => {
    const { project: p, idOf, alone } = await project({ [CARD]: statCard(), [PAGE]: page("StatCard(title: 'Один'), StatCard(title: 'Два')"), ...files })
    await assert.rejects(alone(idOf('StatCard')), { message })
    assert.deepEqual(p.edits, [])
  })
}

test('место, к которому код обращается по ключу, копии не получает, а соседнее получает', async () => {
  const held = page("StatCard(key: _first, title: 'Один'), StatCard(key: ValueKey(2), title: 'Два')", { more: '\nfinal _first = GlobalKey<State<StatCard>>();\n' }).replace('const [', '[')
  const { idOf, alone } = await project({ [CARD]: statCard(), [PAGE]: held })
  await assert.rejects(alone(idOf('StatCard')), { message: HELD })
  assert.equal((await alone(idOf('StatCard', PAGE, 1))).alone.key, `${CARD}#DashboardStatCard`)
})

test('класс, который знает виджет только по имени, копии не мешает', async () => {
  const model = `import 'package:flutter/material.dart';
import 'stat_card.dart';

abstract class ModelOf<W extends Widget> {}
class StatCardModel extends ModelOf<StatCard> {
  int taps = 0;
}
`
  const { code, idOf, alone } = await project({
    'lib/widgets/stat_card_model.dart': model,
    [CARD]: statCard(STAT.replace('State<StatCard> {\n', 'State<StatCard> {\n  final _model = StatCardModel();\n')).replace("material.dart';\n", "material.dart';\nimport 'stat_card_model.dart';\n"),
    [PAGE]: page(TWO),
    'lib/routes.dart': "import 'package:flutter/material.dart';\nimport 'widgets/stat_card.dart';\n\nfinal cards = <StatCard>[];\nvoid open(BuildContext context) => Navigator.push<StatCard>(context, StatCard.route());\n",
  })
  await alone(idOf('StatCard'))
  assert.match(code(CARD), /class _DashboardStatCardState extends State<DashboardStatCard> \{\n {2}final _model = StatCardModel\(\);/)
})

test('в редакторе это одна правка: она вся собирается с приложением, и вся уходит, если не собралась', async (t) => {
  const { root } = await shop({ [CARD]: statCard(), [PAGE]: page(TWO) })
  const { desk, call } = await deskFor(t, root)
  const { elements } = await call('model')
  const { id } = Object.values(elements).find((e) => e.file === PAGE && e.tag === 'StatCard')
  const asked = []
  desk.project.compile = async (files) => {
    asked.push(files)
    if (asked.length === 1) throw new Error('Не собралось.')
  }
  await call('detach', { ids: [id], title: 'Отдельный вид', page: '/' })
  assert.deepEqual(desk.project.edits, [])
  const { alone } = await call('detach', { ids: [id], title: 'Отдельный вид', page: '/' })
  assert.equal(alone.key, `${CARD}#DashboardStatCard`)
  assert.deepEqual(asked, [[CARD, PAGE], [CARD, PAGE]])
  assert.deepEqual(desk.project.edits.map(({ type }) => type), ['twin', 'swap'])
  await call('undo', {})
  assert.deepEqual(desk.project.edits, [])
})
