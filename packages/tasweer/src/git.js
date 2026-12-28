import { execFile } from 'node:child_process'
import { isUtf8 } from 'node:buffer'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { outline } from './outline.js'
import { fileKey, settle } from './settle.js'

/** Written by tools and not by people. The next install makes it right. */
const LOCK = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/
const DEPENDENCIES = /(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/

const isSame = (a, b) => (a === null || b === null ? a === b : a.equals(b))
/** Words of a file, or null when it is a picture or the like. A pointer of Git LFS only stands for one. */
const wordsOf = (bytes) => (bytes === null || bytes.includes(0) || !isUtf8(bytes) || bytes.subarray(0, 40).toString().startsWith('version https://git-lfs') ? null : bytes.toString())
/** A file that was code on both sides has to stay code. */
const isSound = (file, text, ...sides) => outline(file, text) !== null || sides.some((side) => outline(file, side) === null)

/**
 * A thing that both sides have changed, each in its own way. `layer` tells where the person's version is: in commits, or in files that are in no commit yet.
 * A `file` that cannot be taken apart is a dispute as a whole: `by` has removed it, or else there are two versions of it.
 * @typedef {import('./settle.js').Dispute & { file: string, layer: 'commits' | 'files', texts: { base: string | null, mine: string | null, theirs: string | null } }} Dispute
 */

export function git(root) {
  const call = (args, { input, env, cwd = root, raw, bytes, timeout, signal } = {}) =>
    new Promise((resolve, reject) => {
      const child = execFile('git', args, { cwd, timeout, signal, env: { ...process.env, ...env }, maxBuffer: 1 << 26, encoding: bytes ? 'buffer' : 'utf8' }, (error, stdout, stderr) =>
        error ? reject(Object.assign(error, { stdout, stderr })) : resolve(raw || bytes ? stdout : stdout.trim()))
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
  const put = (files) => files.forEach((content, file) => {
    const at = path.join(top, file)
    if (content === null) return fs.rmSync(at, { force: true })
    fs.mkdirSync(path.dirname(at), { recursive: true })
    fs.writeFileSync(at, content)
  })
  const readAt = (tree, file) => whole(['cat-file', '--filters', `${tree}:${file}`], { raw: true }).catch(() => null)
  /** The same without a chance to spoil a picture. */
  const bytesAt = (tree, file) => whole(['cat-file', '--filters', `${tree}:${file}`], { bytes: true }).catch(() => null)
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
  /** One file out of three versions of it, and whatever only the person can decide. Until they do, it is the one of the others. */
  const combine = async (file, { base, mine, theirs }, { pick, shape }) => {
    if (isSame(mine, theirs) || isSame(base, theirs)) return { content: mine, disputes: [] }
    if (isSame(base, mine) || LOCK.test(file)) return { content: theirs, disputes: [] }
    const texts = { base: wordsOf(base), mine: wordsOf(mine), theirs: wordsOf(theirs) }
    if (Object.values(texts).includes(null)) {
      const by = mine === null ? 'mine' : theirs === null ? 'theirs' : undefined
      const key = fileKey(file, by, theirs ?? base)
      const side = pick(key) ?? null
      return { content: side === 'mine' ? mine : theirs, disputes: [{ key, kind: 'file', side, ...(by && { by }), base: null, mine: null, theirs: null, file, texts }] }
    }
    const plain = await merge(texts.mine, texts.base, texts.theirs)
    if (plain !== null && isSound(file, plain, texts.mine, texts.theirs)) return { content: Buffer.from(plain), disputes: [] }
    const { text, disputes } = settle(file, texts, pick)
    return { content: Buffer.from(await shape(file, texts.theirs, text)), disputes: disputes.map((d) => ({ ...d, file, texts })) }
  }
  /** Commits of the person's own and new ones as one tree. Files that git cannot join by itself come in all their versions. */
  const joinCommits = async (tip) => {
    const out = await whole(['merge-tree', '--write-tree', '--no-messages', '-z', 'HEAD', tip], { raw: true }).catch((error) => {
      if (error.code !== 1) throw new Error('Нужен git 2.38 или новее, чтобы соединить ваши коммиты с новыми.')
      return error.stdout
    })
    const [tree, ...lines] = out.split('\0')
    const files = new Map()
    for (const line of lines.filter(Boolean)) {
      const [, mode, oid, stage, file] = line.match(/^(\d+) (\S+) ([123])\t([\s\S]+)$/)
      files.set(file, { ...files.get(file), [['base', 'mine', 'theirs'][stage - 1]]: { mode, oid } })
    }
    return { tree, files }
  }
  /** Files that both sides have changed and that git has joined line by line. */
  const touchedByBoth = async (tip) => {
    const start = await call(['merge-base', 'HEAD', tip]).catch(() => null)
    if (!start) return []
    const [ours, others] = await Promise.all(['HEAD', tip].map((to) => list(['diff', '--name-only', '--no-renames', '--diff-filter=M', '-z', start, to])))
    return ours.filter((f) => others.includes(f)).map((file) => ({ file, start }))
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
  /**
   * The tree of a commit with files of the project changed in it, or removed where there is no content. Neither the folder nor the developer's index is touched.
   * @param {{ file: string, content: string | Buffer | null }[]} files by their path from the project, or from the top with an empty `prefix`
   */
  const treeWith = async (commit, files, prefix = null) => {
    prefix ??= await call(['rev-parse', '--show-prefix'])
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-'))
    const env = { GIT_INDEX_FILE: path.join(dir, 'index') }
    try {
      await whole(['read-tree', commit], { env })
      for (const { file, content } of files) {
        const at = prefix + file
        if (content === null) {
          await whole(['update-index', '--force-remove', '--', at], { env })
          continue
        }
        const blob = await call(['hash-object', '-w', '--stdin'], { input: content })
        const mode = (await whole(['ls-files', '-s', '--', at], { env })).split(' ')[0] || '100644'
        await whole(['update-index', '--add', '--cacheinfo', `${mode},${blob},${at}`], { env })
      }
      return await whole(['write-tree'], { env })
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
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
     * What an update would make of the folder. Nothing in it changes yet.
     * @param {{ base: string, commit: string, tip: string, disk: string | null }[]} sent
     * @param {string} [follow] a branch of a server, when it is not the one that the developer's follows
     * @param {(key: string) => 'mine' | 'theirs' | 'both' | undefined} [pick] what the person has said about a dispute
     * @param {(file: string, before: string, after: string) => Promise<string> | string} [shape] makes a file that was put together look like the others of the project
     * @returns {Promise<null | { clash: string[], disputes: Dispute[], dependencies: boolean, tree: string, files: string[], after(file: string): Promise<Buffer | null> }>}
     *   `clash` are files that no choice helps with, `files` those that will be different, and `after` tells what one of them will be. Null when there is nothing new
     */
    async plan(sent = [], follow, { pick = () => undefined, shape = (file, before, after) => after } = {}) {
      await idle()
      const { branch, upstream, ahead, behind } = await this.status(follow)
      if (!behind) return null
      const [head, tip] = await Promise.all([ref('HEAD'), ref(`refs/remotes/${upstream}`)])
      const [clash, disputes] = [[], []]
      const isFile = ({ mode } = { mode: '100' }) => mode.startsWith('100')
      let tree = tip
      if (ahead) {
        const joined = await joinCommits(tip)
        tree = joined.tree
        const changed = new Map()
        const settled = async (file, versions, was) => {
          const { content, disputes: found } = await combine(file, versions, { pick, shape })
          disputes.push(...found.map((d) => ({ ...d, layer: 'commits' })))
          if (!was || !isSame(content, was)) changed.set(file, content)
        }
        const blob = (version) => (version ? whole(['cat-file', 'blob', version.oid], { bytes: true }) : null)
        for (const [file, { base, mine, theirs }] of joined.files) {
          if (![base, mine, theirs].every(isFile) || [base, mine, theirs].filter(Boolean).length < 2) clash.push(file)
          else await settled(file, { base: await blob(base), mine: await blob(mine), theirs: await blob(theirs) })
        }
        // Line by line two good files may make a bad one: the same import twice, or half of a tag.
        for (const { file, start } of await touchedByBoth(tip)) {
          if (joined.files.has(file) || !/\.([cm]?[jt]sx?|json)$/i.test(file)) continue
          const [base, mine, theirs, now] = await Promise.all([start, 'HEAD', tip, tree].map((at) => whole(['cat-file', 'blob', `${at}:${file}`], { bytes: true }).catch(() => null)))
          if ([base, mine, theirs, now].map(wordsOf).includes(null) || isSound(file, String(now), String(mine), String(theirs))) continue
          await settled(file, { base, mine, theirs }, now)
        }
        if (changed.size) tree = await treeWith(tree, [...changed].map(([file, content]) => ({ file, content })), '')
      }
      const files = await list(['diff', '--name-only', '--no-renames', '-z', 'HEAD', tree])
      const mine = await own()
      const both = files.filter((f) => mine.has(f) && !clash.includes(f))
      // Sent files that have come back are not a second version of the same thing.
      const back = []
      if (both.length) for (const one of sent) if (one.disk && (await this.holds(tree, one))) back.push(one.disk)
      const merged = new Map()
      for (const file of both) {
        const there = await whole(['ls-tree', tree, '--', file])
        const here = fs.lstatSync(path.join(top, file), { throwIfNoEntry: false })
        if ((there && !there.startsWith('100')) || (here && !here.isFile())) {
          clash.push(file)
          continue
        }
        let base = await bytesAt('HEAD', file)
        for (const commit of back) {
          const [now, was] = await Promise.all([commit, `${commit}^`].map((at) => bytesAt(at, file)))
          if (now !== null && !isSame(now, was)) base = now
        }
        const { content, disputes: found } = await combine(file, { base, mine: read(file), theirs: await bytesAt(tree, file) }, { pick, shape })
        merged.set(file, content)
        // The same place in a commit and in the file over it is one question, about what the person sees now.
        for (const d of found) {
          const same = disputes.findIndex((o) => o.file === file && o.key === d.key)
          disputes.splice(same < 0 ? disputes.length : same, same < 0 ? 0 : 1, { ...d, layer: 'files' })
        }
      }
      const after = async (file) => (merged.has(file) ? merged.get(file) : files.includes(file) ? bytesAt(tree, file) : read(file))
      return { clash, disputes, dependencies: files.some((f) => DEPENDENCIES.test(f)), files, tree, after, branch, upstream, ahead, head, tip, merged }
    },
    /**
     * Brings the branch up to date the way it was planned. The developer's uncommitted changes stay, except those that were
     * sent and are in the new code already.
     * @returns what `back` needs to know to undo it
     */
    async carryOut({ tree, branch, upstream, ahead, head, tip, merged }) {
      const both = [...merged.keys()]
      const before = new Map(both.map((f) => [f, read(f)]))
      let next = tip
      if (ahead) {
        const signed = (await call(['config', '--type=bool', '--default=false', 'commit.gpgSign'])) === 'true'
        next = await call(['commit-tree', tree, '-p', head, '-p', tip, ...(signed ? ['-S'] : []), '-m', `Merge remote-tracking branch '${upstream}' into ${branch}`])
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
        if (both.length) await whole(['reset', '--quiet', head, '--', ...both]).catch(() => {})
        throw error
      }
      return { head, next, before, after: merged }
    },
    /** Who has changed a file between two commits, when it was one person. The person who works here is nobody else. */
    async authorOf(file, from, to) {
      const [lines, me] = await Promise.all([whole(['log', '--no-merges', '--format=%aI%x09%ae%x09%an', `${from}..${to}`, '--', file]), call(['config', 'user.email']).catch(() => '')])
      const found = lines.split('\n').filter(Boolean).map((line) => line.split('\t'))
      if (!found.length || found.some(([, email]) => email !== found[0][1])) return null
      const [at, email, name] = found[0]
      return { name: email === me ? null : name, at }
    },
    /** Takes an update back: the folder becomes what it was, as long as nobody has gone on from there. */
    async back({ head, next, before, after }) {
      await idle()
      const both = [...before.keys()]
      if ((await ref('HEAD')) !== next || both.some((f) => !isSame(read(f), after.get(f)))) throw new Error('С тех пор в папке уже что-то изменилось.')
      try {
        put(before)
        if (both.length) await whole(['reset', '--quiet', head, '--', ...both])
        await whole(['read-tree', '-m', '-u', next, head])
        await call(['update-ref', '-m', 'tasweer: back to before the update', 'HEAD', head, next])
      } catch (error) {
        put(after)
        if (both.length) await whole(['reset', '--quiet', next, '--', ...both]).catch(() => {})
        throw error
      }
    },
    /** An update that asks nobody. Where both sides have changed the same thing, nothing is done at all. */
    async update(sent = [], follow) {
      const plan = await this.plan(sent, follow)
      if (!plan) return { clash: [], dependencies: false }
      const clash = [...new Set([...plan.clash, ...plan.disputes.filter((d) => d.kind !== 'added').map((d) => d.file)])]
      if (clash.length) return { clash, dependencies: false }
      await this.carryOut(plan)
      return { clash: [], dependencies: plan.dependencies }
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
     * @param {{ file: string, content: string }[]} files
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
