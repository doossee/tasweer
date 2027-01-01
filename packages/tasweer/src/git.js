import { execFile } from 'node:child_process'
import { isUtf8 } from 'node:buffer'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { reads } from './blobs.js'
import { isDart } from './dart/module.js'
import { isAlike } from './outline.js'
import { lineMap } from './rebase.js'
import { CODE, codeAt, loose, moves, nameOnDisk, takenBy } from './renames.js'
import { fileKey, isHarmless, isSound, keyIn, settle } from './settle.js'

/** Written by tools and not by people. The next install makes it right. */
const LOCK = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|pubspec\.lock)$/
const DEPENDENCIES = /(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|pubspec\.(yaml|lock))$/
/** What git keeps in its own folder for as long as it is in the middle of something. To move commits it may have to merge or to pick some, so that comes first. */
const MARKS = ['rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']
/** Branches that live on and that nobody works in directly. Any other one is somebody's task. */
const LASTING = /^(develop|development|dev|main|master|trunk|next|stage|staging|prod|production|release)$|^release\//

const isSame = (a, b) => (a === null || b === null ? a === b : a.equals(b))
/** Words of a file, or null when it is a picture or the like. A pointer of Git LFS only stands for one. */
const wordsOf = (bytes) => (bytes === null || bytes.includes(0) || !isUtf8(bytes) || bytes.subarray(0, 40).toString().startsWith('version https://git-lfs') ? null : bytes.toString())
/** Files that are joined by what they say, and not only line by line. */
const READ = /\.([cm]?[jt]sx?|vue|svelte|astro|html|json|dart|arb)$/i

/**
 * A thing that both sides have changed, each in its own way. `layer` tells where the person's version is: in commits, or in files that are in no commit yet.
 * A `file` that cannot be taken apart is a dispute as a whole: `by` has removed it, or else there are two versions of it.
 * @typedef {import('./settle.js').Dispute & { file: string, layer: 'commits' | 'files', texts: { base: string | null, mine: string | null, theirs: string | null }, bytes?: { mine: Buffer | null, theirs: Buffer | null } }} Dispute
 */

/** The runs of lines that the others' side of a dispute stands on, from the first to the last. */
function linesIn({ kind, theirs, texts }) {
  if (!theirs || texts.theirs === null) return []
  const lineOf = (place) => texts.theirs.slice(0, place).split('\n').length
  if (typeof theirs !== 'string') return [theirs].flat().map((u) => [lineOf(u.start), lineOf(kind === 'tag' ? u.start : u.end)])
  const at = texts.theirs.indexOf(theirs)
  return at < 0 ? [] : [[lineOf(at), lineOf(at + theirs.trimEnd().length)]]
}

/** Code that the others have taken away. */
function goneIn({ base, texts }) {
  if (typeof base === 'string') return base.trim()
  const [unit] = [base].flat()
  return unit?.start === undefined || !texts.base ? null : texts.base.slice(unit.start, unit.end)
}

export function git(root) {
  const call = (args, { input, env, cwd = root, raw, bytes, timeout, signal } = {}) =>
    new Promise((resolve, reject) => {
      const child = execFile('git', args, { cwd, timeout, signal, env: { ...process.env, ...env }, maxBuffer: 1 << 26, encoding: bytes ? 'buffer' : 'utf8' }, (error, stdout, stderr) =>
        error ? reject(Object.assign(error, { stdout, stderr })) : resolve(raw || bytes ? stdout : stdout.trim()))
      if (input === undefined) return
      // It may stop before it has read everything, and says why in its own way.
      child.stdin.on('error', () => {})
      child.stdin.end(input)
    })
  const ref = (name) => call(['rev-parse', '--verify', '--quiet', name]).catch(() => null)
  /** From the top of the repository, which may hold more than this project. */
  let top = null
  const whole = async (args, options) => call(args, { ...options, cwd: (top ??= await call(['rev-parse', '--show-toplevel'])) })
  /** What the branches were like the last time. In a long history it takes git a while to count. */
  let stood = { out: null }
  let place = null
  /** Where the project is in it, as the beginning of a path. */
  const prefixOf = async () => (place ??= await call(['rev-parse', '--show-prefix']))
  /** A file by the name that it is read by. What the names in one of Dart are depends on where in the project it stands. */
  const inProject = async (file) => (isDart(file) ? path.posix.relative(await prefixOf(), file) : file)
  const list = async (args) => (await whole(args, { raw: true })).split('\0').filter(Boolean)
  /** Names that git has for the files in the folder, by what a Mac makes of them. */
  const known = new Map()
  const learn = async () => {
    known.clear()
    for (const file of await list(['ls-files', '-z'])) known.set(loose(file), [...(known.get(loose(file)) ?? []), file])
  }
  /**
   * Whether this very file is in the folder. A Mac also finds `card.tsx` when it is asked for `Card.tsx`, and it is the one that git has.
   * Somebody may have made a letter of its name a capital one, and git does not notice that.
   */
  const isHere = (file) => {
    const name = nameOnDisk(top, file)
    if (name === null) return false
    const names = known.get(loose(file)) ?? []
    return file === ([name, file].find((one) => names.includes(one)) ?? names.find((one) => nameOnDisk(top, one) === name) ?? file)
  }
  /** Files of the developer's own that are not in a commit yet, the new ones too. */
  const own = async () => {
    // An update leaves the folders of submodules as they are, and that is nobody's change.
    const [changed, fresh] = await Promise.all([list(['diff', '--name-only', '--no-renames', '--ignore-submodules=all', '-z', 'HEAD']), list(['ls-files', '--others', '--exclude-standard', '-z']), learn()])
    return new Set([...changed, ...fresh])
  }
  /** What would be different in `to`, and all that is the developer's own. Files that git has been told to ignore are no less so, but it writes over them without a word. */
  const newsIn = async (to) => {
    const [lines, mine] = await Promise.all([list(['diff', '--name-status', '--no-renames', '-z', 'HEAD', to]), own()])
    const changed = lines.filter((_, i) => i % 2)
    changed.forEach((file, i) => lines[i * 2] === 'A' && isHere(file) && mine.add(file))
    return { changed, mine }
  }
  /** Files of one commit that have other names in another one, by the names that they had. */
  const renamesIn = async (from, to) => {
    const lines = await list(['diff', '--name-status', '--find-renames', '--diff-filter=R', '-z', from, to])
    return new Map(lines.flatMap((_, i) => (i % 3 ? [] : [[lines[i + 1], lines[i + 2]]])))
  }
  const upstreamOf = async (branch) => {
    if (!branch) return null
    const [set, there] = await Promise.all([call(['for-each-ref', '--format=%(upstream:short)', `refs/heads/${branch}`]), ref(`refs/remotes/origin/${branch}`)])
    // A task follows the branch that it was made from, but only until it has a place of its own on the server.
    if (set && !(there && LASTING.test(set.slice(set.indexOf('/') + 1)))) return (await ref(`refs/remotes/${set}`)) ? set : null
    return there ? `origin/${branch}` : null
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
  /**
   * What has come between two commits, the newest first. A request that was merged is one change: it is called as the request was, and is by the one who has made it.
   * What only joins others is none. The person who works here has no name.
   * @returns {Promise<{ changes: Change[], of: Map<string, Change>, commits: Map<string, { name: string | null, at: string }> }>} also which change each of the commits has come with
   * @typedef {{ id: string, title: string, name: string | null, at: string }} Change
   */
  const changesIn = async (range) => {
    const [out, me] = await Promise.all([call(['log', '--topo-order', '-n', '1000', '-z', '--format=%H%x1f%P%x1f%aI%x1f%ae%x1f%an%x1f%s%x1f%b', range], { raw: true }), call(['config', 'user.email']).catch(() => '')])
    const commits = new Map(out.split('\0').filter(Boolean).map((line) => {
      const [id, parents, at, email, name, title, body] = line.split('\x1f')
      return [id, { id, parents: parents.split(' '), at, name: email === me ? null : name, title, body }]
    }))
    const reach = (start) => {
      const found = new Set()
      for (const next = [start]; next.length; ) {
        const id = next.pop()
        if (!commits.has(id) || found.has(id)) continue
        found.add(id)
        next.push(...commits.get(id).parents)
      }
      return found
    }
    const [changes, of] = [[], new Map()]
    const tell = (change, ids) => {
      changes.push(change)
      for (const id of ids) if (!of.has(id)) of.set(id, change)
    }
    for (const { id, parents: [first, second], at, name, title, body } of commits.values()) {
      if (of.has(id)) continue
      if (!second) {
        tell({ id, title, name, at }, [id])
        continue
      }
      // A server says which branches it joins, and what for in the next line. Whoever has only brought a branch up to date says nothing of the kind.
      const about = /^Merged? /.test(title) ? body.split('\n').find((line) => line.trim() && !/^(#|\*|See merge request|Merge )/.test(line))?.trim() : title
      if (!about || !commits.has(second)) continue
      const before = reach(first)
      tell({ id, title: about, name: commits.get(second).name, at }, [id, ...[...reach(second)].filter((one) => !before.has(one))])
    }
    return { changes, of, commits }
  }
  /** The commits that lines of a file have come with, the numbers of lines first. Those from before the range are left out. */
  const blame = async (range, file, places) => {
    const out = await whole(['blame', '--porcelain', ...places.map(([from, to]) => `-L${from},${to}`), range, '--', file], { raw: true })
    const [lines, before] = [[], new Set()]
    for (const line of out.split('\n')) {
      const [, id, at] = line.match(/^([0-9a-f]{40,}) \d+ (\d+)/) ?? []
      if (id) lines.push([Number(at), id])
      else if (line === 'boundary') before.add(lines.at(-1)[1])
    }
    return lines.filter(([, id]) => !before.has(id))
  }
  /**
   * What somebody is in the middle of here, by the mark that git has for it.
   * While commits are moved to another place, the folder is on no branch: `branch` is the one that they are of, `start` where it was, `tip` what they are moved onto, and `were` tells what those that are there already were before. A merge brings its `tip`.
   * @returns {Promise<{ mark: string, tip?: string, branch?: string, start?: string, were?: Map<string, string> } | null>}
   */
  const begun = async () => {
    const files = (await call(['rev-parse', ...MARKS.flatMap((mark) => ['--git-path', mark])])).split('\n').map((file) => path.resolve(root, file))
    const i = files.findIndex((file) => fs.existsSync(file))
    // Files that were put aside and have not fitted any more leave no other mark.
    if (i < 0) return (await call(['ls-files', '--unmerged', ':/'])) ? { mark: 'index' } : null
    const mark = MARKS[i]
    if (mark !== 'rebase-merge') return { mark, ...(mark === 'MERGE_HEAD' && { tip: mark }) }
    const said = (file) => (fs.existsSync(path.join(files[i], file)) ? fs.readFileSync(path.join(files[i], file), 'utf8').trim() : '')
    const [name, start, tip, moved] = ['head-name', 'orig-head', 'onto', 'rewritten-list'].map(said)
    return { mark, tip, start, were: new Map(moved.split('\n').map((line) => line.split(' ').reverse())), ...(name.startsWith('refs/heads/') && { branch: name.slice(11) }) }
  }
  /** Nobody else is in the middle of something here. */
  const idle = async () => {
    if (await begun()) throw new Error('В папке не закончено слияние или перенос коммитов. Что с этим делать, видно в меню ветки.')
  }
  const stat = (file) => {
    try {
      return fs.lstatSync(path.join(top, file))
    } catch {
      return null
    }
  }
  const read = (file) => (stat(file)?.isFile() && isHere(file) ? fs.readFileSync(path.join(top, file)) : null)
  const put = (files) => {
    // First what goes. A new name may differ from the old one by the size of a letter, and as long as the file is there, a Mac would not call it otherwise.
    const next = new Set([...files].flatMap(([file, content]) => (content === null ? [] : [nameOnDisk(top, file)])))
    for (const [file, content] of files) if (content === null && (isHere(file) || next.has(nameOnDisk(top, file)))) fs.rmSync(path.join(top, file), { force: true })
    for (const [file, content] of files) {
      if (content === null) continue
      const at = path.join(top, file)
      fs.mkdirSync(path.dirname(at), { recursive: true })
      fs.writeFileSync(at, content)
    }
  }
  /** A file as git keeps it, by its number or by `develop:src/Page.tsx`. */
  const blob = reads(whole)
  const forFolder = reads(whole, true)
  /** A file of a commit as it would be in the folder. */
  const bytesAt = (tree, file) => forFolder(`${tree}:${file}`, file)
  /** The same as words. A picture would be spoiled by that. */
  const readAt = async (tree, file) => (await bytesAt(tree, file))?.toString() ?? null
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
  const combine = async (file, { base, mine, theirs }, { pick, shape, join }) => {
    if (isSame(mine, theirs) || isSame(base, theirs)) return { content: mine, disputes: [] }
    if (isSame(base, mine) || LOCK.test(file)) return { content: theirs, disputes: [] }
    const texts = { base: wordsOf(base), mine: wordsOf(mine), theirs: wordsOf(theirs) }
    const isWhole = Object.values(texts).includes(null)
    const plain = isWhole ? null : await join(texts.mine, texts.base, texts.theirs)
    const own = await inProject(file)
    if (plain !== null && isSound(own, plain, texts)) return { content: Buffer.from(plain), disputes: [] }
    // Half of one drawing and half of another make no picture.
    if (isWhole || /\.svg$/i.test(file)) {
      const by = mine === null ? 'mine' : theirs === null ? 'theirs' : undefined
      const key = fileKey(file, by, theirs ?? base)
      const side = pick(key) ?? null
      return { content: side === 'mine' ? mine : theirs, disputes: [{ key, kind: 'file', side, ...(by && { by }), base: null, mine: null, theirs: null, file, texts: { base: null, mine: null, theirs: null }, bytes: { mine, theirs } }] }
    }
    const { text, disputes } = settle(own, texts, (key) => pick(keyIn(file, key)))
    return { content: Buffer.from(await shape(file, texts.theirs, text)), disputes: disputes.map((d) => ({ ...d, key: keyIn(file, d.key), file, texts })) }
  }
  /**
   * Commits of the person's own, or others, and new ones as one tree. Files that git cannot join by itself come in all their versions.
   * A new file stays in its folder when the others leave it: the code that has come with it looks for it there. `how` is what git is asked to do otherwise than it is used to.
   */
  const joinCommits = async (tip, head = 'HEAD', how = ['-c', 'merge.directoryRenames=false']) => {
    const out = await whole([...how, 'merge-tree', '--write-tree', '--no-messages', '-z', head, tip], { raw: true }).catch((error) => {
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
  /** Two versions with a common one before them, as commits that can be joined. */
  const asPair = async (base, ...versions) => {
    const commit = async (tree, ...parents) => call(['-c', 'user.name=Tasweer', '-c', 'user.email=tasweer@localhost', 'commit-tree', `${tree}^{tree}`, ...parents.flatMap((p) => ['-p', p]), '-m', 'Tasweer'])
    const before = await commit(base)
    return Promise.all(versions.map((version) => commit(version, before)))
  }
  /** What git makes of a commit by itself when it moves it onto another one. */
  const movedOnto = async (place, commit) => {
    const [mine, theirs] = await asPair(`${commit}^`, place, commit)
    return joinCommits(theirs, mine, [])
  }
  /** Files that somebody has gone on with since git has stopped in the folder: they are not as it has left them there. Null when it is in commits already. */
  const byHand = async ({ start, tip, were }) => {
    // Most of those that are in their new place say the same as before. What joins others there is never told of.
    const others = start ? (await call(['cherry', start, 'HEAD', tip])).split('\n').flatMap((line) => (line.startsWith('+') ? [line.slice(2)] : [])) : []
    if (start && (await call(['rev-list', '--merges', '-n', '1', `${tip}..HEAD`]))) return null
    for (const commit of others) {
      const { tree, files } = were.has(commit) ? await movedOnto(`${commit}^`, were.get(commit)) : {}
      if (files?.size !== 0 || tree !== (await ref(`${commit}^{tree}`))) return null
    }
    const { tree } = start ? await movedOnto('HEAD', 'REBASE_HEAD') : await joinCommits('MERGE_HEAD', 'HEAD', [])
    // Commits go back to their old place over everything there is in the folder, and a merge only over what it has brought.
    const looks = [['HEAD', tree], ['--cached', 'HEAD'], ...(start ? [[tree], ['--diff-filter=A', tree, start]] : [])]
    const [found] = await Promise.all([Promise.all(looks.map((between) => list(['diff', '--name-only', '--no-renames', '--ignore-submodules=all', '-z', ...between]))), learn()])
    // What stands beside the marks of git is only how the two sides are called.
    const plain = (bytes) => wordsOf(bytes)?.replace(/^(<{7}|\|{7}|>{7}) .*/gm, '$1')
    const isAsLeft = async (file) => {
      const [now, left] = [read(file), await bytesAt(tree, file)]
      return isSame(now, left) || (now !== null && left !== null && plain(now) !== undefined && plain(now) === plain(left))
    }
    const files = [...new Set(found.flat())]
    const own = []
    // There may be a lot of pictures among them, more than there is room for at once.
    while (files.length) {
      const row = files.splice(0, 60)
      const same = await Promise.all(row.map(isAsLeft))
      own.push(...row.filter((_, i) => !same[i]))
    }
    return own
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
      await whole(['add', '--force', '--', ...files], { env })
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
  /**
   * What git has to take for the commit that the folder is on, to go from there to another one. It removes no file that somebody has changed,
   * and would rather not go at all. Of those that stay although the other commit has none it must not know, and on a Mac a file stays under its old name too when only the size of a letter has changed.
   */
  const without = async (commit, to, files) => {
    if (!files.length) return commit
    const [here, there] = await Promise.all([commit, to].map(async (at) => new Set(await list(['ls-tree', '-z', '--name-only', at, '--', ...files]))))
    const kept = files.filter((f) => here.has(f) && !there.has(f) && stat(f)?.isFile())
    return kept.length ? treeWith(commit, kept.map((file) => ({ file, content: null })), '') : commit
  }
  /** Takes the folder from one commit to another one, with these files over it. If it is there already, it stays so. The branch does not move. */
  const lay = async (from, to, over) => {
    const both = [...over.keys()]
    put(over)
    if (both.length) await whole(['reset', '--quiet', to, '--', ...both])
    await whole(['read-tree', '-m', '-u', await without(from, to, both), to])
  }
  /**
   * Gives folders the names that git has for them. On a Mac a folder keeps its own when only the size of a letter in it has changed and there is something else inside,
   * if only what the Finder has left. The site would take its files from there by the one name, and all that is remembered of them goes by the other.
   */
  const nameFolders = async (from, to) => {
    const lines = await list(['diff', '--name-status', '--no-renames', '--diff-filter=AD', '-z', from, to])
    const names = (is) => lines.filter((_, i) => i % 2 && lines[i - 1] === is)
    const gone = new Map(names('D').map((file) => [loose(file), file.split('/')]))
    const files = names('A').filter((file) => gone.has(loose(file)))
    if (!files.length) return
    const [prefix] = await Promise.all([call(['rev-parse', '--show-prefix']), learn()])
    const isInUse = (folder) => prefix.startsWith(folder) || [...known.values()].flat().some((file) => file.startsWith(folder))
    for (const file of files) {
      const [was, is] = [gone.get(loose(file)), nameOnDisk(top, file)?.split('/')]
      const folders = file.split('/').slice(0, -1)
      folders.forEach((name, i) => {
        const [old, next] = [was[i], name].map((one) => [...folders.slice(0, i), one].join('/'))
        if (old !== next && is?.[i] === was[i] && !isInUse(`${old}/`)) fs.renameSync(path.join(top, old), path.join(top, next))
      })
    }
  }
  return {
    call,
    ref,
    merge,
    unattended,
    serverOf,
    idle,
    /** A commit over another one that no branch shows. The files are named from the project, or from the top with an empty `prefix`. */
    commitOver: async (commit, files, message, prefix) => call(['commit-tree', await treeWith(commit, files, prefix), '-p', commit, '-m', message]),
    /** Whether one commit has all of another one. */
    isIn: (one, other) => call(['merge-base', '--is-ancestor', one, other]).then(() => true, () => false),
    /** Whether two commits can be merged by a server, where nobody is asked about anything. */
    goTogether: async (one, other) => !(await joinCommits(one, other)).files.size,
    /** Files of one commit that have other names in another one, by the names that they had. All of them from the top. */
    renames: renamesIn,
    /** The repository's own folder, and the project's place in it. */
    async place() {
      const [found, prefix] = await Promise.all([call(['rev-parse', '--show-toplevel']), call(['rev-parse', '--show-prefix'])])
      return { top: found, prefix }
    },
    /** A file of the project as it is in a commit, by its path from the project. */
    at: async (commit, file) => readAt(commit, `${await prefixOf()}${file}`),
    /** The same for a picture. With an empty `prefix` the path is from the top. */
    bytes: async (commit, file, prefix) => bytesAt(commit, `${prefix ?? (await prefixOf())}${file}`),
    /**
     * Whether something sent is in another commit already: as it is, or put together with the changes
     * of others into a new one.
     * @param {{ base: string, commit: string, tip: string }} sent
     * @param {string[]} [only] of the files that were sent, by their path from the top
     */
    async holds(there, { base, commit, tip }, only) {
      if (await this.isIn(tip, there)) return true
      const files = only ?? (await list(['diff', '--name-only', '--no-renames', '-z', base, commit]).catch(() => []))
      if (!files.length) return false
      let moved = null
      const versions = await Promise.all(files.map((file) => Promise.all([base, commit, there].map((at) => readAt(at, file)))))
      for (const [i, file] of files.entries()) {
        let [was, wanted, is] = versions[i]
        if (wanted === is) continue
        let name = file
        if (is === null) {
          moved ??= moves(await renamesIn(commit, there))
          name = moved.names.get(file)
          if (name) is = await readAt(there, name)
          if (name) [was, wanted] = [was, wanted].map((text) => text && codeAt(text, file, name, moved))
        }
        if (was === null || wanted === null || is === null) return false
        if ((await merge(is, was, wanted)) === is) continue
        // Others may have changed the lines next to it.
        if ([was, wanted, is].some((text) => text.includes('\0'))) return false
        const own = await inProject(name)
        const { text, disputes } = settle(own, { base: was, mine: wanted, theirs: is })
        if (disputes.length || !isAlike(own, text, is)) return false
      }
      return true
    },
    /** What a file is called now that was there in one of the commits that the folder has been on. Null when it is gone for good, or when nobody can tell. */
    async nameNow(file) {
      const been = [...new Set((await call(['reflog', '--format=%H', '-n', '200']).catch(() => '')).split('\n').filter(Boolean))]
      const found = been.length ? (await call(['cat-file', '--batch-check=%(objecttype)'], { input: been.map((commit) => `${commit}:${file}\n`).join('') })).split('\n') : []
      const last = been[found.indexOf('blob')]
      return last ? ((await renamesIn(last, 'HEAD')).get(file) ?? null) : null
    },
    /** The branch and how far it is from the one it follows, or from another one on a server, as of the last fetch. */
    async status(follow) {
      const nothing = { branch: null, upstream: null, ahead: 0, behind: 0 }
      try {
        await call(['rev-parse', '--is-inside-work-tree'])
      } catch {
        return { repo: false, ...nothing }
      }
      const branch = (await call(['branch', '--show-current']).catch(() => '')) || ((await begun().catch(() => null))?.branch ?? '')
      const upstream = follow ?? (await upstreamOf(branch).catch(() => null))
      if (!upstream) return { repo: true, ...nothing, branch }
      const [ahead, behind] = (await call(['rev-list', '--left-right', '--count', `HEAD...refs/remotes/${upstream}`]).catch(() => '0 0')).split(/\s+/).map(Number)
      return { repo: true, branch, upstream, ahead, behind }
    },
    /**
     * The branches of a server that live on, its main one first. When this one is somebody's task, it is for one of them: the one that has the most of it already.
     * `fresh` tells how much there is new in the branch that it follows, and `ahead` how much in the one that it is for. The task is `over` when that one has all of it.
     * @returns {Promise<{ lasting: string[], isTask: boolean, base: string | null, fresh: number, ahead: number, over: boolean }>}
     */
    async standing(branch, server, upstream = null) {
      const at = `refs/remotes/${server}/`
      const names = [...['HEAD', 'develop', 'dev', 'main', 'master'].map((name) => at + name), ...(branch ? [`refs/heads/${branch}`] : []), ...(upstream ? [`refs/remotes/${upstream}`] : [])]
      // While commits are moved to another place, the folder is not where its branch is.
      const [out, head] = await Promise.all([call(['for-each-ref', '--format=%(refname) %(objectname) %(symref)', ...names]), ref('HEAD')])
      if (stood.out === out && stood.head === head) return stood
      const refs = out.split('\n').map((line) => line.split(' '))
      const main = refs.find(([ref]) => ref === `${at}HEAD`)?.[2].slice(at.length)
      const lasting = [...new Set([main, 'develop', 'dev', 'main', 'master'])].filter((name) => name && (name === main || refs.some(([ref]) => ref === at + name)))
      const isTask = Boolean(branch) && branch !== main && !LASTING.test(branch)
      let [base, least] = [null, Infinity]
      // After a release both have all of it, and a task goes on to where others work.
      for (const name of isTask ? lasting.toSorted((a, b) => /^dev/.test(b) - /^dev/.test(a)) : []) {
        const far = Number(await call(['rev-list', '--count', `${at}${name}..refs/heads/${branch}`]))
        if (far < least) [base, least] = [name, far]
      }
      const [fresh, ahead] = await Promise.all([upstream, base && `${server}/${base}`].map(async (from) => (from ? (await this.changes(from)).length : 0)))
      return (stood = { out, head, lasting, isTask, base, fresh, ahead, over: Boolean(base) && (await this.isOver(`refs/heads/${branch}`, at + base, least)) })
    },
    /** Whether a branch has done all that it is for: `own` commits of it are not in the other one as they are, but may have been put into one there. A branch that nobody has done anything in yet is not over. */
    async isOver(branch, there, own) {
      if (own) return this.holds(there, { base: await call(['merge-base', there, branch]), commit: branch, tip: branch })
      // What was merged stands beside the line of the other branch, and what has only begun stands on it.
      const [, on] = (await call(['rev-list', '--first-parent', '--parents', `${branch}..${there}`])).split('\n').at(-1).split(' ')
      return Boolean(on) && on !== (await ref(branch))
    },
    /** What there is in a branch of a server that the folder's does not have yet, the newest first. */
    changes: async (from) => (await changesIn(`HEAD..refs/remotes/${from}`)).changes,
    /**
     * What has been begun in the folder past Tasweer, in a terminal or a code editor, and has not been finished. `by` is the branch of the server that it was to bring, when it is one of these.
     * @param {(string | null)[]} branches
     */
    async stuck(branches) {
      const now = await begun()
      if (!now) return null
      // Whoever puts commits of their own in order brings nothing.
      const isUpdate = now.tip && !(await this.isIn(now.tip, now.start ?? 'HEAD'))
      for (const by of isUpdate ? branches.filter(Boolean) : []) if (await this.isIn(now.tip, `refs/remotes/${by}`)) return { by }
      return { by: null }
    },
    /** Takes an update from this branch back that was begun past Tasweer, and the folder becomes what it was before it. What somebody has joined by hand since then is their work, and then nothing is touched. */
    async setAside(by) {
      if (!by || (await this.stuck([by]))?.by !== by) return
      const now = await begun()
      const own = await byHand(now).catch(() => null)
      if (!own) throw new Error('Вы уже соединяете сами. Закончите это там же, где начали, иначе сделанное пропадёт.')
      if (own.length) throw new Error(`Вы уже соединяете сами: ${own.slice(0, 3).join(', ')}${own.length > 3 ? ' и другие файлы' : ''}. Закончите это в редакторе кода, иначе сделанное пропадёт.`)
      await call([now.start ? 'rebase' : 'merge', '--abort'])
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
     * What an update has to join: the commits of both sides, and the files over them that are in no commit. Nothing in the folder changes.
     * @param {{ base: string, commit: string, tip: string, disk: string | null }[]} sent
     * @param {string} [follow] a branch of a server, when it is not the one that the developer's follows
     * @param {(names: Map<string, string>, takes: [string, string[]][]) => Promise<Map<string, string>>} [aliasesOf] tells of addresses that do not begin at the file itself which of them lead to these files, and what they are going to be
     * @returns null when there is nothing new. `clash` are files that no choice helps with, `files` those that will be different, and `moved` those that others have called otherwise
     */
    async ground(sent = [], follow, aliasesOf = async () => new Map()) {
      await idle()
      const { branch, upstream, ahead, behind } = await this.status(follow)
      if (!behind) return null
      const [head, tip] = await Promise.all([ref('HEAD'), ref(`refs/remotes/${upstream}`)])
      const clash = []
      const isFile = ({ mode } = { mode: '100' }) => mode.startsWith('100')
      let tree = tip
      const commits = new Map()
      if (ahead) {
        const joined = await joinCommits(tip)
        tree = joined.tree
        const apart = await Promise.all([...joined.files].map(async ([file, { base, mine, theirs }]) => {
          const sides = [base, mine, theirs]
          return [file, sides, ...(await Promise.all(sides.map((version) => (version ? blob(version.oid) : null))))]
        }))
        for (const [file, sides, base, mine, theirs] of apart) {
          // Two files that have become one are versions of their own already, with the marks of git in them.
          const isTorn = [mine, theirs].some((bytes) => /^<{7,} [^]*^>{7,} /m.test(wordsOf(bytes) ?? ''))
          if (isTorn || !sides.every(isFile) || sides.filter(Boolean).length < 2) clash.push(file)
          else commits.set(file, { base, mine, theirs })
        }
        // Line by line two good files may make a bad one: the same import twice, or half of a tag.
        const touched = (await touchedByBoth(tip)).filter(({ file }) => !joined.files.has(file) && READ.test(file))
        const together = await Promise.all(touched.map(({ file, start }) => Promise.all([file, ...[start, head, tip, tree].map((at) => blob(`${at}:${file}`))])))
        for (const [file, base, mine, theirs, now] of together) {
          if (![base, mine, theirs, now].map(wordsOf).includes(null) && !isSound(await inProject(file), String(now), { base: String(base), mine: String(mine), theirs: String(theirs) })) commits.set(file, { base, mine, theirs, now })
        }
      }
      const [{ changed, mine }, renamed] = await Promise.all([newsIn(tree), renamesIn('HEAD', tree)])
      // git goes along with files that are called otherwise by now, but only in commits. Under that name there may be something of the developer's own already.
      const names = new Map([...renamed].filter(([, file]) => !mine.has(file)))
      const codes = names.size ? [...mine].filter((f) => CODE.test(f) || isDart(f)).map((f) => [f, wordsOf(read(f)) ?? '']) : []
      const moved = moves(names, names.size ? await aliasesOf(names, codes.map(([f, code]) => [f, takenBy(code)])) : undefined)
      // Those that only take something from such files change too.
      const users = codes.filter(([f, code]) => codeAt(code, f, f, moved) !== code).map(([f]) => f)
      const files = [...new Set([...changed, ...commits.keys(), ...users])]
      const both = files.filter((f) => mine.has(f) && !clash.includes(f))
      // Sent files that have come back are not a second version of the same thing.
      const back = []
      if (both.length) for (const one of sent) if (one.disk && (await this.holds(tree, one))) back.push(one.disk)
      const brought = (bytes, file, next) => (names.size && wordsOf(bytes) !== null ? Buffer.from(codeAt(wordsOf(bytes), file, next, moved)) : bytes)
      for (const [file, versions] of commits) for (const side of ['base', 'mine']) versions[side] = brought(versions[side], moved.was.get(file) ?? file, file)
      const over = new Map()
      // What the developer has removed stays so, whatever it is called there.
      const nexts = both.map((file) => (read(file) === null ? file : (names.get(file) ?? file)))
      const kinds = new Map((both.length ? await list(['ls-tree', '-z', tree, '--', ...nexts]) : []).map((line) => [line.slice(line.indexOf('\t') + 1), line]))
      const bases = await Promise.all(both.map((file) => bytesAt(head, file)))
      for (const [i, file] of both.entries()) {
        const next = nexts[i]
        const here = stat(file)
        if (!(kinds.get(next) ?? '100').startsWith('100') || (here && !here.isFile())) {
          clash.push(file)
          continue
        }
        let base = bases[i]
        for (const commit of back) {
          const [now, was] = await Promise.all([commit, `${commit}^`].map((at) => bytesAt(at, file)))
          if (now !== null && !isSame(now, was)) base = now
        }
        over.set(next, { base: brought(base, file, next), mine: brought(read(file), file, next), ...(next !== file && { was: file }) })
      }
      // One and the same thing may be asked for with several answers.
      const [found, tried] = [new Map(), []]
      const there = (file) => (found.has(file) ? found : found.set(file, bytesAt(tree, file))).get(file)
      const join = async (...three) => {
        let known = tried.find(({ of }) => of.every((text, i) => text === three[i]))
        if (!known) tried.push((known = { of: three, text: await merge(...three) }))
        return known.text
      }
      return { clash, files, dependencies: files.some((f) => DEPENDENCIES.test(f)), branch, upstream, ahead, head, tip, tree, commits, over, moved, there, join }
    },
    /**
     * What an update would make of the folder with these answers. Nothing in it changes yet.
     * @param {NonNullable<Awaited<ReturnType<ReturnType<typeof git>['ground']>>>} ground
     * @param {{ pick?(key: string): 'mine' | 'theirs' | 'both' | undefined, shape?(file: string, before: string, after: string): Promise<string> | string }} [how]
     *   what the person has said about a dispute, and what makes a file that was put together look like the others of the project
     * @returns what it was made from, and besides that `disputes`, and `after`, which tells what a file will be
     */
    async plan(ground, { pick = () => undefined, shape = (file, before, after) => after } = {}) {
      const how = { pick, shape, join: ground.join }
      /** @type {Dispute[]} */
      const disputes = []
      const settled = new Map()
      for (const [file, { now = null, ...versions }] of ground.commits) {
        const { content, disputes: found } = await combine(file, versions, how)
        disputes.push(...found.map((d) => ({ ...d, layer: 'commits' })))
        if (!now || !isSame(content, now)) settled.set(file, content)
      }
      const inCommits = async (file) => (settled.has(file) ? settled.get(file) : ground.there(file))
      await Promise.all([...ground.over.keys()].map(inCommits))
      const merged = new Map()
      for (const [file, { was, ...versions }] of ground.over) {
        const { content, disputes: found } = await combine(file, { ...versions, theirs: await inCommits(file) }, how)
        merged.set(file, content)
        if (was) merged.set(was, null)
        // The same place in a commit and in the file over it is one question, about what the person sees now.
        for (const d of found) {
          const same = disputes.findIndex((o) => o.file === file && o.key === d.key)
          disputes.splice(same < 0 ? disputes.length : same, same < 0 ? 0 : 1, { ...d, layer: 'files' })
        }
      }
      const after = async (file) => (merged.has(file) ? merged.get(file) : ground.files.includes(file) ? inCommits(file) : read(file))
      return { ...ground, disputes, settled, merged, after }
    },
    /**
     * Brings the branch up to date the way it was planned. The developer's uncommitted changes stay, except those that were
     * sent and are in the new code already.
     * @returns what `back` needs to know to undo it
     */
    async carryOut({ tree, settled, branch, upstream, ahead, head, tip, merged, over }) {
      const both = [...merged.keys()]
      const before = new Map(both.map((f) => [f, read(f)]))
      let next = tip
      if (ahead) {
        const joined = settled.size ? await treeWith(tree, [...settled].map(([file, content]) => ({ file, content })), '') : tree
        const signed = (await call(['config', '--type=bool', '--default=false', 'commit.gpgSign'])) === 'true'
        next = await call(['commit-tree', joined, '-p', head, '-p', tip, ...(signed ? ['-S'] : []), '-m', `Merge remote-tracking branch '${upstream}' into ${branch}`])
      }
      if (both.length) await backup(both.filter((f) => !over.get(f)?.was))
      try {
        // The work of both sides is in the files from here on: a hook of the project may take long, and Tasweer may be closed meanwhile.
        put(merged)
        // git leaves files alone that are staged as they will be.
        if (both.length) await whole(['reset', '--quiet', next, '--', ...both])
        const from = await without(head, next, both)
        if (from === head) await whole(['-c', 'merge.autoStash=false', 'merge', '--quiet', '--ff-only', next])
        else {
          await whole(['read-tree', '-m', '-u', from, next])
          await call(['update-ref', '-m', `merge ${upstream}: Fast-forward`, 'HEAD', next, head])
          await whole(['hook', 'run', '--ignore-missing', 'post-merge', '--', '0']).catch(() => {})
        }
        await nameFolders(head, next).catch(() => {})
      } catch (error) {
        // git may have been stopped in a hook of the project, and then all is done already.
        if ((await ref('HEAD')) !== next) {
          await lay(next, head, before).catch(() => {})
          throw error
        }
      }
      return { head, next, before, after: merged }
    },
    /**
     * Who has made what the person's versions argue with, when, and what for: by the lines that the other version stands on. The person who works here has no name.
     * What the others have taken away stands on none, and there it is the last one who has touched this code. Where not even that is known, it is whoever has worked on the file alone, without a title.
     * @param {(import('./settle.js').Dispute & { file: string, texts: Record<'base' | 'theirs', string | null> })[]} disputes
     * @param {import('./renames.js').Moved} [moved] files that were called otherwise before
     * @returns {Promise<Map<string, { name: string | null, at: string, title: string | null }>>} by the keys of the disputes
     */
    async authorsOf(disputes, from, to, { was } = moves(new Map())) {
      const range = `${from}..${to}`
      const { of, commits } = await changesIn(range)
      const order = [...commits.keys()]
      const found = new Map()
      const inFile = async (file) => {
        const names = [file, ...(was.has(file) ? [was.get(file)] : [])]
        const own = disputes.filter((d) => d.file === file)
        const text = own.some((d) => d.theirs) ? await readAt(to, file) : null
        // What is going to be in the folder may have lines of the person's as well, and then the numbers are others.
        const numbers = new Map([...new Set(own.map((d) => d.texts.theirs))].map((theirs) => [theirs, theirs === null || text === null || theirs === text ? null : lineMap(theirs, text)]))
        const inTip = ({ texts }, [from, to]) => {
          const lines = Array.from({ length: to - from + 1 }, (_, i) => numbers.get(texts.theirs)?.get(from + i) ?? (numbers.get(texts.theirs) ? [] : from + i)).flat()
          return lines.length ? [[Math.min(...lines), Math.max(...lines)]] : []
        }
        const places = new Map(own.map((d) => [d, text === null ? [] : linesIn(d).flatMap((run) => inTip(d, run))]))
        const asked = [...places.values()].flat()
        const lines = asked.length ? await blame(range, file, asked).catch(() => []) : []
        const log = async (...only) => (await whole(['log', '--format=%H', ...only, range, '--', ...names]).catch(() => '')).split('\n').filter((id) => commits.has(id))
        for (const d of own) {
          const here = new Set(lines.filter(([at]) => places.get(d).some(([a, b]) => at >= a && at <= b)).map(([, id]) => id))
          const gone = !here.size && goneIn(d)
          const [last] = gone ? await log('-1', `-S${gone}`) : []
          const sure = order.find((id) => id === last || here.has(id))
          const touched = sure ? [sure] : await log()
          const [id] = touched
          if (!id || (d.kind !== 'file' && new Set(touched.map((id) => commits.get(id).name)).size > 1)) continue
          const change = of.get(id)
          found.set(d.key, { name: commits.get(id).name, at: (change ?? commits.get(id)).at, title: ((sure || d.kind === 'file') && change?.title) || null })
        }
      }
      // A few files at a time: git is asked several times about each of them.
      const files = [...new Set(disputes.map((d) => d.file))]
      await Promise.all(Array.from({ length: 6 }, async () => {
        for (let file; (file = files.pop()); ) await inFile(file)
      }))
      return found
    },
    /** Takes an update back: the folder becomes what it was, as long as nobody has gone on from there. */
    async back({ head, next, before, after }) {
      await Promise.all([idle(), learn()])
      const both = [...before.keys()]
      if ((await ref('HEAD')) !== next || both.some((f) => !isSame(read(f), after.get(f)))) throw new Error('С тех пор в папке уже что-то изменилось.')
      try {
        await lay(next, head, before)
        await call(['update-ref', '-m', 'tasweer: back to before the update', 'HEAD', head, next])
        await nameFolders(next, head).catch(() => {})
      } catch (error) {
        await lay(head, next, after).catch(() => {})
        throw error
      }
    },
    /** An update that asks nobody. Where both sides have changed the same thing, nothing is done at all. */
    async update(sent = [], follow) {
      const ground = await this.ground(sent, follow)
      if (!ground) return { clash: [], dependencies: false }
      const plan = await this.plan(ground)
      const clash = [...new Set([...plan.clash, ...plan.disputes.filter((d) => !isHarmless(d)).map((d) => d.file)])]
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
      const there = branch.remote ? `${branch.remote}/${name}` : await upstreamOf(name)
      // Whoever goes to a branch wants it as it is now. One with commits of its own waits for an update, and so does a task that has only been begun from another branch.
      const isOld = Boolean(there?.endsWith(`/${name}`) && !branch.remote) && (await ref(`refs/heads/${name}`)) !== (await ref(`refs/remotes/${there}`)) && (await this.isIn(`refs/heads/${name}`, `refs/remotes/${there}`))
      const target = branch.remote || isOld ? `refs/remotes/${there}` : `refs/heads/${name}`
      const [head, { changed, mine }] = await Promise.all([ref('HEAD'), newsIn(target)])
      const clash = changed.filter((f) => mine.has(f))
      if (clash.length) return { clash, dependencies: false }
      // git leaves a branch alone that is open in another folder, and then it is opened as it was.
      if (isOld) await whole(['fetch', '--quiet', '--no-tags', '--no-recurse-submodules', '.', `refs/remotes/${there}:refs/heads/${name}`]).catch(() => {})
      await whole(['switch', '--quiet', ...(branch.remote ? ['--create', name, '--track', `${branch.remote}/${name}`] : ['--no-guess', name])])
      await nameFolders(head, 'HEAD').catch(() => {})
      return { clash: [], dependencies: changed.some((f) => DEPENDENCIES.test(f)) }
    },
    /** Files that had uncommitted changes of the developer's own. */
    async dirty(files) {
      if (!files.length) return []
      const [prefix, out] = await Promise.all([call(['rev-parse', '--show-prefix']), call(['status', '--porcelain', '--no-renames', '--untracked-files=all', '-z', '--', ...files], { raw: true })])
      const changed = new Set(out.split('\0').map((line) => line.slice(3)))
      return files.filter((f) => changed.has(prefix + f))
    },
    async commit(files, message) {
      // What is gone and has never been in a commit leaves nothing to tell.
      const known = new Set((await call(['ls-files', '-z', '--', ...files], { raw: true })).split('\0'))
      const all = files.filter((file) => known.has(file) || fs.existsSync(path.join(root, file)))
      // Without names it would take what the developer has staged.
      if (!all.length) throw new Error('В коммит нечего положить.')
      await call(['add', '--', ...all])
      // Only these paths: anything else the developer has staged stays staged.
      await call(['commit', '-m', message, '--', ...all])
      return call(['rev-parse', '--short', 'HEAD'])
    },
    /**
     * Commit to another branch without switching to it: neither the working copy nor the
     * developer's index is touched.
     * @param {{ file: string, content: string | Buffer | null }[]} files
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
