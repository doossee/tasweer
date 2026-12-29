import assert from 'node:assert/strict'
import { test } from 'node:test'
import { whyNot } from '../src/refusal.js'

const AWAY = 'Сервер не отвечает. Проверьте интернет или VPN.'
const REFUSED = 'Сервер не пускает. Проверьте, что с этого компьютера работает git pull.'
const NOBODY = 'Такого репозитория на сервере нет, или к нему нет доступа.'
/** Over SSH every failure ends with these words. */
const SSH = 'fatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.'

test('почему сервер не ответил, сказано простыми словами', () => {
  const said = {
    [AWAY]: [
      "fatal: unable to access 'https://gitlab.example.com/team/cms.git/': Could not resolve host: gitlab.example.com",
      "fatal: unable to access 'https://gitlab.example.com/team/cms.git/': Failed to connect to gitlab.example.com port 443 after 75003 ms: Couldn't connect to server",
      "fatal: unable to access 'https://gitlab.example.com/team/cms.git/': The requested URL returned error: 502",
      "fatal: unable to access 'https://gitlab.example.com/team/cms.git/': Recv failure: Connection was reset",
      "fatal: unable to access 'https://gitlab.example.com/team/cms.git/': LibreSSL SSL_connect: SSL_ERROR_SYSCALL in connection to gitlab.example.com:443",
      `ssh: Could not resolve hostname gitlab.example.com: nodename nor servname provided, or not known\n${SSH}`,
      `ssh: connect to host gitlab.example.com port 22: Operation timed out\n${SSH}`,
      `kex_exchange_identification: read: Connection reset by peer\n${SSH}`,
      `Timeout, server gitlab.example.com not responding.\n${SSH}`,
    ],
    [REFUSED]: [
      `git@gitlab.example.com: Permission denied (publickey).\n${SSH}`,
      "fatal: could not read Username for 'https://gitlab.example.com': terminal prompts disabled",
      "remote: HTTP Basic: Access denied. The provided password or token is incorrect or your account has 2FA enabled.\nfatal: Authentication failed for 'https://gitlab.example.com/team/cms.git/'",
      "fatal: unable to access 'https://github.com/team/cms.git/': The requested URL returned error: 403",
    ],
    [NOBODY]: [
      "remote: Repository not found.\nfatal: repository 'https://github.com/team/cms.git/' not found",
      `remote: ERROR: The project you were looking for could not be found or you don't have permission to view it.\n${SSH}`,
      `fatal: '/srv/cms.git' does not appear to be a git repository\n${SSH}`,
    ],
    'Этот компьютер не доверяет сертификату сервера.': ["fatal: unable to access 'https://gitlab.example.com/team/cms.git/': SSL certificate problem: unable to get local issuer certificate"],
  }
  for (const [why, all] of Object.entries(said)) for (const one of all) assert.equal(whyNot(one), why, one)
  assert.match(whyNot(`No ED25519 host key is known for gitlab.example.com and you have requested strict checking.\nHost key verification failed.\n${SSH}`), /ещё не знает сервер/)
  assert.match(whyNot('remote: You are not allowed to push code to this project.', 'git push'), /работает git push\.$/)
  // A computer without ssh, and a server that has seen the branch, are something else.
  assert.equal(whyNot(`ssh: not found\n${SSH}`), null)
  assert.equal(whyNot("error: cannot lock ref 'refs/remotes/origin/a': 'refs/remotes/origin/a/b' exists"), null)
})
