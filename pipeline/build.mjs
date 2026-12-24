// Rebuild every Earth from the published data. Needs uv, Node and Blender 5.x.
// Usage: node pipeline/build.mjs [--force] [era...]   (BLENDER=<path> if it is installed elsewhere)
// A step is skipped when neither its code nor its inputs changed since it last succeeded;
// --force runs everything again.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('.', import.meta.url))
const env = { ...process.env, PYTHONUTF8: '1' }
const blender = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
const force = process.argv.includes('--force')
const args = process.argv.slice(2).filter((a) => a !== '--force')
const all = ['cambrian', 'carboniferous', 'permian']
const eras = args.length ? args : all

/** Run a command in pipeline/; with `keep`, print only the output lines that match it. */
function run(cmd, args, keep) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, env, stdio: keep ? ['ignore', 'pipe', 'pipe'] : 'inherit' })
    if (keep) {
      for (const stream of [child.stdout, child.stderr]) {
        createInterface({ input: stream }).on('line', (line) => keep.test(line) && console.log(line))
      }
    }
    child.on('error', (err) =>
      reject(err.code === 'ENOENT' ? new Error(`${cmd} not found: is it installed and on the PATH?`) : err),
    )
    child.on('close', (code, signal) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} failed (${signal ?? code})`)),
    )
  })
}

const python = (...args) => run('uv', ['run', 'python', ...args])

const file = (p) => new URL(p, import.meta.url)
const size = (p) => statSync(file(p), { throwIfNoEntry: false })?.size
const read = (p) => readFileSync(file(p), 'utf8')
const hash = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')

/** Run a step unless `stamp` says it already succeeded with the same key and its outputs are there. */
async function step(label, stamp, key, outputs, work) {
  const done = size(stamp) && read(stamp) === key && outputs.every(size)
  if (done && !force) return console.log(`${label}: up to date`)
  rmSync(file(stamp), { force: true })
  const start = Date.now()
  await work()
  const missing = outputs.find((p) => !size(p))
  if (missing) throw new Error(`${label} did not write ${missing}`)
  mkdirSync(file('build/'), { recursive: true })
  writeFileSync(file(stamp), key)
  console.log(`${label}: ${Math.round((Date.now() - start) / 1000)} s`)
}

const MAPS = ['height', 'veg', 'rain', 'temp', 'ice', 'seaice', 'cavity', 'base', 'cut'].map(
  (k) => `${k}.npy`,
)
const WEB = ['earth.glb', 'ice.webp'].concat(
  ['albedo', 'normal', 'height', 'clouds'].flatMap((k) => [`${k}.webp`, `${k}-half.webp`]),
)

try {
  await python('fetch.py')

  const raw = readdirSync(file('raw/'), { recursive: true }).sort()
  const inputs = raw.map((p) => [p, size(`raw/${p.replaceAll('\\', '/')}`)])
  const mapsKey = hash(
    inputs,
    ...[
      'maps.py',
      'noise.py',
      'relief.py',
      'weather.py',
      'winds.py',
      'clouds.py',
      'sources.py',
      'cubesphere.py',
      'eras.json',
      'uv.lock',
    ].map(read),
  )
  const globeKey = hash(mapsKey, blender, read('blender_earth.py'))
  const webKey = hash(globeKey, read('optimize.mjs'))

  // Maps come first, one era at a time: together with a full-resolution sculpt in Blender they
  // would not fit in 16 GB of memory.
  let previous = Promise.resolve()
  for (const era of eras) {
    const dir = `build/${era}`
    const outputs = [...MAPS, 'height.png', 'ice.png', 'clouds.png', 'stats.json'].map((f) => `${dir}/${f}`)
    previous = previous.then(() =>
      step(`${era} maps`, `${dir}/.maps`, mapsKey, outputs, () => python('maps.py', era)),
    )
  }

  // Mostly waiting for web services, so it runs next to Blender.
  const science = previous.then(() => {
    const key = hash(
      inputs,
      ...['science.py', 'sources.py', 'eras.json'].map(read),
      ...all.map((e) => read(`build/${e}/stats.json`)),
    )
    const outputs = all.map((e) => `../src/data/generated/${e}.json`)
    return step('science', 'build/.science', key, outputs, () => python('science.py'))
  })

  const globes = (async () => {
    await previous
    for (const era of eras) {
      const dir = `build/${era}`
      const outputs = ['earth_raw.glb', 'albedo.png', 'normal.png', 'earth.blend'].map((f) => `${dir}/${f}`)
      await step(`${era} globe`, `${dir}/.globe`, globeKey, outputs, () =>
        run(
          blender,
          ['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'blender_earth.py', '--', era],
          /^\[|Error|Traceback/,
        ),
      )
      const web = WEB.map((f) => `../public/earth/${era}/${f}`)
      await step(`${era} web files`, `${dir}/.web`, webKey, web, () =>
        run(process.execPath, ['optimize.mjs', era]),
      )
    }
  })()

  // Let both finish before reporting a failure.
  const failed = (await Promise.allSettled([globes, science])).find((r) => r.status === 'rejected')
  if (failed) throw failed.reason
} catch (err) {
  console.error(`earth: ${err.message}`)
  process.exitCode = 1
}
