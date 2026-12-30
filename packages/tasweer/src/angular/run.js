// Angular itself, in a process of its own: its builder is started the way "ng serve" does it, with what angular.json says of the site. Whoever
// has started this process stands in front of it and answers the browser.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { isHeard, taken } from './tools.js'
import { plainly } from './wrong.js'

const { root, config, name, configuration, builder, base, given, hosts, cache } = JSON.parse(process.env.TASWEER_SITE)
const NOT_BUILT = 'Сайт не собрался.'
const say = (message) => process.send?.(message)
// Nobody could stop it any more.
process.on('disconnect', () => process.exit())

const need = createRequire(path.join(root, 'package.json'))
/** The same as whoever builds the site has them. With some package managers the project itself cannot reach them. */
const nearBuilder = createRequire(fs.realpathSync(need.resolve(`${builder.split(':')[0]}/package.json`)))
const nearArchitect = createRequire(nearBuilder.resolve('@angular-devkit/architect'))

async function start() {
  const { Architect } = nearBuilder('@angular-devkit/architect')
  const { WorkspaceNodeModulesArchitectHost } = nearBuilder('@angular-devkit/architect/node')
  const { json, logging, workspaces } = nearArchitect('@angular-devkit/core')
  const { NodeJsSyncHost } = nearArchitect('@angular-devkit/core/node')

  const { workspace } = await workspaces.readWorkspace(path.join(root, config), workspaces.createWorkspaceHost(new NodeJsSyncHost()), workspaces.WorkspaceFormat.JSON)
  // The person may have the same site running in a terminal. What is made of the drafts here is not to get there, so it lies apart.
  workspace.extensions.cli = { ...workspace.extensions.cli, cache: { enabled: true, environment: 'all', path: cache } }

  const registry = new json.schema.CoreSchemaRegistry()
  const { addUndefinedObjectDefaults, addUndefinedDefaults } = json.schema.transforms
  registry.addPostTransform((builder.startsWith('@angular/build:') && addUndefinedObjectDefaults) || addUndefinedDefaults)

  /** What has gone wrong since the last time that the site was built. */
  let wrong = []
  const logger = new logging.Logger('tasweer')
  logger.subscribe(({ level, message }) => {
    const isBad = /^(error|fatal)$/.test(level)
    if (level !== 'debug') (isBad || level === 'warn' ? console.error : console.log)(message)
    if (isBad) wrong.push(stripVTControlCharacters(message).trim())
  })

  // A page that is made on the server is made only for these names, and Angular knows of none but the address that it listens at.
  const allowedHosts = given.allowedHosts === true || [...(given.allowedHosts ?? []), 'localhost', ...hosts]
  // Where the site stands may be said only on its first page, and Angular does not look there.
  const options = { ...given, ...(base !== '/' && { servePath: base.slice(0, -1) }), port: 0, host: '127.0.0.1', open: false, ssl: false, watch: true, liveReload: true, hmr: true, allowedHosts }
  const run = await new Architect(new WorkspaceNodeModulesArchitectHost(workspace, root), registry).scheduleTarget({ project: name, target: 'serve', configuration }, options, { logger })
  let isThere = false
  run.output.subscribe({
    next({ success, error, baseUrl }) {
      const why = plainly([...wrong, error].filter(Boolean).join('\n\n'), root)
      wrong = []
      if (success && !isThere) {
        if (!isHeard()) return fail(new Error('Эта версия Angular ждёт изменений иначе, чем прежние, и правки не появились бы на странице. Обновите Tasweer.'))
        isThere = true
        say({ ready: Number(new URL(baseUrl).port) })
      } else if (!success && !isThere) say({ broken: why || NOT_BUILT })
      say({ built: { turn: taken, why: success ? null : why || NOT_BUILT } })
    },
    error: fail,
  })
}

function fail(error) {
  console.error(error)
  if (process.send) process.send({ failed: String(error?.message ?? error) }, () => process.exit(1))
  else process.exit(1)
}
start().catch(fail)
