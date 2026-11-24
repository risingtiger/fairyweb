// Each spectacle played over its whole timeline the way the game plays it: two 120 Hz steps per
// displayed frame, then the draw calls in the game's order (docs/reference/ios/FIDELITY-NOTES.md
// §10). Used by allocation.test.ts (nothing allocates) and budgets.test.ts (quads, particles, draws,
// glow layers and composite area at the iPad's 2732 × 2048).
//
// `start` is event time (it may allocate, as the game's event code may); `frame` is the frame path.
import type { Vec2 } from '../../../src/engine/core/math'
import * as Damped from '../../../src/engine/core/damped'
import type * as Camera from '../../../src/engine/render/camera'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { Blend, Shape } from '../../../src/engine/render/shape'
import * as BetweenWorlds from '../../../src/game/fx/betweenWorlds'
import * as Ceremony from '../../../src/game/fx/ceremony'
import * as Effects from '../../../src/game/fx/effects'
import * as OrbDoor from '../../../src/game/fx/orbDoor'
import * as Party from '../../../src/game/fx/party'
import type * as SpectacleProtocols from '../../../src/game/fx/spectacleProtocols'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as WandStream from '../../../src/game/fx/wandStream'

export const DT = 1 / 120

export type Timeline = {
  name: string
  /** Displayed frames (60 a second) from start to the last thing fading. */
  frames: number
  start: () => void
  /** Frame `i`: two steps, then the drawing into `r` (between its beginFrame and endFrame). */
  frame: (r: Quads.Quads, i: number) => void
  /** Particles alive in the spectacle's pools now. */
  particles: () => number
}

const camera = (x: number, y: number): Camera.CameraView => ({ x, y, width: 1440, height: 1080 })

/** Her moves (spec 10.3): footsteps, jumps and landings, the wand, spells, catches, a knock,
 *  wingbeats and the things she makes happen, over 4 s. */
export function herMoves(): Timeline {
  const e = Effects.create()
  const view = camera(300, -335)
  const at = (i: number, s: number): boolean => i === Math.round(s * 60)
  return {
    name: 'her moves (effects)', frames: 4 * 60,
    start: () => { Effects.headAt(e, 300, 0) },
    frame: (r, i) => {
      const x = 100 + 3 * i
      if (i % 9 === 0) Effects.stepped(e, x, 0, 1, true)
      if (at(i, 0.3)) Effects.jumped(e, x, 0)
      if (at(i, 0.9)) Effects.landed(e, x, 0, 1400)
      if (at(i, 1.0)) Effects.attacked(e, x + 120, -230, 1)
      if (at(i, 1.3)) Effects.cast(e, x + 120, -250, 1)
      if (at(i, 1.6)) Effects.capture(e, x + 120, -220, 1)
      if (at(i, 1.7)) Effects.collect(e, x + 250, -150)
      if (at(i, 2.0)) Effects.hurt(e, x, -180)
      if (at(i, 2.2)) Effects.tookOff(e, x, 0)
      if (i >= 132 && i % 15 === 0) Effects.flapped(e, x - 25, -173, 1)
      if (at(i, 2.6)) Effects.stomp(e, x + 200, 0)
      if (at(i, 2.8)) Effects.zap(e, x + 300, -100, -1)
      if (at(i, 3.0)) Effects.starGift(e, x, -500)
      if (at(i, 3.2)) Effects.earnBurst(e, x, -400, Color.rgb(196, 120, 255))
      if (at(i, 3.4)) Effects.wingsTired(e, x, 0, 1)
      if (at(i, 3.5)) Effects.toss(e, x - 200, -260)
      Effects.trail(e, x + 80, -420)
      for (let s = 0; s < 2; s++) {
        Effects.headAt(e, x, 0)
        Effects.update(e, DT)
        Effects.updateMotes(e, DT, view)
      }
      Quads.setViewCamera(r, view)
      Effects.drawShadow(r, x, 0, 230, null, 0.3)
      Effects.draw(e, r)
    },
    particles: () => e.particles.count,
  }
}

/** The party (spec 10.7) from its start until it has faded out. */
export function party(): Timeline {
  const e = Effects.create()
  const p = Party.create(e)
  const view = camera(0, -335)
  return {
    name: 'party', frames: 5 * 60,
    start: () => Party.start(p),
    frame: (r) => {
      for (let s = 0; s < 2; s++) {
        Party.update(p, DT, view)
        Effects.update(e, DT)
      }
      Quads.setViewCamera(r, view)
      Party.drawBehind(p, r, view, 1)
      Effects.draw(e, r)
      Party.drawFront(p, r, view, 1)
    },
    particles: () => e.particles.count,
  }
}

/** The whole wing ceremony (spec 10.9) with her star orbs escorted and flung, until its light has
 *  faded: a player who levitates and falls, wings that glide down to her chest when summoned. */
export function ceremony(): Timeline {
  const e = Effects.create()
  const orbs = StarOrbs.create()
  const player = { x: 1000, y: 0, vy: 0, grounded: true, levitating: false, targetY: 0, damped: Damped.create(0) }
  const charm = { x: 1000, y: -520, excitement: 0, summoned: false }
  const playerRecord: SpectacleProtocols.CeremonyPlayer = {
    x: () => player.x, y: () => player.y, facing: () => 1, grounded: () => player.grounded,
    backSocket: (out: Vec2) => {
      out.x = player.x - 25
      out.y = player.y - 173
      return out
    },
    levitate: (toY) => {
      if (!player.levitating) {
        player.levitating = true
        Damped.reset(player.damped, player.y)
        player.grounded = false
      }
      player.targetY = toY
    },
    release: () => { player.levitating = false },
  }
  const charmRecord: SpectacleProtocols.CeremonyCharm = {
    x: () => charm.x, currentY: () => charm.y, excitement: () => charm.excitement,
    setExcitement: (v) => { charm.excitement = v }, summon: () => { charm.summoned = true },
    touchingPlayer: () => charm.summoned && Math.abs(charm.y - (player.y - 160)) < 40,
  }
  const c = Ceremony.create(e, playerRecord, { celebrate: () => {}, flash: () => 0, setFlash: () => {} },
    {
      escort: (x, y, radius, spin) => StarOrbs.escort(orbs, x, y, radius, spin),
      clearEscort: () => StarOrbs.clearEscort(orbs),
      fling: (x, y, speed) => StarOrbs.fling(orbs, x, y, speed),
    })
  const view = camera(1000, -400)
  const done = (): void => {}
  const stepPlayer = (): void => {
    if (player.levitating) {
      player.y = Damped.follow(player.damped, player.targetY, 0.45, DT)
    } else if (!player.grounded) {
      player.vy += 3600 * DT
      player.y = Math.min(0, player.y + player.vy * DT)
      if (player.y >= 0) {
        player.vy = 0
        player.grounded = true
      }
    }
    if (charm.summoned) charm.y += (player.y - 160 - charm.y) * Math.min(1, 1.5 * DT)
  }
  return {
    name: 'wing ceremony', frames: 15 * 60,
    start: () => {
      player.y = 0
      player.grounded = true
      charm.y = -520
      charm.excitement = 0
      charm.summoned = false
      StarOrbs.clear(orbs)
      for (let k = 0; k < 8; k++) StarOrbs.pop(orbs, 800 + 60 * k, -500, 800 + 60 * k, -480)
      StarOrbs.roundUp(orbs)
      Ceremony.start(c, charmRecord, null, done)
    },
    frame: (r) => {
      for (let s = 0; s < 2; s++) {
        stepPlayer()
        const y = Ceremony.cameraY(c)
        view.y = y ?? -400
        Ceremony.update(c, DT, view.x, view.y, view.width, view.height)
        StarOrbs.update(orbs, DT, 1200, -300)
        Effects.update(e, DT)
      }
      Quads.setViewCamera(r, view)
      Ceremony.drawBehind(c, r, view, 1)
      StarOrbs.draw(orbs, r, 1, 'back')
      StarOrbs.draw(orbs, r, 1, 'front')
      Effects.draw(e, r)
      Ceremony.drawFront(c, r, view, 1)
    },
    particles: () => e.particles.count + c.big.count,
  }
}

/** Earned stars (spec 10.8): eight pop out under their words one by one, are rounded up and swirl
 *  round a drifting Twinkle. */
export function starOrbs(): Timeline {
  const orbs = StarOrbs.create()
  const view = camera(500, -335)
  return {
    name: 'star orbs', frames: 6 * 60,
    start: () => StarOrbs.clear(orbs),
    frame: (r, i) => {
      if (i % 20 === 0 && i < 160) StarOrbs.pop(orbs, 200 + 40 * i, -700, 200 + 40 * i, -620)
      if (i === 200) StarOrbs.roundUp(orbs)
      for (let s = 0; s < 2; s++) StarOrbs.update(orbs, DT, 500 + 200 * Math.sin(i * 0.02), -400)
      Quads.setViewCamera(r, view)
      StarOrbs.draw(orbs, r, 1, 'back')
      StarOrbs.draw(orbs, r, 1, 'front')
    },
    particles: () => 0,
  }
}

/** The wand stream (spec 10.6) to one lit letter after another, letting go between, in screen space. */
export function wandStream(): Timeline {
  const ws = WandStream.create()
  const target: Vec2 = { x: 0, y: 0 }
  return {
    name: 'wand stream', frames: 4 * 60,
    start: () => {},
    frame: (r, i) => {
      const lit = i % 80 < 60
      target.x = -400 + 110 * Math.floor(i / 80)
      target.y = -360
      for (let s = 0; s < 2; s++) WandStream.update(ws, DT, -300 + 30 * Math.sin(i * 0.05), 220, lit ? target : null)
      Quads.setView(r, 0, 0, 1440, 1080)
      WandStream.draw(ws, r, 1)
    },
    particles: () => ws.particles.count,
  }
}

const FLASH = Color.rgb(255, 240, 255)
const FLASH_GLOW = Color.rgb(230, 160, 255)

/** The way out (LevelExit's timeline, which the world package owns): the door opens (1.4 s), she
 *  walks in (1 s, the glare rising), the flash rises (0.5 s) and swaps the level for the space
 *  between worlds, where it fades (1.4 s) and she floats on. The flash's two quads are LevelExit's
 *  `drawFlash`, copied here; headless, the door has no painted art (+3 textured quads in the game). */
export function wayOut(): Timeline {
  const door = OrbDoor.create()
  const space = BetweenWorlds.create()
  const view = camera(600, -700)
  let time = 0
  let flash = 0
  return {
    name: 'door, flash, between worlds', frames: 9 * 60,
    start: () => {
      time = 0
      door.open = 0
      door.glare = 0
      door.hint = 1
      BetweenWorlds.reset(space)
    },
    frame: (r) => {
      for (let s = 0; s < 2; s++) {
        time += DT
        OrbDoor.update(door, DT)
        door.hint = Math.max(0, door.hint - 4 * DT)
        door.open = Math.min(1, time / 1.4) ** 2 * (3 - 2 * Math.min(1, time / 1.4))
        if (time > 1.4) door.glare = Math.min(1, door.glare + DT)
        const t = time - 2.4
        flash = t < 0 ? 0 : t < 0.5 ? (t / 0.5) ** 2 * (3 - 2 * (t / 0.5)) : 1 - Math.min(1, (t - 0.5) / 1.4) ** 2 * (3 - 2 * Math.min(1, (t - 0.5) / 1.4))
        if (t >= 0.5) BetweenWorlds.update(space, DT)
      }
      Quads.setViewCamera(r, view)
      if (time < 2.9) {
        Quads.beginGlowLayer(r)
        OrbDoor.drawAura(door, r, 600, -500, 1)
        Quads.endGlowLayer(r)
        OrbDoor.draw(door, r, 600, -500, 1)
      } else {
        BetweenWorlds.draw(space, r, view, 1)
      }
      if (flash > 0.002) {
        Quads.beginGlowLayer(r)
        Quads.shape(r, Shape.box, view.x, view.y, 1.1 * view.width, 1.1 * view.height, FLASH, flash, Blend.alpha, 0)
        Quads.shape(r, Shape.glow, view.x, view.y, 1.6 * view.width, 1.6 * view.width, FLASH_GLOW, 0.8 * flash,
          Blend.additive, 0.2)
        Quads.endGlowLayer(r)
      }
    },
    particles: () => 0,
  }
}

export const all = (): Timeline[] => [herMoves(), party(), ceremony(), starOrbs(), wandStream(), wayOut()]
