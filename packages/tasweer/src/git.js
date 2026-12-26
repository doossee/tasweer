import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function git(root) {
  const call = (args, { input, env } = {}) =>
    new Promise((resolve, reject) => {
      const child = execFile('git', args, { cwd: root, env: { ...process.env, ...env }, maxBuffer: 1 << 26 }, (error, stdout, stderr) =>
        error ? reject(Object.assign(error, { stderr })) : resolve(stdout.trim()))
      if (input !== undefined) child.stdin.end(input)
    })
  const ref = (name) => call(['rev-parse', '--verify', '--quiet', name]).catch(() => null)
  return {
    async status() {
      try {
        await call(['rev-parse', '--is-inside-work-tree'])
        return { repo: true, branch: await call(['branch', '--show-current']) }
      } catch {
        return { repo: false, branch: null }
      }
    },
    /** Files that had uncommitted changes of the developer's own. */
    async dirty(files) {
      if (!files.length) return []
      const out = await call(['status', '--porcelain', '--', ...files])
      return out ? files.filter((f) => out.includes(f)) : []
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
      const prefix = await call(['rev-parse', '--show-prefix'])
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-'))
      const env = { GIT_INDEX_FILE: path.join(dir, 'index') }
      try {
        await call(['read-tree', 'HEAD'], { env })
        for (const { file, content } of files) {
          const blob = await call(['hash-object', '-w', '--stdin'], { input: content })
          const mode = (await call(['ls-files', '-s', '--', file], { env })).split(' ')[0] || '100644'
          await call(['update-index', '--add', '--cacheinfo', `${mode},${blob},${prefix}${file}`], { env })
        }
        const tree = await call(['write-tree'], { env })
        const tip = await ref(`refs/heads/${branch}`)
        const parents = [tip ?? head]
        if (tip && !(await call(['merge-base', '--is-ancestor', head, tip]).then(() => true, () => false))) parents.push(head)
        if (await ref(`${parents[0]}^{tree}`) === tree) throw new Error('В ветке уже то же самое.')
        const commit = await call(['commit-tree', tree, ...parents.flatMap((p) => ['-p', p]), '-m', message])
        await call(['update-ref', `refs/heads/${branch}`, commit, tip ?? ''])
        return call(['rev-parse', '--short', commit])
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    },
  }
}
