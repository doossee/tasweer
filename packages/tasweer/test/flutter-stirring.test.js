// What a widget does by itself as soon as it is on a page. One that asks a server for something or leads elsewhere is not shown with data that somebody has made up.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stirring } from '../src/dart/stirring.js'
import { shop } from './flutter.js'

const FILE = 'lib/widgets/trial.dart'
/** A widget without a state of its own. */
const plain = (name, shown, more = '') => `class ${name} extends StatelessWidget {\n  const ${name}({super.key});\n${more}\n  @override\n  Widget build(BuildContext context) => ${shown};\n}\n`
/** One with a state: what it has beside `build`, and what it shows. */
const moving = (name, more, { shown = `Text('a')`, told = '', takes = '', head = '' } = {}) => `class ${name} extends StatefulWidget {
  const ${name}({super.key${takes}});
${told}
  @override
  State<${name}> createState() => _${name}State();
}

class _${name}State extends State<${name}>${head} {
${more}
  @override
  Widget build(BuildContext context) => ${shown};
}
`
const starts = (lines) => `  @override\n  void initState() {\n    super.initState();\n    ${lines}\n  }\n`

/** What the widgets of a file do by themselves, each by its name. */
async function doing(code, { files = {}, imports = '' } = {}) {
  const { project } = await shop({ [FILE]: `import 'dart:async';\nimport 'package:flutter/material.dart';\n${imports}\n${code}`, ...files })
  await project.model()
  const mods = new Map([...project.cache.values()].map((mod) => [mod.unit.path, mod]))
  const does = stirring(project.libraries, ({ path }) => mods.get(path) ?? null)
  return Object.fromEntries([...project.cache.get(FILE).components].filter(([name]) => !name.startsWith('_')).map(([name, { thing }]) => [name, does(thing)]))
}

test('виджет, который только показывает, что ему сказали, сам ничего не делает', async () => {
  const all = await doing([
    plain('Words', `Column(children: [Text('a'), FilledButton(onPressed: () => Navigator.of(context).pushNamed('/b'), child: Text('b')), GestureDetector(onTap: send, child: Text('c'))])`, `  void send() => api.send('a');\n`),
    // What moves by itself, or only takes its time.
    moving('Dial', `  late final _turn = AnimationController(vsync: this, duration: const Duration(seconds: 1));\n  final _words = TextEditingController(text: 'a');\n  Timer? _timer;\n  var _isOn = false;\n${starts(`_turn.repeat();\n    _words.addListener(() => api.send(_words.text));\n    _timer = Timer(const Duration(seconds: 1), () => setState(() => _isOn = true));\n    WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) setState(() {}); });`)}\n  @override\n  void dispose() {\n    _timer?.cancel();\n    _turn.dispose();\n    _words.dispose();\n    super.dispose();\n  }\n`, { head: ' with SingleTickerProviderStateMixin' }),
    moving('Later', `  Future<void> _wait() async {\n    await Future.delayed(const Duration(seconds: 1));\n    if (mounted) setState(() {});\n  }\n${starts('_wait();')}`),
    // What it waits for comes from whoever shows it.
    `class Given extends StatelessWidget {\n  const Given({super.key, required this.teas, required this.news});\n  final Future<List<String>> teas;\n  final Stream<int> news;\n\n  @override\n  Widget build(BuildContext context) => Column(children: [FutureBuilder(future: teas, builder: (context, got) => Text('a')), StreamBuilder(stream: news, builder: (context, got) => Text('b'))]);\n}\n`,
    plain('Settled', `FutureBuilder(future: Future.value('a'), builder: (context, got) => Text('a'))`),
    // Reading what the app has already changes nothing.
    plain('Reads', `Text('\${Provider.of<Basket>(context).count} \${context.watch<Basket>().count} \${Get.find<Basket>().count}')`),
    plain('Sorted', `Column(children: [for (final one in _sorted()) Text(one)])`, `  List<String> _sorted() {\n    final all = ['b', 'a'];\n    all.sort();\n    all.add('c');\n    return all;\n  }\n`),
  ].join('\n'))
  assert.deepEqual(all, { Words: null, Dial: null, Later: null, Given: null, Settled: null, Reads: null, Sorted: null })
})

test('кто сам просит данные, идёт на другой экран или что-то записывает, назван словами кода', async () => {
  const all = await doing([
    moving('Loads', `  List<String> teas = [];\n  Future<void> _load() async {\n    final got = await api.teas();\n    setState(() => teas = got);\n  }\n${starts('_load();')}`),
    moving('Asks', `  late final Future<List<String>> _teas = api.teas();\n`, { shown: `FutureBuilder(future: _teas, builder: (context, got) => Text('a'))` }),
    plain('Waits', `FutureBuilder(future: api.teas(), builder: (context, got) => Text('a'))`),
    plain('Hears', `StreamBuilder(stream: base.collection('teas').snapshots(), builder: (context, got) => Text('a'))`),
    moving('Then', starts(`api.teas().then((got) => setState(() {}));`)),
    moving('Leads', starts(`WidgetsBinding.instance.addPostFrameCallback((_) => Navigator.of(context).pushReplacementNamed('/home'));`)),
    moving('Waiting', starts(`Future.delayed(const Duration(seconds: 2), () { Get.offAll(() => Text('home')); });`)),
    moving('Writes', starts(`basket.count = 0;`)),
    moving('Counts', starts(`context.read<Basket>().clear();`)),
    plain('Puts', `Text('\${Get.put(Basket()).count}')`),
    plain('Whole', `MaterialApp(home: Text('a'))`),
    plain('Provided', `Text(ref.watch(teasProvider).name)`),
  ].join('\n'), {
    files: { 'lib/basket.dart': `class Basket {\n  int count = 0;\n  void clear() => count = 0;\n}\n\nfinal basket = Basket();\nfinal teasProvider = FutureProvider((ref) async => api.teas());\n` }, imports: `import '../basket.dart';\n`,
  })
  assert.deepEqual(all, {
    Loads: 'await api.teas()', Asks: 'api.teas()', Waits: 'future: api.teas()', Hears: `stream: base.collection('teas').snapshots()`, Then: 'api.teas().then((got) => setState(() {}))',
    Leads: `Navigator.of(context).pushReplacementNamed('/home')`, Waiting: `Get.offAll(() => Text('home'))`, Writes: 'basket.count = 0', Counts: 'context.read<Basket>().clear()', Puts: 'Get.put(Basket())', Whole: 'MaterialApp',
    Provided: 'ref.watch(teasProvider)',
  })
})

test('виджет делает и то, что делают виджеты, функции и классы проекта внутри него', async () => {
  const all = await doing([
    plain('Calm', `Column(children: [Inner(), Shelf.of('a')])`),
    plain('Inner', `Text(tidy('a'))`),
    plain('Shelf', `Text('a')`, `  static Widget of(String name) => Text(name);\n`),
    plain('Outer', `Padding(padding: const EdgeInsets.all(8), child: _row())`, `  Widget _row() => Row(children: [Busy()]);\n`),
    moving('Busy', starts('refresh();')),
    plain('Kept', `Text('a')`, `  static final loader = Loader();\n`),
    moving('Own', `  final _loader = Loader();\n${starts('_loader.begin();')}`),
    `mixin Loading<T extends StatefulWidget> on State<T> {\n  @override\n  void initState() {\n    super.initState();\n    api.teas().then((_) {});\n  }\n}\n`,
    moving('Mixed', '', { head: ' with Loading' }),
    // It stands in itself.
    `class Branch extends StatelessWidget {\n  const Branch({super.key, this.deep = 0});\n  final int deep;\n\n  @override\n  Widget build(BuildContext context) => Column(children: [Text('a'), if (deep < 3) Branch(deep: deep + 1)]);\n}\n`,
  ].join('\n'), {
    files: { 'lib/loader.dart': `String tidy(String words) => words.trim();\nvoid refresh() => api.refresh();\n\nclass Loader {\n  void begin() => api.begin();\n}\n` }, imports: `import '../loader.dart';\n`,
  })
  assert.deepEqual(all, { Calm: null, Inner: null, Shelf: null, Outer: 'api.refresh()', Busy: 'api.refresh()', Kept: null, Own: 'api.begin()', Mixed: 'api.teas().then((_) {})', Branch: null })
})

test('что виджет завёл для себя сам, он и меняет сам: так собирает свои экраны FlutterFlow', async () => {
  const flow = `import 'package:flutter/material.dart';

T createModel<T extends FlowModel>(BuildContext context, T Function() make) {
  final model = context.read<T?>() ?? make();
  model._init(context);
  return model;
}
T newerModel<T extends FlowModel>(BuildContext context, T Function() make) => context.read<T?>() ?? make().._init(context);

abstract class FlowModel {
  bool _isReady = false;
  void initState(BuildContext context);
  void _init(BuildContext context) {
    if (!_isReady) {
      initState(context);
      _isReady = true;
    }
  }
}

class TeaModel extends FlowModel {
  TextEditingController? words;
  @override
  void initState(BuildContext context) {}
}

class BusyModel extends FlowModel {
  @override
  void initState(BuildContext context) => api.load();
}

extension SafeState on State {
  void safeSetState(VoidCallback change) {
    if (mounted) setState(change);
  }
}

void whenReady(VoidCallback run) => run();
`
  const model = (name, lines, { kind = 'TeaModel' } = {}) => moving(name, `  late ${kind} _model;\n${starts(lines)}`)
  const all = await doing([
    model('Flow', `_model = createModel(context, () => TeaModel());\n    _model.words ??= TextEditingController();\n    WidgetsBinding.instance.addPostFrameCallback((_) => safeSetState(() {}));`),
    model('Newer', `_model = newerModel(context, () => TeaModel());\n    _model.words = null;`),
    model('Busy', `_model = createModel(context, () => BusyModel());`, { kind: 'BusyModel' }),
    model('NewerBusy', `_model = newerModel(context, () => BusyModel());`, { kind: 'BusyModel' }),
    // The app has had this one before.
    model('Found', `_model = context.read<TeaModel>();\n    _model.words = null;`),
    moving('Quiet', starts(`whenReady(() => setState(() {}));`)),
    moving('Told', starts(`whenReady(() => api.teas());`)),
  ].join('\n'), { files: { 'lib/flow.dart': flow }, imports: `import '../flow.dart';\n` })
  assert.deepEqual(all, { Flow: null, Newer: null, Busy: 'api.load()', NewerBusy: 'api.load()', Found: '_model.words = null', Quiet: null, Told: 'api.teas()' })
})
