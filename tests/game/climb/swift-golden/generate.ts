// Regenerates tests/game/climb/golden.json, which golden.test.ts compares the TypeScript climb
// against, by compiling the real Swift climb (read from the iOS checkout, never modified) with
// the Player and engine files it stands on, `main.swift` and `Stubs.swift` (the actors harness's
// recording QuadRenderer, Color, Shape, Blend, Texture, Action and Controls.Buffer, plus cut-down
// SkySight, SkyFrame, MarkedSentence and friends, and the placeholder painter's colour table), and
// running every scenario in main.swift.
//
//   bun tests/game/climb/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode). Numbers from Swift `Float`s are written exactly (a `Float` converted to
// a double prints in full), so the layout can be compared bit for bit.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const here = import.meta.dir
const work = mkdtempSync(join(tmpdir(), 'fairy-climb-golden-'))

const sources = [
  'Engine/Core/Math.swift', 'Engine/Core/GameLoop.swift', 'Engine/Anim/Animator.swift', 'Engine/Physics/Terrain.swift',
  'Engine/Input/InputState.swift', 'Engine/Render/Camera.swift', 'Game/Actors/Player.swift', 'Game/Actors/Npc.swift',
  'Game/Actors/Sidekick.swift', 'Game/Prizes/WingStyle.swift', 'Game/Prizes/Wings.swift', 'Game/Prizes/WingCharm.swift',
  'Game/World/SideWalls.swift', 'Game/Climb/ClimbLayout.swift', 'Game/Climb/ReachModel.swift', 'Game/Climb/Perch.swift',
  'Game/Climb/Perch+Clue.swift', 'Game/Climb/PerchLook.swift', 'Game/Climb/ClimbCourse.swift', 'Game/Climb/Fallback.swift',
  'Game/Climb/ClimbPilot.swift', 'Game/Climb/ClimbCamera.swift', 'Game/Climb/PerchPainter.swift',
  'Game/ClimbReading/ClimbSentences.swift',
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
// ClueProtocols without `ReadingCast` (it directs the effects and sounds, which the harness has not).
const clue = await Bun.file(join(ios, 'FairyWings/Game/ClimbReading/ClueProtocols.swift')).text()
const cast = clue.indexOf('/// The people and things a reading stop directs.')
if (cast < 0) throw new Error('ClueProtocols.swift changed shape: update generate.ts')
writeFileSync(join(work, 'ClueProtocols.swift'), clue.slice(0, cast))
files.push('ClueProtocols.swift')
for (const f of ['main.swift', 'Stubs.swift']) {
  writeFileSync(join(work, f), await Bun.file(join(here, f)).text())
  files.push(f)
}

const binary = join(work, 'golden')
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files.map((f) => join(work, f))])
const raw = join(work, 'golden.json')
await run([binary, raw])
// Re-written by JSON.stringify: the shortest decimals (Foundation writes some doubles with 17 digits).
const out = join(here, '../golden.json')
await Bun.write(out, `${JSON.stringify(await Bun.file(raw).json())}\n`)
console.log(`wrote tests/game/climb/golden.json (${Bun.file(out).size} bytes)`)

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
