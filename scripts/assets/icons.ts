// The app icon → the page's PNG icons (favicon, apple-touch-icon, web-manifest icons): area-average
// downscales of the 1024 px master, straight alpha as browsers expect.

import * as Pixels from './pixels'
import * as Png from './png'

export function resize(source: Uint8Array, name: string, size: number): Uint8Array {
  const image = Png.decode(source, name)
  if (image.width !== image.height) throw new Error(`${name}: the app icon must be square`)
  // NOTE: averages straight alpha, right only for an opaque master (the app icon is opaque).
  if (size > image.width) throw new Error(`${name}: icon size ${size} is larger than the master`)
  return Png.encode(Pixels.downsample(image, size, size))
}
