// Audio master → compressed file with ffmpeg. Metadata is stripped and ffmpeg's version strings
// left out (`bitexact`) so the same input always gives the same bytes. A lossless encode is decoded
// back and must give exactly the master's samples (same onset, same length, same values).

import { join } from 'node:path'
import { run } from './run'

export const FFMPEG = 'ffmpeg'

/** Encodes the audio file at `sourcePath`; returns the encoded bytes. */
export async function encode(sourcePath: string, extension: string, codecArgs: string[], lossless: boolean,
                             scratch: string): Promise<Uint8Array> {
  const output = join(scratch, `out${extension}`)
  await run([FFMPEG, '-v', 'error', '-nostdin', '-i', sourcePath, '-map_metadata', '-1',
    '-fflags', '+bitexact', '-flags:a', '+bitexact', ...codecArgs, output])
  if (lossless) await expectSameSamples(sourcePath, output)
  return Bun.file(output).bytes()
}

async function expectSameSamples(sourcePath: string, encodedPath: string): Promise<void> {
  const [master, encoded] = await Promise.all([samples(sourcePath), samples(encodedPath)])
  if (master.length === encoded.length && master.every((byte, i) => byte === encoded[i])) return
  throw new Error(`${sourcePath}: the lossless encode does not decode to the master's samples ` +
    `(${master.length} vs ${encoded.length} bytes of 32-bit float PCM)`)
}

/** Every sample as 32-bit float PCM, channels interleaved, at the file's own rate. */
async function samples(path: string): Promise<Uint8Array> {
  const { stdout } = await run([FFMPEG, '-v', 'error', '-nostdin', '-i', path, '-f', 'f32le', '-c:a', 'pcm_f32le', '-'])
  return stdout
}
