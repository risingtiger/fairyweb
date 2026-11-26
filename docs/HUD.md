# The HUD (`src/hud/`)

A translation of the SwiftUI HUD (`FairyWings/HUD/`) into a plain DOM overlay: TypeScript builds every
element once, CSS styles it, and a per-frame `update` writes to the DOM only what changed in the model.
No framework, no templates, no `innerHTML` with model data.

## Entry points (`src/hud/hud.ts`)

```ts
import * as Hud from '../hud/hud'

const hud = Hud.mount(document.querySelector('#hud')!, model)      // build once; actions default to Hud.actions(model)
Hud.update(hud)                                                     // once per displayed frame, after the game wrote the model
Hud.setLoadProgress(hud, done, total)                               // GameHost.onLoadProgress, while status is loading
Hud.unmount(hud)                                                    // take it all out again
```

- `mount(root, model, actions = Hud.actions(model)): Hud.Hud` — `update` takes the **returned `Hud`**,
  not the model.
- `Hud.Actions` is the record of what the controls do (the Swift views' closures and bindings), one
  field per thing a control asks for, named after the Swift method or setter it calls:
  `grownUpOk, grownUpNo, skipTalking, toggleHelp, toggleGrownUps, closeGrownUps, togglePhrases,
  toggleSounds, closePhrases, closeSounds, closePoolWindow, goToLevel(id), pickReadingMode(mode),
  setOutlineGaps(on), setGroupSounds(on), skipReading, setSound(on), setMusic(on),
  setStatsShown(on), setDifficulty(from | null, to | null), resetPhrases, setWeight(w, id),
  setDifficultyFor(d, phrase), setUsed(on, id), setSounds(set | null), setPoolSound(sound, on),
  reload`. `Hud.actions(model)` makes the Swift views' own (each calls the `HudModel`,
  `PhonicsSettings` or `PhraseSettings` function the Swift closure calls); the game keeps listening
  on the model's `on…` callbacks, as on iOS.
- The model is the record the game patches (`hudModel.ts`, the Swift `@Observable HudModel`). The HUD
  writes back only `wingBadgeFrame` (the badge's layout box, on resize).

## Who draws what (RootView vs HudView)

| Swift | Web |
|---|---|
| `RootView`: the sky, the canvas blurred by `blurRadius(max(ending, whiteout))`, the white over it, `isPortrait`, `screenSize` | the app's boot (`app/main.ts`), on the canvas |
| `HudView`: the loading and error cards, the in-game HUD (blurred by `blurRadius(ending)`), the pool windows, the `EndingVeil` dusk, the turn-sideways card | `Hud.mount` / `Hud.update` |

The iOS app has no Play card (the boot's stays: browsers start audio only inside a tap). From
`mount` on, the HUD's own loading card (`model.status = loading`, with `setLoadProgress`) and error card
(`model.status = { kind: 'error', message }`, tap → `actions.reload`) are the faithful ones.

## Files

One module per SwiftUI file: `hudModel`, `sentenceOption`, `hudView`, `hudStyle`, `hudShapes`, `hudArt`,
`starRow`, `wingBadge`, `skipTalkingButton`, `speechCaption`, `statsOverlay`, `loadingAndErrorCards`,
`turnSidewaysCard`, `endingVeil`, `keyboardCornerHint`, `controlsHelpPanel`, `grownUpsPanel`,
`phrasePoolPanels`. Not ports: `hud.ts` (entry points), `dom.ts` (helpers), `symbols.ts` (SF Symbol
look-alikes), `systemControls.ts` (SwiftUI's switch, segmented picker, menu, divider, spinner).
`hud.css` holds `HudStyle`'s constants as custom properties and SwiftUI's springs as `linear()` curves.

## Rules the code keeps

- Each view record keeps the last value written beside each element and compares before writing; an
  unchanged model is ~30 comparisons, no DOM write, no allocation (tests/hud/hudPatch.test.ts).
  Continuous values (flight meter, ending) write precomputed strings.
- A view that comes and goes toggles `.hud-gone` (`display: none` with `transition-behavior:
  allow-discrete` and `@starting-style`): its transition runs without script. Closed panels cost one
  comparison; the phrase table and sounds list build their rows the first time they open.
- `#hud` takes no pointer events; only controls and open panels do. Controls never take keyboard
  focus (Swift `hudNoFocus`): the keyboard reaches the HUD's actions through the game's keys.
- Sizes are CSS px = iOS points. Line heights are SwiftUI's (ascent + descent, rounded up to a whole
  point). `--hud-safe-*` default to `env(safe-area-inset-*)`.

## Checking it

`?demo=hud&state=<name>&backdrop=<url>` shows the HUD in each reference shot's state
(`src/app/demo/hudDemo.ts` lists them; `&clean&still&trak&font=<url>` for screenshots in Chromium).
