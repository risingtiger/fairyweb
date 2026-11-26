// Port of the wings cases of FairyWingsTests/WorldAndPrizesTests.swift (testWingStyleData,
// testWardrobeEarnsCyclesAndPutsAway, testWingsGrowInAndPickTheFlapMode,
// testCharmFlutterTouchAndSummon). Its level and course cases belong to the world package.
import { describe, expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Color from '../../../src/engine/render/color'
import * as Player from '../../../src/game/actors/player'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as WingCharm from '../../../src/game/prizes/wingCharm'
import * as Wings from '../../../src/game/prizes/wings'
import * as WingStyle from '../../../src/game/prizes/wingStyle'
import { nearAbs } from '../../engine/core/near'

const dt = GameLoop.dt

function standingPlayer(): Player.Player {
  const player = Player.create()
  Player.reset(player, 0, 0, 1)
  return player
}

describe('wings', () => {
  test('wing style data', () => {
    const p = WingStyle.purple
    const r = WingStyle.rainbow
    expect(p.tier).toBe(1)
    expect(r.tier).toBe(2)
    expect(FlightAbility.equals(p.flight, FlightAbility.create(-720, 3))).toBe(true)
    expect(r.flight.ceiling).toBe(-2160)
    expect(FlightAbility.isUnlimited(r.flight)).toBe(true)
    expect(p.near).toEqual({ scale: 0.40, tilt: 0.22 })
    expect(p.far).toEqual({ scale: 0.46, tilt: -0.30 })
    expect(p.farOffset).toEqual({ x: 12, y: -16 })
    expect(r.farOffset).toEqual({ x: 18, y: -26 })
    expect(p.farCut).toBe(-8)
    expect(p.charmScale).toBe(0.26)
    expect(r.charmScale).toBe(0.50)
    expect(p.glow).toEqual(Color.rgb(150, 90, 240))
    expect(r.sheen).toEqual(Color.rgb(255, 230, 255))
    expect(p.sheet).toBe('wings-purple')
    expect(r.frame).toBe('w03')
    expect(WingStyle.named('purple')).toBe(p)
  })

  test('the wardrobe earns, cycles and puts away', () => {
    const w = Wings.create()
    expect(Wings.flight(w)).toBeNull()
    expect(Wings.cycle(w)).toBe(false) // nothing owned yet
    expect(Wings.earn(w, 'purple')).toBe(true)
    expect(w.worn).toBe(true)
    expect(FlightAbility.equals(Wings.flight(w), WingStyle.purple.flight)).toBe(true)
    expect(Wings.earn(w, 'rainbow')).toBe(true) // a better tier goes on
    expect(Wings.style(w)).toBe(WingStyle.rainbow)
    expect(Wings.earn(w, 'purple')).toBe(false) // not over a better tier
    expect(w.owned.map((s) => s.id)).toEqual(['rainbow', 'purple']) // best tier first
    Wings.cycle(w)
    expect(Wings.style(w)).toBe(WingStyle.purple)
    Wings.cycle(w)
    expect(w.worn).toBe(false) // then put away
    expect(Wings.flight(w)).toBeNull()
    Wings.cycle(w)
    expect(Wings.style(w)).toBe(WingStyle.rainbow) // and round again
  })

  test('wings grow in and pick the flap mode', () => {
    const w = Wings.create()
    const player = standingPlayer()
    Wings.earn(w, 'purple')
    expect(w.presence).toBe(0) // a new pair grows in
    for (let i = 0; i < 120; i++) Wings.update(w, dt, player)
    expect(w.presence).toBe(1)
    expect(w.mode).toBe(Wings.FlapMode.standing)
    Wings.celebrate(w, true)
    Wings.update(w, dt, player)
    expect(w.mode).toBe(Wings.FlapMode.celebrating)
    Wings.celebrate(w, false)
    Wings.cycle(w)
    for (let i = 0; i < 120; i++) Wings.update(w, dt, player)
    expect(w.presence).toBe(0) // put away
    expect(Wings.bodyLift(w, player)).toBe(0)
  })

  test('the charm flutters, is touched and is summoned', () => {
    const player = standingPlayer()
    const charm = WingCharm.create(WingStyle.purple, 270, -740, null)
    let got = 0
    charm.onCollected = () => { got += 1 }
    nearAbs(charm.time, 0.27, 1e-5, 'neighbours bob out of step')
    expect(WingCharm.touching(charm, player)).toBe(false) // locked, and out of reach
    WingCharm.summon(charm, player)
    for (let i = 0; i < 8 * 120 && got === 0; i++) WingCharm.update(charm, dt, player)
    expect(got).toBe(1) // summoned, it came down to her and was collected
    expect(charm.collected).toBe(true)

    const away = WingCharm.create(WingStyle.rainbow, 760, -750, null)
    WingCharm.flyAway(away, 3000, -1600)
    expect(away.flying).toBe(true)
    for (let i = 0; i < 5 * 120; i++) WingCharm.update(away, dt, player)
    expect(away.hidden).toBe(true) // hidden after 4 s
    WingCharm.emerge(away, 100, -200, -520)
    expect(away.hidden).toBe(false)
    expect(away.grown).toBe(0)
    for (let i = 0; i < 3 * 120; i++) WingCharm.update(away, dt, null)
    nearAbs(away.y, -520, 1)
    expect(away.grown).toBe(1)
  })
})
