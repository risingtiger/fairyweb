// Regenerates tests/game/clouds/golden.json, which golden.test.ts compares the TypeScript clouds
// against, by compiling the real Swift clouds (SkyDepth, CloudCourse, TwinkleFairy, Dragon,
// SkyScenery, SkyCritters, CloudsArt; read from the iOS checkout, never modified) with the engine
// files they use, `Stubs.swift` (a recording renderer, Texture, Atlas, the level's asset lookups,
// `Action`) and `main.swift`, and running every scenario in main.swift on the shipped sheets and
// atlases (`FairyWings/Resources`).
//
//   bun tests/game/clouds/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode). Numbers from Swift `Float`s are written exactly (the shortest decimal
// that reads back as the same `Float`).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const here = import.meta.dir
const work = mkdtempSync(join(tmpdir(), 'fairy-clouds-golden-'))

const sources = [
  'Engine/Core/Math.swift', 'Engine/Core/GameLoop.swift', 'Engine/Render/Color.swift', 'Engine/Render/Shape.swift',
  'Engine/Render/Camera.swift', 'Engine/Physics/Terrain.swift', 'Engine/Input/InputState.swift',
  'Game/Clouds/SkyDepth.swift', 'Game/Clouds/CloudCourse.swift', 'Game/Clouds/TwinkleFairy.swift', 'Game/Clouds/Dragon.swift',
  'Game/Clouds/SkyScenery.swift', 'Game/Clouds/SkyCritters.swift', 'Game/Clouds/CloudsArt.swift',
]
const files: string[] = []
for (const s of sources) {
  const name = s.slice(s.lastIndexOf('/') + 1)
  writeFileSync(join(work, name), await Bun.file(join(ios, 'FairyWings', s)).text())
  files.push(name)
}
// SpriteSheet without its Metal loader (`static func load`), which Stubs.swift replaces.
const sheet = await Bun.file(join(ios, 'FairyWings/Engine/Anim/SpriteSheet.swift')).text()
const start = sheet.indexOf('    /// Loads `name.json`')
const end = sheet.indexOf('    /// The frame index for a name')
if (start < 0 || end < start) throw new Error('SpriteSheet.swift changed shape: update generate.ts')
writeFileSync(join(work, 'SpriteSheet.swift'), sheet.slice(0, start) + sheet.slice(end))
files.push('SpriteSheet.swift')
for (const f of ['main.swift', 'Stubs.swift']) {
  writeFileSync(join(work, f), await Bun.file(join(here, f)).text())
  files.push(f)
}

const binary = join(work, 'golden')
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files.map((f) => join(work, f))])
const raw = join(work, 'golden.json')
await run([binary, raw, join(ios, 'FairyWings/Resources')])
// Re-written by JSON.stringify: the shortest decimals (Foundation writes some doubles with 17 digits).
const out = join(here, '../golden.json')
await Bun.write(out, `${JSON.stringify(await Bun.file(raw).json())}\n`)
console.log(`wrote tests/game/clouds/golden.json (${Bun.file(out).size} bytes)`)

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
