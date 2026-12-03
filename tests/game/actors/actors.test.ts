// Port of FairyWingsTests/ActorsTests.swift: the fairy's movement feel, the elf's walking,
// Twinkle, the touch pad and keys, and the rig data. The two cases that ride the meadow's
// obstacle course and the left wall's case wait for those modules (test.todo).
import { describe, expect, test } from 'bun:test'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import type { Vec2 } from '../../../src/engine/core/math'
import * as Span from '../../../src/engine/core/span'
import * as InputState from '../../../src/engine/input/inputState'
import * as TouchController from '../../../src/engine/input/touchController'
import * as Terrain from '../../../src/engine/physics/terrain'
import * as Texture from '../../../src/engine/render/texture'
import * as ElfPose from '../../../src/game/actors/elfPose'
import * as FairyRig from '../../../src/game/actors/fairyRig'
import * as Npc from '../../../src/game/actors/npc'
import * as Player from '../../../src/game/actors/player'
import * as Sidekick from '../../../src/game/actors/sidekick'
import * as StarFace from '../../../src/game/actors/starFace'
import * as Controls from '../../../src/game/config/controls'
import * as Wings from '../../../src/game/prizes/wings'
import * as WingStyle from '../../../src/game/prizes/wingStyle'
import { nearAbs } from '../../engine/core/near'

const dt = GameLoop.dt
const Action = Controls.Action

/** A tiny driver: one fixed step at a time with a script-held input. */
type Rig = { player: Player.Player; input: InputState.InputState; terrain: Terrain.Terrain; now: number }

function makeRig(terrain: Terrain.Terrain = Terrain.create(), x = 0, y = 0): Rig {
  const player = Player.create()
  Player.reset(player, x, y, 1)
  return { player, input: InputState.create(Controls.ACTION_COUNT), terrain, now: 1000 }
}

function hold(r: Rig, a: Controls.Action, on: boolean): void {
  InputState.set(r.input, a, on, InputState.InputSource.script, 1, r.now)
}

function stepRig(r: Rig, n = 1, each: (p: Player.Player) => void = () => {}): void {
  for (let i = 0; i < n; i++) {
    r.now += dt
    Player.step(r.player, dt, r.now, r.input, r.terrain)
    each(r.player)
  }
}

/** Counts the events the Swift `Recorder` counts. */
function recorder(player: Player.Player): { jumped: number; landed: number; tookOff: number; tired: number; steps: number; lastImpact: number } {
  const rec = { jumped: 0, landed: 0, tookOff: 0, tired: 0, steps: 0, lastImpact: 0 }
  player.events = Player.playerEventsWithDefaults({
    playerJumped: () => { rec.jumped += 1 },
    playerLanded: (_p, impact) => { rec.landed += 1; rec.lastImpact = impact },
    playerTookOff: () => { rec.tookOff += 1 },
    playerTired: () => { rec.tired += 1 },
    playerStepped: () => { rec.steps += 1 },
  })
  return rec
}

/** A one-way platform (Swift's `Ledge`). */
function ledge(left: number, right: number, y: number): Terrain.Platform {
  return { left, right, y, moved: 0, movedY: 0 }
}

describe('jumping', () => {
  test('a held jump is about 340 high', () => {
    const r = makeRig()
    const rec = recorder(r.player)
    hold(r, Action.jump, true)
    let top = 0
    stepRig(r, 240, (p) => { top = Math.min(top, p.y) })
    nearAbs(-top, 340, 12, 'spec 4.1: ~340 held')
    expect(r.player.grounded).toBe(true)
    expect(rec.jumped).toBe(1) // holding jump never re-presses
    expect(rec.landed).toBe(1)
    nearAbs(rec.lastImpact, 1830, 60, 'spec 12.2: a full jump lands at ~1830')
  })

  test('a tapped jump is about 210 high', () => {
    // A child's quick tap holds the button about 0.1 s; releasing cuts the rise to 60 %.
    const r = makeRig()
    hold(r, Action.jump, true)
    let top = 0
    stepRig(r, 12, (p) => { top = Math.min(top, p.y) })
    hold(r, Action.jump, false)
    stepRig(r, 200, (p) => { top = Math.min(top, p.y) })
    nearAbs(-top, 210, 12, 'spec 4.1: ~210 tapped')
    expect(r.player.grounded).toBe(true)
  })

  test('jump buffer and coyote time', () => {
    // Walking right off the edge of a gap.
    const leaveTheEdge = (): Rig => {
      const r = makeRig(Terrain.create(0, [Span.create(100, 600)]), 60)
      hold(r, Action.right, true)
      let n = 0
      while (r.player.grounded && n < 200) {
        stepRig(r)
        n += 1
      }
      expect(r.player.grounded).toBe(false) // she walked off the edge
      return r
    }
    // Pressed 0.05 s after leaving the ground: still jumps.
    const a = leaveTheEdge()
    stepRig(a, 6)
    hold(a, Action.jump, true)
    stepRig(a)
    expect(a.player.state).toBe('jump')
    expect(a.player.vy).toBeLessThan(-1000)

    // Pressed 0.15 s after: too late, she just falls.
    const b = leaveTheEdge()
    stepRig(b, 18)
    hold(b, Action.jump, true)
    stepRig(b)
    expect(b.player.state).not.toBe('jump')
    expect(b.player.vy).toBeGreaterThan(0)

    // Pressed 0.1 s before landing: the buffered press still jumps on touchdown.
    const c = makeRig(Terrain.create(), 0, -60)
    let n = 0
    while (c.player.y < -40 && n < 200) {
      stepRig(c)
      n += 1
    }
    hold(c, Action.jump, true)
    n = 0
    while (!c.player.grounded && n < 100) {
      stepRig(c)
      n += 1
    }
    stepRig(c)
    expect(c.player.state).toBe('jump') // a press within 130 ms of landing counts
  })
})

describe('terrain', () => {
  test('a one-way platform lets her jump up through and land on top', () => {
    const r = makeRig(Terrain.create(0, [], [ledge(-200, 200, -160)]))
    hold(r, Action.jump, true)
    let top = 0
    let landedOnPlatform = false
    stepRig(r, 240, (p) => {
      top = Math.min(top, p.y)
      if (p.grounded && p.y < -1) landedOnPlatform = true
    })
    expect(top).toBeLessThan(-300) // she rose through it from below
    expect(landedOnPlatform).toBe(true)
    expect(r.player.y).toBe(-160)
    expect(r.player.supportPlatform).toBe(0)
    // Walking off its end drops her to the ground.
    hold(r, Action.jump, false)
    hold(r, Action.right, true)
    stepRig(r, 180)
    expect(r.player.y).toBe(0)
    expect(r.player.supportPlatform).toBeNull()
  })

  test.todo('an island carries her (needs world/obstacleCourse and world/meadow)')
  test.todo('gap walls and the fall rescue (needs world/obstacleCourse and world/meadow)')
})

describe('moves and flight', () => {
  test('moves fire their events at the wand tip', () => {
    const r = makeRig()
    const tips: Vec2[] = []
    r.player.events = Player.playerEventsWithDefaults({
      playerAttacked: (_p, x, y) => { tips.push({ x, y }) },
      playerCast: (_p, x, y) => { tips.push({ x, y }) },
    })
    hold(r, Action.cast, true)
    stepRig(r, 5)
    expect(r.player.state).toBe('cast')
    stepRig(r, 20)
    expect(tips.length).toBe(1)
    nearAbs(tips[0].x, 142 * 1.1, 0.01)
    nearAbs(tips[0].y, -242 * 1.1, 0.01)
    stepRig(r, 60)
    expect(r.player.state).toBe('idle') // settles after 0.62 s
  })

  test('wings let her fly for three seconds under the ceiling', () => {
    const r = makeRig()
    const rec = recorder(r.player)
    Player.setFlight(r.player, WingStyle.purple.flight)
    hold(r, Action.jump, true)
    stepRig(r, 30)
    expect(r.player.flying).toBe(false) // a held jump isn't a second press
    hold(r, Action.jump, false)
    stepRig(r)
    hold(r, Action.jump, true)
    stepRig(r)
    expect(r.player.flying).toBe(true)
    expect(rec.tookOff).toBe(1)
    let top = 0
    let flewFor = 0
    stepRig(r, 600, (p) => {
      top = Math.min(top, p.y)
      if (p.flying) flewFor += dt
    })
    nearAbs(flewFor, 3, 0.05, 'purple wings: 3 s per flight')
    expect(rec.tired).toBe(1)
    expect(top).toBeGreaterThan(-720 - 1) // never above the purple ceiling
    expect(top).toBeLessThan(-600) // but she climbed well up
    expect(r.player.grounded).toBe(true)
    expect(Player.flightFraction(r.player)).toBe(1) // the tank refills on the ground
  })

  test('flight lasts only while jump is held and letting go drops her', () => {
    const r = makeRig()
    const rec = recorder(r.player)
    Player.setFlight(r.player, WingStyle.purple.flight)
    // Jump, let go, press again and hold: flying, climbing.
    hold(r, Action.jump, true)
    stepRig(r, 20)
    hold(r, Action.jump, false)
    stepRig(r)
    hold(r, Action.jump, true)
    stepRig(r)
    expect(r.player.flying).toBe(true)
    stepRig(r, 60)
    expect(r.player.flying).toBe(true) // still held: still flying
    expect(r.player.vy).toBeLessThan(0) // and climbing
    // Let go: she drops at once, with flight left in the tank.
    hold(r, Action.jump, false)
    stepRig(r)
    expect(r.player.flying).toBe(false) // letting go ends the flight
    expect(r.player.flightSpent).toBe(true)
    expect(r.player.flightLeft).toBeGreaterThan(1)
    // Pressing again on the way down does nothing.
    stepRig(r, 10)
    hold(r, Action.jump, true)
    stepRig(r, 30)
    expect(r.player.flying).toBe(false) // no second take-off while dropping
    expect(rec.tookOff).toBe(1)
    expect(rec.tired).toBe(0)
    hold(r, Action.jump, false)
    stepRig(r, 400)
    expect(r.player.grounded).toBe(true)
    expect(r.player.flightSpent).toBe(false) // on the ground she can fly again
  })

  test('stick down while holding jump dives', () => {
    const r = makeRig()
    Player.setFlight(r.player, WingStyle.rainbow.flight)
    hold(r, Action.jump, true)
    stepRig(r, 20)
    hold(r, Action.jump, false)
    stepRig(r)
    hold(r, Action.jump, true)
    stepRig(r, 60)
    expect(r.player.flying).toBe(true)
    hold(r, Action.down, true)
    stepRig(r, 30)
    expect(r.player.flying).toBe(true) // jump still held: still flying
    expect(r.player.vy).toBeGreaterThan(0) // diving
    expect(r.player.flyEffort).toBe(1)
  })

  test('running low on flight pulses lights instead of a frantic beat', () => {
    const r = makeRig()
    Player.setFlight(r.player, WingStyle.purple.flight)
    const wings = Wings.create()
    hold(r, Action.jump, true)
    stepRig(r, 20)
    hold(r, Action.jump, false)
    stepRig(r)
    hold(r, Action.jump, true)
    stepRig(r, Math.trunc(2.5 / dt))
    expect(r.player.flying).toBe(true)
    expect(r.player.flightLeft).toBeLessThan(0.8) // nearly out
    expect(Wings.flapMode(wings, r.player)).toBe(Wings.FlapMode.climbing) // the beat stays calm (no shaking)
  })

  test('hurt knocks her away and makes her safe for a while', () => {
    const r = makeRig()
    Player.hurtFrom(r.player, 100)
    expect(r.player.state).toBe('hurt')
    expect(r.player.vx).toBe(-420)
    expect(r.player.facing).toBe(1) // she faces the hit
    stepRig(r, 120)
    expect(r.player.state).not.toBe('hurt')
    Player.hurtFrom(r.player, 100)
    expect(r.player.state).not.toBe('hurt') // invulnerable for 1.6 s
  })

  test('still ignores her controls', () => {
    const r = makeRig()
    r.player.still = true
    hold(r, Action.right, true)
    hold(r, Action.jump, true)
    stepRig(r, 60)
    expect(r.player.x).toBe(0)
    expect(r.player.grounded).toBe(true)
    Player.pointAt(r.player, -400)
    stepRig(r, 10)
    expect(r.player.state).toBe('point')
    expect(r.player.facing).toBe(-1) // she turns to face where she points
  })

  test.todo('the left wall holds her back (needs world/leftWall)')
})

describe('the elf', () => {
  test('he reads his book only while waiting on her', () => {
    const elf = Npc.create(0, 1, Terrain.create())
    const poses = new Set<ElfPose.ElfPose>()
    // She's busy (never idle long): a minute of idling never shows the book.
    for (let i = 0; i < Math.trunc(60 / dt); i++) {
      elf.herIdle = 3
      Npc.update(elf, dt)
      if (elf.showing.kind === 'pose') poses.add(elf.showing.pose)
    }
    expect(poses.has(ElfPose.ElfPose.read)).toBe(false) // no book while she's busy
    expect(poses.has(ElfPose.ElfPose.ponder) && poses.has(ElfPose.ElfPose.smile)).toBe(true) // the usual poses take turns
    // She goes quiet for more than 15 s: out comes the book at once…
    let idle = 0
    const waitStep = (): void => {
      idle += dt
      elf.herIdle = idle
      Npc.update(elf, dt)
    }
    while (idle <= Npc.Tuning.readAfter) waitStep()
    waitStep()
    expect(elf.showing).toEqual({ kind: 'pose', pose: ElfPose.ElfPose.read }) // waiting on her: he reads
    // …and he still takes turns with his other poses while he waits.
    const seen: ElfPose.ElfPose[] = []
    for (let i = 0; i < Math.trunc(40 / dt); i++) {
      waitStep()
      const s = elf.showing
      if (s.kind === 'pose' && seen[seen.length - 1] !== s.pose) seen.push(s.pose)
    }
    expect(seen.includes(ElfPose.ElfPose.read)).toBe(true)
    expect(seen.some((p) => p !== ElfPose.ElfPose.read)).toBe(true) // the book alternates with other poses
    // She does something: the book goes away straight away.
    const reading = (): boolean => elf.showing.kind === 'pose' && elf.showing.pose === ElfPose.ElfPose.read
    while (!reading()) waitStep()
    elf.herIdle = 0
    Npc.update(elf, dt)
    expect(reading()).toBe(false)
  })

  test('he can walk to x only without a gap in the way', () => {
    const terrain = Terrain.create(0, [Span.create(1000, 1140)])
    const elf = Npc.create(650, -1, terrain)
    expect(Npc.canWalkTo(elf, 900)).toBe(true)
    expect(Npc.canWalkTo(elf, -500)).toBe(true)
    expect(Npc.canWalkTo(elf, 1300)).toBe(false) // a gap lies between
    expect(Npc.canWalkTo(elf, 1100)).toBe(false) // inside the gap
  })

  test('he leaps the gap on his way', () => {
    const terrain = Terrain.create(0, [Span.create(1000, 1140)])
    const elf = Npc.create(650, -1, terrain)
    let arrived = false
    let leapt = false
    let top = 0
    for (let i = 0; i < 600 && !arrived; i++) {
      arrived = Npc.walkTo(elf, 1400, dt, 640)
      Npc.update(elf, dt)
      if (Npc.isLeaping(elf)) leapt = true
      top = Math.min(top, elf.y)
      expect(Terrain.gapAt(terrain, elf.x) !== null && elf.y >= 0).toBe(false) // never stands in the gap
    }
    expect(arrived).toBe(true)
    expect(leapt).toBe(true)
    expect(Math.abs(elf.x - 1400)).toBeLessThanOrEqual(16)
    // From 45 before the edge (or up to speed × dt + 16 earlier) to 45 past the far edge:
    // 230–252 across → 110 + 0.3 × across = 179–186 high.
    expect(-top).toBeGreaterThanOrEqual(178.5)
    expect(-top).toBeLessThanOrEqual(186)
    expect(Npc.canWalkTo(elf, 1200)).toBe(true)
  })

  test('he waits at the edge when she is over the gap', () => {
    const terrain = Terrain.create(0, [Span.create(1000, 1140)])
    const elf = Npc.create(650, 1, terrain)
    for (let i = 0; i < 600; i++) {
      Npc.walkTo(elf, 1070, dt, 640)
      Npc.update(elf, dt)
    }
    expect(Npc.isLeaping(elf)).toBe(false)
    expect(Math.abs(elf.x - (1000 - 45))).toBeLessThanOrEqual(16) // waits 45 before the edge
  })

  test('he leads, fetches her and reaches the goal', () => {
    const terrain = Terrain.create()
    const elf = Npc.create(650, -1, terrain)
    const player = Player.create()
    Player.reset(player, 0, 0, 1)
    Npc.startLead(elf)
    let fetched = false
    for (let i = 0; i < 6 * 120 && !fetched; i++) {
      fetched = Npc.lead(elf, player, 3000, dt, 1440) === 'fetched'
      Npc.update(elf, dt)
    }
    expect(fetched).toBe(true) // she dawdled 650 behind, so he came back for her
    expect(Math.abs(elf.x - player.x)).toBeLessThan(261)
    // Now she keeps up close behind him: he runs on to the goal and says so.
    let reached = false
    for (let i = 0; i < 20 * 120 && !reached; i++) {
      player.x = Math.max(player.x, elf.x - 150)
      reached = Npc.lead(elf, player, 3000, dt, 1440) === 'reachedGoal'
      Npc.update(elf, dt)
    }
    expect(reached).toBe(true)
    expect(elf.x).toBeGreaterThanOrEqual(3000)
  })

  test('he greets with the waving pose', () => {
    const elf = Npc.create(650, -1, Terrain.create())
    const waving = (): boolean => elf.showing.kind === 'pose' && elf.showing.pose === ElfPose.ElfPose.wave
    Npc.setGreeting(elf, true)
    Npc.update(elf, dt)
    expect(waving()).toBe(true)
    for (let i = 0; i < 6 * 120; i++) Npc.update(elf, dt)
    expect(waving()).toBe(false) // greets for 5 s each time it turns on
    Npc.wave(elf, 1)
    Npc.update(elf, dt)
    expect(waving()).toBe(true)
  })

  /** Whether he shows a move (walking, running…) rather than a held pose. */
  const isMoving = (elf: Npc.Npc): boolean => elf.showing.kind === 'move'

  test('following a moving leader he starts once and stops once', () => {
    // She walks (290) or runs (640) steadily for a while, then stops. He sets off once (when she
    // is 170 past his place), keeps pace at his place behind her for as long as she moves, and
    // stands once, after she has stopped: one start and one stop, never a flicker.
    for (const speed of [290, 640]) {
      const elf = Npc.create(-240, 1, Terrain.create())
      let lx = 0
      let starts = 0
      let stops = 0
      let wasMoving = false
      const gapsWhileMoving: number[] = []
      for (let i = 0; i < 8 * 120; i++) {
        const walking = i < 5 * 120
        const vx = walking ? speed : 0
        lx += vx * dt
        Npc.followX(elf, lx, vx, 1, false, dt, 240)
        Npc.update(elf, dt)
        const moving = isMoving(elf)
        if (moving && !wasMoving) starts += 1
        if (!moving && wasMoving) stops += 1
        wasMoving = moving
        if (walking && i > 2 * 120) gapsWhileMoving.push(lx - elf.x)
      }
      expect(starts).toBe(1) // sets off once
      expect(stops).toBe(1) // stands once, after she stops
      expect(isMoving(elf)).toBe(false)
      expect(Math.abs(lx - elf.x - 240)).toBeLessThanOrEqual(17) // rests at his place behind her
      // While she moves he stays about followBehind behind her (spec 5.1's 170-unit rule
      // never lets him fall further than 240 + 170 behind).
      for (const g of gapsWhileMoving) {
        expect(g).toBeGreaterThan(240 - 17)
        expect(g).toBeLessThan(240 + 170 + 1)
      }
    }
  })

  test('he runs underneath a flying leader without stopping', () => {
    const elf = Npc.create(0, 1, Terrain.create())
    let lx = 0
    let stops = 0
    let wasMoving = false
    for (let i = 0; i < 4 * 120; i++) {
      lx += 470 * dt
      Npc.followX(elf, lx, 470, 1, true, dt)
      Npc.update(elf, dt)
      const moving = isMoving(elf)
      if (!moving && wasMoving) stops += 1
      wasMoving = moving
      if (i > 120) expect(Math.abs(lx - elf.x)).toBeLessThan(90 + 1)
    }
    expect(stops).toBe(0) // never stops while she flies along
  })

  test('he waits until a leader standing still is far enough', () => {
    // Spec 5.1 still holds: with her standing, he stays put until she's more than 170 from his place.
    const elf = Npc.create(0, 1, Terrain.create())
    Npc.followX(elf, 240 + 160, 0, 1, false, dt)
    Npc.update(elf, dt)
    expect(isMoving(elf)).toBe(false)
    expect(elf.x).toBe(0)
    Npc.followX(elf, 240 + 180, 0, 1, false, dt)
    Npc.update(elf, dt)
    expect(isMoving(elf)).toBe(true)
    expect(elf.x).toBeGreaterThan(0) // moves in the same step he sets off
  })

  test('pose changes never draw two see-through bodies', () => {
    // A change of held pose draws the new pose fully opaque on top with the old one fading out
    // underneath; moves snap with nothing underneath.
    const elf = Npc.create(0, 1, Terrain.create())
    const l: Npc.Layers = { under: null, underOpacity: 0, topOpacity: 0 }
    expect(Npc.layers(elf, l).under).toBeNull()
    Npc.wave(elf, 2)
    Npc.update(elf, dt)
    expect(elf.showing).toEqual({ kind: 'pose', pose: ElfPose.ElfPose.wave })
    let sawBlend = false
    for (let i = 0; i < 60; i++) {
      Npc.layers(elf, l)
      expect(l.topOpacity).toBe(1) // the pose on top is always opaque
      if (l.under !== null) {
        sawBlend = true
        expect(l.under).not.toEqual(elf.showing)
        expect(l.underOpacity).toBeGreaterThanOrEqual(0)
        expect(l.underOpacity).toBeLessThanOrEqual(1)
      }
      Npc.update(elf, dt)
    }
    expect(sawBlend).toBe(true) // a held-pose change blends
    expect(Npc.layers(elf, l).under).toBeNull() // and the blend is short

    // Into a move and back to a pose: snaps both ways.
    Npc.walkTo(elf, 500, dt, 640)
    Npc.update(elf, dt)
    expect(isMoving(elf)).toBe(true)
    expect(Npc.layers(elf, l).under).toBeNull()
    Npc.stand(elf)
    Npc.update(elf, dt)
    expect(isMoving(elf)).toBe(false)
    expect(Npc.layers(elf, l).under).toBeNull()
    expect(Npc.layers(elf, l).topOpacity).toBe(1)
  })

  test('behaviours before update interpolate from the step start', () => {
    // `prevX` is the start of the step, not the end.
    const elf = Npc.create(0, 1, Terrain.create())
    Npc.walkTo(elf, 1000, dt, 600)
    Npc.update(elf, dt)
    expect(elf.prevX).toBe(0)
    expect(Math.abs(elf.x - 5)).toBeLessThanOrEqual(0.001)
    Npc.walkTo(elf, 1000, dt, 600)
    Npc.update(elf, dt)
    expect(Math.abs(elf.prevX - 5)).toBeLessThanOrEqual(0.001)
    expect(Math.abs(elf.x - 10)).toBeLessThanOrEqual(0.001)
  })
})

describe('Twinkle', () => {
  test('floats behind her shoulder and reacts', () => {
    const r = makeRig()
    const star = Sidekick.create()
    Sidekick.reset(star, r.player)
    expect(star.x).toBe(-125)
    expect(star.y).toBe(-345)
    Sidekick.react(star, StarFace.StarFace.cheer, 0.5, StarFace.StarFace.happy, 0.5)
    Sidekick.update(star, dt, r.player)
    expect(star.expression).toBe(StarFace.StarFace.cheer)
    for (let i = 0; i < 70; i++) Sidekick.update(star, dt, r.player)
    expect(star.expression).toBe(StarFace.StarFace.happy) // the queued follow-up
    star.avoid = { left: -400, right: 400, bottom: -500 }
    for (let i = 0; i < 600; i++) Sidekick.update(star, dt, r.player)
    expect(star.y).toBeGreaterThanOrEqual(-420 - 1) // kept 80 under the sentence
  })

  test('stays aloft when asleep and never drops to the ground', () => {
    const r = makeRig()
    const star = Sidekick.create()
    Sidekick.reset(star, r.player)
    // Idle past sleepAfter (8 s = 960 steps) plus several more seconds to settle.
    for (let i = 0; i < 1500; i++) {
      stepRig(r)
      Sidekick.update(star, dt, r.player)
      expect(star.y).toBeLessThanOrEqual(Sidekick.Tuning.followY + 1)
    }
    expect(star.asleep).toBe(true)
    expect(star.expression).toBe(StarFace.StarFace.sleep)
    nearAbs(star.y, Sidekick.Tuning.followY, 1)

    // Also stays aloft relative to an elevated platform.
    const elevated = makeRig(Terrain.create(0, [], [ledge(-200, 200, -300)]), 0, -300)
    const highStar = Sidekick.create()
    Sidekick.reset(highStar, elevated.player)
    for (let i = 0; i < 1500; i++) {
      stepRig(elevated)
      Sidekick.update(highStar, dt, elevated.player)
    }
    expect(highStar.asleep).toBe(true)
    nearAbs(highStar.y, -300 + Sidekick.Tuning.followY, 1)
  })
})

describe('controls', () => {
  test('touch pad buttons are reachable and hold their actions', () => {
    const input = InputState.create(Controls.ACTION_COUNT)
    const pad = TouchController.create(Controls.touchLayout, input)
    TouchController.setScreen(pad, 1366, 1024)
    const expected: Controls.Action[] = [Action.jump, Action.capture, Action.cast, Action.attack, Action.wings]
    expect(Controls.touchLayout.buttons.map((b) => b.action)).toEqual(expected)
    const c: Vec2 = { x: 0, y: 0 }
    const d: Vec2 = { x: 0, y: 0 }
    TouchController.buttonCentre(pad, Controls.Button.wings, c)
    expect(TouchController.hitTest(pad, c.x, c.y)).not.toBe(Controls.Button.wings) // hidden until owned
    TouchController.setButtonVisible(pad, Controls.Button.wings, true)
    for (let i = 0; i < expected.length; i++) {
      TouchController.buttonCentre(pad, i, c)
      expect(TouchController.hitTest(pad, c.x, c.y)).toBe(i) // button i hits at its centre
      for (let j = i + 1; j < expected.length; j++) {
        TouchController.buttonCentre(pad, j, d)
        expect(Math.hypot(c.x - d.x, c.y - d.y)).toBeGreaterThan(72) // buttons i and j are a thumb apart
      }
      // The arc stays in the bottom-right corner, clear of the stick's half.
      expect(c.x).toBeGreaterThan(1366 / 2)
      expect(TouchController.isInSentenceZone(pad, c.x, c.y)).toBe(false)
    }
    for (let i = 0; i < expected.length; i++) {
      TouchController.buttonCentre(pad, i, c)
      expect(TouchController.began(pad, 10 + i, c.x, c.y, 1)).toBe(true)
      expect(InputState.isDown(input, expected[i])).toBe(true)
      TouchController.ended(pad, 10 + i, 1.1)
      expect(InputState.isDown(input, expected[i])).toBe(false)
    }
    // The stick: left half, walks right; run past 55 %.
    expect(TouchController.began(pad, 1, 300, 800, 2)).toBe(true)
    TouchController.moved(pad, 1, 300 + 64, 800, 2.1)
    expect(InputState.isDown(input, Action.right)).toBe(true)
    expect(InputState.isDown(input, Action.run)).toBe(true)
  })

  test('keys and pad cover every play action', () => {
    const keyed = new Set(Controls.keys.map((k) => k.action))
    for (let a = 0; a < Controls.ACTION_COUNT; a++) {
      if (a !== Action.ok) expect(keyed.has(a)).toBe(true) // every action but ok has a key
    }
    const padded = new Set(Controls.gamepad.map((g) => g.action))
    const pads: Controls.Action[] = [Action.left, Action.right, Action.down, Action.jump, Action.run, Action.attack,
      Action.capture, Action.cast, Action.wings, Action.debug, Action.help]
    for (const a of pads) expect(padded.has(a)).toBe(true)
  })
})

describe('rig data', () => {
  test('the fairy rig matches the sheet', async () => {
    const json = (await Bun.file(new URL('../../../assets-src/sprites/fairy/fairy.json', import.meta.url)).json()) as SpriteSheet.SheetFile
    const sheet = SpriteSheet.decode(json, Texture.create(null, 'fairy', 1408, 1540))
    const rig = FairyRig.createSheet(sheet)
    const spec = FairyRig.spec
    expect(rig.walk).toEqual(spec.walk)
    expect(rig.run).toEqual(spec.run)
    expect([rig.idle, rig.blink, rig.crouch, rig.jumpStart, rig.jumpUp, rig.fall, rig.attack, rig.cast, rig.hurt])
      .toEqual([spec.idle, spec.blink, spec.crouch, spec.jumpStart, spec.jumpUp, spec.fall, spec.attack, spec.cast, spec.hurt])
    for (let i = 0; i < 17; i++) {
      expect(Math.abs(rig.back[i].x - spec.back[i].x)).toBeLessThanOrEqual(0.01)
      expect(Math.abs(rig.back[i].y - spec.back[i].y)).toBeLessThanOrEqual(0.01)
      expect(Math.abs(rig.head[i].y - spec.head[i].y)).toBeLessThanOrEqual(0.01)
    }
    expect(rig.wand[spec.cast]).toEqual({ x: 142, y: -242 })
    expect(rig.wand[spec.attack]).toEqual({ x: 160, y: -182 })
  })
})
