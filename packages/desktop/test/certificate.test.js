import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createPrivateKey, generateKeyPairSync, verify } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { pass, wrong } from '../../../scripts/certificate.js'

test('берётся только свой сертификат Developer ID Application от нынешнего центра Apple', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-certificate-'))
  const at = (name) => path.join(dir, name)
  const openssl = (...args) => execFileSync('openssl', args, { stdio: 'ignore' })
  const key = (name) => fs.writeFileSync(at(name), generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }))
  key('own.pem')
  key('apple.pem')
  const made = (subject, unit) => {
    openssl('req', '-new', '-x509', '-key', at('apple.pem'), '-subj', `/CN=Developer ID Certification Authority/OU=${unit}`, '-days', '2', '-out', at('apple.crt'))
    openssl('req', '-new', '-key', at('own.pem'), '-subj', `/CN=${subject}`, '-out', at('own.csr'))
    openssl('x509', '-req', '-in', at('own.csr'), '-CA', at('apple.crt'), '-CAkey', at('apple.pem'), '-set_serial', '1', '-days', '1', '-outform', 'der', '-out', at('own.cer'))
    return fs.readFileSync(at('own.cer'))
  }
  const own = createPrivateKey(fs.readFileSync(at('own.pem')))
  const good = made('Developer ID Application: Someone (ABCDE12345)', 'G2')
  assert.equal(wrong(good, own), null)
  assert.match(wrong(good, createPrivateKey(fs.readFileSync(at('apple.pem')))), /создан не из файла/)
  assert.match(wrong(made('Developer ID Application: Someone (ABCDE12345)', 'Apple Certification Authority'), own), /G2/)
  assert.match(wrong(made('Apple Development: Someone (ABCDE12345)', 'G2'), own), /Developer ID Application/)
  assert.match(wrong(Buffer.from('no'), own), /не сертификат/)
})

test('пропуск для Apple подписан ключом', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const [head, body, signature] = pass({ key: privateKey.export({ type: 'pkcs8', format: 'pem' }), id: 'KEY', issuer: 'ISSUER' }, 1000).split('.')
  assert.deepEqual(JSON.parse(Buffer.from(body, 'base64url')), { iss: 'ISSUER', iat: 1000, exp: 1600, aud: 'appstoreconnect-v1' })
  assert.ok(verify('sha256', Buffer.from(`${head}.${body}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')))
})
