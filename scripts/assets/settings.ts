// Every encoder setting of the asset pipeline, in one table (docs/ASSETS.md "Settings" has the
// measurements behind each row). A master file takes the FIRST rule whose glob matches its path
// under assets-src/; a file no rule matches stops the build.

/** UASTC texture: Basis Universal UASTC, zstd-supercompressed, premultiplied, linear, with mips. */
export type TextureSettings = {
  /** UASTC encoder effort, 0–4 (`--uastc-quality`). */
  quality: number
  /** UASTC rate-distortion lambda (`--uastc-rdo-l`); null turns RDO off. */
  rdoLambda: number | null
  /** Zstandard level for the supercompression (`--zstd`). */
  zstd: number
  /** Mip levels in the file: 'full' down to 1 × 1, or a cap (iOS `MetalContext.Tuning.sheetMipLevels`). */
  mips: 'full' | number
  /**
   * The game wraps this texture in U (`wrapU` quads: the meadow's parallax layers). Padding to
   * whole blocks would put repeated texels inside the wrap, so such a master must already be a
   * multiple of 4 wide; the build stops if it is not.
   */
  wrapU: boolean
}

export type Action =
  | { kind: 'texture'; settings: TextureSettings }
  /** Re-encode audio with ffmpeg; `lossless` makes the build decode it back and demand identical samples. */
  | { kind: 'audio'; extension: string; codecArgs: string[]; lossless: boolean }
  /** Copy the bytes unchanged. */
  | { kind: 'copy' }
  /** An audio manifest: copied with every file name it holds swapped for the name the build made. */
  | { kind: 'manifest' }
  /** Text (credits) naming files beside it: copied with each such name swapped for the encoded one. */
  | { kind: 'credits' }
  /** The app icon: becomes the page's icons in public/ (not in public/assets/). */
  | { kind: 'icons'; sizes: { name: string; size: number }[] }
  /** Deliberately not shipped. */
  | { kind: 'skip' }

export type Rule = { glob: string; actions: Action[]; why: string }

/** Sprite sheets and atlases keep 4 levels, as on iOS (`MetalContext.Tuning.sheetMipLevels`). */
const SHEET_MIPS = 4

/** Sheets, atlases and painted scenes: RDO at λ = 1 is where the size curve flattens. */
const PAINTED: Omit<TextureSettings, 'mips' | 'wrapU'> = { quality: 2, rdoLambda: 1, zstd: 19 }
/** Glowing effects: RDO leaks colour into their transparent surroundings, so it stays off. */
const GLOW: Omit<TextureSettings, 'mips' | 'wrapU'> = { quality: 2, rdoLambda: null, zstd: 19 }

export const RULES: Rule[] = [
  { glob: 'Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png',
    actions: [{ kind: 'icons', sizes: [{ name: 'favicon-32.png', size: 32 }, { name: 'apple-touch-icon.png', size: 180 },
      { name: 'icon-192.png', size: 192 }, { name: 'icon-512.png', size: 512 }] }],
    why: 'the page icons (index.html, the web manifest)' },
  { glob: 'sprites/hud/*.png', actions: [{ kind: 'copy' }],
    why: 'HUD pictures: iOS shows them through UIImage, the web HUD (DOM) as <img>; no renderer draws them' },
  { glob: 'sprites/{magic,fire,magic-star}/*.png',
    actions: [{ kind: 'texture', settings: { ...GLOW, mips: SHEET_MIPS, wrapU: false } }],
    why: 'soft glowing effect sheets' },
  { glob: 'sprites/**/*.png', actions: [{ kind: 'texture', settings: { ...PAINTED, mips: SHEET_MIPS, wrapU: false } }],
    why: 'sprite sheets and atlases' },
  { glob: 'scenes/meadow/{sky,hills,forest,ground}.png',
    actions: [{ kind: 'texture', settings: { ...PAINTED, mips: 'full', wrapU: true } }],
    why: 'the meadow layers, the only textures drawn with wrapU' },
  { glob: 'scenes/**/*.png', actions: [{ kind: 'texture', settings: { ...PAINTED, mips: 'full', wrapU: false } }],
    why: 'parallax layers and scenery, full mip chain as on iOS' },
  { glob: 'sounds/*.wav',
    actions: [{ kind: 'audio', extension: '.flac', lossless: true,
      codecArgs: ['-c:a', 'flac', '-compression_level', '8'] }],
    why: 'sound effects: lossless, so onsets stay sample-exact; level 8 is the strongest that keeps FLAC subset streams' },
  { glob: '{music,voice}/*.mp3', actions: [{ kind: 'copy' }], why: 'already MP3; no lossless master exists' },
  { glob: '{sounds/sounds,music/tracks}.json', actions: [{ kind: 'manifest' }], why: 'audio manifests' },
  { glob: '**/*.json', actions: [{ kind: 'copy' }], why: 'sheet, atlas and scene data' },
  { glob: '**/CREDITS.md', actions: [{ kind: 'credits' }],
    why: 'attribution ships with the files it credits, under their shipped names' },
  { glob: '**/README.md', actions: [{ kind: 'skip' }], why: 'notes for the iOS project' },
]

/** The first rule matching a path under assets-src/, or null. */
export function ruleFor(path: string): Rule | null {
  return RULES.find((rule) => new Bun.Glob(rule.glob).match(path)) ?? null
}
