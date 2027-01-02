// The Apple certificate and the key for notarization. Both come in the secret APPLE_SIGNING, which
// scripts/certificate.js puts together. Without it the app gets a signature that is good for trying it out only.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** The authority that signs Developer ID certificates. codesign puts it into the signature too. */
const AUTHORITY = 'https://www.apple.com/certificateauthority/DeveloperIDG2CA.cer'

export const ENTITLEMENTS = path.join(import.meta.dirname, '../assets/entitlements.plist')

const run = (file, ...args) => execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })

/** @returns {Promise<{ identity: string, keychain: string, api: { appleApiKey: string, appleApiKeyId: string, appleApiIssuer: string } } | null>} */
export async function signing() {
  const secret = process.env.APPLE_SIGNING?.trim()
  if (!secret || process.platform !== 'darwin') return null
  const { key, certificate, api } = JSON.parse(Buffer.from(secret, 'base64').toString())

  // A keychain of its own, gone when the work is done.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-signing-'))
  const file = (name, content) => {
    fs.writeFileSync(path.join(dir, name), content, { mode: 0o600 })
    return path.join(dir, name)
  }
  const keychain = path.join(dir, 'signing.keychain-db')
  const password = randomBytes(24).toString('hex')
  const known = run('security', 'list-keychains', '-d', 'user').split('\n').map((l) => l.trim().replaceAll('"', '')).filter(Boolean)
  process.on('exit', () => {
    run('security', 'list-keychains', '-d', 'user', '-s', ...known)
    try {
      run('security', 'delete-keychain', keychain)
    } catch {}
    fs.rmSync(dir, { recursive: true, force: true })
  })
  run('security', 'create-keychain', '-p', password, keychain)
  run('security', 'set-keychain-settings', keychain)
  run('security', 'unlock-keychain', '-p', password, keychain)
  const authority = await fetch(AUTHORITY)
  if (!authority.ok) throw new Error(`${AUTHORITY} ответил ${authority.status}`)
  run('security', 'import', file('authority.cer', Buffer.from(await authority.arrayBuffer())), '-k', keychain)
  run('security', 'import', file('key.pem', key), '-k', keychain, '-T', '/usr/bin/codesign')
  run('security', 'import', file('certificate.cer', Buffer.from(certificate, 'base64')), '-k', keychain)
  run('security', 'set-key-partition-list', '-S', 'apple-tool:,apple:,codesign:', '-s', '-k', password, keychain)
  run('security', 'list-keychains', '-d', 'user', '-s', keychain, ...known)

  const identity = run('security', 'find-identity', '-v', '-p', 'codesigning', keychain).match(/([0-9A-F]{40}) "Developer ID Application:/)?.[1]
  if (!identity) throw new Error('В секрете APPLE_SIGNING нет действующего сертификата Developer ID Application')
  return { identity, keychain, api: { appleApiKey: file(`AuthKey_${api.id}.p8`, api.key), appleApiKeyId: api.id, appleApiIssuer: api.issuer } }
}
