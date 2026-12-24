// Step 5 - raw Blender export -> small web assets in public/earth/<era>/
import { mkdirSync, statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const root = new URL('.', import.meta.url)
const path = (p) => decodeURIComponent(new URL(p, root).pathname).replace(/^\/([A-Z]:)/i, '$1')
const eras = process.argv.slice(2).length ? process.argv.slice(2) : ['cambrian', 'carboniferous', 'permian']
await MeshoptEncoder.ready

for (const era of eras) {
  const src = (f) => path(`build/${era}/${f}`)
  const dst = (f) => path(`../public/earth/${era}/${f}`)
  mkdirSync(dst(''), { recursive: true })

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  const doc = await io.read(src('earth_raw.glb'))
  // Textures ship as separate files so that small screens can load the half-size set.
  for (const t of doc.getRoot().listTextures()) t.dispose()
  await doc.transform(
    prune({ keepAttributes: true }),
    meshopt({ encoder: MeshoptEncoder, quantizePosition: 16, quantizeTexcoord: 16 }),
  )
  await io.write(dst('earth.glb'), doc)

  const full = 6144
  for (const [suffix, w] of [
    ['', full],
    ['-half', full / 2],
  ]) {
    const size = (img, width) => img.resize(width, null, { kernel: 'lanczos3' })
    await Promise.all([
      size(sharp(src('albedo.png')), w)
        .webp({ quality: 82, smartSubsample: true, effort: 5 })
        .toFile(dst(`albedo${suffix}.webp`)),
      size(sharp(src('normal.png')), w)
        .webp({ quality: 74, smartSubsample: true, effort: 5 })
        .toFile(dst(`normal${suffix}.webp`)),
      size(sharp(src('height.png')), w)
        .webp({ lossless: true, effort: 5 }) // lossy blocks would show as staircases along the coasts
        .toFile(dst(`height${suffix}.webp`)),
      size(sharp(src('clouds.png')), w)
        .webp({ quality: 66, effort: 5 })
        .toFile(dst(`clouds${suffix}.webp`)),
    ])
  }
  await sharp(src('ice.png')).resize(1536).webp({ quality: 88 }).toFile(dst('ice.webp'))
  for (const f of [
    'earth.glb',
    'albedo.webp',
    'normal.webp',
    'height.webp',
    'clouds.webp',
    'ice.webp',
    'albedo-half.webp',
    'normal-half.webp',
  ])
    console.log(era, f, `${(statSync(dst(f)).size / 1e6).toFixed(2)} MB`)
}
