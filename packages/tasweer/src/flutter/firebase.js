// Where the Firebase of an app is. On a phone it reads that from a file of Android or of iOS, and in a browser there is nobody to read those: here
// it is told what they say.
import fs from 'node:fs'
import path from 'node:path'

const ASIDE = /^(Pods|build|Flutter|\..*|.*\.(xcodeproj|xcworkspace|xcassets|lproj))$/
/** Files with such a name, the ones nearest to the top first. */
function* filesIn(dir, name, deep = 5) {
  if (!deep || !fs.existsSync(dir)) return
  const all = fs.readdirSync(dir, { withFileTypes: true })
  for (const one of all) if (one.isFile() && name.test(one.name)) yield path.join(dir, one.name)
  for (const one of all) if (one.isDirectory() && !ASIDE.test(one.name)) yield* filesIn(path.join(dir, one.name), name, deep - 1)
}
/** An app may be made in several kinds, `dev` and `prod`, each with a file of its own. */
function fileIn(dir, name, flavor) {
  const all = [...filesIn(dir, name)]
  return all.find((file) => flavor && path.relative(dir, file).split(/[\\/.-]/).some((part) => part.toLowerCase() === flavor.toLowerCase())) ?? all[0] ?? null
}
const read = (file) => fs.readFileSync(file, 'utf8')

function ofAndroid(root, flavor) {
  const app = path.join(root, 'android', 'app')
  const file = fileIn(app, /^google-services\.json$/, flavor)
  if (!file) return null
  const { project_info: project, client: clients = [] } = JSON.parse(read(file))
  const build = ['build.gradle.kts', 'build.gradle'].map((name) => path.join(app, name)).find((one) => fs.existsSync(one))
  const [, own] = (build && /\bapplicationId\s*=?\s*["']([\w.]+)["']/.exec(read(build))) ?? []
  const client = clients.find((one) => one.client_info?.android_client_info?.package_name === own) ?? clients[0]
  return {
    apiKey: client?.api_key?.[0]?.current_key, appId: client?.client_info?.mobilesdk_app_id, messagingSenderId: project?.project_number,
    projectId: project?.project_id, storageBucket: project?.storage_bucket, databaseURL: project?.firebase_url,
  }
}
function ofApple(root, flavor) {
  const file = fileIn(path.join(root, 'ios'), /^GoogleService-Info.*\.plist$/, flavor)
  if (!file) return null
  const said = Object.fromEntries([...read(file).matchAll(/<key>([^<]+)<\/key>\s*<string>([^<]*)<\/string>/g)].map(([, key, value]) => [key, value.replaceAll('&amp;', '&')]))
  return { apiKey: said.API_KEY, appId: said.GOOGLE_APP_ID, messagingSenderId: said.GCM_SENDER_ID, projectId: said.PROJECT_ID, storageBucket: said.STORAGE_BUCKET, databaseURL: said.DATABASE_URL }
}

const NEEDED = ['apiKey', 'appId', 'messagingSenderId', 'projectId']
/**
 * What the class `FirebaseOptions` has to be given for the app, or null when no file of a phone says it.
 * @param {string} root
 * @param {{ phone: 'iOS' | 'android', args?: string[] }} how `args` are those of `flutter run`, where a project may name its kind
 * @returns {Record<string, string> | null}
 */
export function optionsIn(root, { phone, args = [] }) {
  const named = args.findIndex((arg) => arg.startsWith('--flavor'))
  const flavor = args[named]?.split('=')[1] ?? args[named + 1]
  for (const of of phone === 'iOS' ? [ofApple, ofAndroid] : [ofAndroid, ofApple]) {
    let told = null
    try {
      told = of(root, named < 0 ? null : flavor)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
    }
    if (told && NEEDED.every((key) => told[key])) return Object.fromEntries(Object.entries({ ...told, authDomain: `${told.projectId}.firebaseapp.com` }).filter(([, value]) => value))
  }
  return null
}

/** Each app of Firebase has a name that tells what it is for: `1:123456:web:0a1b2c`. */
export const isForWeb = (text) => /\b1:\d+:web:[\da-f]+/.test(text)
