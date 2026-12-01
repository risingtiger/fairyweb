// Packs incoming/level5-assets/ into lossless game-ready masters under assets-src/:
// - assets-src/scenes/garden/garden-{sky,spires,castle,hedges,ground}.png
// - assets-src/sprites/garden-things/garden-things.{png,json}
// - assets-src/sprites/rhonoa-eat/rhonoa-eat.{png,json}
// - assets-src/sprites/sky-sights-2/sky-sights-2.{png,json}
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as Png from './assets/png'

const ROOT = join(import.meta.dir, '..')
const INCOMING = join(ROOT, 'incoming/level5-assets')
const ASSETS_SRC = join(ROOT, 'assets-src')

type Box = { minX: number; minY: number; maxX: number; maxY: number }
type AnchorMode = 'bottom' | 'center' | 'platformTop'

type PackedInput = {
  readonly name: string
  readonly image: Png.Image
  readonly crop: Box
  readonly vis: Box
  readonly anchorMode: AnchorMode
}

type AtlasFrameJson = {
  x: number
  y: number
  w: number
  h: number
  anchor: [number, number]
  span: [number, number]
}

const GUTTER = 4
const PAD = 12
const ALPHA_THRESHOLD = 4

function loadPng(path: string): Png.Image {
  return Png.decode(new Uint8Array(readFileSync(path)), path)
}

function visibleBox(img: Png.Image): Box {
  let minX = img.width
  let minY = img.height
  let maxX = -1
  let maxY = -1
  const { width, height, rgba } = img
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3]! > ALPHA_THRESHOLD) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX) return { minX: 0, minY: 0, maxX: width - 1, maxY: height - 1 }
  return { minX, minY, maxX, maxY }
}

function unionBox(a: Box, b: Box): Box {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }
}

function paddedBox(b: Box, imgW: number, imgH: number): Box {
  return {
    minX: Math.max(0, b.minX - GUTTER),
    minY: Math.max(0, b.minY - GUTTER),
    maxX: Math.min(imgW - 1, b.maxX + GUTTER),
    maxY: Math.min(imgH - 1, b.maxY + GUTTER),
  }
}

function blit(dst: Png.Image, src: Png.Image, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void {
  for (let row = 0; row < h; row++) {
    const srcOff = ((sy + row) * src.width + sx) * 4
    const dstOff = ((dy + row) * dst.width + dx) * 4
    dst.rgba.set(src.rgba.subarray(srcOff, srcOff + w * 4), dstOff)
  }
}

function ceil4(n: number): number {
  return (n + 3) & ~3
}

function packAtlas(inputs: PackedInput[], maxWidth: number, imageName: string): { image: Png.Image; json: { image: string; frames: Record<string, AtlasFrameJson> } } {
  const sorted = [...inputs].sort((a, b) => (b.crop.maxY - b.crop.minY) - (a.crop.maxY - a.crop.minY))
  type Placement = { input: PackedInput; x: number; y: number; w: number; h: number }
  const placements: Placement[] = []
  let curX = 0
  let curY = 0
  let rowH = 0
  let usedW = 0

  for (const input of sorted) {
    const w = input.crop.maxX - input.crop.minX + 1
    const h = input.crop.maxY - input.crop.minY + 1
    if (curX > 0 && curX + w > maxWidth) {
      curX = 0
      curY += rowH + PAD
      rowH = 0
    }
    placements.push({ input, x: curX, y: curY, w, h })
    if (curX + w > usedW) usedW = curX + w
    if (h > rowH) rowH = h
    curX += w + PAD
  }

  const atlasW = ceil4(usedW)
  const atlasH = ceil4(curY + rowH)
  const atlas: Png.Image = { width: atlasW, height: atlasH, rgba: new Uint8Array(atlasW * atlasH * 4) }
  const frames: Record<string, AtlasFrameJson> = {}

  for (const p of placements) {
    const { input, x, y, w, h } = p
    blit(atlas, input.image, input.crop.minX, input.crop.minY, w, h, x, y)
    const visW = input.vis.maxX - input.vis.minX + 1
    const visH = input.vis.maxY - input.vis.minY + 1
    const ax = Number((((input.vis.minX + input.vis.maxX) * 0.5) - input.crop.minX).toFixed(1))
    let ay: number
    if (input.anchorMode === 'center') {
      ay = Number((((input.vis.minY + input.vis.maxY) * 0.5) - input.crop.minY).toFixed(1))
    } else if (input.anchorMode === 'platformTop') {
      // Flat walkable surface aligned ~25% down the 256px platform canvas (y ≈ 64).
      const surfY = Math.max(input.vis.minY + 4, Math.min(input.vis.maxY - 4, 64))
      ay = Number((surfY - input.crop.minY).toFixed(1))
    } else {
      ay = Number((input.vis.maxY - input.crop.minY).toFixed(1))
    }
    frames[input.name] = {
      x, y, w, h,
      anchor: [ax, ay],
      span: [visW, visH],
    }
  }

  return { image: atlas, json: { image: imageName, frames } }
}

// 1. Copy 5 Castle Gardens parallax layers
function copyScenes(): void {
  const outDir = join(ASSETS_SRC, 'scenes/garden')
  mkdirSync(outDir, { recursive: true })
  const names = ['garden-sky.png', 'garden-spires.png', 'garden-castle.png', 'garden-hedges.png', 'garden-ground.png']
  for (const name of names) {
    copyFileSync(join(INCOMING, 'scenes', name), join(outDir, name))
  }
  console.log(`scenes/garden: copied ${names.length} layers`)
}

// 2. Pack 15 garden-things sprites
function packGardenThings(): void {
  const dir = join(INCOMING, 'garden-things')
  const specs: readonly [string, AnchorMode][] = [
    ['platform-stone', 'platformTop'],
    ['platform-flowerbox', 'platformTop'],
    ['platform-banner-ledge', 'platformTop'],
    ['carrot-sprout', 'bottom'],
    ['carrot-sprout-golden', 'bottom'],
    ['carrot-single', 'center'],
    ['carrot-bunch', 'center'],
    ['carrot-golden', 'center'],
    ['picnic-basket', 'bottom'],
    ['rainbow-arch', 'bottom'],
    ['garden-flower-pink', 'bottom'],
    ['garden-flower-gold', 'bottom'],
    ['garden-flower-purple', 'bottom'],
    ['butterfly-1', 'center'],
    ['butterfly-2', 'center'],
  ]
  const inputs: PackedInput[] = specs.map(([name, anchorMode]) => {
    const image = loadPng(join(dir, `${name}.png`))
    const vis = visibleBox(image)
    const crop = paddedBox(vis, image.width, image.height)
    return { name, image, crop, vis, anchorMode }
  })
  const { image, json } = packAtlas(inputs, 2048, 'garden-things.png')
  const outDir = join(ASSETS_SRC, 'sprites/garden-things')
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'garden-things.png'), Png.encode(image))
  writeFileSync(join(outDir, 'garden-things.json'), JSON.stringify(json, null, 2) + '\n')
  console.log(`sprites/garden-things: packed ${specs.length} frames into ${image.width}x${image.height}`)
}

// 3. Build 2-cell rhonoa-eat sprite sheet (1280x640)
function packRhonoaEat(): void {
  const dir = join(INCOMING, 'rhonoa-extra')
  const eat1 = loadPng(join(dir, 'rhonoa-eat-1.png'))
  const eat2 = loadPng(join(dir, 'rhonoa-eat-2.png'))
  const sheet: Png.Image = { width: 1280, height: 640, rgba: new Uint8Array(1280 * 640 * 4) }
  blit(sheet, eat1, 0, 0, 640, 640, 0, 0)
  blit(sheet, eat2, 0, 0, 640, 640, 640, 0)

  const measureSockets = (img: Png.Image): { ground: [number, number]; horn: [number, number] } => {
    const b = visibleBox(img)
    const groundY = b.maxY - 320
    // Find highest opaque pixel on the right half (horn tip).
    let hornX = 480
    let hornY = 160
    for (let y = b.minY; y <= b.maxY; y++) {
      let found = false
      for (let x = 639; x >= 360; x--) {
        if (img.rgba[(y * 640 + x) * 4 + 3]! > 32) {
          hornX = x
          hornY = y
          found = true
          break
        }
      }
      if (found) break
    }
    return { ground: [0, groundY], horn: [hornX - 320, hornY - 320] }
  }

  const s1 = measureSockets(eat1)
  const s2 = measureSockets(eat2)
  const json = {
    image: 'rhonoa-eat.png',
    cell: { w: 640, h: 640 },
    pivot: { x: 320, y: 320 },
    frames: {
      'eat-1': { x: 0, y: 0, w: 640, h: 640, sockets: s1 },
      'eat-2': { x: 640, y: 0, w: 640, h: 640, sockets: s2 },
    },
    animations: {
      eat: { frames: ['eat-1', 'eat-2'], fps: 4, loop: true },
    },
  }
  const outDir = join(ASSETS_SRC, 'sprites/rhonoa-eat')
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'rhonoa-eat.png'), Png.encode(sheet))
  writeFileSync(join(outDir, 'rhonoa-eat.json'), JSON.stringify(json, null, 2) + '\n')
  console.log(`sprites/rhonoa-eat: packed 2 cells (1280x640), ground=${s1.ground[1]}/${s2.ground[1]}, horn=${JSON.stringify(s1.horn)}/${JSON.stringify(s2.horn)}`)
}

// 4. Pack 20 phrase-pictures into sprites/sky-sights-2
function packPhrasePictures(): void {
  const dir = join(INCOMING, 'phrase-pictures')
  const singles = [
    'rainbow', 'castle', 'carrot', 'mushroom', 'penguin', 'iceberg', 'crown',
    'dolphin', 'wave', 'squirrel', 'acorn', 'zebra', 'bridge', 'campfire', 'tent', 'lantern',
  ]
  const pairs: readonly [string, string][] = [
    ['butterfly', 'butterfly-paint'],
    ['pillow', 'pillow-paint'],
  ]
  const inputs: PackedInput[] = []

  for (const name of singles) {
    const image = loadPng(join(dir, `${name}.png`))
    const vis = visibleBox(image)
    const crop = paddedBox(vis, image.width, image.height)
    inputs.push({ name, image, crop, vis, anchorMode: 'bottom' })
  }

  // Exact 1:1 union crop for tintable base + `-paint` overlay pairs!
  for (const [baseName, paintName] of pairs) {
    const baseImg = loadPng(join(dir, `${baseName}.png`))
    const paintImg = loadPng(join(dir, `${paintName}.png`))
    if (baseImg.width !== paintImg.width || baseImg.height !== paintImg.height) {
      throw new Error(`${baseName} and ${paintName} dimensions do not match`)
    }
    const vis = unionBox(visibleBox(baseImg), visibleBox(paintImg))
    const crop = paddedBox(vis, baseImg.width, baseImg.height)
    inputs.push({ name: baseName, image: baseImg, crop, vis, anchorMode: 'bottom' })
    inputs.push({ name: paintName, image: paintImg, crop, vis, anchorMode: 'bottom' })
  }

  const { image, json } = packAtlas(inputs, 2560, 'sky-sights-2.png')
  const outDir = join(ASSETS_SRC, 'sprites/sky-sights-2')
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'sky-sights-2.png'), Png.encode(image))
  writeFileSync(join(outDir, 'sky-sights-2.json'), JSON.stringify(json, null, 2) + '\n')
  console.log(`sprites/sky-sights-2: packed ${inputs.length} frames into ${image.width}x${image.height}`)
}

copyScenes()
packGardenThings()
packRhonoaEat()
packPhrasePictures()
