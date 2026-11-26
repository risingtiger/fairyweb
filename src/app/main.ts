// The page's boot. For now it only routes `?demo=render` to the renderer's demo (loaded lazily, so
// the game's own boot, when it lands here, never downloads it) and otherwise says what is coming.
// Nothing here imports three (docs/PORTING.md §7): the demo goes through the engine.

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const hud = document.querySelector<HTMLDivElement>('#hud')!
const params = new URLSearchParams(location.search)

async function boot(): Promise<void> {
  if (params.get('demo') === 'fx') return (await import('./demo/fxDemo')).run(canvas)
  if (params.get('demo') === 'hud') return (await import('./demo/hudDemo')).run(hud)
  if (params.get('demo') === 'render') {
    const demo = await import('./demo/renderDemo')
    await demo.start(canvas, hud, params)
    return
  }
  if (params.get('demo') === 'pictures') return (await import('./demo/picturesDemo')).run(canvas)
  if (params.get('demo') === 'sign') {
    await (await import('./demo/signDemo')).run(canvas)
    return
  }
  hud.textContent = 'Fairy Wings: the game is on its way. (?demo=render shows the renderer.)'
}

boot().catch((error: unknown) => {
  hud.textContent = `Could not start: ${String(error)}`
  throw error
})
