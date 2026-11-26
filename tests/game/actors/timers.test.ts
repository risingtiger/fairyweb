// The actors' 32-bit timers (docs/PORTING.md §5 "Timers count in 32 bits"): each ends on the step
// it ends on in iOS, written here as a literal. Where `Float` and doubles differ, the double count
// is noted; switching that timer back to doubles fails its test. Coyote time and invulnerability
// end on the same step either way (noted too), as does the pose blend: no test can tell them apart.
import { describe, expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Span from '../../../src/engine/core/span'
import * as Terrain from '../../../src/engine/physics/terrain'
import * as ElfPose from '../../../src/game/actors/elfPose'
import * as Npc from '../../../src/game/actors/npc'
import * as Player from '../../../src/game/actors/player'
import * as Sidekick from '../../../src/game/actors/sidekick'
import * as StarFace from '../../../src/game/actors/starFace'
import * as Controls from '../../../src/game/config/controls'
import * as WingCharm from '../../../src/game/prizes/wingCharm'
import * as WingStyle from '../../../src/game/prizes/wingStyle'

const dt = GameLoop.dt
const Action = Controls.Action

type Rig = { player: Player.Player; input: InputState.InputState; terrain: Terrain.Terrain; now: number }

function makeRig(terrain: Terrain.Terrain = Terrain.create(), x = 0): Rig {
  const player = Player.create()
  Player.reset(player, x, 0, 1)
  return { player, input: InputState.create(Controls.ACTION_COUNT), terrain, now: 1000 }
}

function hold(r: Rig, a: Controls.Action, on: boolean): void {
  InputState.set(r.input, a, on, InputState.InputSource.script, 1, r.now)
}

function step(r: Rig): void {
  r.now += dt
  Player.step(r.player, dt, r.now, r.input, r.terrain)
  InputState.clearEdges(r.input)
}

/** Steps until `done`; the number of steps it took (throws past `limit`). */
function stepsUntil(r: Rig, done: () => boolean, limit = 5000): number {
  for (let n = 1; n <= limit; n++) {
    step(r)
    if (done()) return n
  }
  throw new Error('never')
}

describe('Crystal', () => {
  test('purple wings tire on the 360th step of a flight (361 in doubles)', () => {
    const r = makeRig()
    let tired = false
    r.player.events = Player.playerEventsWithDefaults({ playerTired: () => { tired = true } })
    Player.setFlight(r.player, WingStyle.purple.flight)
    hold(r, Action.jump, true)
    step(r)
    hold(r, Action.jump, false)
    step(r)
    hold(r, Action.jump, true)
    step(r)
    expect(r.player.flying).toBe(true) // the take-off step is the first of the flight
    expect(stepsUntil(r, () => tired) + 1).toBe(360)
  })

  test('the catch fires on its 12th step (13 in doubles) and ends on its 61st (60)', () => {
    const r = makeRig()
    let fired = -1
    let n = 0
    r.player.events = Player.playerEventsWithDefaults({ playerCaptured: () => { fired = n } })
    hold(r, Action.capture, true)
    step(r)
    hold(r, Action.capture, false)
    expect(r.player.state).toBe('capture')
    for (n = 1; r.player.state === 'capture'; n++) step(r)
    expect(fired).toBe(12)
    expect(n - 1).toBe(61)
  })

  test('a hurt on flat ground settles on its 73rd step, to idle (to walk with her speed in doubles)', () => {
    // The knock-back (420) slowed at 1360 units/s² is exactly the walk threshold (12) on that step.
    const r = makeRig()
    Player.hurt(r.player, 1)
    expect(stepsUntil(r, () => r.player.state !== 'hurt')).toBe(73)
    expect(r.player.state).toBe('idle')
  })

  test('she is safe for 193 steps after a knock (the same in doubles)', () => {
    const r = makeRig()
    Player.hurt(r.player, 1)
    expect(stepsUntil(r, () => r.player.invulnerable <= 0)).toBe(193)
  })

  test('coyote time lets her jump on the 12th step off an edge, not the 13th (the same in doubles)', () => {
    const offEdge = (late: number): string => {
      const r = makeRig(Terrain.create(0, [Span.create(100, 600)]), 60)
      hold(r, Action.right, true)
      stepsUntil(r, () => !r.player.grounded)
      for (let i = 1; i < late; i++) step(r)
      hold(r, Action.jump, true)
      step(r)
      return r.player.state
    }
    expect(offEdge(12)).toBe('jump')
    expect(offEdge(13)).not.toBe('jump')
  })

  test('Twinkle falls asleep on her 961st idle step (960 in doubles)', () => {
    const r = makeRig()
    const star = Sidekick.create()
    Sidekick.reset(star, r.player)
    const n = stepsUntil(r, () => {
      Sidekick.update(star, dt, r.player)
      return star.asleep
    })
    expect(n).toBe(961)
  })
})

describe('the elf', () => {
  test('a greeting turned on at step 84 waves until his 601st step (600 in doubles)', () => {
    const elf = Npc.create(0, 1, Terrain.create())
    for (let i = 0; i < 84; i++) Npc.update(elf, dt)
    Npc.setGreeting(elf, true)
    let n = 0
    const waving = (): boolean => elf.showing.kind === 'pose' && elf.showing.pose === ElfPose.ElfPose.wave
    for (n = 1; n < 2000; n++) {
      Npc.update(elf, dt)
      if (n > 1 && !waving()) break
    }
    expect(n).toBe(601)
  })

  test('a 0.5 s wave lasts 61 steps (60 in doubles)', () => {
    const elf = Npc.create(0, 1, Terrain.create())
    for (let i = 0; i < 37; i++) Npc.update(elf, dt)
    Npc.wave(elf, 0.5)
    let n = 0
    for (n = 1; n < 2000; n++) {
      Npc.update(elf, dt)
      if (!(elf.showing.kind === 'pose' && elf.showing.pose === ElfPose.ElfPose.wave)) break
    }
    expect(n).toBe(61)
  })

  test('a pose blend shows the old pose underneath for 24 steps (the same in doubles)', () => {
    const elf = Npc.create(0, 1, Terrain.create())
    for (let i = 0; i < 37; i++) Npc.update(elf, dt)
    Npc.wave(elf, 2)
    Npc.update(elf, dt)
    const l: Npc.Layers = { under: null, underOpacity: 0, topOpacity: 1 }
    let n = 0
    while (Npc.layers(elf, l).under !== null) {
      Npc.update(elf, dt)
      n += 1
    }
    expect(n).toBe(24)
  })

  test('leading, he waits 300 steps before fetching her (301 in doubles)', () => {
    const elf = Npc.create(650, -1, Terrain.create())
    const player = Player.create()
    Player.reset(player, 0, 0, 1)
    Npc.startLead(elf)
    let waited = 0
    for (let i = 0; i < 2000 && elf.leadState !== 'fetch'; i++) {
      Npc.lead(elf, player, 3000, dt, 1440)
      Npc.update(elf, dt)
      if (elf.leadState === 'wait') waited += 1
    }
    expect(elf.leadState).toBe('fetch')
    expect(waited).toBe(300)
  })
})

describe('Twinkle and the charm', () => {
  test('a 0.5 s reaction shows for 61 steps (60 in doubles)', () => {
    const r = makeRig()
    const star = Sidekick.create()
    Sidekick.reset(star, r.player)
    for (let i = 0; i < 29; i++) Sidekick.update(star, dt, r.player)
    Sidekick.react(star, StarFace.StarFace.cheer, 0.5)
    let n = 0
    for (n = 1; n < 500; n++) {
      Sidekick.update(star, dt, r.player)
      if (!Sidekick.reacting(star)) break
    }
    expect(n).toBe(61)
  })

  test('a charm flying away hides on its 480th step (481 in doubles)', () => {
    const charm = WingCharm.create(WingStyle.rainbow, 760, -750, null)
    WingCharm.flyAway(charm, 3000, -1600)
    let n = 0
    for (n = 1; n < 1000 && !charm.hidden; n++) WingCharm.update(charm, dt, null)
    expect(n - 1).toBe(480)
  })
})
