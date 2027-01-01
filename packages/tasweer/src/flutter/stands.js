// What stands in the place of some packages while the app runs here. Only what the app takes from them in a browser is looked at, and what
// has to be other gets a file of its own: the rest of the package are links to where it has been.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { hasLong, shortened, withViews } from './browser.js'
import { FFI, ffiOf, isNative, shapesIn, structsOf, withNative } from './ffi.js'
import { Plugins } from './plugins.js'
import { quieted, tried } from './quiet.js'

const dartIn = (sdk) => path.join(sdk, 'bin', 'cache', 'dart-sdk', 'lib')
/** Libraries that are for phones and computers alone, and those that are for browsers. */
const NOT_THERE = new Set(['io', 'ffi', 'isolate', 'cli', 'mirrors', 'nativewrappers'])
const ONLY_THERE = /^(js(_\w+)?|html|indexed_db|svg|web_\w+)$/
/** Which libraries of Dart code is told to have, in a browser and on a phone: `import 'a.dart' if (dart.library.io) 'b.dart'`. */
function librariesOf(sdk) {
  const file = path.join(dartIn(sdk), 'libraries.json')
  if (!fs.existsSync(file)) return { browser: (name) => !NOT_THERE.has(name), phone: (name) => !ONLY_THERE.test(name) }
  const all = JSON.parse(fs.readFileSync(file, 'utf8'))
  const has = (name) => (library) => {
    const about = all[name]?.libraries[library]
    return Boolean(about) && about.supported !== false && about.support_conditional_import !== false
  }
  return { browser: has('dartdevc'), phone: has('vm_common') }
}
const NEXT = /^[ \t]*(?:import|export|part)\s+(?!of\b)(['"])(.+?)\1((?:(?:\s|\/\/[^\n]*\n)*if\s*\([^)]*\)\s*(['"]).+?\4)*)/gm
const CASE = /if\s*\(\s*dart\.library\.(\w+)\s*(?:==\s*(['"])true\2\s*)?\)\s*(['"])(.+?)\3/g

/** What a browser has nothing for, whatever stands in the place of a phone here. */
const FOR_PHONES = /^[ \t]*import\s+(['"])dart:(ffi|isolate)\1/m
/** How code finds out where it is when it runs. */
const IN_BROWSER = /\bbool\.(?:from|has)Environment\(\s*(['"])dart\.library\.(?:js\w*|html)\1[^)]*\)|\bidentical\((?:0, ?0\.0|0\.0, ?0|1, ?1\.0|1\.0, ?1)\)/g
/** A no that Dart works out only once the code has been read. After a plain `false` it takes what follows for code that is never reached, and does not learn there that a value is not null. */
const NO = '(1 > 2)'
/** The same code for one that takes itself to be on a phone. */
export function forPhone(code) {
  const text = code.replace(IN_BROWSER, NO)
  if (/\bkIsWeb\s*=(?!=)|\bget\s+kIsWeb\b/.test(text)) return text
  return text.replace(/^(?:import|export)\b[^;]*;|\$kIsWeb\b|(?:\b[A-Za-z_]\w*\s*\.\s*)?\bkIsWeb\b/gm, (one) => {
    if (one === '$kIsWeb') return `\${${NO}}`
    return /^(?:im|ex)port\b/.test(one) ? one : NO
  })
}

/**
 * The files that an app is made of in a browser, without those of Flutter itself: from its first one on, and from the parts of its plugins.
 * @param {(file: string) => string | null} read the files of the app itself, with its drafts
 * @param {(name: string) => boolean} isAsThere which packages are to have what they have on a phone
 * @param {Map<string, { file: string }>[]} parts of plugins by the names of their packages, each with the name of its file in those
 * @returns {{ files: Map<string, { name: string, text: string, code: string, next: string[], isForProcessors: boolean }>, parts: Map<string, string>[], isBehind(): boolean }} files by their places, each with the
 *   package that it is in, its own code and the one that it has here, those files that it asks for, and whether it asks for the library that no browser has. And the places of the parts. `isBehind`: by now the code of the app asks for something of a package that is not among these files
 */
function filesOf(start, own, packages, read, isAsThere, parts) {
  const { sdk, dirs, resolve } = packages
  const has = librariesOf(sdk)
  const isOfFlutter = (name) => isWithin(sdk, dirs.get(name).root)
  const files = new Map()
  const todo = []
  const take = (file, name) => {
    if (!files.has(file)) todo.push([file, name])
    files.set(file, files.get(file) ?? null)
    return file
  }
  /** The file that these words stand for in another one, with the package that it is in. */
  const placeOf = (uri, file, name) => {
    if (uri.startsWith('dart:')) return null
    if (uri.startsWith('/')) return [path.join(dirs.get(name).lib, decodeURIComponent(uri)), name]
    if (!uri.startsWith('package:')) return [path.resolve(path.dirname(file), decodeURIComponent(uri)), name]
    const from = uri.slice(8).split('/')[0]
    return dirs.has(from) && !isOfFlutter(from) ? [resolve(uri), from] : null
  }
  /** The one of several files that the code gets. */
  const chosen = (plain, cases, isThere) => [...cases.matchAll(CASE)].find(([, library]) => isThere(library))?.[4] ?? plain
  const wordsIn = (code) => [...code.matchAll(NEXT)].map(([, , plain, cases]) => chosen(plain, cases, has.browser))
  /** The places that a file asks for. */
  const askedBy = (code, file, name) => wordsIn(code).flatMap((uri) => {
    const place = placeOf(uri, file, name)
    return place ? [place] : []
  })
  const textOf = (file, name) => (name === own ? read(file) : null) ?? (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null)
  take(start, own)
  const places = parts.map((some) => new Map([...some].map(([name, { file }]) => [name, take(resolve(`package:${name}/${file}`), name)])))
  while (todo.length) {
    const [file, name] = todo.pop()
    const text = textOf(file, name)
    if (text === null) continue
    const code = !isAsThere(name) ? text : forPhone(text).replace(NEXT, (whole, quote, plain, cases) => {
      const other = chosen(plain, cases, has.phone)
      const [there] = placeOf(other, file, name) ?? []
      if (other === chosen(plain, cases, has.browser) || !there || !fs.existsSync(there) || (!ON_MACHINE.has(name) && FOR_PHONES.test(fs.readFileSync(there, 'utf8')))) return whole
      return whole.slice(0, whole.length - cases.length).replace(`${quote}${plain}${quote}`, () => `${quote}${other}${quote}`)
    })
    const next = askedBy(code, file, name).map((place) => take(...place))
    files.set(file, { name, text, code, next, isForProcessors: code.includes('dart:ffi') && wordsIn(code).includes('dart:ffi') })
  }
  for (const [file, about] of files) if (!about) files.delete(file)
  /** What the files of the app ask for, each as it was when somebody wanted to know that. */
  const known = new Map()
  const askedNow = (file) => {
    const text = textOf(file, own) ?? ''
    if (known.get(file)?.text !== text) known.set(file, { text, places: askedBy(text, file, own) })
    return known.get(file).places
  }
  const isBehind = () => {
    const reached = new Set([start])
    for (const file of reached) for (const [next, name] of askedNow(file)) {
      if (name === own) reached.add(next)
      else if (!files.has(next) && fs.existsSync(next)) return true
    }
    return false
  }
  return { files, parts: places, isBehind }
}
const isWithin = (dir, file) => file.startsWith(dir + path.sep)
/** All that some files bring along. */
function broughtBy(from, files) {
  const all = new Set(from)
  for (const file of all) for (const next of files.get(file)?.next ?? []) all.add(next)
  return all
}

/**
 * Packages that ask servers. What they use for that on a phone does its work here too, see app/line.dart, and an app counts on it: it lets a certificate of its own through, or adds to what the first words
 * of a web socket say. In an app that is only for phones they are the ones of a phone, and so are the plugins that have nothing here for a browser. Databases and logs lie among the files of the app, as
 * there, and what these packages have for browsers only refuses to open a file.
 */
const AS_THERE = new Set(['http', 'dio', 'dio_cookie_manager', 'cookie_jar', 'web_socket', 'web_socket_channel', 'socket_io_client', 'universal_io', 'grpc', 'sqflite_common', 'sembast', 'logger'])
/** Those that call a library for processors by themselves, and have an engine here for it: see ffi.js. They do their work on other threads too. */
const ON_MACHINE = new Set(['sqlite3', 'drift', 'drift_flutter', 'sqlite_async', 'sqflite_common_ffi', 'isar', 'isar_community', 'objectbox'])

/** Each thing that the compiler has found wrong begins with its place. Those in the code of the app itself, and not in what is added to it here. */
const ERRORS = /^(?=\S.*?\.dart:\d+:\d+: Error:)/m
const OWN_CODE = /^(?:org-dartlang-app:\/*)?lib[\\/](?!tasweer_bridge[\\/])/

/** What stands behind that library in the page, and by what code shows that it has use for it: the engines are those of app/native.js. */
const PART = new URL('./app/native.dart', import.meta.url)
const ENGINES = { sqlite: /\bsqlite3_open_v2\b/, isar: /\bisar_instance_create\b/, objectbox: /\bobx_store_open\b/ }

const written = (text) => JSON.stringify(text).replaceAll('$', '\\$')
/** What a phone says of the place that it is in, for a plugin that asks in a language of its own. */
const placesOf = (home, { name, country, latitude, longitude }) => {
  const address = `async { return <Placemark>[Placemark(${Object.entries({ name, locality: name, administrativeArea: name, isoCountryCode: country, country }).map(([key, value]) => `${key}: ${written(value)}`).join(', ')})]; }`
  return {
    own: {
      [home]: {
        placemarkFromCoordinates: address,
        placemarkFromAddress: address,
        locationFromAddress: `async { return <Location>[Location(latitude: ${latitude}, longitude: ${longitude}, timestamp: DateTime.now())]; }`,
        isPresent: 'async { return true; }',
      },
    },
  }
}
const silent = (names) => Object.fromEntries(names.split(' ').map((name) => [name, null]))
const CHROME = 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
const ISAR = {
  swaps: [
    // On a phone each thread has databases of its own, and one may open there what another has open.
    [/^import 'dart:developer';$/m, "$& import 'dart:isolate' show Isolate;"],
    [/\bstatic final Map<String, Isar> _instances = <String, Isar>\{\};/, 'static final Expando<Map<String, Isar>> _instancesOf = Expando<Map<String, Isar>>(); static Map<String, Isar> get _instances => _instancesOf[Isolate.current] ??= <String, Isar>{};'],
    // In a page a list of what lies in the memory has all of that for its buffer, and on a phone no more than itself.
    [/\.asTypedList\(maxBufferSize\)\.buffer;/, '.asTypedList(maxBufferSize);'],
    [/\bbuffer\.asUint8List\(writtenBytes\)/, 'Uint8List.sublistView(buffer, writtenBytes)'],
    // Each number that has nothing behind its point is a whole one and a broken one there at once. So whether the database is asked for broken ones is told by the kind of the property.
    [/\bif \(firstVal is double\)/g, 'if (firstVal is double && _hasBroken(schema.property(index.properties.first.name).type))'],
    [/\bif \((val is int|lower is int && upper is int)\)(?= \{\s+if \(propertyId == null\))/g, 'if ($1 && !_isBroken)'],
    [/\bfinal filterPtr = alloc<Pointer<CFilter>>\(\);(?=\s+switch \(condition\.type\))/, '$& _isBroken = _hasBroken(property?.type);'],
    [/^Object _prepareValue\(/m, 'bool _isBroken = false; bool _hasBroken(IsarType? type) => const <IsarType>{IsarType.float, IsarType.double, IsarType.floatList, IsarType.doubleList}.contains(type); $&'],
  ],
}

const FLEXIBLE = {
  swaps: [
    // Shifting leaves a page with 32 bits of a number, and each whole number is one without a point there, however great it is.
    [/\bv >> (\d+) == 0\b/g, (_, bits) => `v < ${2 ** bits}`],
    [/\(1 << \(byteWidth \* 8\)\)/, '<int>[0, 0x100, 0x10000, 0, 0x100000000][byteWidth]'],
    [/\bvalue is int\)(?= \{\s*(?:\w+\.)?addInt\(value\))/, 'value is int && value.abs() < 0x8000000000000000)'],
  ],
}
const OBJECTBOX = {
  swaps: [
    ...FLEXIBLE.swaps,
    // Here too each thread has its own list of what it has open.
    [/\bfinal _openStoreDirectories = HashSet<String>\(\);/, 'final Expando<Set<String>> _openOf = Expando<Set<String>>(); Set<String> get _openStoreDirectories => _openOf[Isolate.current] ??= HashSet<String>();'],
    // The memory of the engine is another one each time that it grows. So an object is put together in that of Dart, and lent to the engine when that is asked to keep it. It is read from there too.
    [/(\bPointer<Void> get bufPtr\s*=>)[^;]*;/, '$1 _allocator._lend(_fbb.size());'],
    [/(\bclass Allocator extends fb\.Allocator \{)[^]*?\n\}/, `$1
  ByteData _built = ByteData(0);
  Pointer<Uint8>? _ptr;
  int _room = 0;
  int get _capacity => _built.lengthInBytes;
  Pointer<Void> _lend(int size) {
    if (_room < size) {
      freeAll();
      _ptr = malloc<Uint8>(_room = _capacity);
    }
    _ptr!.asTypedList(size).setAll(0, Uint8List.sublistView(_built, _capacity - size));
    return _ptr!.cast<Void>();
  }

  @override
  ByteData allocate(int size) {
    _ptr ??= malloc<Uint8>(_room = size);
    return _built = ByteData(size);
  }

  @override
  void deallocate(ByteData data) {}

  void freeAll() {
    if (_ptr != null) malloc.free(_ptr!);
    _ptr = null;
    _room = 0;
  }
}`],
    [/\bdata\.asTypedList\(size\)(?=;\s*final byteData\b)/, 'Uint8List.fromList($&)'],
    // A thread that looks for objects tells where they lie, and waits with what it has found until they have been read. Here nothing waits, so they go along with what it says.
    [/\bdataPtrBatch = List<int>\.filled\(maxBatchSize, 0\)/, 'dataPtrBatch = List<Uint8List>.filled(maxBatchSize, Uint8List(0))'],
    [/\bdataPtrBatch\[batchSize\] = data\.address;/, 'dataPtrBatch[batchSize] = Uint8List.fromList(data.asTypedList(size));'],
    [/\bdataPtrBatch\.fillRange\(0, dataPtrBatch\.length, 0\);/, ''],
    [/\b_StreamIsolateMessage\(dataPtrBatch, sizeBatch\)/g, '_StreamIsolateMessage(List<Uint8List>.of(dataPtrBatch), List<int>.of(sizeBatch))'],
    [/\bfinal List<int> dataPtrAddresses;/, 'final List<Uint8List> dataPtrAddresses;'],
    [/\bobjectFromData\(\s*_store, Pointer\.fromAddress\(dataPtrAddress\), size\)/, 'objectFromFB(_store, ByteData.sublistView(dataPtrAddress))'],
  ],
}
/**
 * What some packages need beside that, by their names. `swaps` are words for others, and `own` is what the functions of a class do here, null for nothing. `isOnlyThere` says that the Firebase of the app is
 * for phones alone, and `phone` that all of it is.
 * @type {Record<string, (about: { options: Record<string, string> | null, isOnlyThere: boolean, phone: 'ios' | 'android' | null, town: ReturnType<typeof import('./town.js').townOf> }) => { swaps?: [RegExp, string | ((...found: string[]) => string)][], own?: Record<string, Record<string, string | null>> } | false | null>}
 */
const MORE = {
  // A phone reads by itself where the Firebase of the app is.
  firebase_core_web: ({ options }) => options && {
    swaps: [[/\binitializeApp\(\{[^}]*\bFirebaseOptions\? options\b[^}]*\}\) async \{/, (head) => `${head}\n    options ??= name == null || name == defaultFirebaseAppName ? const FirebaseOptions(${Object.entries(options).map(([key, value]) => `${key}: ${written(value)}`).join(', ')}) : null;`]],
  },
  firebase_crashlytics_platform_interface: () => ({ swaps: [[/pluginConstants\['isCrashlyticsCollectionEnabled'\]/g, "(pluginConstants['isCrashlyticsCollectionEnabled'] ?? false)"]] }),
  // A browser would ask the person whether it may show messages, and there is nobody to send them. The app goes on as with the yes of a person.
  firebase_messaging_web: ({ isOnlyThere }) => isOnlyThere && {
    own: {
      FirebaseMessagingWeb: {
        ...silent('getToken deleteToken register unregister onRegistered onUnregistered'),
        ...Object.fromEntries(['requestPermission', 'getNotificationSettings'].map((name) => [name, "async { return utils.getNotificationSettings('granted'); }"])),
      },
    },
  },
  firebase_messaging_platform_interface: () => ({
    own: {
      MethodChannelFirebaseMessaging: {
        ...silent('_APNSTokenCheck'),
        ...Object.fromEntries(['requestPermission', 'getNotificationSettings'].map((name) => [name, 'async { return defaultNotificationSettings; }'])),
      },
    },
  }),
  // What a person does here is not to be counted as that of somebody who uses the app.
  firebase_analytics_web: ({ isOnlyThere }) => isOnlyThere && { own: { FirebaseAnalyticsWeb: silent('logEvent setConsent setAnalyticsCollectionEnabled setUserId setUserProperty setUserProperties') } },
  google_mobile_ads: () => ({ own: { AdInstanceManager: { initialize: 'async { return InitializationStatus(const {}); }' } } }),
  // A phone lets a person sign in this way.
  google_sign_in_platform_interface: () => ({ own: { GoogleSignInPlatform: { supportsAuthenticate: '{ return true; }' } } }),
  // Android closes an app that waits for a picture when it is short of memory, and gives the picture back this way. Nothing has been lost here.
  image_picker_platform_interface: () => ({ own: { ImagePickerPlatform: { retrieveLostData: 'async { return LostData.empty(); }', getLostData: 'async { return LostDataResponse.empty(); }' } } }),
  // Where a film or a document lies on the phone is known to phone.js and phone.dart, and code for a browser may ask for it by that.
  video_player_web: () => ({ swaps: [[/(case DataSourceType\.file:)\s*return Future<int>\.error\([^;]*;/, '$1\n        uri = dataSource.uri!;\n        break;']] }),
  flutter_pdfview_rust: () => ({ swaps: [[/\bif \((?=!schemes\.contains\(Uri\.tryParse\(filePath\)\?\.scheme\)\) \{)/, "if (!filePath.startsWith('/') && "]] }),
  pdfx: () => ({
    swaps: [[/\bassert\(\s*checkPdfjsLibInstallation\(\),[^;]*;/, ''], [/^(?=import 'dart:async';[^]*\bclass PdfxWeb\b)/, "import 'dart:io' show File; "]],
    own: { PdfxWeb: { openFile: 'async { return openData(File(filePath).readAsBytes(), password: password); }' } },
  }),
  // Calls over these need a script of their maker on the page, and an app for phones has none. Here it comes into the call, nobody else does, and what it shows is drawn as a camera.
  agora_rtc_engine: ({ phone }) => phone && {
    swaps: [[/\bif \(kIsWeb\)(?=\s*\{\s*return HtmlElementView\()/, `if (${NO})`]],
    own: { GlobalVideoViewControllerWeb: { setupVideoView: 'async {}' } },
  },
  iris_method_channel: ({ phone }) => phone && {
    own: {
      IrisMethodChannelInternalWeb: {
        initilize: 'async { _irisEventHandlerHandle = const IrisEventHandlerHandle(0); return InitilizationResultWeb(); }',
        dispose: 'async {}',
        _executeMethodCall: `async {
    if (RegExp('_joinChannel').hasMatch(methodCall.funcName)) {
      String told(String what) => RegExp('"$what":"?([^",}]*)').firstMatch(methodCall.params)?[1] ?? '';
      final String said = '{"connection":{"channelId":"\${told('channelId')}","localUid":\${int.tryParse(told('uid')) ?? 0}},"elapsed":0}';
      for (final String name in <String>['Ex', '_263e4cd']) Timer.run(() => _irisEventMessageListener?.call(IrisEventMessage('RtcEngineEventHandler_onJoinChannelSuccess$name', said, const [])));
    }
    return CallApiResult(irisReturnCode: 0, data: <String, dynamic>{'result': 0});
  }`,
      },
    },
  },
  // Code that knows that it runs in a browser asks for this one.
  device_info_plus: ({ phone }) => phone && {
    own: { DeviceInfoPlugin: { webBrowserInfo: `async { return WebBrowserInfo.fromMap(<String, dynamic>{'vendor': 'Google Inc.', 'maxTouchPoints': 5, 'userAgent': '${CHROME}'}); }` } },
  },
  // In a browser it would put the address of the page before the places of files.
  path: ({ phone }) => phone && { swaps: [[/\bUri\.base\b(?!\])/g, "Uri.parse('file:///')"]] },
  geocoding_android: ({ town }) => placesOf('GeocodingAndroid', town),
  geocoding_darwin: ({ town }) => placesOf('GeocodingDarwin', town),
  nfc_manager: () => ({ own: { HostApiPigeon: Object.fromEntries(['nfcAdapterIsEnabled', 'tagSessionReadingAvailable'].map((name) => [name, 'async { return true; }'])) } }),
  firebase_app_check_web: ({ isOnlyThere }) => isOnlyThere && { own: { FirebaseAppCheckWeb: silent('activate getToken getLimitedUseToken setTokenAutoRefreshEnabled onTokenChange') } },
  isar: ({ phone }) => phone && ISAR,
  isar_community: ({ phone }) => phone && ISAR,
  objectbox: ({ phone }) => phone && OBJECTBOX,
  flat_buffers: ({ phone }) => phone && FLEXIBLE,
}

/** The part of a plugin for browsers that does nothing. */
const BEGINS = 'static void registerWith(Object registrar) {}'
const silentPart = (made) => `class ${made} {\n  ${BEGINS}\n}\n`

/** A folder like another one, with files of its own among links to what is in that. */
function mirror(from, to, files) {
  fs.mkdirSync(to, { recursive: true })
  const names = fs.readdirSync(from)
  for (const name of fs.readdirSync(to)) if (!names.includes(name)) fs.rmSync(path.join(to, name), { recursive: true, force: true })
  for (const name of names) {
    const [was, at] = [path.join(from, name), path.join(to, name)]
    const inside = new Map([...files].filter(([file]) => file.startsWith(`${name}/`)).map(([file, code]) => [file.slice(name.length + 1), code]))
    const isLink = fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() ?? false
    if (inside.size || files.has(name)) {
      if (isLink) fs.unlinkSync(at)
      if (inside.size) mirror(was, at, inside)
      else put(at, files.get(name))
    } else if (!isLink || fs.readlinkSync(at) !== was) {
      fs.rmSync(at, { recursive: true, force: true })
      fs.symlinkSync(was, at)
    }
  }
}
function put(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
}

export class Stands {
  /**
   * @param {string} dir the folder that they get theirs in
   * @param {{ packages: ReturnType<typeof import('./packages.js').packagesOf>, start: string, own: string, read?(file: string): string | null, phone?: 'ios' | 'android' | null, begun?: Map<string, { file: string, made: string }> | null, town: ReturnType<typeof import('./town.js').townOf>, firebase: { options: Record<string, string> | null, isOnlyThere: boolean } }} about
   *   `start` is the first file of the app, `own` the package of it, and `read` gives its files with their drafts. `phone`: the app is for such ones, and nobody has ever built it for a browser.
   *   `begun`: the parts of plugins for browsers that the tool has begun the app with, when it runs already
   */
  constructor(dir, about) {
    Object.assign(this, { phone: null, begun: null, read: () => null }, about, { dir })
    const { sdk, dirs } = this.packages
    this.plugins = new Plugins(dirs, { phone: this.phone, skip: (name) => name === this.own || isWithin(sdk, dirs.get(name).root) })
    /** Packages that stay as they are. */
    this.plain = new Set()
    /** Plugins that go without their part for browsers, by the packages of those. */
    this.mute = new Set(this.plugins.apart)
    /** Those that go without their part for phones as well. */
    this.gone = new Set()
    /** Packages in which more is other than how a part begins and long numbers. */
    this.changed = new Set()
    const { of, ...learned } = this.#notes()
    if (of === this.#mark()) for (const [what, names] of Object.entries(learned)) for (const name of names) this[what].add(name)
  }

  /** What an app has taught when it was made the last time. That goes on being true for the same packages, and it does not have to be made in vain again at every start. */
  #notes() {
    try {
      return JSON.parse(fs.readFileSync(`${this.dir}.json`, 'utf8'))
    } catch {
      return {}
    }
  }
  #note() {
    const [plain, mute, gone] = [this.plain, this.mute, this.gone].map((names) => [...names].filter((name) => !this.packages.dirs.get(name)?.isNear))
    put(`${this.dir}.json`, JSON.stringify({ of: this.#mark(), plain, mute, gone }, null, 2))
  }
  /** The very same packages, the same Flutter, and the same code of what stands in their place. */
  #mark() {
    const { phone, packages: { dirs, version } } = this
    const own = ['browser', 'ffi', 'plugins', 'quiet', 'stands'].map((name) => fs.readFileSync(new URL(`./${name}.js`, import.meta.url), 'utf8'))
    return createHash('sha256').update(JSON.stringify([phone, version, [...dirs].map(([name, { root }]) => [name, root]), own])).digest('hex')
  }

  /** What the app begins with instead of parts for browsers. @returns {Map<string, { file: string, made: string }>} the class that begins each and the file with it, by the names of the packages */
  get there() {
    return new Map([...this.plugins.there((name) => this.mute.has(name))].filter(([name]) => !this.gone.has(name)))
  }

  get hasPages() {
    return this.plugins.hasPages
  }

  /** Parts for browsers that have come since the app runs. The tool writes down only once which ones there are, so the app has to begin these by itself. */
  get late() {
    const { begun, mute, plugins: { web } } = this
    return new Map(begun ? [...web].filter(([name]) => !begun.has(name) && !mute.has(name)) : [])
  }
  /** The plugins whose parts have been there when the app began, and that are gone now. The tool goes on asking for them. */
  get left() {
    return [...(this.begun ?? [])].filter(([name]) => !this.packages.dirs.has(name))
  }

  /** What the app has taught of packages that are still the same goes on being true. */
  after({ plain, mute, gone, packages: { dirs } }) {
    const isSame = (name) => this.packages.dirs.get(name)?.root === dirs.get(name)?.root
    for (const [names, known] of [[this.plain, plain], [this.mute, [...mute].filter((name) => this.plugins.web.has(name))], [this.gone, gone]]) for (const name of known) if (isSame(name)) names.add(name)
    return this
  }

  /** The app may ask for more of the packages by now. */
  again() {
    this.whole = this.known = this.lists = null
  }
  /** What was in a file, by its whole place, when the app has been made of it. Null for one that is no part of the app. */
  textOf(file) {
    return this.whole.files.get(file)?.text ?? null
  }
  /** Whether the app asks for something of its packages by now that nobody has looked at yet. */
  get isBehind() {
    return !this.whole || this.whole.isBehind()
  }
  /** The packages beside the project that the app takes something from. What is in them may change as its own code does. */
  get near() {
    const { dirs } = this.packages
    return [...new Set([...this.whole.files.values()].map(({ name }) => name))].filter((name) => name !== this.own && dirs.get(name).isNear).map((name) => dirs.get(name).lib)
  }

  /** Those of `mute` that would not go with the rest of the packages. */
  get unbuilt() {
    const { apart } = this.plugins
    return [...this.mute].filter((name) => !apart.includes(name))
  }

  /** What has to be on the page for a part of a plugin. A person would put it there, and the package has it written down for them. */
  get tags() {
    if (!this.phone || !this.plugins.web.has('pdfx')) return ''
    const file = path.join(this.packages.dirs.get('pdfx').root, 'bin', 'install_web.dart')
    return (fs.existsSync(file) && /"""\$findString([^]*?)"""/.exec(fs.readFileSync(file, 'utf8'))?.[1]) || ''
  }

  /** How the code of a package changes. */
  #how(name) {
    this.known ??= new Map()
    if (!this.known.has(name)) {
      const { own = {}, swaps = [] } = MORE[name]?.({ ...this.firebase, town: this.town, phone: this.phone }) || {}
      const { made } = this.plugins.web.get(name) ?? {}
      // An app that is also for browsers is to stop where it would.
      const registerWith = this.mute.has(name) ? null : tried
      const begins = made && (this.phone || !registerWith) ? { made, how: { own: { [made]: { registerWith } } } } : null
      this.known.set(name, { swaps, begins, how: { isPlugin: /_(platform_interface|web)$/.test(name) || this.plugins.all.has(name), enums: this.#enums(), own } })
    }
    return this.known.get(name)
  }

  #other(name, code, native) {
    const { swaps, begins, how } = this.#how(name)
    const quiet = quieted(swaps.reduce((text, [what, by]) => text.replace(what, by), withViews(code)), how)
    const next = native ? withNative(quiet) : quiet
    if (next !== code) this.changed.add(name)
    return begins && next.includes(begins.made) ? quieted(next, begins.how) : next
  }

  /** Names that are lists of what something can be, and nothing else anywhere. */
  #enums() {
    if (this.lists) return this.lists
    this.lists = new Set()
    const others = new Set()
    for (const { code } of this.whole.files.values()) for (const [, kind, name] of code.matchAll(/^\s*(?:(enum)|(?:(?:abstract|base|final|interface|sealed|mixin)\s+)*class|mixin|typedef|extension\s+type)\s+(?:const\s+)?(\w+)/gm)) (kind ? this.lists : others).add(name)
    for (const name of others) this.lists.delete(name)
    return this.lists
  }

  /** Which packages are to have what they have on a phone. */
  #asThere() {
    const isAlone = this.plugins.alone((name) => this.mute.has(name))
    return (name) => Boolean(this.phone) && !this.plain.has(name) && (AS_THERE.has(name) || ON_MACHINE.has(name) || isAlone(name))
  }

  /** What the app is made of, without the parts that are left out. */
  #used() {
    this.whole ??= filesOf(this.start, this.own, this.packages, this.read, this.#asThere(), [this.plugins.web, this.there])
    const { files, parts: [web, there] } = this.whole
    const used = broughtBy([this.start, ...[...web].flatMap(([name, file]) => (this.mute.has(name) ? [] : file)), ...there.values()], files)
    return new Map([...files].filter(([file]) => used.has(file)))
  }

  /** Whether a browser would refuse the app as it is: something that it takes there is for processors, or has a number that no browser has. So nobody has ever made it for them, whatever else it says. */
  get isRefused() {
    return [...this.#used().values()].some(({ isForProcessors, code }) => isForProcessors || hasLong(code))
  }

  /** What others call a file of a package by. A part has no address of its own, and goes by that of its library. */
  #addressOf(file, used) {
    const { name } = used.get(file)
    let home = file
    while (/^part\s+of\b/m.test(used.get(home).code)) home = [...used].find(([, { next }]) => next.includes(home))[0]
    return `package:${name}/${path.relative(this.packages.dirs.get(name).lib, home).split(path.sep).join('/')}`
  }

  /**
   * Puts all of them in place.
   * @returns {Map<string, string>} the folders of the packages that are other now, by their names
   */
  put() {
    const { dir, plain, mute, own, packages: { dirs, sdk } } = this
    const other = new Map()
    const change = (name, file, code) => {
      if (!other.has(name)) other.set(name, new Map())
      other.get(name).set(path.relative(dirs.get(name).root, file).split(path.sep).join('/'), code)
    }
    const used = this.#used()
    const natives = new Map(plain.has(FFI) ? [] : [...used].filter(([, { code }]) => isNative(code)))
    this.engines = Object.keys(ENGINES).filter((one) => [...natives.values()].some(({ code }) => ENGINES[one].test(code)))
    const shapes = []
    for (const [file, { name, text, code }] of used) {
      if (name === own) continue
      if (code !== text) this.changed.add(name)
      const next = shortened(plain.has(name) ? code : this.#other(name, code, natives.has(file)))
      if (next !== text) change(name, file, next)
      const list = plain.has(name) || !natives.has(file) ? null : shapesIn(next)
      if (list) shapes.push({ uri: this.#addressOf(file, used), name: list })
    }
    for (const name of mute) {
      const { made } = this.plugins.web.get(name)
      const itself = new RegExp(`\\bclass\\s+${made}\\b[^{]*\\{`)
      // The plugin itself may speak of that part. Then all of it stays, and is only not told to begin.
      const [at, { code } = {}] = [...used].find(([, one]) => one.name === name && itself.test(one.code)) ?? []
      if (!at) change(name, this.whole.parts[0].get(name), silentPart(made))
      else if (!/\bregisterWith\b/.test(code)) change(name, at, code.replace(itself, (head) => `${head}\n  ${BEGINS}`))
    }
    fs.mkdirSync(dir, { recursive: true })
    if (natives.size) {
      const from = path.join(dartIn(sdk), 'ffi')
      const files = new Map(fs.readdirSync(from).filter((name) => name.endsWith('.dart')).map((name) => [name, fs.readFileSync(path.join(from, name), 'utf8')]))
      for (const [name, code] of ffiOf(files, fs.readFileSync(PART, 'utf8'))) put(path.join(dir, FFI, 'lib', name), code)
      // Without an engine there is no memory that they could lie in.
      put(path.join(dir, FFI, 'lib', 'structs.dart'), structsOf(this.engines.length ? shapes : []))
    }
    for (const [name, { file, made }] of this.left) put(path.join(dir, name, 'lib', file), silentPart(made))
    const known = new Set([...other.keys(), ...(natives.size ? [FFI] : []), ...this.left.map(([name]) => name)])
    for (const name of fs.readdirSync(dir)) if (!known.has(name)) fs.rmSync(path.join(dir, name), { recursive: true, force: true })
    for (const [name, files] of other) mirror(dirs.get(name).root, path.join(dir, name), files)
    return new Map([...known].map((name) => [name, path.join(dir, name)]))
  }

  /**
   * Packages come in many versions. What stands in the place of one may not fit it, and then the package itself does. And nobody has ever built the part of a plugin for browsers in an app that is made for
   * phones, so nobody knows either when that does not go with the rest of the packages: the app goes without it then, and without a part for phones that no browser takes.
   * @param {string} all said by the compiler
   * @param {{ isOpen?: boolean }} [how] `isOpen`: the app has been made before. What is wrong in its own code then says nothing about its packages, though it may name them
   * @returns {boolean} whether something is to be other from now on, and the app is to be made once more
   */
  learn(all, { isOpen = false } = {}) {
    const said = isOpen ? all.split(ERRORS).filter((one) => !OWN_CODE.test(one)).join('') : all
    const { plain, mute, gone, changed, packages: { dirs } } = this
    const count = () => plain.size + mute.size + gone.size
    const before = count()
    for (const [, name] of said.matchAll(/\.dart_tool[\\/]tasweer[\\/](\w+)/g)) if (!mute.has(name) && (changed.has(name) || !dirs.has(name))) plain.add(name)
    // Where hardly anything is other, the package itself would have had the same error.
    const itself = (file) => {
      const [, name, rest] = /\.dart_tool[\\/]tasweer[\\/](\w+)[\\/](.+)$/.exec(file) ?? []
      return rest && dirs.has(name) && !changed.has(name) ? path.join(dirs.get(name).root, rest) : file
    }
    const wrong = new Set([...said.matchAll(/^(?:file:\/\/)?(\S.*?\.dart):\d+:\d+: Error:/gm)].map(([, file]) => itself(path.normalize(decodeURI(file)))))
    const { files, parts: [web, there] } = this.whole
    const isAsThere = this.#asThere()
    for (const file of wrong) if (files.has(file) && isAsThere(files.get(file).name)) plain.add(files.get(file).name)
    const needed = broughtBy([this.start], files)
    for (const [parts, without] of [[web, mute], [there, gone]]) for (const [name, file] of parts) {
      if ([...broughtBy([file], files)].some((one) => wrong.has(one) && !needed.has(one))) without.add(name)
    }
    if (count() === before) return false
    // Other packages may bring other files along.
    this.again()
    this.#note()
    return true
  }
}
