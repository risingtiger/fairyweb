// Port of FairyWings/Engine/Render/Shaders.metal (islandColor, spec 11.5)
//
// A leafy floating meadow island in one quad: silhouette, grass blades, leaves (Worley), boulders
// in soil, moss, vines, flowers, lighting. Returns straight rgb and coverage. Every number is the
// Metal shader's.
import {
  Fn, If, abs, atan, clamp, cos, dot, float, floor, fract, max, min, mix, pow, select, sin, smoothstep, sqrt, step, trunc,
  vec2, vec3, vec4, length,
} from 'three/tsl'
import type { Node } from 'three/webgpu'
import { cells2, fbm2, hash21, noise2 } from './noise'

type F = Node<'float'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>

const GRASS = vec3(0.3, 0.62, 0.12)
const GRASS_LIGHT = vec3(0.5, 0.79, 0.18)
const GRASS_DEEP = vec3(0.15, 0.42, 0.1)
const BLADE_TIP = vec3(0.7, 0.92, 0.28)
const GRASS_EDGE = vec3(0.8, 0.95, 0.3)
const SOIL = vec3(0.34, 0.25, 0.21)
const ROCK_DARK = vec3(0.58, 0.51, 0.49)
const ROCK_LIGHT = vec3(0.86, 0.8, 0.75)
const MOSS_DARK = vec3(0.16, 0.42, 0.12)
const MOSS_LIGHT = vec3(0.36, 0.64, 0.17)
const VINE_DARK = vec3(0.1, 0.36, 0.14)
const VINE_LIGHT = vec3(0.26, 0.58, 0.18)
const PETAL_WHITE = vec3(0.98, 0.97, 0.93)
const PETAL_PINK = vec3(1, 0.58, 0.78)
const PETAL_VIOLET = vec3(0.72, 0.54, 0.98)
const PETAL_BLUE = vec3(0.52, 0.72, 1)
const FLOWER_MIDDLE = vec3(1, 0.8, 0.25)
const MAGIC_GLOW = vec3(0.55, 0.4, 0.9)
const LIGHT_DIR = vec2(-0.6, -0.8)

const TOP_FLAT = -0.38
const ROUND = 0.22
const AA = 0.012

function sat(x: F): F {
  return clamp(x, 0, 1)
}

/** C's fmod (the sign follows x), which Metal's `fmod` is; TSL's `mod` floors instead. */
function fmod(x: F, y: number): F {
  return x.sub(trunc(x.div(y)).mul(y))
}

/** Uneven blades of grass along the top: two triangle-wave layers, 11 and 17 per unit. */
function bladeHeight(sx: F, seed: F, endFade: F): F {
  const f1 = sx.mul(11)
  const i1 = floor(f1)
  const t1 = float(1).sub(abs(f1.sub(i1).mul(2).sub(1)))
  const h1 = hash21(vec2(i1, seed)).mul(0.1).add(0.03).mul(pow(t1, 1.5))
  const f2 = sx.mul(17).add(0.37)
  const i2 = floor(f2)
  const t2 = float(1).sub(abs(f2.sub(i2).mul(2).sub(1)))
  const h2 = hash21(vec2(i2, seed.add(7))).mul(0.1).add(0.03).mul(pow(t2, 1.5))
  return max(h1, h2).mul(endFade)
}

/** 2 + 3. Leaves and grass above the lip. */
function grassColor(s: V2, seedOff: F, yTop: F, band: F, blade: F, depthInGrass: F, col: Node<'vec3'>): void {
  const leaf = cells2(s.mul(vec2(10, 13)).add(seedOff)).toVar('leaf')
  const dir = select(leaf.z.greaterThan(0.0001), leaf.xy.negate().div(leaf.z), vec2(0, 0))
  const light = dot(dir, LIGHT_DIR).mul(0.3).add(0.78).mul(float(1).sub(smoothstep(0.3, 0.6, leaf.z).mul(0.3)))
  col.assign(mix(GRASS, GRASS_LIGHT, leaf.w).mul(light))
  col.assign(mix(col, GRASS_DEEP, smoothstep(0.2, 1, sat(depthInGrass.div(band)))))
  If(s.y.lessThan(yTop), () => {
    // Blades standing above the top line: lighter towards their tips.
    const bladeFrac = sat(yTop.sub(s.y).div(max(blade, 0.001)))
    col.assign(mix(GRASS_LIGHT, BLADE_TIP, bladeFrac))
  }).Else(() => {
    col.assign(mix(col, GRASS_EDGE, float(1).sub(smoothstep(0, 0.03, depthInGrass))))
  })
}

/** 4. Body: boulders in dark soil, moss dripping from under the grass. */
function bodyColor(s: V2, seedOff: F, band: F, lipY: F, depthInGrass: F, col: Node<'vec3'>): void {
  const rock = cells2(s.mul(2.2).add(vec2(seedOff, seedOff.mul(0.5)))).toVar('rock')
  const fine = noise2(s.mul(23).add(seedOff)).toVar('fine')
  const soil = SOIL.mul(fine.mul(0.3).add(0.85)).toVar('soil')
  col.assign(soil)
  const rockR = rock.w.mul(0.08).add(0.36).toVar('rockR')
  If(rock.z.lessThan(rockR), () => {
    const n = rock.xy.div(max(rock.z, 0.0001))
    const lit = dot(n.negate(), LIGHT_DIR).mul(0.4).mul(rock.z.div(rockR)).add(0.72)
    const b = mix(ROCK_DARK, ROCK_LIGHT, rock.w).mul(lit).mul(fine.mul(0.2).add(0.9))
    const edge = smoothstep(rockR.sub(0.05), rockR, rock.z).toVar('edge')
    col.assign(mix(b, soil, edge))
    // Moss caps the lit tops of some boulders.
    If(rock.w.greaterThan(0.45).and(rock.y.greaterThan(rockR.mul(0.45))), () => {
      const m = smoothstep(rockR.mul(0.45), rockR.mul(0.75), rock.y).mul(float(1).sub(edge))
      col.assign(mix(col, mix(MOSS_DARK, MOSS_LIGHT, fine), m))
    })
  })
  const drip = band.add(0.05).add(fbm2(vec2(s.x.mul(7).add(seedOff), 1.7)).mul(0.24))
  If(depthInGrass.lessThan(drip), () => {
    col.assign(mix(MOSS_DARK, MOSS_LIGHT, noise2(s.mul(9).add(seedOff))))
  })
  col.assign(col.mul(mix(0.55, 1, smoothstep(0, 0.25, s.y.sub(lipY)))))
}

/** 5. Vines trailing from under the grass (about 45 % of the slots, 4 per unit). */
function vines(s: V2, seed: F, lipY: F, aspect: F, ax: F, col: Node<'vec3'>, cover: F): void {
  const slot = floor(s.x.mul(4)).toVar('vineSlot')
  const hv = hash21(vec2(slot, seed.add(5))).toVar('hv')
  If(hv.lessThan(0.45), () => {
    const len = hash21(vec2(slot, seed.add(11))).mul(0.95).add(0.1)
    const t = s.y.sub(lipY).div(len).toVar('vineT')
    If(t.greaterThan(-0.1).and(t.lessThan(1)), () => {
      const vx = slot.add(0.5).div(4).add(sin(s.y.mul(9).add(hv.mul(40))).mul(0.04))
      const width = float(1).sub(sat(t).mul(0.5)).mul(0.022)
      // Little leaves alternating along the vine.
      const phase = s.y.mul(11).add(hv.mul(3))
      const leafPhase = fract(phase)
      const side = select(fmod(floor(phase), 2).lessThan(1), float(-1), float(1))
      const lp = vec2(s.x.sub(vx).sub(side.mul(0.035)), leafPhase.sub(0.5).mul(0.09))
      const d = min(abs(s.x.sub(vx)).sub(width), length(lp.mul(vec2(1, 1.6))).sub(0.028))
      const vineCover = float(1).sub(smoothstep(-AA, AA, d)).mul(smoothstep(1, 0.85, t)).toVar('vineCover')
      If(vineCover.greaterThan(0), () => {
        const vineCol = mix(VINE_DARK, VINE_LIGHT, hash21(vec2(slot, floor(s.y.mul(11)))))
        col.assign(mix(col, vineCol, vineCover))
        cover.assign(max(cover, vineCover.mul(step(-0.38, s.y)).mul(float(1).sub(step(aspect, ax)))))
      })
    })
  })
}

/** 6. Flowers in the grass: 1.6 per unit, 65 % of the slots, five petals and a golden middle. */
function flowers(s: V2, seed: F, hx: F, col: Node<'vec3'>, cover: F): void {
  const slot = floor(s.x.mul(1.6)).toVar('flowerSlot')
  const hf = hash21(vec2(slot, seed.add(23))).toVar('hf')
  If(hf.lessThan(0.65), () => {
    const size = hash21(vec2(slot, seed.add(29))).mul(0.06).add(0.1).toVar('flowerSize')
    const cx = slot.add(0.2).add(hash21(vec2(slot, seed.add(31))).mul(0.6)).div(1.6).toVar('flowerX')
    If(abs(cx).lessThan(hx.sub(0.15)), () => {
      const d = s.sub(vec2(cx, size.mul(0.15).add(TOP_FLAT))).toVar('flowerD')
      const r = length(d).toVar('flowerR')
      const th = atan(d.y, d.x)
      const petalR = abs(cos(th.mul(2.5).add(hf.mul(20)))).mul(0.4).add(0.6).mul(size).toVar('petalR')
      const flower = float(1).sub(smoothstep(petalR.sub(AA), petalR.add(AA), r)).toVar('flower')
      If(flower.greaterThan(0), () => {
        const pick = hash21(vec2(slot, seed.add(37)))
        const petal = select(pick.lessThan(0.25), PETAL_WHITE,
          select(pick.lessThan(0.5), PETAL_PINK, select(pick.lessThan(0.75), PETAL_VIOLET, PETAL_BLUE)))
        const shaded = petal.mul(float(1).sub(smoothstep(size.mul(0.3), petalR, r).mul(0.25)))
        const middle = float(1).sub(smoothstep(size.mul(0.28).sub(AA), size.mul(0.28).add(AA), r))
        col.assign(mix(col, mix(shaded, FLOWER_MIDDLE, middle), flower))
        cover.assign(max(cover, flower))
      })
    })
  })
}

/** The island's straight colour (.rgb) and coverage (.a) at local p, for the quad's aspect and seed. */
export const islandColor = Fn(([p, aspect, seed]: [V2, F, F]) => {
  const result = vec4(0, 0, 0, 0).toVar('island')
  const s = vec2(p.x.mul(aspect), p.y).toVar('is')
  const ax = abs(s.x).toVar('iax')
  If(ax.lessThanEqual(aspect).and(s.y.greaterThanEqual(-0.62)), () => {
    result.assign(islandInside(s, ax, aspect, seed))
  })
  return result
}).setLayout({
  name: 'fwIslandColor', type: 'vec4',
  inputs: [{ name: 'p', type: 'vec2' }, { name: 'aspect', type: 'float' }, { name: 'seed', type: 'float' }],
})

function islandInside(s: V2, ax: F, aspect: F, seed: F): Node<'vec4'> {
  const seedOff = seed.mul(13.7).toVar('seedOff')
  const hx = aspect.sub(0.08).toVar('hx')

  // 1. Silhouette. The flat top at −0.38 rounds off over 0.22 at both ends.
  const yTop = float(TOP_FLAT).toVar('yTop')
  const dxRound = ax.sub(hx.sub(ROUND)).toVar('dxRound')
  If(dxRound.greaterThan(0), () => {
    yTop.assign(float(TOP_FLAT + ROUND).sub(sqrt(max(dxRound.mul(dxRound).negate().add(ROUND * ROUND), 0))))
  })
  const blade = bladeHeight(s.x, seed, smoothstep(hx, hx.sub(0.35), ax)).toVar('blade')
  const bladeTop = yTop.sub(blade)
  const band = noise2(vec2(s.x.mul(3).add(seedOff), seed)).mul(0.07).add(0.15).toVar('band')
  const lipY = yTop.add(band).toVar('lipY')

  // Body half-width: narrowing to a point 1.33 half-heights below the top, with a rough wobble.
  const halfW = float(0).toVar('halfW')
  If(s.y.lessThan(lipY), () => {
    // The lip: full width, tucking in a little at its underside.
    halfW.assign(mix(hx, hx.mul(0.9), smoothstep(lipY.sub(0.08), lipY, s.y)))
  }).Else(() => {
    const u = sat(s.y.sub(lipY).div(max(float(TOP_FLAT + 1.33).sub(lipY), 0.01))).toVar('bodyU')
    const narrow = hx.mul(0.9).mul(float(1).sub(pow(u, 1.2))).mul(float(1).sub(u.mul(0.15)))
    const wobble = fbm2(vec2(s.y.mul(5).add(seedOff), select(s.x.greaterThan(0), float(3), float(9)))).sub(0.5)
    halfW.assign(narrow.add(wobble.mul(1.3).mul(u).mul(float(1).sub(u))))
  })
  const cover = float(1).sub(smoothstep(-AA, AA, ax.sub(halfW))).toVar('cover')
  cover.mulAssign(smoothstep(-AA, AA, s.y.sub(bladeTop)))
  cover.mulAssign(float(1).sub(smoothstep(0.95 - AA, 0.95, s.y)))
  If(dxRound.greaterThan(ROUND), () => {
    cover.assign(0)
  })

  const col = vec3(0, 0, 0).toVar('islandCol')
  const depthInGrass = s.y.sub(yTop).toVar('depthInGrass')
  If(s.y.lessThan(lipY), () => {
    grassColor(s, seedOff, yTop, band, blade, depthInGrass, col)
  }).Else(() => {
    bodyColor(s, seedOff, band, lipY, depthInGrass, col)
  })
  vines(s, seed, lipY, aspect, ax, col, cover)
  flowers(s, seed, hx, col, cover)

  // 7. Lighting: lit from the upper left, darker underneath, a violet glow of magic at the bottom.
  const depth = sat(s.y.sub(TOP_FLAT).div(1.33)).toVar('islandDepth')
  const lit: V3 = col.mul(float(1.05).sub(smoothstep(0.1, 1, depth).mul(0.3)).sub(s.x.div(hx).mul(0.1)))
  return vec4(mix(lit, MAGIC_GLOW, smoothstep(0.35, 1, depth).mul(0.24)), sat(cover))
}
