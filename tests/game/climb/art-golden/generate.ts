// Regenerates tests/game/climb/art-golden.json, which art-golden.test.ts compares the TypeScript
// tree's drawing against, by compiling the real Swift (read from the iOS checkout, never modified):
// the climb golden's sources plus AtlasPerchPainter, PipWings, TreeBackdrop, TreeArt, GuideOrb,
// ConfirmPulse, ClueProtocols and the engine's ParticlePool, with `Stubs.swift` (a recording
// QuadRenderer that keeps each quad's view, the placeholder painter's colours, Assets, Atlas,
// ParallaxBackground, Effects, QuestView, SoundPlayer) and `main.swift`, run on the real atlases',
// sheet's and manifest's JSON from public/assets.
//
//   bun tests/game/climb/art-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const here = import.meta.dir
const work = mkdtempSync(join(tmpdir(), 'fairy-art-golden-'))

const sources = [
  'Engine/Core/Math.swift', 'Engine/Core/GameLoop.swift', 'Engine/Anim/Animator.swift', 'Engine/Physics/Terrain.swift',
  'Engine/Input/InputState.swift', 'Engine/Render/Camera.swift', 'Engine/FX/ParticlePool.swift', 'Game/Actors/Player.swift',
  'Game/Actors/Npc.swift', 'Game/Actors/Sidekick.swift', 'Game/Prizes/WingStyle.swift', 'Game/Prizes/Wings.swift',
  'Game/Prizes/WingCharm.swift', 'Game/World/SideWalls.swift', 'Game/Climb/ClimbLayout.swift', 'Game/Climb/ReachModel.swift',
  'Game/Climb/Perch.swift', 'Game/Climb/Perch+Clue.swift', 'Game/Climb/PerchLook.swift', 'Game/Climb/PerchPainter.swift', 'Game/Climb/ClimbPilot.swift',
  'Game/Climb/AtlasPerchPainter.swift', 'Game/Climb/PipWings.swift', 'Game/Climb/TreeBackdrop.swift', 'Game/Climb/TreeArt.swift',
  'Game/ClimbReading/GuideOrb.swift', 'Game/ClimbReading/ConfirmPulse.swift', 'Game/ClimbReading/ClueProtocols.swift',
  'Game/ClimbReading/ClimbSentences.swift',
]
const files: string[] = []
for (const s of sources) {
  const name = s.slice(s.lastIndexOf('/') + 1)
  writeFileSync(join(work, name), await Bun.file(join(ios, 'FairyWings', s)).text())
  files.push(name)
}
// SpriteSheet without its Metal loader (`static func load`).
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
await run([binary, raw, join(here, '../../../../public/assets')])
const out = join(here, '../art-golden.json')
await Bun.write(out, `${JSON.stringify(await Bun.file(raw).json())}\n`)
console.log(`wrote tests/game/climb/art-golden.json (${Bun.file(out).size} bytes)`)

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
