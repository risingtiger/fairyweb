// A shipped texture's original size, from the KTX2 the game downloads (its `fairyweb.size` key).
// Tests take sizes from here and never from the master PNGs: on the Pages runner only public/ is
// pulled from Git LFS, so assets-src/ holds pointer files there and a size read from one is noise.
import { readFileSync } from 'node:fs'
import * as Ktx2 from '../scripts/assets/ktx2'

const assets = `${import.meta.dir}/../public/assets`

/** `stem` as the game names a texture ('sprites/fairy/fairy'): its width and height in pixels. */
export function shippedSize(stem: string): [number, number] {
  const header = Ktx2.readHeader(new Uint8Array(readFileSync(`${assets}/${stem}.ktx2`)), `${stem}.ktx2`)
  const size = Ktx2.parseSize(header.keyValues.get(Ktx2.SIZE_KEY))
  if (size === null) throw new Error(`${stem}.ktx2 has no ${Ktx2.SIZE_KEY}`)
  return [size.width, size.height]
}
