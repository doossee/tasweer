#!/usr/bin/env node
// Makes the secret APPLE_SIGNING, with which GitHub signs Tasweer. Run once on a Mac by the owner of the
// Apple Developer account: node scripts/certificate.js
// It needs nothing but Node.js. The keys stay in ~/Tasweer-signing and go nowhere else but into the secret.
import { execFileSync } from 'node:child_process'
import { createPrivateKey, generateKeyPairSync, sign, X509Certificate } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline/promises'
import { pathToFileURL } from 'node:url'

const REPO = 'doossee/tasweer'
const SECRET = 'APPLE_SIGNING'
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Why this certificate will not do, or null. */
export function wrong(file, key) {
  let certificate
  try {
    certificate = new X509Certificate(file)
  } catch {
    return 'это не сертификат'
  }
  if (!certificate.checkPrivateKey(key)) return 'он создан не из файла Tasweer.certSigningRequest'
  if (!/^CN=Developer ID Application:/m.test(certificate.subject)) return 'нужен сертификат вида Developer ID Application'
  // The older authority ends on 1 February 2027.
  if (!/^OU=G2$/m.test(certificate.issuer)) return 'при создании нужно выбрать G2 Sub-CA'
  if (new Date(certificate.validTo) < new Date()) return 'его срок прошёл'
  return null
}

/** A pass for the notary service of Apple, good for ten minutes. */
export function pass({ key, id, issuer }, now = Math.floor(Date.now() / 1000)) {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const text = `${part({ alg: 'ES256', kid: id, typ: 'JWT' })}.${part({ iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`
  return `${text}.${sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`
}

async function main() {
  if (process.platform !== 'darwin') throw new Error('Запустите это на Mac')
  const home = path.join(os.homedir(), 'Tasweer-signing')
  const downloads = path.join(os.homedir(), 'Downloads')
  const at = (name) => path.join(home, name)
  const open = (...args) => execFileSync('/usr/bin/open', args)
  const input = readline.createInterface({ input: process.stdin, output: process.stdout })
  fs.mkdirSync(home, { recursive: true, mode: 0o700 })

  /** Waits for a file in Downloads that will do. */
  async function arrival(pattern, take) {
    const told = new Set()
    for (;;) {
      for (const name of fs.readdirSync(downloads).filter((n) => pattern.test(n))) {
        const answer = take(fs.readFileSync(path.join(downloads, name)), name)
        if (!answer) return name
        if (!told.has(name)) console.log(`   ${name}: ${answer}. Жду другой файл.`)
        told.add(name)
      }
      await new Promise((done) => setTimeout(done, 1000))
    }
  }

  if (!fs.existsSync(at('key.pem'))) fs.writeFileSync(at('key.pem'), generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }), { mode: 0o600 })
  const key = fs.readFileSync(at('key.pem'), 'utf8')

  console.log('\n1 из 3. Сертификат')
  if (fs.existsSync(at('certificate.cer')) && !wrong(fs.readFileSync(at('certificate.cer')), createPrivateKey(key))) console.log('   Уже есть.')
  else {
    const request = at('Tasweer.certSigningRequest')
    execFileSync('/usr/bin/openssl', ['req', '-new', '-sha256', '-key', at('key.pem'), '-subj', '/CN=Tasweer', '-out', request])
    console.log('   Сейчас откроются страница Apple и папка с файлом Tasweer.certSigningRequest. На странице:')
    console.log('   • выберите Developer ID Application, Continue;')
    console.log('   • выберите G2 Sub-CA, в Choose File укажите Tasweer.certSigningRequest, Continue;')
    console.log('   • нажмите Download. Дальше я увижу файл сам.')
    await input.question('   Нажмите Enter, чтобы открыть. ')
    open('-R', request)
    open('https://developer.apple.com/account/resources/certificates/add')
    await arrival(/\.cer$/i, (file) => {
      const reason = wrong(file, createPrivateKey(key))
      if (!reason) fs.writeFileSync(at('certificate.cer'), file, { mode: 0o600 })
      return reason
    })
    console.log('   ✓ Сертификат подходит.')
  }

  console.log('\n2 из 3. Ключ для проверки в Apple')
  const ready = fs.existsSync(at('api.json'))
  const api = ready ? JSON.parse(fs.readFileSync(at('api.json'), 'utf8')) : {}
  if (ready) console.log('   Уже есть.')
  else {
    console.log('   Сейчас откроется App Store Connect. На странице:')
    console.log('   • если есть кнопка Request Access, нажмите её и согласитесь;')
    console.log('   • во вкладке Team Keys нажмите Generate API Key, имя Tasweer, доступ Developer, Generate;')
    console.log('   • нажмите Download у нового ключа. Скачать его можно только один раз.')
    await input.question('   Нажмите Enter, чтобы открыть. ')
    open('https://appstoreconnect.apple.com/access/integrations/api')
    await arrival(/^AuthKey_[A-Z0-9]+( \(\d+\))?\.p8$/, (file, name) => {
      api.id = name.match(/^AuthKey_([A-Z0-9]+)/)[1]
      api.key = file.toString()
    })
    console.log(`   ✓ Ключ ${api.id} скачан.`)
  }
  for (;;) {
    while (!UUID.test(api.issuer ?? '')) api.issuer = (await input.question('   Вставьте Issuer ID, он написан над списком ключей, и нажмите Enter: ')).trim()
    const answer = await fetch('https://appstoreconnect.apple.com/notary/v2/submissions', { headers: { authorization: `Bearer ${pass(api)}` } })
    if (answer.ok) break
    console.log(`   Apple ответила ${answer.status}. Новый ключ иногда начинает работать через несколько минут. Проверьте и Issuer ID.`)
    if (answer.status === 403) console.log('   Возможно, нужно принять новое соглашение: https://developer.apple.com/account')
    api.issuer = null
  }
  fs.writeFileSync(at('api.json'), JSON.stringify(api), { mode: 0o600 })
  console.log('   ✓ Apple принимает ключ.')

  console.log('\n3 из 3. Секрет на GitHub')
  const secret = Buffer.from(JSON.stringify({ key, certificate: fs.readFileSync(at('certificate.cer')).toString('base64'), api })).toString('base64')
  execFileSync('/usr/bin/pbcopy', { input: secret })
  console.log(`   Сейчас откроется страница GitHub. Секрет уже скопирован:`)
  console.log(`   • в поле Name напишите ${SECRET};`)
  console.log('   • в поле Secret нажмите ⌘V, затем Add secret.')
  await input.question('   Нажмите Enter, чтобы открыть. ')
  open(`https://github.com/${REPO}/settings/secrets/actions/new`)
  await input.question('   Когда секрет добавлен, нажмите Enter: я уберу его из буфера обмена. ')
  execFileSync('/usr/bin/pbcopy', { input: '' })
  input.close()
  console.log(`\nГотово. Папку ${home} сохраните и никому не отправляйте: в ней ключи.\nФайл AuthKey_${api.id}.p8 из «Загрузок» можно удалить.`)
}

if (import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  await main().catch((error) => {
    console.error(`\nНе получилось: ${error.message}\nЗапустите ещё раз, готовые шаги повторять не придётся.`)
    process.exit(1)
  })
}
