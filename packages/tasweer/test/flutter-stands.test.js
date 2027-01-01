// What stands in the place of packages while an app that is made for phones alone runs in a browser.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { forBrowser, shortened, withViews } from '../src/flutter/browser.js'
import { ffiOf, isNative, withNative } from '../src/flutter/ffi.js'
import { isForWeb, optionsIn } from '../src/flutter/firebase.js'
import { packagesOf } from '../src/flutter/packages.js'
import { pluginIn, Plugins } from '../src/flutter/plugins.js'
import { quieted, tried } from '../src/flutter/quiet.js'
import { isForBrowsers, Shadow } from '../src/flutter/shadow.js'
import { forPhone, Stands } from '../src/flutter/stands.js'
import { townOf } from '../src/flutter/town.js'
import { shop } from './flutter.js'

function folder(t, files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-stands-')))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const put = (all) => {
    for (const [file, text] of Object.entries(all)) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      fs.writeFileSync(path.join(root, file), text)
    }
  }
  put(files)
  return { root, put, read: (file) => fs.readFileSync(path.join(root, file), 'utf8'), at: (file) => path.join(root, file) }
}

test('функция, которая в браузере умеет только падать, отвечает «ничего» своего типа', () => {
  const refusal = (what) => `class A {\n  ${what}\n}\n`
  const cases = [
    ["Future<void> ask() => throw UnsupportedError('Not on the web');", 'Future<void> ask() => Future<void>.value();'],
    ["Future<bool> ask() async { throw UnimplementedError('ask() is not supported in browsers.'); }", 'Future<bool> ask() async { return false; }'],
    ["Future<String?> ask() async => throw UnimplementedError('no web');", 'Future<String?> ask() async { return null; }'],
    ["Future<List<String>> ask() async { throw UnimplementedError('no web'); }", 'Future<List<String>> ask() async { return <String>[]; }'],
    ["Map<String, int> get all { throw UnimplementedError('no web'); }", 'Map<String, int> get all { return <String, int>{}; }'],
    ["Stream<int> get all => throw UnimplementedError('no web');", 'Stream<int> get all { return Stream<int>.empty(); }'],
    ["void tell(String a) { throw UnimplementedError('no web'); }", 'void tell(String a) {}'],
    ["set level(int a) => throw UnimplementedError('no web');", 'set level(int a) {}'],
  ]
  for (const [was, is] of cases) assert.equal(quieted(refusal(was)), refusal(is))
  // Nobody knows what to give in the place of a class.
  const plain = refusal("Future<Session> open() async { throw UnimplementedError('no web'); }")
  assert.equal(quieted(plain), plain)
  // Only a plugin says so about a phone. A list that nobody may change is the same anywhere.
  const own = refusal("void add(int a) => throw UnsupportedError('Cannot add to an unmodifiable list');")
  assert.equal(quieted(own, { isPlugin: true }), own)
  const bare = refusal("Future<bool> has() => throw UnimplementedError('has() has not been implemented.');")
  assert.equal(quieted(bare), bare)
  assert.equal(quieted(bare, { isPlugin: true }), refusal('Future<bool> has() => Future<bool>.value(false);'))
  // One that does more than that has its reasons.
  const does = refusal("void tell() { if (kIsWeb) throw UnsupportedError('no web'); _tell(); }")
  assert.equal(quieted(does, { isPlugin: true }), does)
})

test('плагин, который уверен в ответе телефона, без телефона не падает', () => {
  const inPlugin = (code) => quieted(`class A {\n  ${code}\n}\n`, { isPlugin: true })
  const same = (code) => assert.equal(inPlugin(code), `class A {\n  ${code}\n}\n`)
  const end = (value) => ['TypeError', 'NoSuchMethodError'].map((name) => ` on ${name} ${value ? `{ return ${value}; }` : '{}'}`).join('')
  const asks = (type, ends) => `Future<${type}> size() async {\n    final int? told = await channel.invokeMethod<int>('size');\n    return ${ends};\n  }`
  assert.equal(inPlugin(asks('int', 'told!')), `class A {\n  Future<int> size() async { try {\n    final int? told = await channel.invokeMethod<int>('size');\n    return told!;\n  }${end('0')} }\n}\n`)
  assert.equal(inPlugin("Future<bool> get isOn async => await channel.invokeMethod('isOn');"), `class A {\n  Future<bool> get isOn async { try { return await await channel.invokeMethod('isOn'); }${end('false')} }\n}\n`)
  assert.equal(inPlugin("Future<List<int>> all() => channel.invokeMethod('all').then((all) => all as List<int>);"), `class A {\n  Future<List<int>> all() async { try { return await channel.invokeMethod('all').then((all) => all as List<int>); }${end('<int>[]')} }\n}\n`)
  assert.equal(inPlugin("Future<Map<String, Object?>> get info => _info ??= channel.invokeMapMethod<String, Object?>('info').then((info) => info!);"), `class A {\n  Future<Map<String, Object?>> get info async { try { return await (_info ??= channel.invokeMapMethod<String, Object?>('info').then((info) => info!)); }${end('<String, Object?>{}')} }\n}\n`)
  assert.equal(inPlugin("Future<int?> age() {\n    return channel.invokeMethod<int>('age').then((age) => age!);\n  }"), `class A {\n  Future<int?> age() async { try { return await (() {\n    return channel.invokeMethod<int>('age').then((age) => age!);\n  })(); }${end('null')} }\n}\n`)
  assert.equal(inPlugin("Future<void> open() async {\n    final told = await channel.invokeMethod('open');\n    id = told['id'];\n  }"), `class A {\n  Future<void> open() async { try {\n    final told = await channel.invokeMethod('open');\n    id = told['id'];\n  }${end('')} }\n}\n`)
  // Nobody knows what to give in the place of a class, and one that only tells the phone something has nothing to miss.
  same(asks('Size', 'Size(told!)'))
  same("Future<void> tell() => channel.invokeMethod<void>('tell');")
  assert.equal(quieted(asks('int', 'told!')), asks('int', 'told!'))
  assert.equal(inPlugin("Future<dynamic> handle(MethodCall call) async {\n    switch (call.method) {\n      case 'a':\n        return 1;\n      default:\n        throw PlatformException(\n          code: 'Unimplemented',\n          details: \"plugin for web doesn't implement '${call.method}'\",\n        );\n    }\n  }"), "class A {\n  Future<dynamic> handle(MethodCall call) async {\n    switch (call.method) {\n      case 'a':\n        return 1;\n      default:\n        return null;\n    }\n  }\n}\n")
  // What is not ready says nothing of the type that it is asked for.
  const later = "{ throw PlatformException(code: 'Unimplemented', details: 'Not for the web'); }"
  assert.equal(inPlugin(`Future<int> count() ${later}`), 'class A {\n  Future<int> count() { return Future<int>.value(0); }\n}\n')
  same(`Future<Page> open() ${later}`)
  // The first of all that something can be is as good as nothing, when it is known to be a list of such.
  const level = "class A {\n  Future<Level> level() async => Level.of(await channel.invokeMethod('level') as int);\n}\n"
  assert.equal(quieted(level, { isPlugin: true }), level)
  assert.match(quieted(level, { isPlugin: true, enums: new Set(['Level']) }), /on TypeError \{ return Level\.values\.first; \}/)
})

test('код приложения, сделанного только для телефона, не считает, что он в браузере', () => {
  const code = (no) => `import 'package:flutter/foundation.dart' as f show kIsWeb;\nfinal a = ${no} ? 1 : 2;\nfinal b = !${no === 'kIsWeb' ? 'f.kIsWeb' : no};\n`
  assert.equal(forPhone(code('kIsWeb')), code('(1 > 2)'))
  assert.equal(forPhone("final c = 'web: $kIsWeb, ${kIsWeb}';\n"), "final c = 'web: ${(1 > 2)}, ${(1 > 2)}';\n")
  assert.equal(forPhone("const d = bool.fromEnvironment('dart.library.js_interop');\nconst e = bool.fromEnvironment('dart.library.io');\n"), "const d = (1 > 2);\nconst e = bool.fromEnvironment('dart.library.io');\n")
  // Some say it by themselves, and the rest of their code goes by that.
  assert.equal(forPhone('const bool kIsWeb = identical(0, 0.0);\nfinal a = kIsWeb;\n'), 'const bool kIsWeb = (1 > 2);\nfinal a = kIsWeb;\n')
})

test('плагин, у которого здесь ничего нет для браузера, живёт как на телефоне', (t) => {
  const plugin = (name, platforms, more = '') => [`${name}/pubspec.yaml`, `name: ${name}\n${more}flutter:\n  plugin:\n${platforms}`]
  const { at } = folder(t, Object.fromEntries([
    plugin('shot', '    platforms:\n      ios:\n        default_package: shot_ios\n      web:\n        default_package: shot_web\n'),
    plugin('shot_ios', '    implements: shot\n    platforms:\n      ios:\n        dartPluginClass: ShotIos\n'),
    plugin('shot_web', '    implements: shot\n    platforms:\n      web:\n        pluginClass: ShotWeb\n        fileName: shot_web.dart\n', 'dependencies:\n  shot_platform_interface: ^1.0.0\n  money: ^1.0.0\n'),
    ['shot_platform_interface/pubspec.yaml', 'name: shot_platform_interface\n'],
    plugin('steps', '    platforms:\n      ios:\n        pluginClass: Steps\n'),
    ['steps_platform_interface/pubspec.yaml', 'name: steps_platform_interface\n'],
    ['money/pubspec.yaml', 'name: money\n'],
  ]))
  const names = ['shot', 'shot_ios', 'shot_web', 'shot_platform_interface', 'steps', 'steps_platform_interface', 'money']
  const all = new Plugins(new Map(names.map((name) => [name, { root: at(name) }])), { skip: () => false, phone: 'ios' })
  assert.deepEqual(names.filter(all.alone(() => false)), ['steps', 'steps_platform_interface'])
  assert.deepEqual(names.filter(all.alone((name) => name === 'shot_web')), ['shot', 'shot_ios', 'shot_web', 'shot_platform_interface', 'steps', 'steps_platform_interface'])
})

test('в pubspec.yaml плагина видно, что у него есть для каждого устройства', () => {
  const text = `name: shop_pay
# A plugin.
flutter:
  uses-material-design: true
  plugin:
    implements: pay
    platforms:
      android:
        package: com.shop.pay
        pluginClass: PayPlugin # written in Kotlin
        dartPluginClass: PayAndroid
      ios:
        default_package: 'pay_ios'
      web:
        pluginClass: "PayWeb"
        fileName: src/pay_web.dart
  assets:
    - a.png
`
  assert.deepEqual(pluginIn(text), { of: 'pay', on: { android: { package: 'com.shop.pay', pluginClass: 'PayPlugin', dartPluginClass: 'PayAndroid' }, ios: { default_package: 'pay_ios' }, web: { pluginClass: 'PayWeb', fileName: 'src/pay_web.dart' } } })
  assert.equal(pluginIn('name: money\nflutter:\n  assets:\n    - a.png\n'), null)
  assert.equal(pluginIn('name: money\n'), null)
})

test('папка web из шаблона ещё не значит, что приложение сделано и для браузера', () => {
  const page = '<head>\n  <meta name="description" content="A new Flutter project.">\n</head>\n<body>\n  <script src="flutter_bootstrap.js" async></script>\n</body>'
  assert.equal(isForBrowsers('', ['if (kIsWeb) {}']), false)
  assert.equal(isForBrowsers(page, ['void main() {}']), false)
  // A program has written this one, whatever the app is made for.
  assert.equal(isForBrowsers(page, ['class DefaultFirebaseOptions {\n  static get currentPlatform { if (kIsWeb) return web; }\n}']), false)
  for (const code of ['if (kIsWeb) {}', "import 'dart:html';", "import 'a.dart' if (dart.library.js_interop) 'b.dart';", "import 'package:web/web.dart';", 'usePathUrlStrategy();']) assert.equal(isForBrowsers(page, [code]), true, code)
  // Claude lets an app for phones do without something here by that question, and then it is still one for phones the next time.
  assert.equal(isForBrowsers(page, ['if (!kIsWeb) start();'], true), false)
  assert.equal(isForBrowsers(page, ['if (kIsWeb) usePathUrlStrategy();'], true), true)
  assert.equal(isForBrowsers(page.replace('A new Flutter project.', 'Honey and bread'), []), true)
  assert.equal(isForBrowsers(page.replace('</head>', '<script src="https://maps.example/api.js"></script></head>'), []), true)
  assert.equal(isForBrowsers(page.replace('</head>', '<script src="splash/splash.js"></script></head>'), []), false)
})

test('приложение находится в городе, по которому идут часы компьютера', (t) => {
  const { at } = folder(t, { 'zone.tab': '# comment\nRU\t+554521+0373704\tEurope/Moscow\tMSK+00\nUS\t+404251-0740023\tAmerica/New_York\nUZ\t+4120+06918\tAsia/Tashkent\n' })
  assert.deepEqual(townOf('Europe/Moscow', at('zone.tab')), { name: 'Moscow', country: 'RU', latitude: 55.7558, longitude: 37.6178 })
  assert.deepEqual(townOf('America/New_York', at('zone.tab')), { name: 'New York', country: 'US', latitude: 40.7142, longitude: -74.0064 })
  assert.deepEqual(townOf('Asia/Tashkent', at('zone.tab')), { name: 'Tashkent', country: 'UZ', latitude: 41.3333, longitude: 69.3 })
  assert.equal(townOf('Mars/Olympus', at('zone.tab')).name, 'London')
  assert.equal(townOf('Asia/Tashkent', at('none.tab')).name, 'London')
})

test('код, который Pigeon пишет для Android и iOS, не требует ответа, а своё место занимает то, что ему сказано', () => {
  const call = (type) => `// Autogenerated from Pigeon (v22.0.0), do not edit directly.\nclass HostApi {\n  Future<${type}> ask() async {\n    final channel = BasicMessageChannel<Object?>('a', codec);\n    final list = await channel.send(null) as List<Object?>?;\n    if (list == null) throw error;\n    return (list[0] as ${type})!;\n  }\n}\n`
  assert.match(quieted(call('bool')), /ask\(\) async \{ return false; \}/)
  // One that may have no answer is content with that.
  for (const type of ['bool?', 'void', 'Answer']) assert.equal(quieted(call(type)), call(type))
  assert.match(forBrowser(call('int')), /ask\(\) async \{ return 0; \}/)

  const told = quieted('class A {\n  Future<String> token() async {\n    return await _js.token();\n  }\n  Future<Info> ask() => _js.ask();\n  int count = 0;\n}\nclass B {\n  Future<String> token() async => _js.token();\n}\n', { own: { A: { token: null, ask: 'async { return none; }' } } })
  assert.equal(told, "class A {\n  Future<String> token() async { return ''; }\n  Future<Info> ask() async { return none; }\n  int count = 0;\n}\nclass B {\n  Future<String> token() async => _js.token();\n}\n")
})

test('код для библиотек телефона читается и собирается, а падает только когда его зовут', () => {
  const code = `import 'dart:ffi' as ffi;
import "dart:ffi" show Pointer;

external int open(ffi.Pointer<ffi.Char> name);

final class Row extends ffi.Struct {
  @ffi.Int64()
  external int id;
  external factory Row.from(int at);
  external Row();
  static external int get size;
  int get twice => id * 2;
}
`
  assert.equal(isNative(code), true)
  assert.equal(withNative(code), `import 'package:tasweer_ffi/ffi.dart' as ffi;
import "package:tasweer_ffi/ffi.dart" show TasweerFunction, TasweerMany, TasweerShape, tasweerAt, tasweerFound, tasweerGet, tasweerSet, Pointer;

int open(ffi.Pointer<ffi.Char> name) => throw UnsupportedError('dart:ffi');

final class Row extends ffi.Struct {
  @ffi.Int64()
  int get id => ffi.tasweerGet<int>(this, 0); set id(int value) { ffi.tasweerSet(this, 0, value); }
  factory Row.from(int at) => throw UnsupportedError('dart:ffi');
  Row();
  static int get size => throw UnsupportedError('dart:ffi');
  int get twice => id * 2;
 Row.tasweer();}

final Map<Type, ffi.TasweerShape> tasweerShapesOfRow = <Type, ffi.TasweerShape>{Row: ffi.TasweerShape(() => Row.tasweer(), <Object>['Int64'])};
`)
  // What talks to the page is not for a phone.
  assert.equal(isNative("import 'dart:js_interop';\n@JS()\nexternal void alert(String words);\n"), false)
  assert.equal(isNative("part of 'a.dart';\n@Native()\nexternal Pointer<Void> open();\n"), true)

  const own = ffiOf(new Map([['ffi.dart', 'library;\nimport "dart:_internal" show Since;\npart "native_type.dart";\n@Since(\'2.12\')\nexternal bool isKnown<T extends NativeType>();\n'], ['native_type.dart', 'part of "dart:ffi";\n\nabstract final class NativeType {\n  const NativeType();\n}\n']]))
  assert.match(own.get('ffi.dart'), /^bool isKnown<T extends NativeType>\(\) => throw UnsupportedError\('dart:ffi'\);$/m)
  assert.match(own.get('ffi.dart'), /class Since \{/)
  assert.doesNotMatch(own.get('ffi.dart'), /_internal/)
  assert.match(own.get('native_type.dart'), /^part of 'ffi\.dart';/)
  // What may be left out is nothing then, and two of its classes are finished by the machine that runs Dart on a phone.
  assert.equal(withNative("import 'dart:ffi';\nexternal void open({int at, String? name, int by = 1});\n"), "import 'package:tasweer_ffi/ffi.dart';\nvoid open({int? at, String? name, int by = 1}) => throw UnsupportedError('dart:ffi');\n")
  const more = ffiOf(new Map([['ffi.dart', 'final class _ArraySize<T extends NativeType> implements Array<T> {\n  final int size;\n}\nabstract final class _Compound {\n  final Object _typedDataBase;\n  final int _offsetInBytes;\n  external _Compound._();\n}\n']])).get('ffi.dart')
  assert.match(more, /_ArraySize<T extends NativeType> implements Array<T> \{\n {2}@override\n {2}dynamic noSuchMethod\(Invocation invocation\) => throw/)
  assert.match(more, /_Compound\._\(\) : _typedDataBase = 0, _offsetInBytes = _nextAt;/)
})

const GOOGLE = (id, key) => ({ client_info: { mobilesdk_app_id: id, android_client_info: { package_name: `com.shop.${key}` } }, api_key: [{ current_key: `key-${key}` }] })
const services = (...clients) => JSON.stringify({ project_info: { project_number: '12', project_id: 'shop', storage_bucket: 'shop.app' }, client: clients })
const plist = (id) => `<plist><dict>\n<key>API_KEY</key>\n<string>key-ios</string>\n<key>GCM_SENDER_ID</key>\n<string>12</string>\n<key>PROJECT_ID</key>\n<string>shop</string>\n<key>GOOGLE_APP_ID</key>\n<string>${id}</string>\n<key>IS_ADS_ENABLED</key>\n<false/>\n</dict></plist>`

test('настройки Firebase берутся из файлов для телефона', (t) => {
  const { root, put } = folder(t, {
    'android/app/google-services.json': services(GOOGLE('1:12:android:aa', 'other'), GOOGLE('1:12:android:bb', 'shop')),
    'android/app/build.gradle.kts': 'android {\n  defaultConfig {\n    applicationId = "com.shop.shop"\n  }\n}\n',
    'ios/Runner/GoogleService-Info.plist': plist('1:12:ios:cc'),
    'ios/Pods/GoogleService-Info.plist': plist('1:12:ios:pods'),
  })
  const common = { messagingSenderId: '12', projectId: 'shop', authDomain: 'shop.firebaseapp.com' }
  assert.deepEqual(optionsIn(root, { phone: 'android' }), { apiKey: 'key-shop', appId: '1:12:android:bb', storageBucket: 'shop.app', ...common })
  assert.deepEqual(optionsIn(root, { phone: 'iOS' }), { apiKey: 'key-ios', appId: '1:12:ios:cc', ...common })
  // Each kind of an app has a Firebase of its own.
  put({ 'android/app/src/dev/google-services.json': services(GOOGLE('1:12:android:dd', 'shop')), 'ios/config/Dev/GoogleService-Info.plist': plist('1:12:ios:dev') })
  assert.equal(optionsIn(root, { phone: 'android', args: ['--flavor', 'dev'] }).appId, '1:12:android:dd')
  assert.equal(optionsIn(root, { phone: 'iOS', args: ['--dart-define=A=1', '--flavor=dev'] }).appId, '1:12:ios:dev')
  assert.equal(optionsIn(root, { phone: 'android', args: ['--dart-define=A=1'] }).appId, '1:12:android:bb')
  // A file that says too little is not worth a word, and the other phone may have one.
  put({ 'android/app/google-services.json': '{', 'android/app/src/dev/google-services.json': '{}' })
  assert.equal(optionsIn(root, { phone: 'android' }).appId, '1:12:ios:cc')
  fs.rmSync(path.join(root, 'ios'), { recursive: true })
  assert.equal(optionsIn(root, { phone: 'iOS' }), null)
  assert.deepEqual([isForWeb("appId: '1:12:web:0a1b'"), isForWeb("appId: '1:12:ios:0a1b'")], [true, false])
})

test('настройки Firebase, написанные только для телефона, подходят и браузеру', () => {
  const code = `class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      throw UnsupportedError(
        'DefaultFirebaseOptions have not been configured for web - '
        'you can reconfigure this by running the FlutterFire CLI again.',
      );
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.iOS:
        return ios;
      case TargetPlatform.macOS:
        throw UnsupportedError('DefaultFirebaseOptions have not been configured for macos');
      default:
        throw UnsupportedError('DefaultFirebaseOptions are not supported for this platform.');
    }
  }

  static const FirebaseOptions ios = FirebaseOptions(apiKey: 'a', appId: '1:12:ios:cc');
}
`
  const own = forBrowser(code)
  assert.equal(own.split('\n').length, code.split('\n').length)
  assert.equal(own.replace(/\s+/g, ' '), `class DefaultFirebaseOptions { static FirebaseOptions get currentPlatform { if (kIsWeb) { } switch (defaultTargetPlatform) { case TargetPlatform.iOS: return ios; case TargetPlatform.macOS: return ios; default: return ios; } } static const FirebaseOptions ios = FirebaseOptions(apiKey: 'a', appId: '1:12:ios:cc'); } `)
  // One that is made for browsers alone has nothing for a phone.
  const web = code.replaceAll(' ios', ' web')
  assert.equal(forBrowser(web), web)
})

/** A project with a plugin for phones, and one more package that only its part for browsers takes. */
const PROJECT = {
  'app/pubspec.yaml': 'name: app\n',
  'app/lib/main.dart': "import 'package:store/store.dart';\nimport 'package:flutter/widgets.dart';\nvoid main() => Store.open();\n",
  'store/pubspec.yaml': 'name: store\nflutter:\n  plugin:\n    platforms:\n      android:\n        pluginClass: StorePlugin\n      web:\n        # for browsers\n        pluginClass: StoreWeb\n        fileName: src/store_web.dart\n',
  'store/README.md': 'Store',
  'store/lib/store.dart': "export 'src/none.dart'\n    if (dart.library.io) 'src/io.dart'\n    if (dart.library.js_interop) 'src/browser.dart';\n",
  'store/lib/src/none.dart': '',
  'store/lib/src/io.dart': "class Store { static Future<void> open() => throw UnimplementedError('io'); }\n",
  'store/lib/src/browser.dart': "class Store { static Future<void> open() => throw UnimplementedError('open() has not been implemented.'); }\n",
  'store/lib/src/store_web.dart': "import 'package:bridge/bridge.dart';\nclass StoreWeb { static void registerWith(Registrar registrar) => connect(); }\n",
  'bridge/pubspec.yaml': 'name: bridge\n',
  'bridge/lib/bridge.dart': "import 'dart:js_interop';\nexternal void connect();\n",
  'sdk/packages/flutter/lib/widgets.dart': '',
  'sdk/bin/cache/dart-sdk/lib/libraries.json': JSON.stringify({ dartdevc: { libraries: { io: { uri: 'io.dart', supported: false }, js_interop: { uri: 'js_interop.dart' } } } }),
}
const configOf = (root) => ({
  configVersion: 2,
  packages: [['app', '../'], ['store', pathToFileURL(path.join(root, 'store')).href], ['bridge', pathToFileURL(path.join(root, 'bridge')).href], ['flutter', pathToFileURL(path.join(root, 'sdk/packages/flutter')).href]].map(([name, rootUri]) => ({ name, rootUri, packageUri: 'lib/', languageVersion: '3.8' })),
  flutterRoot: pathToFileURL(path.join(root, 'sdk')).href,
})
function stands(t, more = {}, { phone = null, others = [] } = {}) {
  const it = folder(t, { ...PROJECT, ...more })
  const config = configOf(it.root)
  for (const name of others) config.packages.push({ name, rootUri: pathToFileURL(it.at(name)).href, packageUri: 'lib/', languageVersion: '3.8' })
  it.put({ 'app/.dart_tool/package_config.json': JSON.stringify(config) })
  const to = it.at('copy/.dart_tool/tasweer')
  const again = (about = {}) => new Stands(to, { packages: packagesOf(it.at('app')), start: it.at('app/lib/main.dart'), own: 'app', phone, firebase: { options: null, isOnlyThere: true }, ...about })
  return { ...it, to, all: again(), again }
}

test('меняются только те файлы пакетов, которые приложение берёт в браузере, остальное остаётся ссылками', (t) => {
  const { all, to, read, root } = stands(t)
  assert.deepEqual([...all.put()], [['store', path.join(to, 'store')]])
  assert.match(read('copy/.dart_tool/tasweer/store/lib/src/browser.dart'), /open\(\) => Future<void>\.value\(\);/)
  // The package itself is as it was, and what the app does not take is not looked at.
  assert.equal(read('store/lib/src/browser.dart'), PROJECT['store/lib/src/browser.dart'])
  const isLink = (file) => fs.lstatSync(path.join(to, 'store', file)).isSymbolicLink()
  assert.deepEqual(['README.md', 'lib', 'lib/src', 'lib/src/io.dart', 'lib/src/browser.dart', 'lib/store.dart'].map(isLink), [true, false, false, true, false, true])
  assert.equal(fs.readlinkSync(path.join(to, 'store/lib/store.dart')), path.join(root, 'store/lib/store.dart'))
  // Once more, and nothing has changed.
  const { mtimeMs } = fs.statSync(path.join(to, 'store/lib/src/browser.dart'))
  all.put()
  assert.equal(fs.statSync(path.join(to, 'store/lib/src/browser.dart')).mtimeMs, mtimeMs)
})

test('адреса файлов от начала пакета ведут туда же, куда в Dart', (t) => {
  const { all, read } = stands(t, { 'store/lib/store.dart': "export '/src/deep/way.dart';\n", 'store/lib/src/deep/way.dart': "export '/src/browser.dart';\n" })
  assert.deepEqual([...all.put().keys()], ['store'])
  assert.match(read('copy/.dart_tool/tasweer/store/lib/src/browser.dart'), /open\(\) => Future<void>\.value\(\);/)
})

test('то, что не собирается, уступает место самому пакету, а часть плагина для браузера не берётся вовсе', (t) => {
  const { all, to, read, at } = stands(t)
  all.put()
  // Nothing to be learned from an error in the project itself.
  assert.equal(all.learn("lib/main.dart:3:1: Error: Expected ';' after this."), false)
  assert.equal(all.learn(`.dart_tool/tasweer/store/lib/src/browser.dart:1:20: Error: Type 'X' not found.`), true)
  assert.deepEqual([...all.put()], [])
  assert.deepEqual(fs.readdirSync(to), [])
  // It is the plugin that needs that other package, and only for browsers.
  assert.equal(all.learn(`${at('bridge/lib/bridge.dart')}:2:15: Error: Type 'PromiseJsImpl' not found.\n`), true)
  assert.deepEqual([[...all.mute], all.unbuilt], [['store'], ['store']])
  assert.deepEqual([...all.put().keys()], ['store'])
  assert.equal(read('copy/.dart_tool/tasweer/store/lib/src/store_web.dart'), 'class StoreWeb {\n  static void registerWith(Object registrar) {}\n}\n')
  assert.equal(all.learn(`${at('bridge/lib/bridge.dart')}:2:15: Error: Type 'PromiseJsImpl' not found.\n`), false)
  // The app cannot go without what it asks for itself.
  assert.equal(all.learn(`${at('store/lib/src/browser.dart')}:1:1: Error: Type 'X' not found.`), false)
})

test('часть плагина, в которой почти ничего не менялось, не берётся сразу, без второй попытки с самим пакетом', (t) => {
  const { all, put } = stands(t, { 'store/lib/src/browser.dart': 'class Store { static void open() {} }\n' }, { phone: 'ios' })
  assert.deepEqual([...all.put().keys()], ['store'])
  assert.equal(all.learn('.dart_tool/tasweer/store/lib/src/store_web.dart:2:64: Error: Type \'X\' not found.\n'), true)
  assert.deepEqual([[...all.plain], [...all.mute]], [[], ['store']])
  // One of which more is other may have come to that by it.
  put({ 'store/lib/src/browser.dart': PROJECT['store/lib/src/browser.dart'] })
  const other = stands(t, {}, { phone: 'ios' }).all
  other.put()
  assert.equal(other.learn('.dart_tool/tasweer/store/lib/src/store_web.dart:2:64: Error: Type \'X\' not found.\n'), true)
  assert.deepEqual([[...other.plain], [...other.mute]], [['store'], []])
})

test('чему сборка научилась, то помнится до следующего запуска, пока пакеты те же', (t) => {
  const { all, again, at, put, root } = stands(t)
  const learned = () => [again().plain, again().mute].map((names) => [...names])
  all.put()
  all.learn(".dart_tool/tasweer/store/lib/src/browser.dart:1:20: Error: Type 'X' not found.")
  assert.deepEqual(learned(), [['store'], []])
  all.put()
  all.learn(`${at('bridge/lib/bridge.dart')}:2:15: Error: Type 'PromiseJsImpl' not found.\n`)
  assert.deepEqual(learned(), [['store'], ['store']])
  // The same package from another place may be another version of it.
  const config = 'app/.dart_tool/package_config.json'
  put({ [config]: JSON.stringify(configOf(root)).replace('/bridge"', '/bridge-2"') })
  assert.deepEqual(learned(), [[], []])
  put({ [config]: JSON.stringify(configOf(root)) })
  assert.deepEqual(learned(), [['store'], ['store']])
  // Somebody has ended the editor while it was writing that.
  put({ 'copy/.dart_tool/tasweer.json': '{"of": ' })
  assert.deepEqual(learned(), [[], []])
})

/** A plugin that is for browsers alone. */
const plugin = (name, made) => ({
  [`${name}/pubspec.yaml`]: `name: ${name}\nflutter:\n  plugin:\n    platforms:\n      web:\n        pluginClass: ${made}\n        fileName: ${name}_web.dart\n`,
  [`${name}/lib/${name}_web.dart`]: `class ${made} { static void registerWith(Registrar registrar) {} }\n`,
})
/** The list of packages with these, and without some of those that were there. */
const listWith = (it, others, gone = []) => {
  const config = configOf(it.root)
  const packages = [...config.packages.filter(({ name }) => !gone.includes(name)), ...others.map((name) => ({ name, rootUri: pathToFileURL(it.at(name)).href, packageUri: 'lib/', languageVersion: '3.8' }))]
  return { 'app/.dart_tool/package_config.json': JSON.stringify({ ...config, packages }) }
}

test('плагины, которые появились у открытого приложения, оно начинает само, а на месте ушедших стоит пустое', (t) => {
  const it = stands(t, { ...plugin('shelf', 'ShelfWeb'), ...plugin('till', 'TillWeb') })
  const { web } = it.all.plugins
  assert.deepEqual([[...it.all.late], it.all.left], [[], []], 'приложение ещё не открыто, и всё начнёт Flutter')
  it.put(listWith(it, ['shelf', 'till'], ['store']))
  const now = it.again({ begun: web })
  assert.deepEqual([...now.late], [['shelf', { file: 'shelf_web.dart', made: 'ShelfWeb' }], ['till', { file: 'till_web.dart', made: 'TillWeb' }]])
  assert.deepEqual(now.left.map(([name]) => name), ['store'])
  assert.deepEqual([...now.put().keys()], ['store'])
  assert.equal(it.read('copy/.dart_tool/tasweer/store/lib/src/store_web.dart'), 'class StoreWeb {\n  static void registerWith(Object registrar) {}\n}\n')
  // One that could not be made goes without it, whenever it has come.
  assert.equal(now.learn(`${it.at('till/lib/till_web.dart')}:1:30: Error: Type 'Registrar' not found.\n`), true)
  assert.deepEqual([...now.late.keys()], ['shelf'])
})

test('чему приложение научило, пока открыто, верно и после смены других пакетов', (t) => {
  const it = stands(t, plugin('shelf', 'ShelfWeb'))
  for (const said of [".dart_tool/tasweer/store/lib/src/browser.dart:1:20: Error: Type 'X' not found.", `${it.at('bridge/lib/bridge.dart')}:2:15: Error: Type 'PromiseJsImpl' not found.\n`]) {
    it.all.put()
    it.all.learn(said)
  }
  const learned = (one) => [one.plain, one.mute].map((names) => [...names])
  it.put(listWith(it, ['shelf']))
  // Nobody has written that down for these packages.
  assert.deepEqual(learned(it.again()), [[], []])
  assert.deepEqual(learned(it.again().after(it.all)), [['store'], ['store']])
  // Another version of the plugin may be all right.
  const other = JSON.stringify(configOf(it.root)).replace('/store"', '/store-2"')
  it.put({ 'app/.dart_tool/package_config.json': other, 'store-2/pubspec.yaml': PROJECT['store/pubspec.yaml'] })
  assert.deepEqual(learned(it.again().after(it.all)), [[], []])
})

test('ошибка в коде открытого приложения ничего не говорит о его пакетах, даже если называет их', (t) => {
  const it = stands(t)
  it.all.put()
  const own = "lib/main.dart:3:22: Error: The method 'opens' isn't defined for the type 'Store'.\n - 'Store' is from 'package:store/src/browser.dart' ('.dart_tool/tasweer/store/lib/src/browser.dart').\nTry correcting the name.\n"
  const theirs = ".dart_tool/tasweer/store/lib/src/browser.dart:1:20: Error: Type 'X' not found.\n"
  assert.equal(it.all.learn(own, { isOpen: true }), false)
  assert.equal(it.all.learn(own.replace('lib/', 'org-dartlang-app:///lib/'), { isOpen: true }), false)
  assert.deepEqual([...it.all.plain], [])
  assert.equal(it.all.learn(own + theirs, { isOpen: true }), true)
  assert.deepEqual([...it.all.plain], ['store'])
  // Nobody has seen this app yet, and its own code may be all right.
  const first = stands(t).all
  first.put()
  assert.equal(first.learn(own), true)
})

test('видно, что код приложения берёт из пакетов то, чего ещё не брал, и что из них лежит рядом с ним', (t) => {
  const it = stands(t, { ...plugin('shelf', 'ShelfWeb'), 'shelf/lib/shelf.dart': 'class Shelf {}\n', 'app/lib/page.dart': "import 'main.dart';\n" })
  const near = { name: 'ui', rootUri: '../packages/ui', packageUri: 'lib/', languageVersion: '3.8' }
  it.put({ ...listWith(it, ['shelf']), 'app/packages/ui/lib/ui.dart': 'class Sign {}\n', 'app/packages/ui/lib/more.dart': 'class More {}\n' })
  const list = JSON.parse(it.read('app/.dart_tool/package_config.json'))
  it.put({ 'app/.dart_tool/package_config.json': JSON.stringify({ ...list, packages: [...list.packages, near] }) })
  const drafts = new Map()
  const all = it.again({ read: (file) => drafts.get(file) ?? null })
  assert.equal(all.isBehind, true, 'ещё никто не смотрел')
  const look = () => {
    all.again()
    all.put()
  }
  look()
  const main = PROJECT['app/lib/main.dart']
  assert.deepEqual([all.isBehind, all.near, all.textOf(it.at('shelf/lib/shelf.dart'))], [false, [], null])
  // A file of the app that nobody takes is no part of it, and one that is not there is nothing either.
  drafts.set(it.at('app/lib/page.dart'), "import 'package:shelf/shelf.dart';\n")
  drafts.set(it.at('app/lib/main.dart'), `import 'package:shelf/none.dart';\n${main}`)
  assert.equal(all.isBehind, false)
  drafts.set(it.at('app/lib/main.dart'), `import 'page.dart';\n${main}`)
  assert.equal(all.isBehind, true)
  look()
  assert.deepEqual([all.isBehind, all.textOf(it.at('shelf/lib/shelf.dart'))], [false, 'class Shelf {}\n'])
  drafts.set(it.at('app/lib/page.dart'), "import 'package:ui/ui.dart';\n")
  assert.equal(all.isBehind, true)
  look()
  assert.deepEqual([all.near, all.textOf(it.at('app/packages/ui/lib/ui.dart')), all.textOf(it.at('app/packages/ui/lib/more.dart'))], [[it.at('app/packages/ui/lib')], 'class Sign {}\n', null])
  // What it does not take any more does not have to be looked at once more.
  drafts.clear()
  assert.equal(all.isBehind, false)
})

test('сбой одного плагина не останавливает приложение, сделанное только для телефона', (t) => {
  const { all, read } = stands(t, {}, { phone: 'ios' })
  all.put()
  assert.match(read('copy/.dart_tool/tasweer/store/lib/src/store_web.dart'), /registerWith\(Registrar registrar\) \{ try \{ connect\(\); \} catch \(error\) \{ print\(error\); \} \}/)
  assert.equal(tried('{\n    a();\n  }'), '{ try {\n    a();\n  } catch (error) { print(error); } }')
  assert.equal(tried('async { await a(); }'), 'async { await a(); }')
})

test('часть плагина для браузера, о которой говорит сам плагин, остаётся, но не начинает работать', (t) => {
  const scanner = (begin) => ({
    'app/lib/main.dart': "import 'package:mobile_scanner/scanner.dart';\nvoid main() => scan();\n",
    'mobile_scanner/pubspec.yaml': 'name: mobile_scanner\nflutter:\n  plugin:\n    platforms:\n      ios:\n        pluginClass: Scanner\n      web:\n        pluginClass: ScannerWeb\n        fileName: scanner.dart\n',
    'mobile_scanner/lib/scanner.dart': `class ScannerWeb extends Scanner {\n${begin}  void scan() => look();\n}\n`,
  })
  const madeOf = (begin) => {
    const { all, read } = stands(t, scanner(begin), { phone: 'ios', others: ['mobile_scanner'] })
    all.put()
    assert.deepEqual([[...all.mute], all.unbuilt], [['mobile_scanner'], []])
    return read('copy/.dart_tool/tasweer/mobile_scanner/lib/scanner.dart')
  }
  assert.equal(madeOf('  static void registerWith(Registrar registrar) => begin();\n'), 'class ScannerWeb extends Scanner {\n  static void registerWith(Registrar registrar) {}\n  void scan() => look();\n}\n')
  // A few have a class with nothing in it there, and what Flutter writes for the start would not find its way.
  assert.equal(madeOf(''), 'class ScannerWeb extends Scanner {\n  static void registerWith(Object registrar) {}\n  void scan() => look();\n}\n')
})

test('слишком длинные для браузера числа в пакетах заменяются ближайшими, и тогда, когда остальное не меняется', (t) => {
  const code = "const mask = 0xFFFFFFFFFFFFFFFF;\nbool open() => throw UnimplementedError('web');\n"
  const { all, read, at } = stands(t, { 'app/lib/main.dart': "import 'package:bridge/bridge.dart';\nvoid main() {}\n", 'bridge/lib/bridge.dart': code })
  const is = 'const mask = 9223372036854774784;\n'
  all.put()
  assert.equal(read('copy/.dart_tool/tasweer/bridge/lib/bridge.dart'), `${is}bool open() { return false; }\n`)
  assert.equal(all.learn('.dart_tool/tasweer/bridge/lib/bridge.dart:2:1: Error: x'), true)
  assert.deepEqual([...all.put().keys()], ['bridge'])
  assert.equal(read('copy/.dart_tool/tasweer/bridge/lib/bridge.dart'), `${is}${code.split('\n')[1]}\n`)
  assert.equal(all.learn(`${at('bridge/lib/bridge.dart')}:2:1: Error: x`), false)
})

test('сумма текста, которую браузер считает лишь примерно, считается точно', () => {
  const code = `int fastHash(String string) {
  var hash = 0xcbf29ce484222325;

  var i = 0;
  while (i < string.length) {
    final codeUnit = string.codeUnitAt(i++); // the hash of each letter
    hash ^= codeUnit >> 8;
    hash *= 0x100000001b3;
    hash ^= codeUnit & 0xFF;
    hash *= 0x100000001b3;
  }

  return hash;
}
`
  const next = shortened(code)
  assert.equal(next.split('\n').length, code.split('\n').length)
  // The same in JavaScript, where numbers are those that Dart has in a page.
  const own = new Function('string', next.slice(next.indexOf('{') + 1, next.lastIndexOf('}'))
    .replaceAll('final ', 'const ').replaceAll('codeUnitAt', 'charCodeAt').replace(/([\w.]+(?: \* \w+)?) ~\/ (\w+)/g, 'Math.floor($1 / $2)').replace(/hash \^= ([^;]+);/g, 'hash = (hash ^ ($1)) >>> 0;'))
  const exact = (text) => {
    let hash = 0xcbf29ce484222325n
    for (let i = 0; i < text.length; i++) for (const part of [text.charCodeAt(i) >> 8, text.charCodeAt(i) & 255]) hash = BigInt.asUintN(64, (hash ^ BigInt(part)) * 0x100000001b3n)
    return Number(BigInt.asIntN(64, hash))
  }
  for (const text of ['', 'a', 'Anna', 'ANNA', 'Чай зелёный', 'чай '.repeat(300)]) assert.equal(own(text), exact(text), text.slice(0, 20))
  // Where more is done with the number, nobody knows what of it is meant.
  const other = code.replace('return', 'hash = hash.abs();\n  return')
  assert.match(shortened(other), /var hash = \d{19};/)
})

test('база isar берёт свою часть для телефона, и то, что страница понимает иначе, в ней сказано яснее', (t) => {
  const isar = {
    'app/lib/main.dart': "import 'package:isar_community/isar.dart';\nvoid main() => open();\n",
    'isar_community/lib/isar.dart': "import 'dart:developer';\nimport 'src/web.dart' if (dart.library.ffi) 'src/core.dart';\npart 'src/isar.dart';\n",
    'isar_community/lib/src/isar.dart': "part of '../isar.dart';\nclass Isar {\n  static final Map<String, Isar> _instances = <String, Isar>{};\n}\n",
    'isar_community/lib/src/web.dart': 'void open() {}\n',
    'isar_community/lib/src/core.dart': `import 'dart:ffi';
import 'dart:typed_data';
final class CObject extends Struct {
  @Int64()
  external int id;
  external Pointer<Uint8> buffer;
}
void open() => lib.lookupFunction<Uint32 Function(), int Function()>('isar_instance_create')();
void write() {
    final buffer = bufferPtr.asTypedList(maxBufferSize).buffer;
      final objBuffer = buffer.asUint8List(writtenBytes);
}
`,
    'sdk/bin/cache/dart-sdk/lib/ffi/ffi.dart': 'library dart.ffi;\nabstract final class NativeType {}\n',
    'sdk/bin/cache/dart-sdk/lib/libraries.json': JSON.stringify({ dartdevc: { libraries: {} }, vm_common: { libraries: { ffi: {} } } }),
  }
  const { all, read } = stands(t, isar, { phone: 'ios', others: ['isar_community'] })
  all.put()
  assert.deepEqual(all.engines, ['isar'])
  const made = (file) => read(`copy/.dart_tool/tasweer/${file}`)
  // Each thread has its own ones, as on a phone.
  assert.match(made('isar_community/lib/isar.dart'), /^import 'dart:developer'; import 'dart:isolate' show Isolate;\nimport 'src\/core\.dart';\n/)
  assert.match(made('isar_community/lib/src/isar.dart'), /static Map<String, Isar> get _instances => _instancesOf\[Isolate\.current\] \?\?= <String, Isar>\{\};$/m)
  assert.match(made('isar_community/lib/src/core.dart'), /^ {4}final buffer = bufferPtr\.asTypedList\(maxBufferSize\);\n {6}final objBuffer = Uint8List\.sublistView\(buffer, writtenBytes\);$/m)
  assert.match(made('tasweer_ffi/lib/structs.dart'), /^import 'package:isar_community\/src\/core\.dart' as part0;$/m)
  // One that is made for browsers too has the part for those.
  assert.equal(stands(t, isar, { others: ['isar_community'] }).all.put().size, 0)
})

test('база objectbox складывает свои объекты в памяти Dart, а числа в них такие, какие бывают в браузере', (t) => {
  // Some versions of the package have the ends of lines of Windows.
  const lines = (code) => code.replaceAll('\n', '\r\n')
  const box = {
    'app/lib/main.dart': "import 'package:objectbox/objectbox.dart';\nvoid main() => openStore();\n",
    'objectbox/lib/objectbox.dart': "export 'src/store.dart';\nexport 'src/model.dart';\n",
    'objectbox/lib/src/model.dart': "export 'native/model.dart'\n    if (dart.library.html) 'web/model.dart';\n",
    'objectbox/lib/src/web/model.dart': '',
    'objectbox/lib/src/native/model.dart': 'class Model {}\n',
    'objectbox/lib/src/store.dart': lines(`import 'dart:collection';
import 'dart:ffi';
import 'dart:isolate';
import 'package:flat_buffers/flat_buffers.dart' as fb;
/// Absolute paths of the stores that are open.
final _openStoreDirectories = HashSet<String>();
void openStore() => lib.lookupFunction<Uint32 Function(), int Function()>('obx_store_open')();
class Builder {
  Pointer<Void> get bufPtr => Pointer<Void>.fromAddress(
      _allocator._dataPtr.address + _fbb.lengthInBytes - _fbb.size());
}
class Allocator extends fb.Allocator {
  Pointer<Uint8>? _ptr;
  @override
  ByteData allocate(int size) {
    return ByteData.view(_ptr!.asTypedList(size).buffer);
  }
}
`),
    'flat_buffers/lib/flat_buffers.dart': 'int widthOf(int v) => v >> 8 == 0 ? 1 : v >> 16 == 0 ? 2 : 4;\nint roomOf(int byteWidth) => (1 << (byteWidth * 8));\nvoid add(Object value) {\n  if (value is int) {\n    addInt(value);\n  }\n}\n',
    'sdk/bin/cache/dart-sdk/lib/ffi/ffi.dart': 'library dart.ffi;\nabstract final class NativeType {}\n',
    'sdk/bin/cache/dart-sdk/lib/libraries.json': JSON.stringify({ dartdevc: { libraries: { html: {} } }, vm_common: { libraries: { ffi: {}, isolate: {} } } }),
  }
  const { all, read, again } = stands(t, box, { phone: 'android', others: ['objectbox', 'flat_buffers'] })
  all.put()
  assert.deepEqual(all.engines, ['objectbox'])
  const made = (file) => read(`copy/.dart_tool/tasweer/${file}`)
  // What the package has for browsers is empty.
  assert.equal(made('objectbox/lib/src/model.dart'), "export 'native/model.dart';\n")
  const store = made('objectbox/lib/src/store.dart')
  assert.match(store, /^final Expando<Set<String>> _openOf = .* Set<String> get _openStoreDirectories => _openOf\[Isolate\.current\] \?\?= HashSet<String>\(\);\r$/m)
  assert.match(store, /^ {2}Pointer<Void> get bufPtr => _allocator\._lend\(_fbb\.size\(\)\);\r$/m)
  assert.match(store, /^class Allocator extends fb\.Allocator \{\n {2}ByteData _built = /m)
  assert.ok(!store.includes('ByteData.view('))
  assert.equal(made('flat_buffers/lib/flat_buffers.dart'), 'int widthOf(int v) => v < 256 ? 1 : v < 65536 ? 2 : 4;\nint roomOf(int byteWidth) => <int>[0, 0x100, 0x10000, 0, 0x100000000][byteWidth];\nvoid add(Object value) {\n  if (value is int && value.abs() < 0x8000000000000000) {\n    addInt(value);\n  }\n}\n')
  // The store itself is for phones alone, so there is no app with it for browsers.
  assert.equal(again({ phone: null }).isRefused, true)
  assert.equal(stands(t).all.isRefused, false)
})

test('приложение, которое для браузера и не собрать, сделано для телефона, что бы в его коде ни говорилось о браузере', (t) => {
  const LIBRARIES = { dartdevc: { libraries: { js_interop: {} } }, vm_common: { libraries: { ffi: {}, io: {} } } }
  const mainWith = (more) => `import 'package:flutter/foundation.dart';\n${more}\nvoid main() => print(${more.startsWith('//') ? 1 : 'kIsWeb'});\n`
  const made = (main, more = {}, later = []) => {
    const { at, put, read } = folder(t, {
      'app/pubspec.yaml': 'name: app\nenvironment:\n  sdk: ">=3.9.0 <4.0.0"\n',
      'app/web/index.html': '<head><meta name="description" content="A new Flutter project."></head><body></body>',
      ...more,
      'sdk/bin/cache/dart-sdk/lib/libraries.json': JSON.stringify(LIBRARIES),
      'sdk/bin/cache/dart-sdk/lib/ffi/ffi.dart': 'library dart.ffi;\n',
      'sdk/packages/flutter/pubspec.yaml': 'name: flutter\n',
      'sdk/packages/flutter/lib/foundation.dart': 'const bool kIsWeb = true;\n',
      'app/.dart_tool/package_config.json': JSON.stringify({ configVersion: 2, packages: [{ name: 'flutter', rootUri: '../../sdk/packages/flutter', packageUri: 'lib/', languageVersion: '3.8' }, { name: 'app', rootUri: '../', packageUri: 'lib/', languageVersion: '3.9' }] }),
    })
    return [main, ...later].map((next) => {
      put({ 'app/lib/main.dart': mainWith(next) })
      const shadow = new Shadow({ root: at('app'), dir: at('copy'), sdk: at('sdk'), name: 'app', entry: 'lib/main.dart', scripts: [] })
      shadow.make({ takesArgs: false })
      assert.match(read('copy/web/index.html'), /A new Flutter project/)
      return shadow.stands.phone
    }).at(-1)
  }
  assert.equal(made(''), null)
  assert.equal(made('', {}, ["import 'dart:html';"]), null)
  assert.equal(made("import 'store.dart';", { 'app/lib/store.dart': "import 'dart:ffi';\n" }), 'android')
  assert.equal(made("import 'store.dart';", { 'app/lib/store.dart': '// An id that somebody has written by a program.\nconst int id = -1234567890123456789;\n' }), 'android')
  // One for phones stays one, until more than that question is there for browsers.
  assert.equal(made('// A beginning.'), 'android')
  assert.equal(made('// A beginning.', {}, ['']), 'android')
  assert.equal(made('// A beginning.', {}, ['', "import 'dart:html';"]), null)
  // A browser takes another file here, or has the number.
  assert.equal(made("import 'store.dart' if (dart.library.js_interop) 'page.dart';", { 'app/lib/store.dart': "import 'dart:ffi';\n", 'app/lib/page.dart': '' }), null)
  assert.equal(made("import 'store.dart';", { 'app/lib/store.dart': 'const int mask = 0x8000000000000000;\n' }), null)
})

test('плагины прошлых лет находят то, чем они кладут на экран карту или страницу, в новой библиотеке Flutter', () => {
  const asks = (at) => `void show() => ${at}platformViewRegistry.registerViewFactory('map', (int id) => make());\n`
  const moved = (word, as = '') => ` ${word} 'dart:ui_web'${as} show platformViewRegistry;`
  assert.equal(withViews(`import 'dart:ui' as ui;\n${asks('ui.')}`), `import 'dart:ui' as ui;${moved('import', ' as ui')}\n${asks('ui.')}`)
  assert.equal(withViews(`import "dart:ui";\n${asks('')}`), `import "dart:ui";${moved('import')}\n${asks('')}`)
  // Some of them had a file that gives the whole library on, or another one on a phone.
  assert.equal(withViews("export 'dart:ui';\n"), `export 'dart:ui';${moved('export')}\n`)
  for (const same of ["import 'dart:ui' as ui;\nfinal a = ui.Color(1);\n", "export 'dart:ui' show Color;\n", `import 'dart:ui' as ui;\nimport 'dart:ui_web' as web;\n${asks('web.')}`, `import 'dart:ui' as ui;\nclass platformViewRegistry {}\n`]) assert.equal(withViews(same), same)
})

test('на страницу попадает то, что плагин просит туда вставить', (t) => {
  const pdf = {
    'pdfx/pubspec.yaml': 'name: pdfx\nflutter:\n  plugin:\n    platforms:\n      ios:\n        pluginClass: Pdf\n      web:\n        pluginClass: PdfxWeb\n        fileName: pdfx.dart\n',
    'pdfx/lib/pdfx.dart': 'class PdfxWeb {}\n',
    'pdfx/bin/install_web.dart': "const String findString = '<body>';\nconst String _template = \"\"\"$findString\n  <script src='https://pdf.example/pdf.js'></script>\"\"\";\n",
  }
  assert.equal(stands(t, pdf, { phone: 'ios', others: ['pdfx'] }).all.tags, "\n  <script src='https://pdf.example/pdf.js'></script>")
  // An app that is for browsers too has them there already.
  assert.equal(stands(t, pdf, { others: ['pdfx'] }).all.tags, '')
  assert.equal(stands(t, {}, { phone: 'ios' }).all.tags, '')
})

test('библиотека телефона становится пакетом рядом с остальными', (t) => {
  const { all, to, read } = stands(t, {
    'app/lib/main.dart': "import 'package:bridge/bridge.dart';\nvoid main() {}\n",
    'bridge/lib/bridge.dart': "import 'dart:ffi';\nexternal Pointer<Void> open();\n",
    'sdk/bin/cache/dart-sdk/lib/ffi/ffi.dart': 'library dart.ffi;\nabstract final class NativeType {}\nfinal class Pointer<T extends NativeType> extends NativeType {\n  external int get address;\n}\n',
    'sdk/bin/cache/dart-sdk/lib/ffi/native.cc': 'x',
  })
  assert.deepEqual([...all.put().keys()].sort(), ['bridge', 'tasweer_ffi'])
  assert.match(read('copy/.dart_tool/tasweer/bridge/lib/bridge.dart'), /^import 'package:tasweer_ffi\/ffi\.dart';\nPointer<Void> open\(\) => throw/)
  assert.match(read('copy/.dart_tool/tasweer/tasweer_ffi/lib/ffi.dart'), /int get address => _at;/)
  assert.deepEqual(fs.readdirSync(path.join(to, 'tasweer_ffi/lib')).sort(), ['ffi.dart', 'native.dart', 'structs.dart'])
  // It calls nothing that there is an engine for.
  assert.deepEqual(all.engines, [])
  all.learn('.dart_tool/tasweer/tasweer_ffi/lib/ffi.dart:2:1: Error: x\n.dart_tool/tasweer/bridge/lib/bridge.dart:2:1: Error: x')
  assert.equal(all.put().size, 0)
})

test('база drift берёт в приложении только для телефона ту часть, что написана для телефона', (t) => {
  const base = {
    'app/lib/main.dart': "import 'package:drift_flutter/drift_flutter.dart';\nvoid main() => open();\n",
    'drift_flutter/lib/drift_flutter.dart': "export 'src/connect.dart';\n",
    'drift_flutter/lib/src/connect.dart': "import 'none.dart'\n    if (dart.library.js_interop) 'web.dart'\n    if (dart.library.ffi) 'native.dart';\nvoid open() => connect();\n",
    'drift_flutter/lib/src/none.dart': '', 'drift_flutter/lib/src/web.dart': 'void connect() {}\n',
    'drift_flutter/lib/src/native.dart': "import 'dart:ffi';\nimport 'dart:isolate';\nimport 'package:sqlite3/sqlite3.dart';\nvoid connect() => sqlite3_open_v2();\n",
    'sqlite3/lib/sqlite3.dart': "import 'dart:ffi';\nconst hasNativeInts = !identical(0.0, 0);\n@Native<Int Function()>()\nexternal int sqlite3_open_v2();\n",
    'sdk/bin/cache/dart-sdk/lib/ffi/ffi.dart': 'library dart.ffi;\nabstract final class NativeType {}\n',
    'sdk/bin/cache/dart-sdk/lib/libraries.json': JSON.stringify({ dartdevc: { libraries: { io: { supported: false }, js_interop: {} } }, vm_common: { libraries: { io: {}, ffi: {}, isolate: {} } } }),
  }
  const others = ['drift_flutter', 'sqlite3']
  const { all, read } = stands(t, base, { phone: 'ios', others })
  assert.deepEqual([...all.put().keys()].sort(), ['drift_flutter', 'sqlite3', 'store', 'tasweer_ffi'])
  assert.match(read('copy/.dart_tool/tasweer/drift_flutter/lib/src/connect.dart'), /^import 'native\.dart';\n/)
  assert.match(read('copy/.dart_tool/tasweer/sqlite3/lib/sqlite3.dart'), /^const hasNativeInts = !\(1 > 2\);\nfinal _sqlite3_open_v2\$ = tasweerFound<Int Function\(\)>\('sqlite3_open_v2'\); @Native/m)
  assert.deepEqual(all.engines, ['sqlite'])
  // One that is made for browsers too has a database there already.
  const web = stands(t, base, { others }).all
  assert.equal(web.put().size, 0)
  assert.deepEqual(web.engines, [])
})

test('Firebase получает настройки проекта, а уведомления в редакторе молчат', (t) => {
  const core = "class FirebaseCoreWeb {\n  Future<FirebaseAppPlatform> initializeApp({String? name, FirebaseOptions? options}) async {\n    await _init();\n    return app;\n  }\n}\n"
  const chat = "class FirebaseMessagingWeb {\n  Future<String?> getToken({String? vapidKey}) async {\n    return _js.getToken();\n  }\n  Future<NotificationSettings> requestPermission({bool alert = true}) async {\n    return _js.ask();\n  }\n}\n"
  const { root, put, at, read } = folder(t, { ...PROJECT, 'app/lib/main.dart': "import 'package:firebase_core_web/a.dart';\nimport 'package:firebase_messaging_web/a.dart';\n", 'core/lib/a.dart': core, 'chat/lib/a.dart': chat })
  const config = configOf(root)
  for (const [name, dir] of [['firebase_core_web', 'core'], ['firebase_messaging_web', 'chat']]) config.packages.push({ name, rootUri: pathToFileURL(at(dir)).href, packageUri: 'lib/', languageVersion: '3.8' })
  put({ 'app/.dart_tool/package_config.json': JSON.stringify(config) })
  const made = (firebase) => new Stands(at('copy'), { packages: packagesOf(at('app')), start: at('app/lib/main.dart'), own: 'app', firebase }).put()
  assert.deepEqual([...made({ options: { apiKey: "a'$b", appId: '1:12:ios:cc' }, isOnlyThere: true }).keys()].sort(), ['firebase_core_web', 'firebase_messaging_web'])
  assert.match(read('copy/firebase_core_web/lib/a.dart'), /async \{\n {4}options \?\?= name == null \|\| name == defaultFirebaseAppName \? const FirebaseOptions\(apiKey: "a'\\\$b", appId: "1:12:ios:cc"\) : null;\n {4}await _init/)
  assert.match(read('copy/firebase_messaging_web/lib/a.dart'), /getToken\(\{String\? vapidKey\}\) async \{ return null; \}[^]*requestPermission\(\{bool alert = true\}\) async \{ return utils\.getNotificationSettings\('granted'\); \}/)
  // An app that has a Firebase for browsers does all of it by itself.
  assert.equal(made({ options: null, isOnlyThere: false }).size, 0)
})

test('в приложении только для телефона запросы уходят так, как с телефона', (t) => {
  const dio = {
    'dio/lib/dio.dart': "import 'src/none.dart'\n    // Nobody else has it.\n    if (dart.library.js_interop) 'src/browser.dart'\n    if (dart.library.io) 'src/io.dart' as impl;\nimport 'compute_io.dart'\n    if (dart.library.js_interop) 'compute_web.dart' as other;\nimport 'package:flutter/foundation.dart' show kIsWeb;\nconst isWeb = bool.fromEnvironment('dart.library.js_interop') || identical(0, 0.0);\nfinal kind = kIsWeb ? 1 : impl.kind;\n",
    'dio/lib/src/none.dart': '', 'dio/lib/src/browser.dart': 'const kind = 2;\n', 'dio/lib/src/io.dart': "import 'dart:io';\nconst kind = 3;\n",
    'dio/lib/compute_io.dart': "import 'dart:isolate';\n", 'dio/lib/compute_web.dart': '',
  }
  const LIBRARIES = { dartdevc: { libraries: { io: { supported: false }, js_interop: {} } }, vm_common: { libraries: { io: {} } } }
  const { root, put, at, read } = folder(t, { ...PROJECT, ...dio, 'app/lib/main.dart': "import 'package:dio/dio.dart';\n", 'sdk/bin/cache/dart-sdk/lib/libraries.json': JSON.stringify(LIBRARIES) })
  const config = configOf(root)
  config.packages.push({ name: 'dio', rootUri: pathToFileURL(at('dio')).href, packageUri: 'lib/', languageVersion: '3.8' })
  put({ 'app/.dart_tool/package_config.json': JSON.stringify(config) })
  const made = (phone) => new Stands(at('copy'), { packages: packagesOf(at('app')), start: at('app/lib/main.dart'), own: 'app', phone, firebase: { options: null, isOnlyThere: true } })
  const all = made('ios')
  assert.deepEqual([...all.put().keys()], ['store', 'dio'])
  // What needs another thread stays as it is in a browser.
  assert.equal(read('copy/dio/lib/dio.dart'), "import 'src/io.dart' as impl;\nimport 'compute_io.dart'\n    if (dart.library.js_interop) 'compute_web.dart' as other;\nimport 'package:flutter/foundation.dart' show kIsWeb;\nconst isWeb = (1 > 2) || (1 > 2);\nfinal kind = (1 > 2) ? 1 : impl.kind;\n")
  // Some version of it may not go with that, and then it is the way it is for all browsers.
  assert.equal(all.learn(`${at('dio/lib/src/io.dart')}:2:1: Error: Type 'X' not found.`), true)
  assert.deepEqual([...all.put().keys()], ['store'])
  assert.equal(made(null).put().size, 0)
})

test('копия для запуска берёт эти пакеты, и её собственный код не зависит от возраста проекта', async (t) => {
  const { root, put } = await shop({ 'pubspec.yaml': 'name: shop\nenvironment:\n  sdk: ">=3.0.0 <4.0.0"\n' })
  const { root: other } = folder(t, { ...PROJECT, 'sdk/bin/cache/dart-sdk/lib/ffi/ffi.dart': 'library dart.ffi;\n' })
  const file = path.join(root, '.dart_tool/package_config.json')
  const config = JSON.parse(fs.readFileSync(file, 'utf8'))
  const [store] = configOf(other).packages.filter((one) => one.name === 'store')
  put('.dart_tool/package_config.json', JSON.stringify({ ...config, packages: [...config.packages.filter((one) => one.name !== 'store'), store] }))
  put('lib/main.dart', "import 'package:store/store.dart';\nvoid main() => Store.open();\n")
  const dir = path.join(root, '.tasweer/flutter')
  const shadow = new Shadow({ root, dir, sdk: path.join(root, 'sdk'), name: 'shop', entry: 'lib/main.dart', scripts: [] })
  shadow.make({ takesArgs: false })
  const { packages } = JSON.parse(fs.readFileSync(path.join(dir, '.dart_tool/package_config.json'), 'utf8'))
  assert.equal(packages.find((one) => one.name === 'store').rootUri, pathToFileURL(path.join(dir, '.dart_tool/tasweer/store')).href)
  for (const name of ['main', 'bridge', 'phone', 'line', 'place', 'version']) assert.match(fs.readFileSync(path.join(dir, `lib/tasweer_bridge/${name}.dart`), 'utf8'), /^\/\/ @dart=3\.8\n/, name)
  const start = () => fs.readFileSync(path.join(dir, 'lib/tasweer_bridge/main.dart'), 'utf8')
  assert.match(start(), /^Future<void> main\(\) async \{\n {2}await unpack\(\);\n {2}standIn/m)
  // The app does not wait for the engine that it calls, so that one is there first.
  put('.dart_tool/package_config.json', JSON.stringify({ ...config, flutterRoot: configOf(other).flutterRoot, packages: [...config.packages.filter((one) => one.name !== 'store'), store] }))
  put('lib/main.dart', "import 'dart:ffi';\nfinal open = library.lookupFunction<Int Function(), int Function()>('sqlite3_open_v2');\nvoid main() => open();\n")
  new Shadow({ root, dir, sdk: path.join(root, 'sdk'), name: 'shop', entry: 'lib/main.dart', scripts: [] }).make({ takesArgs: false })
  assert.match(start(), /^import 'bases\.dart';\nimport 'bridge\.dart';\n[^]*^Future<void> main\(\) async \{\n {2}await unpack\(\);\n {2}await haveMachine\(<String>\[\]\);\n {2}standIn/m)
})
