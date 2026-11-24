// Each spectacle's peak cost per displayed frame over its whole timeline (timelines.ts), drawn into
// a headless `Quads` at the iPad Pro's 2732 × 2048: quads, particles, draw calls (main + glow
// passes), glow layers and the screen area their composites blend. ARCHITECTURE's budgets: ≤ 8 000
// quads in bursts, at most two glow layers. iOS docs/PERFORMANCE.md measured the whole game frame
// (scene included) at the party's peak: 960 quads, 391 particles, 2 layers, 2.00 screens of
// composite; the ceremony's: 1 545 quads, 839 particles, 2 layers, 2.00 screens.
import { expect, test } from 'bun:test'
import * as Quads from '../../../src/engine/render/quads'
import { all } from './timelines'

type Peak = { quads: number; particles: number; draws: number; glowDraws: number; layers: number; area: number }

test('peak cost of every spectacle over its timeline', () => {
  const rows: string[] = ['| spectacle | frames | quads | particles | draws (of which glow) | glow layers | composite area (screens) |',
    '|---|---:|---:|---:|---:|---:|---:|']
  for (const t of all()) {
    const r = Quads.create(null)
    Quads.setDrawableSize(r, 2732, 2048)
    const peak: Peak = { quads: 0, particles: 0, draws: 0, glowDraws: 0, layers: 0, area: 0 }
    t.start()
    for (let i = 0; i < t.frames; i++) {
      Quads.beginFrame(r)
      t.frame(r, i)
      Quads.endFrame(r)
      peak.quads = Math.max(peak.quads, r.quadCount)
      peak.particles = Math.max(peak.particles, t.particles())
      peak.draws = Math.max(peak.draws, r.drawCount)
      peak.glowDraws = Math.max(peak.glowDraws, r.glowDrawCount)
      peak.layers = Math.max(peak.layers, r.glowLayerCount)
      peak.area = Math.max(peak.area, r.glowCompositeArea)
      expect(r.droppedQuads).toBe(0)
      expect(r.glowLayerCount).toBeLessThanOrEqual(2)
    }
    expect(peak.quads).toBeLessThan(8000)
    expect(peak.particles).toBeLessThan(4000)
    rows.push(`| ${t.name} | ${t.frames} | ${peak.quads} | ${peak.particles} | ${peak.draws} (${peak.glowDraws}) | ${peak.layers} | ${peak.area.toFixed(2)} |`)
  }
  console.log(`[fx budgets] peaks per displayed frame, 2732 × 2048:\n${rows.join('\n')}`)
})
