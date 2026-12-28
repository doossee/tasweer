import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function git(root) {
  const call = (args, { input, env, cwd = root, raw, timeout, signal } = {}) =>
    new Promise((resolve, reject) => {
      const child = execFile('git', args, { cwd, timeout, signal, env: { ...process.env, ...env }, maxBuffer: 1 << 26 }, (error, stdout, stderr) =>
        error ? reject(Object.assign(error, { stdout, stderr })) : resolve(raw ? stdout : stdout.trim()))
      if (input !== undefined) child.stdin.end(input)
    })
  const ref = (name) => call(['rev-parse', '--verify', '--quiet', name]).catch(() => null)
  /** From the top of the repository, which may hold more than this project. */
  let top = null
  const whole = async (args, options) => call(args, { ...options, cwd: (top ??= await call(['rev-parse', '--show-toplevel'])) })
  const list = async (args) => (await whole(args, { raw: true })).split('\0').filter(Boolean)
  /** Files of the developer's own that are not in a commit yet, the new ones too. */
  const own = async () => {
    // An update leaves the folders of submodules as they are, and that is nobody's change.
    const [changed, fresh] = await Promise.all([list(['diff', '--name-only', '--no-renames', '--ignore-submodules=all', '-z', 'HEAD']), list(['ls-files', '--others', '--exclude-standard', '-z'])])
    return new Set([...changed, ...fresh])
  }
  const upstreamOf = async (branch) => {
    if (!branch) return null
    const set = await call(['for-each-ref', '--format=%(upstream:short)', `refs/heads/${branch}`])
    if (set) return (await ref(`refs/remotes/${set}`)) ? set : null
    return (await ref(`refs/remotes/origin/${branch}`)) ? `origin/${branch}` : null
  }
  /** The server that a branch lives on, or the one the repository came from. */
  const serverOf = async (upstream) => {
    const remotes = (await call(['remote'])).split('\n').filter(Boolean)
    return remotes.find((r) => upstream?.startsWith(`${r}/`)) ?? (remotes.includes('origin') ? 'origin' : (remotes[0] ?? null))
  }
  /** There is nobody to answer a question about a password, or to notice that the connection is dead. And what git says is looked through for words that are known in English. */
  const unattended = async () => {
    const ssh = process.env.GIT_SSH_COMMAND ?? (await call(['config', 'core.sshCommand']).catch(() => 'ssh'))
    return {
      GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: `${ssh} -o BatchMode=yes -o ConnectTimeout=30 -o ServerAliveInterval=15 -o ServerAliveCountMax=4`,
      GIT_HTTP_LOW_SPEED_LIMIT: '1', GIT_HTTP_LOW_SPEED_TIME: '300', LANGUAGE: 'en',
    }
  }
  /** Nobody else is in the middle of something here. */
  const idle = async () => {
    for (const mark of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply']) {
      if (fs.existsSync(path.resolve(root, await call(['rev-parse', '--git-path', mark])))) throw new Error('В папке не закончено другое действие git: слияние или перенос коммитов. Сначала завершите его.')
    }
  }
  const read = (file) => {
    const at = path.join(top, file)
    const found = fs.lstatSync(at, { throwIfNoEntry: false })
    return found?.isFile() ? fs.readFileSync(at) : null
  }
  const readAt = (tree, file) => whole(['cat-file', '--filters', `${tree}:${file}`], { raw: true }).catch(() => null)
  /** Changes made to a text by two sides together, or null when they are in the same lines. */
  const merge = async (mine, base, theirs) => {
    if (mine === theirs || base === theirs) return mine
    if (mine === base) return theirs
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-'))
    try {
      const files = [mine, base, theirs].map((text, i) => {
        fs.writeFileSync(path.join(dir, String(i)), text, { mode: 0o600 })
        return path.join(dir, String(i))
      })
      return await call(['merge-file', '-p', '-q', ...files], { raw: true }).catch(() => null)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
  /**
   * The developer's version of a file and the new one together.
   * @param {string[]} back commits with files as they were on the disk when they were sent, and have come back now
   */
  const combine = async (file, tree, back) => {
    const bytes = read(file)
    const mine = bytes?.toString('utf8')
    const theirs = await readAt(tree, file)
    if (mine === undefined || theirs === null || mine.includes('\0') || !Buffer.from(mine).equals(bytes)) return null
    if (mine === theirs) return mine
    let base = await readAt('HEAD', file)
    for (const commit of back) {
      const [sent, was] = await Promise.all([commit, `${commit}^`].map((at) => readAt(at, file)))
      if (sent !== null && sent !== was) base = sent
    }
    return base === null ? null : merge(mine, base, theirs)
  }
  /** Keeps files as they are now in a commit that no branch shows, in case something goes wrong later. */
  const backup = async (files) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-'))
    const who = { GIT_AUTHOR_NAME: 'Tasweer', GIT_AUTHOR_EMAIL: 'tasweer@localhost', GIT_COMMITTER_NAME: 'Tasweer', GIT_COMMITTER_EMAIL: 'tasweer@localhost' }
    const env = { ...who, GIT_INDEX_FILE: path.join(dir, 'index') }
    try {
      await whole(['read-tree', 'HEAD'], { env })
      await whole(['add', '--', ...files], { env })
      const commit = await whole(['commit-tree', await whole(['write-tree'], { env }), '-p', 'HEAD', '-m', 'Файлы до обновления'], { env })
      await call(['update-ref', `refs/tasweer/before-update/${Date.now()}`, commit])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
  /** The tree of a commit with files of the project changed in it. Neither the folder nor the developer's index is touched. */
  const treeWith = async (commit, files) => {
    const prefix = await call(['rev-parse', '--show-prefix'])
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-'))
    const env = { GIT_INDEX_FILE: path.join(dir, 'index') }
    try {
      await call(['read-tree', commit], { env })
      for (const { file, content } of files) {
        const blob = await call(['hash-object', '-w', '--stdin'], { input: content })
        const mode = (await call(['ls-files', '-s', '--', file], { env })).split(' ')[0] || '100644'
        await call(['update-index', '--add', '--cacheinfo', `${mode},${blob},${prefix}${file}`], { env })
      }
      return await call(['write-tree'], { env })
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
  const DEPENDENCIES = /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/

  return {
    call,
    ref,
    merge,
    unattended,
    serverOf,
    idle,
    /** A commit over another one that no branch shows. */
    commitOver: async (commit, files, message) => call(['commit-tree', await treeWith(commit, files), '-p', commit, '-m', message]),
    /** The repository's own folder, and the project's place in it. */
    async place() {
      const [found, prefix] = await Promise.all([call(['rev-parse', '--show-toplevel']), call(['rev-parse', '--show-prefix'])])
      return { top: found, prefix }
    },
    /** A file of the project as it is in a commit, by its path from the project. */
    at: async (commit, file) => readAt(commit, `${await call(['rev-parse', '--show-prefix'])}${file}`),
    /**
     * Whether something sent is in another commit already: as it is, or put together with the changes
     * of others into a new one.
     * @param {{ base: string, commit: string, tip: string }} sent
     * @param {string[]} [only] of the files that were sent, by their path from the top
     */
    async holds(there, { base, commit, tip }, only) {
      if (await call(['merge-base', '--is-ancestor', tip, there]).then(() => true, () => false)) return true
      const files = only ?? (await list(['diff', '--name-only', '--no-renames', '-z', base, commit]).catch(() => []))
      if (!files.length) return false
      for (const file of files) {
        const [was, wanted, is] = await Promise.all([base, commit, there].map((at) => readAt(at, file)))
        if (wanted === is) continue
        if (was === null || wanted === null || is === null || (await merge(is, was, wanted)) !== is) return false
      }
      return true
    },
    /** The branch and how far it is from the one it follows, or from another one on a server, as of the last fetch. */
    async status(follow) {
      const nothing = { branch: null, upstream: null, ahead: 0, behind: 0 }
      try {
        await call(['rev-parse', '--is-inside-work-tree'])
      } catch {
        return { repo: false, ...nothing }
      }
      const branch = await call(['branch', '--show-current']).catch(() => '')
      const upstream = follow ?? (await upstreamOf(branch).catch(() => null))
      if (!upstream) return { repo: true, ...nothing, branch }
      const [ahead, behind] = (await call(['rev-list', '--left-right', '--count', `HEAD...refs/remotes/${upstream}`]).catch(() => '0 0')).split(/\s+/).map(Number)
      return { repo: true, branch, upstream, ahead, behind }
    },
    /** Learns what is new. Nothing in the folder or in the developer's branches changes. */
    async fetch() {
      const branch = await call(['branch', '--show-current'])
      const remote = await serverOf(await upstreamOf(branch))
      if (!remote) return false
      await call(['fetch', '--quiet', '--no-recurse-submodules', remote], { timeout: 60_000, env: await unattended() })
      return true
    },
    /**
     * Brings the branch up to date. The developer's uncommitted changes stay, except those that were
     * sent and are in the new code already. Where the same lines were changed on both sides, nothing
     * is done at all.
     * @param {{ base: string, commit: string, tip: string, disk: string | null }[]} sent
     * @param {string} [follow] a branch of a server, when it is not the one that the developer's follows
     * @returns {Promise<{ clash: string[], dependencies: boolean }>} files that stand in the way
     */
    async update(sent = [], follow) {
      await idle()
      const { branch, upstream, ahead, behind } = await this.status(follow)
      if (!behind) return { clash: [], dependencies: false }
      const tip = await ref(`refs/remotes/${upstream}`)
      let tree = tip
      if (ahead) {
        try {
          tree = (await whole(['merge-tree', '--write-tree', '--name-only', '--no-messages', 'HEAD', tip])).split('\n')[0]
        } catch (error) {
          if (error.code !== 1) throw new Error('Нужен git 2.38 или новее, чтобы соединить ваши коммиты с новыми.')
          return { clash: [...new Set(error.stdout.trim().split('\n').slice(1).filter(Boolean))], dependencies: false }
        }
      }
      const incoming = await list(['diff', '--name-only', '--no-renames', '-z', 'HEAD', tree])
      const mine = await own()
      const both = incoming.filter((f) => mine.has(f))
      const back = []
      if (both.length) for (const one of sent) if (one.disk && (await this.holds(tree, one))) back.push(one.disk)
      const merged = new Map()
      for (const file of both) merged.set(file, await combine(file, tree, back))
      const clash = both.filter((f) => merged.get(f) === null)
      if (clash.length) return { clash, dependencies: false }
      const before = new Map(both.map((f) => [f, read(f)]))
      const put = (files) => files.forEach((text, file) => {
        fs.mkdirSync(path.dirname(path.join(top, file)), { recursive: true })
        fs.writeFileSync(path.join(top, file), text)
      })
      let next = tip
      if (ahead) {
        const signed = (await call(['config', '--type=bool', '--default=false', 'commit.gpgSign'])) === 'true'
        next = await call(['commit-tree', tree, '-p', 'HEAD', '-p', tip, ...(signed ? ['-S'] : []), '-m', `Merge remote-tracking branch '${upstream}' into ${branch}`])
      }
      if (both.length) await backup(both)
      try {
        // The work of both sides is in the files from here on: a hook of the project may take long, and Tasweer may be closed meanwhile.
        put(merged)
        // git leaves files alone that are staged as they will be.
        if (both.length) await whole(['reset', '--quiet', next, '--', ...both])
        await whole(['-c', 'merge.autoStash=false', 'merge', '--quiet', '--ff-only', next])
      } catch (error) {
        put(before)
        if (both.length) await whole(['reset', '--quiet', 'HEAD', '--', ...both]).catch(() => {})
        throw error
      }
      return { clash: [], dependencies: incoming.some((f) => DEPENDENCIES.test(f)) }
    },
    /** Branches to work with, the freshest first. Those Tasweer makes for its commits are left out. */
    async branches() {
      const lines = (await call(['for-each-ref', '--sort=-committerdate', '--format=%(refname)', 'refs/heads', 'refs/remotes'])).split('\n').filter(Boolean)
      const names = lines.filter((l) => l.startsWith('refs/heads/')).map((l) => l.slice(11))
      const local = new Set(names)
      const remotes = (await call(['remote'])).split('\n').filter(Boolean)
      const found = new Map()
      for (const line of lines) {
        const remote = remotes.find((r) => line.startsWith(`refs/remotes/${r}/`))
        const name = line.startsWith('refs/heads/') ? line.slice(11) : remote && line.slice(`refs/remotes/${remote}/`.length)
        if (!name || name === 'HEAD' || name.startsWith('tasweer/') || found.has(name)) continue
        found.set(name, { name, remote: local.has(name) ? null : remote })
      }
      return [...found.values()]
    },
    /** Uncommitted changes come along, unless the other branch has another version of the same files. */
    async switch(name) {
      await idle()
      const branch = (await this.branches()).find((b) => b.name === name)
      if (!branch) throw new Error('Такой ветки нет.')
      const target = branch.remote ? `refs/remotes/${branch.remote}/${name}` : `refs/heads/${name}`
      const differ = await list(['diff', '--name-only', '--no-renames', '-z', 'HEAD', target])
      const mine = await own()
      const clash = differ.filter((f) => mine.has(f))
      if (clash.length) return { clash, dependencies: false }
      await whole(['switch', '--quiet', ...(branch.remote ? ['--create', name, '--track', `${branch.remote}/${name}`] : ['--no-guess', name])])
      return { clash: [], dependencies: differ.some((f) => DEPENDENCIES.test(f)) }
    },
    /** Files that had uncommitted changes of the developer's own. */
    async dirty(files) {
      if (!files.length) return []
      const [prefix, out] = await Promise.all([call(['rev-parse', '--show-prefix']), call(['status', '--porcelain', '--no-renames', '--untracked-files=all', '-z', '--', ...files], { raw: true })])
      const changed = new Set(out.split('\0').map((line) => line.slice(3)))
      return files.filter((f) => changed.has(prefix + f))
    },
    async commit(files, message) {
      await call(['add', '--', ...files])
      // Only these paths: anything else the developer has staged stays staged.
      await call(['commit', '-m', message, '--', ...files])
      return call(['rev-parse', '--short', 'HEAD'])
    },
    /**
     * Commit to another branch without switching to it: neither the working copy nor the
     * developer's index is touched.
     * @param {{ file: string, content: string | Buffer }[]} files
     */
    async commitTo(branch, files, message) {
      const head = await ref('HEAD')
      if (!head) throw new Error('В репозитории ещё нет ни одного коммита.')
      const tree = await treeWith('HEAD', files)
      const tip = await ref(`refs/heads/${branch}`)
      const parents = [tip ?? head]
      if (tip && !(await call(['merge-base', '--is-ancestor', head, tip]).then(() => true, () => false))) parents.push(head)
      if (await ref(`${parents[0]}^{tree}`) === tree) throw new Error('В ветке уже то же самое.')
      const commit = await call(['commit-tree', tree, ...parents.flatMap((p) => ['-p', p]), '-m', message])
      await call(['update-ref', `refs/heads/${branch}`, commit, tip ?? ''])
      return call(['rev-parse', '--short', commit])
    },
  }
}
