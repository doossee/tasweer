// Why a server has not given git what it was asked for, in words for those who do not know git. What git says itself is English, as `unattended` asks for.

/** Over SSH every failure ends with the same advice about rights, and only what comes before it tells one from another. */
const REASONS = [
  [/host key verification failed/i, () => 'Этот компьютер ещё не знает сервер. Выполните один раз git pull в терминале и подтвердите, что ему можно доверять.'],
  [/certificate/i, () => 'Этот компьютер не доверяет сертификату сервера.'],
  [/permission denied|access denied|authentication failed|could not read (username|password)|not allowed to|returned error: 40[13]/i, (command) => `Сервер не пускает. Проверьте, что с этого компьютера работает ${command}.`],
  [/resolve host|failed to connect|connect to host|couldn't connect|connection (was )?(refused|reset|closed|timed out)|timed out|timeout|not responding|unreachable|no route to host|returned error: 5\d\d|tunnel failed|too slow|empty reply|SSL_connect|SSL_ERROR/i, () => 'Сервер не отвечает. Проверьте интернет или VPN.'],
  [/repository.* (not found|does not exist)|could not be found|not appear to be a git repository/i, () => 'Такого репозитория на сервере нет, или к нему нет доступа.'],
]

/**
 * @param {string} said what git has said
 * @param {string} [command] what the person can try by themselves in a terminal
 * @returns {string | null} null when it is about something else
 */
export const whyNot = (said, command = 'git pull') => REASONS.find(([about]) => about.test(said))?.[1](command) ?? null
