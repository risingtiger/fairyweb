// The reading pool's picture gallery over the meadow (`?demo=pictures`): the web's `-pictures` /
// `-picturesPage n` (PictureGallery), for checking the art and the moves against the iOS game's
// pages (docs/reference/ios/hud/10, 11). No Swift counterpart of its own: it boots the renderer,
// loads the two picture atlases (`SkySightArt.pictureAtlases`) and the meadow's parallax layers
// (the iOS screenshots are taken with `-level meadow`), and draws `PictureGallery.draw` every frame.
//
// `?page=n` holds page n (1-based, as `-picturesPage`); without it the pages turn every 6 s. For
// automated checks (a hidden pane throttles requestAnimationFrame) `window.__pictures.frame(t)`
// draws one frame at gallery time t (seconds), and `&paused` stops the loop.
import * as Bundle from '../../engine/core/bundle'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as MetalContext from '../../engine/render/metalContext'
import * as ParallaxBackground from '../../engine/render/parallaxBackground'
import * as ParallaxLayer from '../../engine/render/parallaxLayer'
import * as Quads from '../../engine/render/quads'
import * as Texture from '../../engine/render/texture'
import type * as Assets from '../../game/assets'
import * as PictureGallery from '../../game/pool/pictureGallery'
import * as SkySightArt from '../../game/pool/skySightArt'
import * as MeadowArt from '../../game/reading/meadowArt'

/** The meadow's sky blue behind its layers, and the hills' and forest's haze (Meadow.swift). */
const SKY = Color.rgb(30, 148, 251)
const FOG = Color.rgb(170, 205, 245)

type Pictures = {
  r: Quads.Quads
  art: SkySightArt.SkySightArt
  bg: ParallaxBackground.ParallaxBackground
  view: Camera.CameraView
  page: number | null
  start: number
  running: boolean
}

let pictures: Pictures | null = null

/** Boots the gallery on `canvas`. */
export async function run(canvas: HTMLCanvasElement): Promise<void> {
  const params = new URLSearchParams(location.search)
  const context = await MetalContext.create(canvas, params.has('webgl'))
  const r = Quads.create(context.renderer)
  r.clearColor = SKY
  await Bundle.init()
  const loader = Texture.createLoader(r)
  const [sky, hills, forest, ground, sights, toys] = await Promise.all([
    Texture.loadRepeatingU(loader, 'scenes/meadow/sky'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/hills'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/forest'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/ground'),
    loadAtlas(loader, `sprites/${SkySightArt.atlas}/${SkySightArt.atlas}`),
    loadAtlas(loader, `${MeadowArt.folder}/${MeadowArt.atlas}`),
  ])
  Texture.disposeLoader(loader)
  const art = SkySightArt.create(sights)
  if (art === null) throw new Error('the sky-sights atlas has not every frame SkySightArt needs')
  art.toys = MeadowArt.create(toys)
  const page = params.get('page')
  pictures = {
    r, art,
    bg: ParallaxBackground.create([
      ParallaxLayer.create(sky, 1080 / 724, -875, 0.04, 0.05),
      ParallaxLayer.create(hills, 1.15, -705, 0.22, 0.2, 0.82, FOG, 0.26),
      ParallaxLayer.create(forest, 1.61, -950, 0.5, 0.45, 0.88, FOG, 0.14, 110),
      ParallaxLayer.create(ground, 1.474, -366 * 1.474, 1, 1, 1, Color.WHITE, 0, 0, true),
    ]),
    view: { x: 0, y: Camera.Tuning.restY, width: 1440, height: 1080 },
    page: page === null ? null : Number(page) - 1,
    start: performance.now() / 1000,
    running: !params.has('paused'),
  }
  ;(window as unknown as { __pictures: { frame: (t: number) => void } }).__pictures = { frame: (t) => draw(t) }
  requestAnimationFrame(tick)
}

/** An atlas the way a level's assets hold one: its texture and its parsed JSON. */
async function loadAtlas(loader: Texture.Loader, stem: string): Promise<Assets.Atlas> {
  const [texture, json] = await Promise.all([Texture.load(loader, stem), Bundle.fetchJson<Assets.Json>(`${stem}.json`)])
  return { texture, json }
}

function tick(now: number): void {
  if (pictures === null) return
  requestAnimationFrame(tick)
  if (pictures.running) draw(now / 1000 - pictures.start)
}

/** One frame at gallery time `t`: the meadow at rest, the gallery page over it. */
function draw(t: number): void {
  if (pictures === null) return
  const p = pictures
  Quads.beginFrame(p.r)
  p.view.width = Quads.screenWidth(p.r)
  ParallaxBackground.drawBack(p.bg, p.r, p.view)
  ParallaxBackground.drawGround(p.bg, p.r, p.view, noHoles)
  PictureGallery.draw(p.r, t, p.page, p.art)
  Quads.endFrame(p.r)
}

/** The meadow's ground with no gaps in view. */
const noHoles: { left: number; right: number }[] = []
