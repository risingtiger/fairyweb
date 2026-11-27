// Regenerates tests/game/battle/golden.json, which golden.test.ts compares Level 4's actors, magic
// and scenery against, by compiling the real Swift (read from the iOS checkout, never modified):
// BattleArt, BattleCamera, BattleFriends, BattleMagic, FairylandSky, FightDragon, GemSky, Rhonoa
// and SpellMagic, the final dragon's BossScene and BossFinale, with the files they stand on (Color,
// Shape, Camera, CloudsArt, the actors, Effects, ParticlePool, CastleTalk's TalkRunner, BattleTalk),
// `Glide` and `HoverLoop` cut from TwinkleFairy.swift, `Stubs.swift` (a recording QuadRenderer and
// small stand-ins), `Story.swift` (the part of DragonStory the boss scene leans on) and `main.swift`
// (the scenarios), and running it over the shipped art (assets-src).
//
//   bun tests/game/battle/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode). Numbers from Swift `Float`s are written with 7 significant digits.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const here = import.meta.dir
const work = mkdtempSync(join(tmpdir(), 'fairy-battle-golden-'))

const sources = [
  'Engine/Core/Math.swift', 'Engine/Core/GameLoop.swift', 'Engine/Anim/Animator.swift', 'Engine/Physics/Terrain.swift',
  'Engine/Input/InputState.swift', 'Engine/Render/Color.swift', 'Engine/Render/Shape.swift', 'Engine/Render/Camera.swift',
  'Engine/FX/ParticlePool.swift', 'Game/FX/Effects.swift', 'Game/Actors/Player.swift', 'Game/Actors/Npc.swift',
  'Game/Actors/Sidekick.swift', 'Game/Prizes/WingStyle.swift', 'Game/Prizes/Wings.swift', 'Game/Prizes/WingCharm.swift',
  'Game/Clouds/CloudsArt.swift', 'Game/Battle/BattleArt.swift', 'Game/Battle/BattleCamera.swift',
  'Game/Battle/BattleFriends.swift', 'Game/Battle/BattleMagic.swift', 'Game/Battle/FairylandSky.swift',
  'Game/Battle/FightDragon.swift', 'Game/Battle/GemSky.swift', 'Game/Battle/Rhonoa.swift', 'Game/Battle/SpellMagic.swift',
  'Game/Clouds/CastleTalk.swift', 'Game/Battle/BattleTalk.swift', 'Game/Battle/BossScene.swift', 'Game/Battle/BossFinale.swift',
]
const files: string[] = []
for (const s of sources) {
  const name = s.slice(s.lastIndexOf('/') + 1)
  writeFileSync(join(work, name), await Bun.file(join(ios, 'FairyWings', s)).text())
  files.push(name)
}

/** The text of `file` from `from` up to (not including) `to`. */
async function cut(file: string, from: string, to: string | null): Promise<string> {
  const text = await Bun.file(join(ios, 'FairyWings', file)).text()
  const start = text.indexOf(from)
  const end = to === null ? text.length : text.indexOf(to, start)
  if (start < 0 || end < start) throw new Error(`${file} changed shape: update generate.ts`)
  return text.slice(start, end)
}

// SpriteSheet without its Metal loader (`static func load`), which Stubs.swift replaces.
const sheet = await Bun.file(join(ios, 'FairyWings/Engine/Anim/SpriteSheet.swift')).text()
const start = sheet.indexOf('    /// Loads `name.json`')
const end = sheet.indexOf('    /// The frame index for a name')
if (start < 0 || end < start) throw new Error('SpriteSheet.swift changed shape: update generate.ts')
writeFileSync(join(work, 'SpriteSheet.swift'), sheet.slice(0, start) + sheet.slice(end))
files.push('SpriteSheet.swift')
// Glide and HoverLoop from TwinkleFairy.swift.
const glide = await cut('Game/Clouds/TwinkleFairy.swift', 'struct Glide: Sendable {', '/// Flying about the sky with the stick')
const hover = await cut('Game/Clouds/TwinkleFairy.swift', 'struct HoverLoop: Sendable {', '/// Twinkle the fairy (')
writeFileSync(join(work, 'Cuts.swift'), `import Foundation\n\n${glide}\n${hover}`)
files.push('Cuts.swift')
for (const f of ['main.swift', 'Stubs.swift', 'Story.swift']) {
  writeFileSync(join(work, f), await Bun.file(join(here, f)).text())
  files.push(f)
}

const binary = join(work, 'golden')
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files.map((f) => join(work, f))])
const raw = join(work, 'golden.json')
await run([binary, join(here, '../../../../assets-src'), raw])

function compact(v: unknown): unknown {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Number(v.toPrecision(7))
  if (Array.isArray(v)) return v.map(compact)
  if (v !== null && typeof v === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) o[k] = compact(x)
    return o
  }
  return v
}
const out = join(here, '../golden.json')
await Bun.write(out, `${JSON.stringify(compact(await Bun.file(raw).json()))}\n`)
console.log(`wrote tests/game/battle/golden.json (${Bun.file(out).size} bytes)`)

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
