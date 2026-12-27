// Builds whisper.cpp, which turns speech into text, for both kinds of Mac: node scripts/whisper.js
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const VERSION = 'v1.9.6'
const home = path.join(import.meta.dirname, '../whisper')

/** The program for one kind of Mac, whether it is built or not. */
export const whisper = (arch) => path.join(home, arch, 'whisper-cli')

if (process.argv[1] === import.meta.filename) {
  const run = (...args) => execFileSync(args[0], args.slice(1), { stdio: 'inherit' })
  const source = path.join(home, VERSION)
  if (!fs.existsSync(source)) run('git', 'clone', '--quiet', '--depth', '1', '--branch', VERSION, 'https://github.com/ggml-org/whisper.cpp', source)
  for (const [arch, cpu] of [['arm64', 'arm64'], ['x64', 'x86_64']]) {
    if (fs.existsSync(whisper(arch))) continue
    const build = path.join(source, `build-${arch}`)
    const options = {
      CMAKE_BUILD_TYPE: 'Release', CMAKE_OSX_ARCHITECTURES: cpu, CMAKE_OSX_DEPLOYMENT_TARGET: '12.0', CMAKE_SYSTEM_PROCESSOR: cpu,
      // One file that needs nothing next to it, for any Mac and not only the one it is built on.
      BUILD_SHARED_LIBS: 'OFF', GGML_NATIVE: 'OFF', GGML_OPENMP: 'OFF', GGML_METAL: arch === 'arm64' ? 'ON' : 'OFF', GGML_METAL_EMBED_LIBRARY: 'ON',
      // What every Apple chip has had since the first one.
      ...(arch === 'arm64' && { GGML_CPU_ARM_ARCH: 'armv8.2-a+dotprod+fp16' }),
      WHISPER_BUILD_TESTS: 'OFF', WHISPER_BUILD_SERVER: 'OFF', WHISPER_SDL2: 'OFF',
    }
    run('cmake', '-S', source, '-B', build, ...Object.entries(options).map(([k, v]) => `-D${k}=${v}`))
    run('cmake', '--build', build, '--target', 'whisper-cli', '--config', 'Release', '-j', String(os.availableParallelism()))
    fs.mkdirSync(path.dirname(whisper(arch)), { recursive: true })
    fs.copyFileSync(path.join(build, 'bin/whisper-cli'), whisper(arch))
    fs.copyFileSync(path.join(source, 'LICENSE'), `${whisper(arch)}.LICENSE`)
  }
}
