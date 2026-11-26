// ReadingCast (FairyWings/Game/ClimbReading/ClueProtocols.swift): the cast a reading directs, and its
// sounds by name.
import { expect, test } from 'bun:test'
import type * as Player from '../../../src/game/actors/player'
import type * as Sidekick from '../../../src/game/actors/sidekick'
import * as ReadingCast from '../../../src/game/climbReading/readingCast'
import type * as Effects from '../../../src/game/fx/effects'

// The cast's people are only carried here; stand-ins do (their bodies are other packages').
const player = {} as unknown as Player.Player
const star = {} as unknown as Sidekick.Sidekick
const effects = {} as unknown as Effects.Effects

test('it keeps its cast and plays sounds by their names, at full volume and pitch unless told', () => {
  const heard: string[] = []
  const cast = ReadingCast.create(player, star, effects, { play: (name, volume, rate) => heard.push(`${name} ${volume} ${rate}`) })
  expect(cast.player).toBe(player)
  expect(cast.star).toBe(star)
  expect(cast.effects).toBe(effects)
  ReadingCast.play(cast, 'toss')
  ReadingCast.play(cast, 'attack', 0.35, 1.4)
  ReadingCast.play(cast, 'landStep', 0.5)
  expect(heard).toEqual(['toss 1 1', 'attack 0.35 1.4', 'landStep 0.5 1'])
})

test('with no sound player it is silent', () => {
  const cast = ReadingCast.create(player, star, effects, null)
  expect(() => ReadingCast.play(cast, 'star')).not.toThrow()
  expect(cast.sound).toBeNull()
})
